import type { ProductRow } from './types';
import { effective } from './product';

export type Issue = { code: string; level: 'error' | 'warning' | 'tip'; message: string };

/** Feed checks based on Google Merchant Center and Meta catalogue requirements. */
export function checkProduct(row: ProductRow): Issue[] {
  const p = effective(row);
  const out: Issue[] = [];
  const add = (code: string, level: Issue['level'], message: string) => out.push({ code, level, message });
  if (!p.title) add('title_missing', 'error', 'Missing title');
  else {
    if (p.seo_title.length > 150) add('title_long', 'error', 'Title over 150 characters (Google cuts it)');
    if (p.seo_title.length < 25) add('title_short', 'warning', 'Title under 25 characters: add brand, type and key attributes');
    if (p.brand && !p.seo_title.toLowerCase().includes(p.brand.toLowerCase())) add('title_brand', 'tip', 'Title doesn’t include the brand');
    if (/[A-Z]{6,}/.test(p.seo_title) && p.seo_title === p.seo_title.toUpperCase()) add('title_caps', 'warning', 'Title is in all caps');
    if (/free shipping|% off|sale|best price|buy now/i.test(p.seo_title)) add('title_promo', 'error', 'Promotional text in the title is not allowed by Google');
  }
  if (!p.description || p.description.length < 50) add('desc_short', 'warning', 'Description missing or under 50 characters');
  if (!p.link) add('link_missing', 'error', 'Missing product link');
  if (!p.image_link) add('image_missing', 'error', 'Missing image');
  if (!p.price || p.price <= 0) add('price_missing', 'error', 'Missing or zero price');
  if (!p.currency) add('currency_missing', 'error', 'Currency unknown (set it in Store settings)');
  if (!p.brand) add('brand_missing', 'warning', 'Missing brand');
  if (!p.gtin && !p.mpn) add('id_missing', 'warning', 'No GTIN or MPN: Google may limit reach for branded products');
  if (p.gtin && !/^\d{8}$|^\d{12,14}$/.test(p.gtin)) add('gtin_invalid', 'error', 'GTIN should be 8, 12, 13 or 14 digits');
  if (!p.google_product_category) add('category_missing', 'tip', 'No Google product category (AI can suggest one)');
  if (p.item_group_id && !p.color && !p.size) add('variant_attr', 'warning', 'Variant without colour or size');
  if (!p.additional_image_links?.length) add('one_image', 'tip', 'Only one image: add more angles');
  return out;
}

export function healthSummary(rows: ProductRow[]) {
  const counts: Record<string, { level: Issue['level']; message: string; count: number }> = {};
  let errorProducts = 0, warningProducts = 0;
  for (const r of rows) {
    const issues = checkProduct(r);
    if (issues.some((i) => i.level === 'error')) errorProducts++;
    else if (issues.some((i) => i.level === 'warning')) warningProducts++;
    for (const i of issues) {
      counts[i.code] ||= { level: i.level, message: i.message, count: 0 };
      counts[i.code].count++;
    }
  }
  const total = rows.length || 1;
  const score = Math.round(100 * (1 - (errorProducts + warningProducts * 0.4) / total));
  return {
    score: rows.length ? Math.max(0, score) : 0,
    errorProducts, warningProducts, total: rows.length,
    issues: Object.entries(counts).map(([code, v]) => ({ code, ...v })).sort((a, b) => ['error', 'warning', 'tip'].indexOf(a.level) - ['error', 'warning', 'tip'].indexOf(b.level) || b.count - a.count),
  };
}
