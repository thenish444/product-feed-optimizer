import fs from 'fs';
import path from 'path';
import type { LayerSpec, TemplateOptions, TemplateSpec, TextSpec } from '../types';
import { createCanvas, loadImage, type Ctx } from './canvas';
import { fontFor, registerBundled } from './fonts';

/** Values that fill the template for one product. Empty string or undefined hides the field. */
export type Fill = {
  title?: string;
  description?: string;
  price?: string;
  sale_price?: string;
  offer?: string;
  cta?: string;
  /** True when price is the crossed-out original price. */
  strikePrice?: boolean;
  /** Product photo (already downloaded). */
  productImage?: Buffer;
};

type Img = Awaited<ReturnType<typeof loadImage>>;

function setFont(ctx: Ctx, t: TextSpec, size: number) {
  ctx.font = fontFor(t.font, size, t.bold, t.italic);
  try { (ctx as unknown as { letterSpacing: string }).letterSpacing = `${t.letterSpacing * (size / t.size)}px`; } catch { /* older canvas */ }
}

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width <= width || !line) line = test;
      else { lines.push(line); line = w; }
    }
    lines.push(line);
  }
  return lines;
}

function ellipsize(ctx: Ctx, line: string, width: number): string {
  if (ctx.measureText(line).width <= width) return line;
  let s = line;
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}

/** Shrink text until it fits: box text wraps within width and height; point text stays one line. */
export function layoutText(ctx: Ctx, t: TextSpec, raw: string): { size: number; lines: string[] } {
  const text = t.uppercase ? raw.toUpperCase() : raw;
  const minSize = Math.max(8, t.size * 0.55);
  for (let size = t.size; size >= minSize; size -= Math.max(1, t.size * 0.04)) {
    setFont(ctx, t, size);
    if (t.box) {
      const lines = wrap(ctx, text, t.box.w);
      const height = lines.length * size * t.lineHeight;
      if (height <= t.box.h * 1.08 || lines.length === 1) {
        if (lines.every((l) => ctx.measureText(l).width <= t.box!.w)) return { size, lines };
      }
    } else if (ctx.measureText(text).width <= t.maxWidth) {
      return { size, lines: [text] };
    }
  }
  setFont(ctx, t, minSize);
  if (t.box) {
    const maxLines = Math.max(1, Math.floor(t.box.h / (minSize * t.lineHeight) + 0.05));
    const lines = wrap(ctx, text, t.box.w);
    const kept = lines.slice(0, maxLines);
    if (lines.length > maxLines) kept[maxLines - 1] = ellipsize(ctx, kept[maxLines - 1] + ' …', t.box.w);
    return { size: minSize, lines: kept.map((l) => ellipsize(ctx, l, t.box!.w)) };
  }
  return { size: minSize, lines: [ellipsize(ctx, text, t.maxWidth)] };
}

function drawText(ctx: Ctx, t: TextSpec, value: string, strike = false) {
  const { size, lines } = layoutText(ctx, t, value);
  setFont(ctx, t, size);
  ctx.fillStyle = t.color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = t.align;
  const lh = size * t.lineHeight;
  const ascent = size * 0.8;
  let x: number, y: number;
  if (t.box) {
    x = t.align === 'center' ? t.box.x + t.box.w / 2 : t.align === 'right' ? t.box.x + t.box.w : t.box.x;
    y = t.box.y + ascent;
  } else {
    x = t.anchor!.x;
    y = t.anchor!.y; // point text anchor is the baseline
  }
  ctx.save();
  if (t.shadow) { ctx.shadowColor = t.shadow.color; ctx.shadowBlur = t.shadow.blur; ctx.shadowOffsetX = t.shadow.dx; ctx.shadowOffsetY = t.shadow.dy; }
  lines.forEach((line, i) => {
    const ly = y + i * lh;
    if (t.stroke) { ctx.lineWidth = t.stroke.width * 2; ctx.strokeStyle = t.stroke.color; ctx.lineJoin = 'round'; ctx.strokeText(line, x, ly); }
    ctx.fillText(line, x, ly);
    if (strike) {
      const w = ctx.measureText(line).width;
      const sx = t.align === 'center' ? x - w / 2 : t.align === 'right' ? x - w : x;
      ctx.shadowColor = 'transparent';
      ctx.fillRect(sx - 2, ly - size * 0.3, w + 4, Math.max(2, size * 0.07));
    }
  });
  ctx.restore();
}

