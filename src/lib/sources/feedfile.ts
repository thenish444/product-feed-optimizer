import { XMLParser } from 'fast-xml-parser';
import type { Product } from '../types';
import { parseCsv } from '../util';
import { availabilityFrom, currencyFrom, getText, parsePrice, stripHtml } from './common';

type Rec = Record<string, unknown>;

/** Normalise keys: "g:image_link" / "Image Link" / "image-link" → "image_link". */
const nk = (k: string) => k.replace(/^[a-z]+:/i, '').trim().toLowerCase().replace(/[\s-]+/g, '_');

function flat(o: Rec): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    const key = nk(k);
    const val = Array.isArray(v) ? v : v && typeof v === 'object' && '#text' in (v as Rec) ? (v as Rec)['#text'] : v;
    if (out[key] === undefined) out[key] = val;
    else out[key] = ([] as unknown[]).concat(out[key], val);
  }
  return out;
}

const first = (v: unknown): string | undefined => {
  const x = Array.isArray(v) ? v[0] : v;
  if (x === undefined || x === null) return undefined;
  if (typeof x === 'object') { const t = (x as Rec)['#text'] ?? (x as Rec)['@_href']; return t === undefined ? undefined : String(t).trim(); }
  const s = String(x).trim();
  return s || undefined;
};
const many = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined ? [] : [v]).flatMap((x) => String(typeof x === 'object' ? (x as Rec)['#text'] ?? '' : x).split(/[,|]\s*(?=https?:)/)).map((s) => s.trim()).filter(Boolean);

/** Map a record with Google (or Meta / generic) column names to a product. */
export function recordToProduct(raw: Rec, fallbackCurrency?: string): Product | null {
  const r = flat(raw);
  const pick = (...keys: string[]) => { for (const k of keys) { const v = first(r[k]); if (v) return v; } return undefined; };
  const id = pick('id', 'item_id', 'sku', 'retailer_id', 'offer_id');
  const title = pick('title', 'name', 'product_name');
  if (!id || !title) return null;
  const priceRaw = pick('price', 'regular_price');
  const saleRaw = pick('sale_price', 'special_price');
  const price = parsePrice(priceRaw);
  const sale = parsePrice(saleRaw);
  const img = pick('image_link', 'image_url', 'image', 'imageurl');
  return {
    id, title: stripHtml(title),
    item_group_id: pick('item_group_id', 'group_id', 'parent_id'),
    description: stripHtml(pick('description', 'short_description')),
    link: pick('link', 'url', 'product_url', 'website_link') || '',
    image_link: img,
    additional_image_links: many(r.additional_image_link ?? r.additional_image_links ?? r.additional_image_url).slice(0, 10),
    price, sale_price: sale && price && sale < price ? sale : undefined,
    currency: currencyFrom(priceRaw) || currencyFrom(saleRaw) || pick('currency') || fallbackCurrency,
    availability: availabilityFrom(pick('availability', 'stock_status', 'in_stock')),
    condition: (pick('condition') as Product['condition']) || 'new',
    brand: pick('brand', 'manufacturer', 'vendor'),
    gtin: pick('gtin', 'ean', 'upc', 'barcode', 'isbn'),
    mpn: pick('mpn'),
    google_product_category: pick('google_product_category'),
    product_type: pick('product_type', 'category'),
    color: pick('color', 'colour'),
    size: pick('size'),
    gender: pick('gender'),
    age_group: pick('age_group'),
    material: pick('material'),
  };
}

export function parseFeed(text: string, contentType = '', fallbackCurrency?: string): Product[] {
  const t = text.replace(/^﻿/, '').trim();
  let records: Rec[] = [];
  if (t.startsWith('<')) {
    const x = new XMLParser({ ignoreAttributes: false, removeNSPrefix: false, parseTagValue: false, trimValues: true, isArray: (n) => /(^|:)(item|entry|product|additional_image_link)$/i.test(n) });
    const doc = x.parse(t) as Rec;
    const find = (o: unknown): Rec[] => {
      if (!o || typeof o !== 'object') return [];
      for (const [k, v] of Object.entries(o as Rec)) {
        if (/(^|:)(item|entry|product)$/i.test(k) && Array.isArray(v) && v.length && typeof v[0] === 'object') return v as Rec[];
        const deeper = find(v);
        if (deeper.length) return deeper;
      }
      return [];
    };
    records = find(doc);
  } else if (t.startsWith('[') || t.startsWith('{')) {
    const j = JSON.parse(t);
    records = Array.isArray(j) ? j : j.products || j.items || j.data || [];
  } else {
    const delim = /\t/.test(t.split('\n')[0]) || /tab-separated/.test(contentType) ? '\t' : ',';
    records = delim === '\t'
      ? (() => { const lines = t.split(/\r?\n/).filter(Boolean); const head = lines[0].split('\t'); return lines.slice(1).map((l) => { const c = l.split('\t'); return Object.fromEntries(head.map((h, i) => [h, c[i] ?? ''])); }); })()
      : parseCsv(t);
  }
  return records.map((r) => recordToProduct(r, fallbackCurrency)).filter((p): p is Product => Boolean(p));
}

export async function fetchFeed(url: string, currency?: string): Promise<Product[]> {
  const r = await getText(url, 'application/xml,text/csv,application/json,*/*');
  if (!r.ok) throw new Error(`Feed returned HTTP ${r.status}`);
  const products = parseFeed(r.text, r.type, currency);
  if (!products.length) throw new Error('No products found in the feed. Check it has id, title and link columns or tags.');
  return products;
}

/** Does this URL look like a product feed? */
export async function isFeed(url: string): Promise<boolean> {
  if (/\.(xml|csv|tsv|txt|json)(\?|$)/i.test(url) && !/sitemap/i.test(url)) return true;
  const r = await getText(url);
  if (!r.ok) return false;
  if (/xml/.test(r.type) && /<(item|entry)[\s>]/.test(r.text) && /(g:id|<id>|g:price)/.test(r.text)) return true;
  if (/csv|tab-separated/.test(r.type)) return true;
  return false;
}
