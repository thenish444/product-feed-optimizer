import 'server-only';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  db, dirs, getRender, getSettings, hashOf, listProducts, listRenders, listTemplates, publicUrl, saveRender, setAiDone, aiHash,
  setOverrides, startJob, syncProducts, updateJob, runningJob,
} from './db';
import { fetchSource } from './sources';
import { renderTemplate } from './template/render';
import { registerFont } from './template/fonts';
import { listFonts } from './db';
import { templateValues } from './product';
import { aiConfigured, enrichBatch } from './ai';
import { pool, UA } from './sources/common';
import type { ImageMap } from './feeds';
import type { ProductRow, TemplateRow } from './types';
import { metaPushConfigured, pushMeta } from './publish/meta';
import { googlePushConfigured, pushGoogle } from './publish/google';
import { checkQuota, ctxForUser, env, expired, HOSTED, runAs, safeFetch, userFolders } from './hosted';
import { closeDb, DATA_ROOT, workspaceCreated } from './db';

/* ---------------------------------------------------------------- jobs */

export class BusyError extends Error {}

const HOSTED_MAX_PRODUCTS = Number(process.env.HOSTED_MAX_PRODUCTS || 300);

/** Run one background job at a time. Returns the job id immediately. */
export function runJob(kind: string, fn: (job: number) => Promise<string>): number {
  if (runningJob()) throw new BusyError('Another task is still running. Wait for it to finish.');
  const id = startJob(kind);
  fn(id).then(
    (msg) => updateJob(id, { status: 'done', message: msg }),
    (e) => updateJob(id, { status: 'error', message: (e as Error).message }),
  );
  return id;
}

/* ---------------------------------------------------------------- sync */

export async function syncNow(job?: number): Promise<string> {
  const s = getSettings();
  if (!s.source) throw new Error('Connect a store first.');
  const products = await fetchSource({ ...s.source, currency: s.source.currency || s.currencyOverride }, (m) => job && updateJob(job, { message: m }));
  const capped = HOSTED ? products.slice(0, HOSTED_MAX_PRODUCTS) : products;
  const r = syncProducts(s.source.type, capped);
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('last_sync', JSON.stringify({ at: new Date().toISOString(), ...r }));
  const cap = capped.length < products.length ? ` Only the first ${HOSTED_MAX_PRODUCTS} of ${products.length} were read on this test server.` : '';
  return `Synced ${r.total} products: ${r.added} new, ${r.changed} changed, ${r.removed} removed.${cap}`;
}

export function lastSync(): { at: string; total: number; added: number; changed: number; removed: number } | null {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('last_sync') as { value: string } | undefined;
  return row ? JSON.parse(row.value) : null;
}

/* ---------------------------------------------------------------- AI */

/** Rough character budget for the title and description boxes of the primary template. */
export function textLimits(templates = listTemplates()): { short: number; desc: number } {
  const t = templates.find((x) => x.options.primary) || templates[0];
  const find = (role: string) => {
    const stack = [...(t?.spec.layers || [])];
    while (stack.length) { const l = stack.shift()!; if (l.role === role && l.text) return l.text; if (l.children) stack.push(...l.children); }
    return undefined;
  };
  const cap = (spec: ReturnType<typeof find>, fallback: number) => {
    if (!spec) return fallback;
    const width = spec.box?.w || spec.maxWidth;
    const lines = spec.box ? Math.max(1, Math.floor(spec.box.h / (spec.size * spec.lineHeight) + 0.1)) : 1;
    return Math.max(12, Math.min(200, Math.round((width / (spec.size * 0.52)) * lines * 0.9)));
  };
  return { short: cap(find('title'), 40), desc: cap(find('description'), 90) };
}

export async function aiEnrich(onlyNew: boolean, job?: number): Promise<string> {
  if (!aiConfigured()) throw new Error('Add AI_API_KEY (and AI_PROVIDER) to your environment to use AI copy.');
  const limits = textLimits();
  const rows = listProducts().filter((r) => !onlyNew || aiHash(r.id) !== r.hash);
  if (job) updateJob(job, { total: rows.length });
  let done = 0, failed = 0;
  const batches: ProductRow[][] = [];
  for (let i = 0; i < rows.length; i += 20) batches.push(rows.slice(i, i + 20));
  await pool(batches, 3, async (b) => {
    try {
      const res = await enrichBatch(b, limits);
      for (const r of b) {
        const o = res[r.id];
        if (!o) continue;
        // Never overwrite something a person typed by hand.
        const manual = (r.overrides as Record<string, unknown>).__manual as string[] | undefined;
        const patch = Object.fromEntries(Object.entries(o).filter(([k]) => !manual?.includes(k)));
        setOverrides(r.id, patch);
        setAiDone(r.id, r.hash);
      }
    } catch (e) {
      failed += b.length;
      if (job) updateJob(job, { message: (e as Error).message });
    }
    done += b.length;
    if (job) updateJob(job, { progress: done });
  });
  if (failed === rows.length && rows.length) throw new Error('The AI provider rejected every request. Check AI_API_KEY and AI_MODEL.');
  return `Wrote AI copy for ${rows.length - failed} products${failed ? `, ${failed} failed` : ''}.`;
}

