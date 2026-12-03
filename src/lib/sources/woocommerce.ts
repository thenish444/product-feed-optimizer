import type { Product } from '../types';
import { getText, priceAndSale, stripHtml } from './common';

type WProduct = {
  id: number; name: string; permalink: string; sku?: string; short_description?: string; description?: string;
  prices: { price: string; regular_price: string; sale_price: string; currency_code: string; currency_minor_unit: number };
  images?: { src: string }[]; is_in_stock?: boolean; is_purchasable?: boolean;
  categories?: { name: string }[]; attributes?: { name: string; terms?: { name: string }[] }[]; brands?: { name: string }[];
};

export async function isWoo(base: string): Promise<boolean> {
  const r = await getText(`${base}/wp-json/wc/store/v1/products?per_page=1`, 'application/json');
  if (!r.ok) return false;
  try { return Array.isArray(JSON.parse(r.text)); } catch { return false; }
}

export function mapWoo(items: WProduct[]): Product[] {
  return items.map((p) => {
    const unit = 10 ** (p.prices?.currency_minor_unit ?? 2);
    const regular = Number(p.prices?.regular_price) / unit || undefined;
    const current = Number(p.prices?.price) / unit || undefined;
    const attr = (n: RegExp) => p.attributes?.find((a) => n.test(a.name))?.terms?.map((t) => t.name).join('/');
    const images = (p.images || []).map((i) => i.src);
    return {
      id: String(p.sku || p.id),
      title: stripHtml(p.name),
      description: stripHtml(p.description || p.short_description),
      link: p.permalink,
      image_link: images[0],
      additional_image_links: images.slice(1, 11),
      ...priceAndSale(regular, current),
      currency: p.prices?.currency_code,
      availability: p.is_in_stock === false ? 'out of stock' : 'in stock',
      condition: 'new',
      brand: p.brands?.[0]?.name || attr(/brand/i),
      mpn: p.sku || undefined,
      product_type: p.categories?.map((c) => stripHtml(c.name)).join(' > ') || undefined,
      color: attr(/colou?r/i),
      size: attr(/size/i),
    } as Product;
  });
}

export async function fetchWoo(base: string, onPage?: (n: number) => void): Promise<Product[]> {
  const all: WProduct[] = [];
  for (let page = 1; page <= 500; page++) {
    const r = await getText(`${base}/wp-json/wc/store/v1/products?per_page=100&page=${page}`, 'application/json');
    if (!r.ok) { if (page > 1 && r.status === 400) break; throw new Error(`WooCommerce Store API returned HTTP ${r.status}`); }
    const batch = JSON.parse(r.text) as WProduct[];
    all.push(...batch);
    onPage?.(all.length);
    if (batch.length < 100) break;
  }
  return mapWoo(all);
}
