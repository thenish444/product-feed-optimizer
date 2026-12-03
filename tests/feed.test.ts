import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFeed } from '../src/lib/sources/feedfile';
import { productsFromHtml } from '../src/lib/sources/scrape';
import { mapShopify } from '../src/lib/sources/shopify';
import { mapWoo } from '../src/lib/sources/woocommerce';
import { parsePrice, stripHtml } from '../src/lib/sources/common';
import { templateValues, money, offerFor } from '../src/lib/product';
import { checkProduct } from '../src/lib/health';
import { metaFeed, googleFeed } from '../src/lib/feeds';
import type { ProductRow, Settings } from '../src/lib/types';

const S: Settings = { offerOnSale: '{discount}% OFF', offerDefault: '', minDiscount: 5, syncHours: 6, autoAi: false, autoPushMeta: false, autoPushGoogle: false, googleImage: 'original', feedLabel: 'IN', contentLanguage: 'en' };
const row = (data: Partial<ProductRow['data']>, overrides = {}): ProductRow => ({ id: data.id || '1', source_id: 'x', data: { id: '1', title: 'T', link: 'https://x', availability: 'in stock', ...data } as ProductRow['data'], overrides, hash: 'h', first_seen: '', updated_at: '', removed: 0 });

test('google xml feed', () => {
  const xml = `<?xml version="1.0"?><rss xmlns:g="http://base.google.com/ns/1.0"><channel><item><g:id>A1</g:id><g:title>Runner &amp; Co</g:title><g:link>https://s/a</g:link><g:price>1,999.00 INR</g:price><g:sale_price>1499 INR</g:sale_price><g:image_link>https://s/a.jpg</g:image_link><g:additional_image_link>https://s/b.jpg</g:additional_image_link><g:additional_image_link>https://s/c.jpg</g:additional_image_link><g:availability>out_of_stock</g:availability></item></channel></rss>`;
  const [p] = parseFeed(xml);
  assert.equal(p.id, 'A1'); assert.equal(p.title, 'Runner & Co'); assert.equal(p.price, 1999); assert.equal(p.sale_price, 1499);
  assert.equal(p.currency, 'INR'); assert.equal(p.availability, 'out of stock'); assert.deepEqual(p.additional_image_links, ['https://s/b.jpg', 'https://s/c.jpg']);
});

test('csv, tsv and json feeds', () => {
  assert.equal(parseFeed('id,title,link,price\n1,"Shoe, red",https://s/1,49.99 USD\n')[0].title, 'Shoe, red');
  assert.equal(parseFeed('id\ttitle\tlink\tprice\n2\tBag\thttps://s/2\t20 EUR\n')[0].currency, 'EUR');
  assert.equal(parseFeed('[{"sku":"3","name":"Cap","url":"https://s/3","price":10}]', '', 'GBP')[0].currency, 'GBP');
});

test('schema.org product page', () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":"Product","name":"Trail Boot","sku":"TB-1","image":["/img/tb.jpg"],"brand":{"@type":"Brand","name":"Peak"},"offers":{"@type":"Offer","price":"129.00","priceCurrency":"USD","availability":"https://schema.org/InStock","priceSpecification":[{"@type":"UnitPriceSpecification","priceType":"https://schema.org/ListPrice","price":"159.00"}]}}]}</script></head></html>`;
  const [p] = productsFromHtml(html, 'https://shop.test/products/trail-boot');
  assert.equal(p.id, 'TB-1'); assert.equal(p.brand, 'Peak'); assert.equal(p.price, 159); assert.equal(p.sale_price, 129);
  assert.equal(p.image_link, 'https://shop.test/img/tb.jpg');
});

test('open graph fallback', () => {
  const [p] = productsFromHtml('<meta property="og:title" content="Mug &amp; Co"><meta property="product:price:amount" content="12.5"><meta property="product:price:currency" content="EUR"><meta property="og:image" content="https://x/m.jpg">', 'https://x/p/mug');
  assert.equal(p.title, 'Mug & Co'); assert.equal(p.price, 12.5); assert.equal(p.id, 'mug');
});

