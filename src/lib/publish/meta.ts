import type { ProductRow, Settings, TemplateRow } from '../types';
import { effective } from '../product';
import type { ImageMap } from '../feeds';
import { env, HOSTED } from '../hosted';

/**
 * Push to a Meta catalogue with the Catalog Batch API (/items_batch).
 * Env: META_ACCESS_TOKEN (system user, catalog_management), META_CATALOG_ID, optional META_API_VERSION.
 */
export const metaPushConfigured = () => !HOSTED && Boolean(env('META_ACCESS_TOKEN') && env('META_CATALOG_ID'));

export function metaItem(r: ProductRow, s: Settings, templates: TemplateRow[], images: ImageMap): Record<string, unknown> {
  const p = effective(r);
  const cur = s.currencyOverride || p.currency || 'USD';
  const primary = templates.find((t) => t.options.primary) || templates[0];
  const imgs = images.get(r.id);
  const main = (primary && imgs?.get(primary.id)) || p.image_link;
  const extra = [...templates.filter((t) => t.id !== primary?.id).map((t) => imgs?.get(t.id)), p.image_link, ...(p.additional_image_links || [])]
    .filter((u): u is string => Boolean(u) && u !== main).slice(0, 10);
  const data: Record<string, unknown> = {
    id: p.id, title: p.seo_title.slice(0, 200), description: (p.description || p.title).slice(0, 9999),
    availability: p.availability, condition: p.condition || 'new',
    price: `${(p.price || 0).toFixed(2)} ${cur}`, link: p.link, image_link: main, brand: p.brand || undefined,
  };
  if (p.sale_price) data.sale_price = `${p.sale_price.toFixed(2)} ${cur}`;
  if (extra.length) data.additional_image_link = extra.join(',');
  for (const k of ['item_group_id', 'gtin', 'mpn', 'google_product_category', 'product_type', 'color', 'size', 'gender', 'age_group', 'material'] as const) {
    if (p[k]) data[k] = p[k];
  }
  return data;
}

export async function pushMeta(rows: ProductRow[], removedIds: string[], s: Settings, templates: TemplateRow[], images: ImageMap, onProgress?: (done: number, total: number) => void) {
  const v = env('META_API_VERSION') || 'v26.0';
  const url = `https://graph.facebook.com/${v}/${env('META_CATALOG_ID')}/items_batch`;
  const requests = [
    ...rows.filter((r) => !r.overrides.exclude).map((r) => ({ method: 'UPDATE', data: metaItem(r, s, templates, images) })),
    ...removedIds.map((id) => ({ method: 'DELETE', data: { id } })),
    ...rows.filter((r) => r.overrides.exclude).map((r) => ({ method: 'DELETE', data: { id: r.id } })),
  ];
  const handles: string[] = [];
  const errors: string[] = [];
  for (let i = 0; i < requests.length; i += 1000) {
    const body = new URLSearchParams({
      access_token: env('META_ACCESS_TOKEN'), item_type: 'PRODUCT_ITEM', allow_upsert: 'true',
      requests: JSON.stringify(requests.slice(i, i + 1000)),
    });
    const res = await fetch(url, { method: 'POST', body });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Meta: ${j.error?.message || `HTTP ${res.status}`}`);
    handles.push(...(j.handles || []));
    for (const e of j.validation_status || []) for (const er of e.errors || []) errors.push(`${e.retailer_id}: ${er.message}`);
    onProgress?.(Math.min(i + 1000, requests.length), requests.length);
  }
  return { sent: requests.length, handles, errors: errors.slice(0, 50) };
}
