import crypto from 'crypto';
import fs from 'fs';
import type { ProductRow, Settings } from '../types';
import { effective } from '../product';
import type { ImageMap } from '../feeds';
import { pool } from '../sources/common';
import { env, HOSTED } from '../hosted';

/**
 * Push to Google Merchant Center with Merchant API v1 (productInputs.insert into an API data source).
 * Env: GOOGLE_MERCHANT_ID, GOOGLE_MERCHANT_DATA_SOURCE_ID, GOOGLE_SERVICE_ACCOUNT_JSON (file path or the JSON itself).
 */
export const googlePushConfigured = () => !HOSTED && Boolean(env('GOOGLE_MERCHANT_ID') && env('GOOGLE_MERCHANT_DATA_SOURCE_ID') && env('GOOGLE_SERVICE_ACCOUNT_JSON'));

function serviceAccount(): { client_email: string; private_key: string } {
  const raw = env('GOOGLE_SERVICE_ACCOUNT_JSON').trim();
  return JSON.parse(raw.startsWith('{') ? raw : fs.readFileSync(raw, 'utf8'));
}

let cached: { token: string; exp: number } | null = null;
async function token(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/content', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Google sign-in: ${j.error_description || j.error || res.status}`);
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

const AVAIL: Record<string, string> = { 'in stock': 'IN_STOCK', 'out of stock': 'OUT_OF_STOCK', preorder: 'PREORDER', backorder: 'BACKORDER' };
const COND: Record<string, string> = { new: 'NEW', used: 'USED', refurbished: 'REFURBISHED' };
const GENDER: Record<string, string> = { male: 'MALE', female: 'FEMALE', unisex: 'UNISEX' };
const AGE: Record<string, string> = { newborn: 'NEWBORN', infant: 'INFANT', toddler: 'TODDLER', kids: 'KIDS', adult: 'ADULT' };
const micros = (v: number, cur: string) => ({ amountMicros: String(Math.round(v * 1e6)), currencyCode: cur });

export function googleInput(r: ProductRow, s: Settings, images: ImageMap) {
  const p = effective(r);
  const cur = s.currencyOverride || p.currency || 'USD';
  const tplImage = s.googleImage !== 'original' ? images.get(r.id)?.get(s.googleImage) : undefined;
  const attrs: Record<string, unknown> = {
    title: p.seo_title.slice(0, 150), description: (p.description || p.title).slice(0, 5000), link: p.link,
    imageLink: tplImage || p.image_link, additionalImageLinks: (p.additional_image_links || []).slice(0, 10),
    availability: AVAIL[p.availability] || 'IN_STOCK', condition: COND[p.condition || 'new'] || 'NEW',
    price: micros(p.price || 0, cur), brand: p.brand, itemGroupId: p.item_group_id,
    googleProductCategory: p.google_product_category, productTypes: p.product_type ? [p.product_type] : undefined,
    color: p.color, sizes: p.size ? [p.size] : undefined, material: p.material, mpn: p.mpn,
    gtins: p.gtin ? [p.gtin] : undefined, identifierExists: p.gtin || p.mpn ? undefined : false,
    gender: p.gender ? GENDER[p.gender.toLowerCase()] : undefined, ageGroup: p.age_group ? AGE[p.age_group.toLowerCase()] : undefined,
  };
  if (p.sale_price) attrs.salePrice = micros(p.sale_price, cur);
  for (const k of Object.keys(attrs)) if (attrs[k] === undefined || attrs[k] === '') delete attrs[k];
  return { offerId: p.id, contentLanguage: s.contentLanguage, feedLabel: s.feedLabel, productAttributes: attrs };
}

export async function pushGoogle(rows: ProductRow[], removedIds: string[], s: Settings, images: ImageMap, onProgress?: (done: number, total: number) => void) {
  const acct = env('GOOGLE_MERCHANT_ID');
  const ds = `accounts/${acct}/dataSources/${env('GOOGLE_MERCHANT_DATA_SOURCE_ID')}`;
  const errors: string[] = [];
  let done = 0, ok = 0;
  const live = rows.filter((r) => !r.overrides.exclude);
  const del = [...removedIds, ...rows.filter((r) => r.overrides.exclude).map((r) => r.id)];
  const total = live.length + del.length;
  await pool(live, 6, async (r) => {
    const res = await fetch(`https://merchantapi.googleapis.com/products/v1/accounts/${acct}/productInputs:insert?dataSource=${encodeURIComponent(ds)}`, {
      method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(googleInput(r, s, images)),
    });
    if (res.ok) ok++;
    else { const j = await res.json().catch(() => ({})); errors.push(`${r.id}: ${j.error?.message || res.status}`); }
    onProgress?.(++done, total);
  });
  await pool(del, 6, async (id) => {
    const name = Buffer.from(`${s.contentLanguage}~${s.feedLabel}~${id}`).toString('base64url');
    const res = await fetch(`https://merchantapi.googleapis.com/products/v1/accounts/${acct}/productInputs/${name}?dataSource=${encodeURIComponent(ds)}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${await token()}` },
    });
    if (!res.ok && res.status !== 404) errors.push(`delete ${id}: HTTP ${res.status}`);
    onProgress?.(++done, total);
  });
  if (errors.length === live.length && live.length) throw new Error(`Google rejected every product. First error: ${errors[0]}`);
  return { sent: ok, errors: errors.slice(0, 50) };
}
