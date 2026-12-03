import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { parsePsd, roleFor } from '../src/lib/template/parse';
import { renderTemplate } from '../src/lib/template/render';

test('layer name aliases', () => {
  assert.equal(roleFor('Product Image'), 'product'); assert.equal(roleFor('#title'), 'title'); assert.equal(roleFor('MRP'), 'price');
  assert.equal(roleFor('selling_price'), 'sale_price'); assert.equal(roleFor('Discount'), 'offer'); assert.equal(roleFor('Button'), 'cta'); assert.equal(roleFor('Decoration'), undefined);
});

test('sample PSD parses and renders, hiding the offer when empty', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tpl-'));
  const psdFile = path.join(dir, 't.psd');
  execFileSync('node', ['scripts/make-sample-psd.mjs', psdFile]);
  const spec = parsePsd(fs.readFileSync(psdFile), dir);
  for (const r of ['product', 'title', 'description', 'price', 'sale_price', 'offer', 'logo', 'background']) assert.ok(spec.roles.includes(r as never), r);
  const opts = { fit: 'contain' as const, blendWhite: true, primary: true, valign: 'center' as const };
  const withOffer = await renderTemplate(spec, dir, { title: 'Runner', sale_price: '$88', price: '$110', strikePrice: true, offer: '20% OFF' }, opts, 'png');
  const without = await renderTemplate(spec, dir, { title: 'Runner', sale_price: '$88', price: '$110', strikePrice: true, offer: '' }, opts, 'png');
  assert.ok(withOffer.length > 1000);
  assert.notDeepEqual(withOffer, without, 'offer group should change the image');
});
