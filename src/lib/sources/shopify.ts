import type { Product } from '../types';
import { absolutize, getText, priceAndSale, stripHtml } from './common';

type SVariant = {
  id: number; title: string; sku?: string; available?: boolean; price: string; compare_at_price?: string | null;
  option1?: string | null; option2?: string | null; option3?: string | null; featured_image?: { src: string } | null; barcode?: string | null;
};
type SProduct = {
  id: number; title: string; handle: string; body_html?: string; vendor?: string; product_type?: string; tags?: string[] | string;
  variants: SVariant[]; images?: { src: string; variant_ids?: number[] }[]; options?: { name: string; position: number }[];
};

/** Is this a Shopify store? Checks the public products endpoint. */
export async function isShopify(base: string): Promise<boolean> {
  const r = await getText(`${base}/products.json?limit=1`, 'application/json');
  if (!r.ok) return false;
  try { return Array.isArray(JSON.parse(r.text).products); } catch { return false; }
}

async function storeCurrency(base: string): Promise<string | undefined> {
  const meta = await getText(`${base}/meta.json`, 'application/json');
  if (meta.ok) { try { const c = JSON.parse(meta.text).currency; if (c) return c; } catch { /* ignore */ } }
  const home = await getText(base, 'text/html');
  return home.text.match(/Shopify\.currency\s*=\s*\{[^}]*"active"\s*:\s*"([A-Z]{3})"/)?.[1]
    || home.text.match(/"currencyCode"\s*:\s*"([A-Z]{3})"/)?.[1];
}

export function mapShopify(products: SProduct[], base: string, currency?: string): Product[] {
  const out: Product[] = [];
  for (const p of products) {
    const optionName = (i: number) => (p.options?.find((o) => o.position === i)?.name || '').toLowerCase();
    const description = stripHtml(p.body_html);
    const images = (p.images || []).map((i) => absolutize(i.src, base)!).filter(Boolean);
    const many = p.variants.length > 1;
    for (const v of p.variants) {
      const opts: Record<string, string> = {};
      [v.option1, v.option2, v.option3].forEach((val, idx) => { if (val && val !== 'Default Title') opts[optionName(idx + 1)] = val; });
      const color = opts.color || opts.colour;
      const size = opts.size;
      const variantImage = v.featured_image?.src || p.images?.find((i) => i.variant_ids?.includes(v.id))?.src;
      const image = absolutize(variantImage, base) || images[0];
      const { price, sale_price } = priceAndSale(Number(v.compare_at_price) || undefined, Number(v.price));
      out.push({
        id: String(v.id),
        item_group_id: many ? String(p.id) : undefined,
        title: many && v.title !== 'Default Title' ? `${p.title} - ${v.title}` : p.title,
        description,
        link: `${base}/products/${p.handle}${many ? `?variant=${v.id}` : ''}`,
        image_link: image,
        additional_image_links: images.filter((i) => i !== image).slice(0, 10),
        price, sale_price, currency,
        availability: v.available === false ? 'out of stock' : 'in stock',
        condition: 'new',
        brand: p.vendor || undefined,
        gtin: v.barcode || undefined,
        mpn: v.sku || undefined,
        product_type: p.product_type || undefined,
        color, size,
      });
    }
  }
  return out;
}

export async function fetchShopify(base: string, currencyOverride?: string, onPage?: (n: number) => void): Promise<Product[]> {
  const all: SProduct[] = [];
  for (let page = 1; page <= 200; page++) {
    const r = await getText(`${base}/products.json?limit=250&page=${page}`, 'application/json');
    if (!r.ok) throw new Error(`Shopify products.json returned HTTP ${r.status}`);
    const batch = (JSON.parse(r.text).products || []) as SProduct[];
    all.push(...batch);
    onPage?.(all.length);
    if (batch.length < 250) break;
  }
  const currency = currencyOverride || (await storeCurrency(base));
  return mapShopify(all, base, currency);
}
