import type { Product, SourceConfig, SourceType } from '../types';
import { origin } from './common';
import { fetchShopify, isShopify } from './shopify';
import { fetchWoo, isWoo } from './woocommerce';
import { fetchFeed, isFeed } from './feedfile';
import { productUrls, scrapeSite } from './scrape';

export type Detection = { type: SourceType; url: string; label: string; note: string; alternatives: SourceType[] };

/** Work out the best way to read a store from a URL the user pasted. */
export async function detect(input: string): Promise<Detection> {
  const raw = input.trim();
  const url = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
  if (await isFeed(url)) return { type: 'feed', url, label: 'Product feed', note: 'Reading the feed file directly.', alternatives: ['scrape'] };
  const base = origin(url);
  if (await isShopify(base)) return { type: 'shopify', url: base, label: 'Shopify store', note: 'Standard Shopify connection: every product and variant from the public catalogue.', alternatives: ['feed', 'scrape'] };
  if (await isWoo(base)) return { type: 'woocommerce', url: base, label: 'WooCommerce store', note: 'Reading products from the WooCommerce Store API.', alternatives: ['feed', 'scrape'] };
  const sample = await productUrls(base, undefined, 5).catch(() => []);
  return {
    type: 'scrape', url: base, label: 'Custom website',
    note: sample.length ? `Found product pages in the sitemap (e.g. ${new URL(sample[0]).pathname}). Product data is read from each page.` : 'No product pages found in the sitemap yet. Add a feed link or a URL pattern.',
    alternatives: ['feed'],
  };
}

export async function fetchSource(cfg: SourceConfig, progress?: (msg: string) => void): Promise<Product[]> {
  const cur = cfg.currency;
  switch (cfg.type) {
    case 'shopify': return fetchShopify(origin(cfg.url), cur, (n) => progress?.(`Read ${n} Shopify products`));
    case 'woocommerce': return fetchWoo(origin(cfg.url), (n) => progress?.(`Read ${n} WooCommerce products`));
    case 'feed': return fetchFeed(cfg.url, cur);
    case 'scrape': return scrapeSite(origin(cfg.url), { pattern: cfg.urlPattern, max: cfg.maxPages, currency: cur }, (d, t) => progress?.(`Read ${d} of ${t} product pages`));
  }
}