/* ---------------------------------------------------------------- render */

async function productImage(url?: string): Promise<Buffer | undefined> {
  if (!url) return undefined;
  const file = path.join(dirs.cache, crypto.createHash('sha1').update(url).digest('hex'));
  if (fs.existsSync(file)) return fs.readFileSync(file);
  try {
    // Ask Shopify's CDN for a sensible size instead of the original.
    const u = /cdn\.shopify\.com/.test(url) && !/[?&]width=/.test(url) ? `${url}${url.includes('?') ? '&' : '?'}width=1200` : url;
    const res = await safeFetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(file, buf);
    return buf;
  } catch { return undefined; }
}

/** Optional background removal with remove.bg. Results are cached, so each photo is only sent once. */
async function cutout(url: string, img: Buffer): Promise<Buffer> {
  const key = env('REMOVE_BG_API_KEY');
  if (!key) return img;
  const file = path.join(dirs.cache, crypto.createHash('sha1').update(`cutout:${url}`).digest('hex') + '.png');
  if (fs.existsSync(file)) return fs.readFileSync(file);
  const fd = new FormData();
  fd.append('image_file', new Blob([new Uint8Array(img)]), 'product.jpg');
  fd.append('size', 'auto');
  const res = await fetch('https://api.remove.bg/v1.0/removebg', { method: 'POST', headers: { 'X-Api-Key': key }, body: fd, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`remove.bg: HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
  const out = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(file, out);
  return out;
}
export const removeBgConfigured = () => Boolean(env('REMOVE_BG_API_KEY'));

let fontsLoaded = 0;
export function loadFonts() {
  const fonts = listFonts();
  if (fonts.length === fontsLoaded) return;
  for (const f of fonts) registerFont(f.name, path.join(dirs.fonts, f.file));
  fontsLoaded = fonts.length;
}

function hasRole(t: TemplateRow, role: string) {
  return t.spec.roles.includes(role as never);
}

export async function renderOne(row: ProductRow, t: TemplateRow, force = false): Promise<string | null> {
  const s = getSettings();
  const values = templateValues(row, s, hasRole(t, 'sale_price'));
  const inputHash = hashOf({ v: values, img: row.data.image_link, t: t.id, spec: t.spec.layers.length, o: t.options, w: t.spec.width, fonts: fontsLoaded });
  const prev = getRender(row.id, t.id);
  if (!force && prev && prev.input_hash === inputHash && fs.existsSync(path.join(dirs.renders, t.id, prev.file))) return prev.file;
  let img = await productImage(row.data.image_link);
  if (img && t.options.removeBg && row.data.image_link) img = await cutout(row.data.image_link, img);
  const buf = await renderTemplate(t.spec, path.join(dirs.templates, t.id), { ...values, productImage: img }, t.options);
  const safe = row.id.replace(/[^a-z0-9_-]/gi, '_').slice(0, 80);
  const file = `${safe}-${inputHash.slice(0, 8)}.jpg`;
  fs.mkdirSync(path.join(dirs.renders, t.id), { recursive: true });
  fs.writeFileSync(path.join(dirs.renders, t.id, file), buf);
  if (prev && prev.file !== file) fs.rmSync(path.join(dirs.renders, t.id, prev.file), { force: true });
  saveRender({ product_id: row.id, template_id: t.id, file, input_hash: inputHash });
  return file;
}

export async function renderAll(job?: number, force = false): Promise<string> {
  await checkQuota();
  loadFonts();
  const templates = listTemplates();
  if (!templates.length) throw new Error('Upload a PSD template first.');
  const rows = listProducts().filter((r) => !r.overrides.exclude && r.data.image_link);
  const total = rows.length * templates.length;
  if (job) updateJob(job, { total });
  let done = 0, failed = 0;
  const tasks = rows.flatMap((r) => templates.map((t) => [r, t] as const));
  await pool(tasks, 4, async ([r, t]) => {
    try { await renderOne(r, t, force); } catch { failed++; }
    if (job && ++done % 5 === 0) updateJob(job, { progress: done });
  });
  if (job) updateJob(job, { progress: total });
  return `Created images for ${rows.length} products × ${templates.length} template${templates.length > 1 ? 's' : ''}${failed ? ` (${failed} failed)` : ''}.`;
}

/* ---------------------------------------------------------------- publish */

export function imageMap(): ImageMap {
  const base = publicUrl();
  const map: ImageMap = new Map();
  for (const r of listRenders()) {
    if (!map.has(r.product_id)) map.set(r.product_id, new Map());
    map.get(r.product_id)!.set(r.template_id, `${base}/img/${r.template_id}/${r.file}`);
  }
  return map;
}

function removedIds(): string[] {
  return (db.prepare('SELECT id FROM products WHERE removed = 1').all() as { id: string }[]).map((r) => r.id);
}

export async function publish(target: 'meta' | 'google', job?: number): Promise<string> {
  if (HOSTED) throw new Error('Publishing is turned off on the hosted test server. Download the images and feed files instead, or self-host the tool to publish.');
  const s = getSettings();
  const rows = listProducts();
  const progress = (d: number, t: number) => job && updateJob(job, { progress: d, total: t });
  if (target === 'meta') {
    if (!metaPushConfigured()) throw new Error('Add META_ACCESS_TOKEN and META_CATALOG_ID to push to Meta, or use the feed URL in Commerce Manager.');
    const r = await pushMeta(rows, removedIds(), s, listTemplates(), imageMap(), progress);
    return `Sent ${r.sent} updates to the Meta catalogue.${r.errors.length ? ` ${r.errors.length} item errors, e.g. ${r.errors[0]}` : ''}`;
  }
  if (!googlePushConfigured()) throw new Error('Add the GOOGLE_MERCHANT_* settings to push to Google, or use the feed URL in Merchant Center.');
  const r = await pushGoogle(rows, removedIds(), s, imageMap(), progress);
  return `Sent ${r.sent} products to Merchant Center.${r.errors.length ? ` ${r.errors.length} errors, e.g. ${r.errors[0]}` : ''}`;
}

/** Full scheduled run: sync → AI for new/changed → images → push (each step only if switched on). */
export async function fullRun(job: number): Promise<string> {
  const s = getSettings();
  const parts = [await syncNow(job)];
  if (s.autoAi && aiConfigured()) parts.push(await aiEnrich(true, job).catch((e) => `AI skipped: ${(e as Error).message}`));
  if (listTemplates().length) parts.push(await renderAll(job));
  if (s.autoPushMeta && metaPushConfigured()) parts.push(await publish('meta', job).catch((e) => `Meta push failed: ${(e as Error).message}`));
  if (s.autoPushGoogle && googlePushConfigured()) parts.push(await publish('google', job).catch((e) => `Google push failed: ${(e as Error).message}`));
  return parts.join(' ');
}

/* ---------------------------------------------------------------- scheduler */

const g = globalThis as unknown as { __feedTimer?: NodeJS.Timeout };

function tickOne() {
  const s = getSettings();
  if (!s.source || !s.syncHours || runningJob()) return;
  const last = lastSync();
  const hours = HOSTED ? Math.max(6, s.syncHours) : s.syncHours;
  if (last && Date.now() - new Date(last.at).getTime() < hours * 3600_000) return;
  runJob('scheduled run', fullRun);
}

/** Hosted: wipe a workspace once it is older than the retention period. Returns true if wiped. */
function expireOne(folder: string): boolean {
  if (!expired(workspaceCreated()) || runningJob()) return false;
  const base = path.join(DATA_ROOT, 'users', folder);
  closeDb(base);
  fs.rmSync(base, { recursive: true, force: true });
  console.log(`cleanup: reset feed workspace ${folder}`);
  return true;
}

export function startScheduler() {
  if (g.__feedTimer) return;
  const tick = async () => {
    if (!HOSTED) { try { tickOne(); } catch { /* never crash the server from the scheduler */ } return; }
    for (const folder of userFolders(DATA_ROOT)) {
      try {
        const ctx = await ctxForUser(folder).catch(() => ({ uid: folder, email: '', keys: {} }));
        runAs(ctx, () => { if (!expireOne(folder)) tickOne(); });
      } catch (e) { console.error('scheduler', folder, e); }
    }
  };
  g.__feedTimer = setInterval(() => void tick(), 5 * 60_000);
  setTimeout(() => void tick(), 30_000);
}
