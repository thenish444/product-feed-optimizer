import type { Overrides, Product, ProductRow, Settings } from './types';

/** Source data with AI/manual overrides applied. */
export function effective(p: ProductRow): Product & { seo_title: string } {
  const o: Overrides = p.overrides || {};
  return {
    ...p.data,
    color: o.color || p.data.color,
    gender: o.gender || p.data.gender,
    material: o.material || p.data.material,
    google_product_category: o.google_product_category || p.data.google_product_category,
    seo_title: o.seo_title || p.data.title,
  };
}

export function money(v: number | undefined, currency: string | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '';
  const cur = currency || 'USD';
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  try {
    return new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency: cur, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(v);
  } catch {
    return `${cur} ${v.toFixed(whole ? 0 : 2)}`;
  }
}

export function discountPct(p: Product): number {
  if (!p.price || !p.sale_price || p.sale_price >= p.price) return 0;
  return Math.round((1 - p.sale_price / p.price) * 100);
}

/** The offer line for a product: manual override → sale rule → default text. */
export function offerFor(p: ProductRow, s: Settings): string {
  if (p.overrides.offer !== undefined) return p.overrides.offer === '-' ? '' : p.overrides.offer;
  const d = discountPct(p.data);
  if (d >= s.minDiscount && s.offerOnSale) return s.offerOnSale.replace(/\{discount\}/g, String(d));
  return s.offerDefault || '';
}

export function shortTitle(p: ProductRow): string {
  return p.overrides.short_title || p.data.title;
}

export function shortDescription(p: ProductRow): string {
  if (p.overrides.short_description) return p.overrides.short_description;
  const d = (p.data.description || '').replace(/\s+/g, ' ').trim();
  const first = d.match(/^.{20,160}?[.!?](\s|$)/)?.[0]?.trim();
  return first || (d.length > 140 ? d.slice(0, 137).replace(/\s+\S*$/, '') + '…' : d);
}

/** Text values for template fields. On sale: sale_price is the price to pay and price is crossed out. */
export function templateValues(p: ProductRow, s: Settings, hasSaleLayer: boolean) {
  const cur = s.currencyOverride || p.data.currency;
  const onSale = discountPct(p.data) > 0;
  const current = onSale ? p.data.sale_price : p.data.price;
  return {
    title: shortTitle(p),
    description: shortDescription(p),
    sale_price: hasSaleLayer ? money(current, cur) : '',
    price: hasSaleLayer ? (onSale ? money(p.data.price, cur) : '') : money(current, cur),
    strikePrice: hasSaleLayer && onSale,
    offer: offerFor(p, s),
  };
}
