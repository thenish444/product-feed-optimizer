import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleInput } from '../src/lib/publish/google';
import { metaItem } from '../src/lib/publish/meta';
import type { ProductRow, Settings } from '../src/lib/types';

const S = { offerOnSale: '', offerDefault: '', minDiscount: 5, syncHours: 6, autoAi: false, autoPushMeta: false, autoPushGoogle: false, googleImage: 'original', feedLabel: 'IN', contentLanguage: 'en' } as Settings;
const r: ProductRow = { id: 'S1', source_id: 'x', hash: '', first_seen: '', updated_at: '', removed: 0, overrides: { seo_title: 'Sole Men’s Wool Runner Grey' },
  data: { id: 'S1', title: 'Runner', link: 'https://s/1', image_link: 'https://s/1.jpg', price: 2499, sale_price: 1999, currency: 'INR', availability: 'out of stock', condition: 'new', gender: 'male', brand: 'Sole', item_group_id: 'G1' } };

test('Merchant API v1 product input', () => {
  const g = googleInput(r, S, new Map());
  assert.equal(g.offerId, 'S1'); assert.equal(g.feedLabel, 'IN');
  const a = g.productAttributes as Record<string, unknown>;
  assert.equal(a.availability, 'OUT_OF_STOCK'); assert.equal(a.condition, 'NEW'); assert.equal(a.gender, 'MALE');
  assert.deepEqual(a.price, { amountMicros: '2499000000', currencyCode: 'INR' });
  assert.deepEqual(a.salePrice, { amountMicros: '1999000000', currencyCode: 'INR' });
  assert.equal(a.title, 'Sole Men’s Wool Runner Grey'); assert.equal(a.identifierExists, false);
});

test('Meta items_batch item', () => {
  const m = metaItem(r, S, [], new Map());
  assert.equal(m.price, '2499.00 INR'); assert.equal(m.sale_price, '1999.00 INR'); assert.equal(m.item_group_id, 'G1'); assert.equal(m.image_link, 'https://s/1.jpg');
});