test('shopify variants', () => {
  const ps = mapShopify([{ id: 1, title: 'Runner', handle: 'runner', vendor: 'Sole', body_html: '<p>Soft &amp; light</p>', options: [{ name: 'Color', position: 1 }, { name: 'Size', position: 2 }],
    images: [{ src: '//cdn/a.jpg' }, { src: '//cdn/b.jpg', variant_ids: [12] }],
    variants: [{ id: 11, title: 'Grey / 8', option1: 'Grey', option2: '8', price: '88.00', compare_at_price: '110.00', available: true }, { id: 12, title: 'Red / 9', option1: 'Red', option2: '9', price: '110.00', compare_at_price: null, available: false }] }], 'https://s.test', 'USD');
  assert.equal(ps.length, 2);
  assert.equal(ps[0].item_group_id, '1'); assert.equal(ps[0].color, 'Grey'); assert.equal(ps[0].size, '8');
  assert.equal(ps[0].price, 110); assert.equal(ps[0].sale_price, 88); assert.equal(ps[0].description, 'Soft & light');
  assert.equal(ps[1].image_link, 'https://cdn/b.jpg'); assert.equal(ps[1].availability, 'out of stock'); assert.equal(ps[1].link, 'https://s.test/products/runner?variant=12');
});

test('woocommerce minor units', () => {
  const [p] = mapWoo([{ id: 5, name: 'Lamp', permalink: 'https://w/lamp', prices: { price: '149900', regular_price: '199900', sale_price: '149900', currency_code: 'INR', currency_minor_unit: 2 }, is_in_stock: true }]);
  assert.equal(p.price, 1999); assert.equal(p.sale_price, 1499); assert.equal(p.currency, 'INR');
});

test('prices and html', () => {
  assert.equal(parsePrice('₹1,999.00'), 1999); assert.equal(parsePrice('1.299,50 €'), 1299.5);
  assert.equal(stripHtml('<ul><li><p>One</p></li><li>Two</li></ul>'), '• One\n• Two');
});

test('template values: sale, offer and price layers', () => {
  const r = row({ price: 2499, sale_price: 1999, currency: 'INR' });
  const v = templateValues(r, S, true);
  assert.equal(v.sale_price, '₹1,999'); assert.equal(v.price, '₹2,499'); assert.ok(v.strikePrice); assert.equal(v.offer, '20% OFF');
  const full = templateValues(row({ price: 999, currency: 'INR' }), S, true);
  assert.equal(full.sale_price, '₹999'); assert.equal(full.price, ''); assert.equal(full.offer, '');
  assert.equal(offerFor(row({ price: 100, sale_price: 80 }, { offer: '-' }), S), '');
  assert.equal(money(1234567, 'INR'), '₹12,34,567');
});

test('health checks', () => {
  const codes = checkProduct(row({ title: 'FREE SHIPPING SALE', price: 0 })).map((i) => i.code);
  assert.ok(codes.includes('price_missing')); assert.ok(codes.includes('title_promo')); assert.ok(codes.includes('image_missing'));
});

test('feeds use template image for Meta and clean photo for Google', () => {
  const r = row({ id: 'P1', title: 'Runner', price: 100, currency: 'USD', image_link: 'https://s/orig.jpg' });
  const tpl = [{ id: 't1', name: 'square', width: 1080, height: 1080, spec: { width: 1080, height: 1080, layers: [], fonts: [], roles: [], warnings: [] }, options: { fit: 'contain' as const, blendWhite: true, primary: true, valign: 'center' as const }, created_at: '' }];
  const images = new Map([['P1', new Map([['t1', 'https://feeds.test/img/t1/P1-abc.jpg']])]]);
  const meta = metaFeed([r], S, tpl, images, 'https://s');
  assert.match(meta, /<g:image_link>https:\/\/feeds\.test\/img\/t1\/P1-abc\.jpg<\/g:image_link>/);
  assert.match(meta, /<g:additional_image_link>https:\/\/s\/orig\.jpg/);
  assert.match(googleFeed([r], S, images, 'https://s'), /<g:image_link>https:\/\/s\/orig\.jpg<\/g:image_link>/);
  assert.match(meta, /<g:identifier_exists>no<\/g:identifier_exists>/);
});
