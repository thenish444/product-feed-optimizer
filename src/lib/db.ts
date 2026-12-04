import 'server-only';
import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { env, userDataDir } from './hosted';
import type { Job, Overrides, Product, ProductRow, Settings, TemplateOptions, TemplateRow, TemplateSpec } from './types';

const BASE_DIR = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || './data');
export const DATA_ROOT = BASE_DIR;
type Dirs = { renders: string; templates: string; fonts: string; cache: string };

/** This user's data folder (hosted mode: one per user; self-hosted: DATA_DIR). */
export const dataDir = () => userDataDir(BASE_DIR);

function dirsFor(base: string): Dirs {
  return { renders: path.join(base, 'renders'), templates: path.join(base, 'templates'), fonts: path.join(base, 'fonts'), cache: path.join(base, 'cache') };
}

/** Folders for the current user. A proxy so existing `dirs.renders` calls stay as they are. */
export const dirs = new Proxy({} as Dirs, { get: (_t, prop) => dirsFor(dataDir())[prop as keyof Dirs] });

const g = globalThis as unknown as { __feedDbs?: Map<string, Database.Database> };
const dbs = (g.__feedDbs ||= new Map());

function open(base: string): Database.Database {
  const hit = dbs.get(base);
  if (hit) return hit;
  for (const d of [base, ...Object.values(dirsFor(base))]) fs.mkdirSync(d, { recursive: true });
  const db = new Database(path.join(base, 'feed.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, source_id TEXT NOT NULL, data TEXT NOT NULL, overrides TEXT NOT NULL DEFAULT '{}',
    hash TEXT NOT NULL, first_seen TEXT NOT NULL, updated_at TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0, ai_hash TEXT
  );
  CREATE TABLE IF NOT EXISTS templates (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, width INTEGER, height INTEGER, spec TEXT NOT NULL, options TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS renders (
    product_id TEXT NOT NULL, template_id TEXT NOT NULL, file TEXT NOT NULL, input_hash TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY (product_id, template_id)
  );
  CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, status TEXT, progress INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
    message TEXT DEFAULT '', started_at TEXT, finished_at TEXT
  );
  CREATE TABLE IF NOT EXISTS fonts (name TEXT PRIMARY KEY, file TEXT NOT NULL);
`);
  db.prepare("INSERT OR IGNORE INTO kv (key, value) VALUES ('created_at', ?)").run(new Date().toISOString());
  // A job left running by a restart can't finish.
  db.prepare("UPDATE jobs SET status = 'error', message = 'Interrupted by a restart', finished_at = ? WHERE status = 'running'").run(new Date().toISOString());
  dbs.set(base, db);
  return db;
}

/** The database for the current user. A proxy so existing `db.prepare(...)` calls stay as they are. */
export const db = new Proxy({} as Database.Database, {
  get(_t, prop) {
    const d = open(dataDir()) as unknown as Record<string | symbol, unknown>;
    const v = d[prop];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(d) : v;
  },
});

/** Close a user's database (before their folder is deleted). */
export function closeDb(base: string) {
  const d = dbs.get(base);
  if (d) { d.close(); dbs.delete(base); }
}

/** When this workspace was first used (hosted clean-up). */
export function workspaceCreated(): string {
  const r = db.prepare("SELECT value FROM kv WHERE key = 'created_at'").get() as { value: string } | undefined;
  return r?.value || new Date().toISOString();
}

const now = () => new Date().toISOString();

/* ---------------------------------------------------------------- settings */

export const DEFAULT_SETTINGS: Settings = {
  offerOnSale: '{discount}% OFF',
  offerDefault: '',
  minDiscount: 5,
  syncHours: 6,
  autoAi: false,
  autoPushMeta: false,
  autoPushGoogle: false,
  googleImage: 'original',
  feedLabel: 'IN',
  contentLanguage: 'en',
};

export function getSettings(): Settings {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('settings') as { value: string } | undefined;
  return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.value) : {}) };
}
export function saveSettings(patch: Partial<Settings>): Settings {
  const next = { ...getSettings(), ...patch };
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run('settings', JSON.stringify(next));
  return next;
}

/** Secret part of the public feed URLs. Set FEED_TOKEN to fix it, otherwise one is generated once. */
export function feedToken(): string {
  if (env('FEED_TOKEN')) return env('FEED_TOKEN');
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get('feed_token') as { value: string } | undefined;
  if (row) return row.value;
  const t = crypto.randomBytes(12).toString('hex');
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?)').run('feed_token', t);
  return t;
}

export function publicUrl(): string {
  return (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

/* ---------------------------------------------------------------- products */

export const hashOf = (v: unknown) => crypto.createHash('sha1').update(JSON.stringify(v)).digest('hex');

function rowToProduct(r: Record<string, unknown>): ProductRow {
  return { ...(r as unknown as ProductRow), data: JSON.parse(r.data as string), overrides: JSON.parse(r.overrides as string) };
}

export function listProducts(includeRemoved = false): ProductRow[] {
  const rows = db.prepare(`SELECT * FROM products ${includeRemoved ? '' : 'WHERE removed = 0'} ORDER BY first_seen, id`).all() as Record<string, unknown>[];
  return rows.map(rowToProduct);
}

export function getProduct(id: string): ProductRow | undefined {
  const r = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? rowToProduct(r) : undefined;
}

/** Upsert a full sync. Products missing from the sync are marked removed. Returns counts. */
export function syncProducts(sourceId: string, products: Product[]) {
  const t = now();
  const seen = new Set<string>();
  let added = 0, changed = 0;
  const get = db.prepare('SELECT hash FROM products WHERE id = ?');
  const ins = db.prepare('INSERT INTO products (id, source_id, data, hash, first_seen, updated_at, removed) VALUES (?, ?, ?, ?, ?, ?, 0)');
  const upd = db.prepare('UPDATE products SET data = ?, hash = ?, updated_at = ?, removed = 0, source_id = ? WHERE id = ?');
  const tx = db.transaction(() => {
    for (const p of products) {
      if (!p.id || seen.has(p.id)) continue;
      seen.add(p.id);
      const h = hashOf(p);
      const prev = get.get(p.id) as { hash: string } | undefined;
      if (!prev) { ins.run(p.id, sourceId, JSON.stringify(p), h, t, t); added++; }
      else if (prev.hash !== h) { upd.run(JSON.stringify(p), h, t, sourceId, p.id); changed++; }
      else db.prepare('UPDATE products SET removed = 0 WHERE id = ?').run(p.id);
    }
    const all = db.prepare('SELECT id FROM products WHERE removed = 0').all() as { id: string }[];
    let removed = 0;
    for (const { id } of all) if (!seen.has(id)) { db.prepare('UPDATE products SET removed = 1, updated_at = ? WHERE id = ?').run(t, id); removed++; }
    return removed;
  });
  const removed = tx();
  return { total: seen.size, added, changed, removed };
}

export function setOverrides(id: string, patch: Overrides) {
  const p = getProduct(id);
  if (!p) return;
  const next = { ...p.overrides, ...patch };
  for (const k of Object.keys(next) as (keyof Overrides)[]) if (next[k] === '' || next[k] === undefined) delete next[k];
  db.prepare('UPDATE products SET overrides = ?, updated_at = ? WHERE id = ?').run(JSON.stringify(next), now(), id);
}

export function setAiDone(id: string, h: string) {
  db.prepare('UPDATE products SET ai_hash = ? WHERE id = ?').run(h, id);
}
export function aiHash(id: string): string | null {
  return (db.prepare('SELECT ai_hash FROM products WHERE id = ?').get(id) as { ai_hash: string | null } | undefined)?.ai_hash ?? null;
}

/* ---------------------------------------------------------------- templates */

export const DEFAULT_TEMPLATE_OPTIONS: TemplateOptions = { fit: 'contain', blendWhite: true, primary: false, valign: 'center' };

export function listTemplates(): TemplateRow[] {
  return (db.prepare('SELECT * FROM templates ORDER BY created_at').all() as Record<string, unknown>[]).map((r) => ({
    ...(r as unknown as TemplateRow), spec: JSON.parse(r.spec as string), options: { ...DEFAULT_TEMPLATE_OPTIONS, ...JSON.parse(r.options as string) },
  }));
}
export function getTemplate(id: string) { return listTemplates().find((t) => t.id === id); }
export function insertTemplate(id: string, name: string, spec: TemplateSpec) {
  const first = listTemplates().length === 0;
  db.prepare('INSERT INTO templates (id, name, width, height, spec, options, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, name, spec.width, spec.height, JSON.stringify(spec), JSON.stringify({ ...DEFAULT_TEMPLATE_OPTIONS, primary: first }), now());
}
export function updateTemplateOptions(id: string, patch: Partial<TemplateOptions>) {
  const t = getTemplate(id);
  if (!t) return;
  if (patch.primary) db.prepare('SELECT id, options FROM templates').all().forEach((r) => {
    const row = r as { id: string; options: string };
    const o = JSON.parse(row.options); o.primary = false;
    db.prepare('UPDATE templates SET options = ? WHERE id = ?').run(JSON.stringify(o), row.id);
  });
  db.prepare('UPDATE templates SET options = ? WHERE id = ?').run(JSON.stringify({ ...t.options, ...patch }), id);
}
export function deleteTemplate(id: string) {
  db.prepare('DELETE FROM templates WHERE id = ?').run(id);
  db.prepare('DELETE FROM renders WHERE template_id = ?').run(id);
  fs.rmSync(path.join(dirs.templates, id), { recursive: true, force: true });
  fs.rmSync(path.join(dirs.renders, id), { recursive: true, force: true });
}

/* ---------------------------------------------------------------- renders */

export type RenderRow = { product_id: string; template_id: string; file: string; input_hash: string; created_at: string };
export function listRenders(templateId?: string): RenderRow[] {
  return (templateId
    ? db.prepare('SELECT * FROM renders WHERE template_id = ?').all(templateId)
    : db.prepare('SELECT * FROM renders').all()) as RenderRow[];
}
export function getRender(productId: string, templateId: string): RenderRow | undefined {
  return db.prepare('SELECT * FROM renders WHERE product_id = ? AND template_id = ?').get(productId, templateId) as RenderRow | undefined;
}
export function saveRender(r: Omit<RenderRow, 'created_at'>) {
  db.prepare(`INSERT INTO renders (product_id, template_id, file, input_hash, created_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(product_id, template_id) DO UPDATE SET file = excluded.file, input_hash = excluded.input_hash, created_at = excluded.created_at`)
    .run(r.product_id, r.template_id, r.file, r.input_hash, now());
}

/* ---------------------------------------------------------------- fonts */

export function listFonts(): { name: string; file: string }[] {
  return db.prepare('SELECT * FROM fonts ORDER BY name').all() as { name: string; file: string }[];
}
export function saveFont(name: string, file: string) {
  db.prepare('INSERT INTO fonts (name, file) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET file = excluded.file').run(name, file);
}

/* ---------------------------------------------------------------- jobs */

export function startJob(kind: string, total = 0): number {
  const r = db.prepare('INSERT INTO jobs (kind, status, total, started_at) VALUES (?, ?, ?, ?)').run(kind, 'running', total, now());
  return Number(r.lastInsertRowid);
}
export function updateJob(id: number, patch: Partial<Pick<Job, 'progress' | 'total' | 'message' | 'status'>>) {
  const fields = Object.keys(patch);
  if (!fields.length) return;
  const done = patch.status && patch.status !== 'running';
  db.prepare(`UPDATE jobs SET ${fields.map((f) => `${f} = @${f}`).join(', ')}${done ? ', finished_at = @finished_at' : ''} WHERE id = @id`)
    .run({ ...patch, id, finished_at: now() });
}
export function recentJobs(limit = 15): Job[] {
  return db.prepare('SELECT * FROM jobs ORDER BY id DESC LIMIT ?').all(limit) as Job[];
}
export function runningJob(): Job | undefined {
  return db.prepare("SELECT * FROM jobs WHERE status = 'running' ORDER BY id DESC LIMIT 1").get() as Job | undefined;
}
