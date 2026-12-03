import fs from 'fs';
import path from 'path';
import { readPsd, type Layer, type Psd } from 'ag-psd';
import type { LayerSpec, Role, TemplateSpec, TextSpec } from '../types';
import { initPsdCanvas } from './canvas';

/** Layer names (lower-case, spaces/punctuation removed) that map to each dynamic role. */
const ROLE_ALIASES: Record<Role, string[]> = {
  background: ['background', 'bg', 'backdrop'],
  logo: ['logo', 'brandlogo', 'brand'],
  product: ['product', 'productimage', 'image', 'packshot', 'productphoto', 'photo', 'hero'],
  title: ['title', 'name', 'productname', 'headline', 'producttitle'],
  description: ['description', 'desc', 'subtitle', 'subhead', 'tagline', 'shortdescription'],
  price: ['price', 'mrp', 'regularprice', 'originalprice', 'compareprice', 'oldprice', 'listprice'],
  sale_price: ['saleprice', 'sale', 'finalprice', 'sellingprice', 'offerprice', 'newprice', 'pricesale'],
  offer: ['offer', 'discount', 'offertext', 'badgetext', 'promo', 'deal'],
  cta: ['cta', 'button', 'calltoaction', 'buttontext'],
};
const norm = (s: string) => s.toLowerCase().replace(/[#@[\]{}()\s_\-.:]/g, '');
export function roleFor(name: string): Role | undefined {
  const n = norm(name);
  for (const [role, names] of Object.entries(ROLE_ALIASES) as [Role, string[]][]) if (names.includes(n)) return role;
  return undefined;
}

const BLEND: Record<string, string> = {
  'normal': 'source-over', 'pass through': 'source-over', 'multiply': 'multiply', 'screen': 'screen', 'overlay': 'overlay',
  'darken': 'darken', 'lighten': 'lighten', 'color dodge': 'color-dodge', 'color burn': 'color-burn', 'hard light': 'hard-light',
  'soft light': 'soft-light', 'difference': 'difference', 'exclusion': 'exclusion', 'hue': 'hue', 'saturation': 'saturation', 'color': 'color', 'luminosity': 'luminosity',
};

type RGBish = { r?: number; g?: number; b?: number; fr?: number; fg?: number; fb?: number } | undefined;
function hex(c: RGBish, fallback = '#000000'): string {
  if (!c) return fallback;
  const v = (x?: number, f?: number) => Math.max(0, Math.min(255, Math.round(x ?? (f !== undefined ? f * 255 : 0))));
  return '#' + [v(c.r, c.fr), v(c.g, c.fg), v(c.b, c.fb)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

function textSpec(layer: Layer, docW: number): TextSpec {
  const t = layer.text!;
  const tf = t.transform || [1, 0, 0, 1, 0, 0];
  const scale = Math.hypot(tf[2], tf[3]) || 1;
  const st = t.style || {};
  const fontName = st.font?.name || 'ArialMT';
  const size = (st.fontSize || 24) * scale;
  const just = t.paragraphStyle?.justification || 'left';
  const align: TextSpec['align'] = just.includes('center') ? 'center' : just.includes('right') ? 'right' : 'left';
  const fx = layer.effects;
  const ds = fx?.dropShadow?.find((d) => d.enabled !== false);
  const sk = fx?.stroke?.find((s) => s.enabled !== false);
  const spec: TextSpec = {
    font: fontName, size, color: hex(st.fillColor as RGBish, '#000000'),
    bold: Boolean(st.fauxBold) || /bold|black|heavy|semibold|extrabold/i.test(fontName),
    italic: Boolean(st.fauxItalic) || /italic|oblique/i.test(fontName),
    align, maxWidth: docW, lineHeight: st.autoLeading === false && st.leading ? (st.leading * scale) / size : 1.2,
    uppercase: st.fontCaps === 2, letterSpacing: ((st.tracking || 0) / 1000) * size,
    sample: t.text?.replace(/\r/g, '\n') || '',
  };
  if (ds) {
    const dist = (ds.distance?.value ?? 5), ang = ((ds.angle ?? 120) * Math.PI) / 180;
    spec.shadow = { color: hex(ds.color as RGBish) + Math.round(((ds.opacity ?? 0.75)) * 255).toString(16).padStart(2, '0'), blur: ds.size?.value ?? 5, dx: -Math.cos(ang) * dist, dy: Math.sin(ang) * dist };
  }
  if (sk && sk.size?.value) spec.stroke = { color: hex(sk.color as RGBish), width: sk.size.value };
  const box = t.boxBounds;
  if (t.shapeType === 'box' && box && box[2] - box[0] > 0) {
    spec.box = { x: tf[4] + box[0], y: tf[5] + box[1], w: box[2] - box[0], h: box[3] - box[1] };
    spec.maxWidth = spec.box.w;
  } else {
    spec.anchor = { x: tf[4], y: tf[5] };
    const bw = (layer.right ?? 0) - (layer.left ?? 0);
    const room = align === 'left' ? docW - tf[4] : align === 'right' ? tf[4] : Math.min(tf[4], docW - tf[4]) * 2;
    spec.maxWidth = Math.max(40, Math.min(room - 16, bw > 0 ? Math.max(bw * 1.6, bw + 120) : room - 16));
  }
  return spec;
}

let counter = 0;
function walk(layers: Layer[], psd: Psd, dir: string, warnings: string[], fonts: Set<string>, inOffer = false): LayerSpec[] {
  const out: LayerSpec[] = [];
  for (const layer of layers) {
    const name = layer.name || 'layer';
    const id = `l${counter++}`;
    let role = roleFor(name);
    const base = {
      id, name, hidden: Boolean(layer.hidden), opacity: (layer.opacity ?? 1) * ((layer.fillOpacity ?? 1)),
      blend: BLEND[layer.blendMode || 'normal'] || 'source-over',
      rect: { x: layer.left ?? 0, y: layer.top ?? 0, w: (layer.right ?? 0) - (layer.left ?? 0), h: (layer.bottom ?? 0) - (layer.top ?? 0) },
    };
    if (layer.children) {
      const offerGroup = role === 'offer';
      out.push({ ...base, kind: 'group', offerGroup, children: walk(layer.children, psd, dir, warnings, fonts, inOffer || offerGroup) });
      continue;
    }
    if (layer.text) {
      const isTextRole = role && ['title', 'description', 'price', 'sale_price', 'offer', 'cta'].includes(role);
      const spec = textSpec(layer, psd.width);
      fonts.add(spec.font);
      const asset = layer.canvas && base.rect.w > 0 ? saveAsset(layer, dir, id) : undefined;
      if (role && !isTextRole) { warnings.push(`"${name}" is a text layer, so it can't be the ${role}. It will be kept as it is.`); role = undefined; }
      if (layer.effects && Object.keys(layer.effects).some((k) => !['dropShadow', 'stroke', 'disabled', 'scale'].includes(k)) && isTextRole) {
        warnings.push(`"${name}" has layer effects other than drop shadow and stroke. Those won't appear on generated images.`);
      }
      out.push({ ...base, kind: 'text', role: isTextRole ? role : undefined, text: spec, asset });
      continue;
    }
    if (role && ['title', 'description', 'price', 'sale_price', 'cta'].includes(role)) {
      warnings.push(`"${name}" is named like a text field but isn't a live text layer, so it will be drawn as an image. Keep it as editable text in Photoshop.`);
      role = undefined;
    }
    // A pixel layer named like the offer (e.g. a badge shape) stays static, but hides with the offer.
    const offerish = role === 'offer' || /offer|discount|badge/i.test(name);
    if (role === 'offer') role = undefined;
    if (layer.effects && Object.values(layer.effects).some((v) => v && typeof v === 'object') && role !== 'product') {
      warnings.push(`"${name}" has layer effects (shadow, glow, stroke…). Rasterize its layer style in Photoshop (Layer → Rasterize → Layer Style) or they won't show.`);
    }
    if (layer.placedLayer && role !== 'product') warnings.push(`"${name}" is a smart object. Its current preview is used; rasterize it if it looks wrong.`);
    if (layer.clipping) warnings.push(`"${name}" is a clipping mask layer. Clipping is ignored, so merge it with the layer below.`);
    const asset = layer.canvas && base.rect.w > 0 && role !== 'product' ? saveAsset(layer, dir, id) : undefined;
    out.push({ ...base, kind: 'pixel', role, asset, offerGroup: !inOffer && offerish ? true : undefined });
  }
  return out;
}

function saveAsset(layer: Layer, dir: string, id: string): string {
  const file = `${id}.png`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fs.writeFileSync(path.join(dir, file), (layer.canvas as any).toBuffer('image/png'));
  return file;
}

function collectRoles(layers: LayerSpec[], set = new Set<string>()): Set<string> {
  for (const l of layers) { if (l.role) set.add(l.role); if (l.offerGroup) set.add('offer'); if (l.children) collectRoles(l.children, set); }
  return set;
}

/** Read a PSD into a template: layer geometry, text styles and static layer pixels saved under `dir`. */
export function parsePsd(buffer: Buffer, dir: string): TemplateSpec {
  initPsdCanvas();
  fs.mkdirSync(dir, { recursive: true });
  const psd = readPsd(buffer, { skipThumbnail: true });
  if (psd.colorMode !== undefined && psd.colorMode !== 3) throw new Error('Save the PSD in RGB colour mode (Image → Mode → RGB Color). CMYK and other modes aren’t supported.');
  if (psd.canvas) fs.writeFileSync(path.join(dir, 'composite.png'), (psd.canvas as unknown as { toBuffer: (t: string) => Buffer }).toBuffer('image/png'));
  counter = 0;
  const warnings: string[] = [];
  const fonts = new Set<string>();
  const layers = walk(psd.children || [], psd, dir, warnings, fonts);
  const roles = [...collectRoles(layers)] as Role[];
  if (!roles.includes('product')) warnings.unshift('No layer named "product". Name the layer (or placeholder box) where the product photo goes "product".');
  if (!roles.includes('title')) warnings.push('No text layer named "title". The product name won’t appear.');
  if (!roles.includes('price') && !roles.includes('sale_price')) warnings.push('No "price" or "sale_price" text layer. Prices won’t appear.');
  return { width: psd.width, height: psd.height, layers, fonts: [...fonts], roles, warnings };
}