/** Is the photo on a white or near-white background? (Checks the border pixels.) */
function whiteBackground(img: Img): boolean {
  const s = 64;
  const c = createCanvas(s, s);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, s, s);
  const d = x.getImageData(0, 0, s, s).data;
  let white = 0, total = 0;
  for (let i = 0; i < s; i++) for (const [px, py] of [[i, 0], [i, s - 1], [0, i], [s - 1, i]]) {
    const o = (py * s + px) * 4;
    total++;
    if (d[o + 3] < 20 || (d[o] > 235 && d[o + 1] > 235 && d[o + 2] > 235)) white++;
  }
  return white / total > 0.85;
}

/** Bounding box of non-transparent pixels, so cut-out PNGs fill their slot. */
function opaqueBounds(img: Img): { x: number; y: number; w: number; h: number } {
  const s = Math.min(1, 400 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const c = createCanvas(w, h);
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 12) { if (xx < minX) minX = xx; if (xx > maxX) maxX = xx; if (yy < minY) minY = yy; if (yy > maxY) maxY = yy; }
  if (maxX < 0 || (maxX - minX > w * 0.97 && maxY - minY > h * 0.97)) return { x: 0, y: 0, w: img.width, h: img.height };
  return { x: minX / s, y: minY / s, w: (maxX - minX + 1) / s, h: (maxY - minY + 1) / s };
}

function drawProduct(ctx: Ctx, img: Img, rect: LayerSpec['rect'], opts: TemplateOptions) {
  const src = opaqueBounds(img);
  const scale = opts.fit === 'cover' ? Math.max(rect.w / src.w, rect.h / src.h) : Math.min(rect.w / src.w, rect.h / src.h);
  const w = src.w * scale, h = src.h * scale;
  const x = rect.x + (rect.w - w) / 2;
  const y = opts.valign === 'bottom' ? rect.y + rect.h - h : rect.y + (rect.h - h) / 2;
  ctx.save();
  if (opts.fit === 'cover') { ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip(); }
  if (opts.blendWhite && whiteBackground(img)) ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(img, src.x, src.y, src.w, src.h, x, y, w, h);
  ctx.restore();
}

/** Render one product onto a template. Returns a JPEG buffer. */
export async function renderTemplate(spec: TemplateSpec, dir: string, fill: Fill, opts: TemplateOptions, format: 'jpeg' | 'png' = 'jpeg'): Promise<Buffer> {
  registerBundled();
  const canvas = createCanvas(spec.width, spec.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, spec.width, spec.height);
  const product = fill.productImage ? await loadImage(fill.productImage).catch(() => null) : null;
  const assets = new Map<string, Img>();
  const asset = async (f: string) => { if (!assets.has(f)) assets.set(f, await loadImage(fs.readFileSync(path.join(dir, f)))); return assets.get(f)!; };
  const hasOffer = Boolean(fill.offer);

  async function draw(layers: LayerSpec[], alpha: number) {
    for (const l of layers) {
      if (l.hidden) continue;
      if (l.offerGroup && !hasOffer) continue;
      const a = alpha * l.opacity;
      if (l.kind === 'group') { await draw(l.children || [], a); continue; }
      ctx.save();
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = l.blend as GlobalCompositeOperation;
      if (l.role === 'product') {
        if (product) drawProduct(ctx, product, l.rect, opts);
      } else if (l.kind === 'text' && l.role && l.text) {
        const value = l.role === 'cta' ? (fill.cta || l.text.sample) : fill[l.role as 'title' | 'description' | 'price' | 'sale_price' | 'offer'];
        if (value) drawText(ctx, l.text, value, l.role === 'price' && fill.strikePrice);
      } else if (l.asset) {
        ctx.drawImage(await asset(l.asset), l.rect.x, l.rect.y);
      } else if (l.kind === 'text' && l.text?.sample) {
        drawText(ctx, l.text, l.text.sample);
      }
      ctx.restore();
    }
  }
  await draw(spec.layers, 1);
  return format === 'png' ? canvas.encode('png') : canvas.encode('jpeg', 90);
}
