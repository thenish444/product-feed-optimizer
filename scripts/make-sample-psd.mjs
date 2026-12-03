import fs from 'fs';
import canvasPkg from '@napi-rs/canvas'; const { createCanvas, ImageData } = canvasPkg; const createImageData = (w, h) => new ImageData(w, h);
import { initializeCanvas, writePsdBuffer, readPsd } from 'ag-psd';
initializeCanvas((w, h) => createCanvas(w, h), (w, h) => createImageData(w, h));
const W = 1080, H = 1080;
function solid(w, h, color, draw) { const c = createCanvas(w, h); const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); draw?.(x); return c; }
const text = (name, t, left, top, size, color, opts = {}) => ({
  name, text: {
    text: t, transform: [1, 0, 0, 1, left, opts.box ? top : top + size],
    style: { font: { name: opts.font || 'ArialMT' }, fontSize: size, fillColor: color, fauxBold: !!opts.bold },
    paragraphStyle: { justification: opts.align || 'left' },
    ...(opts.box ? { shapeType: 'box', boxBounds: [0, 0, opts.box[0], opts.box[1]] } : {}),
  },
});
const psd = {
  width: W, height: H,
  children: [
    { name: 'background', canvas: solid(W, H, '#F4EDE4') },
    { name: 'deco band', top: 760, left: 0, canvas: solid(W, 320, '#1F2A44') },
    { name: 'product', top: 120, left: 240, canvas: solid(600, 600, '#cccccc') },
    { name: 'logo', top: 40, left: 40, canvas: solid(160, 60, '#1F2A44', (x) => { x.fillStyle = '#fff'; x.font = 'bold 32px sans-serif'; x.fillText('SOLE', 30, 42); }) },
    { name: 'offer', opened: true, children: [
      { name: 'badge', top: 40, left: 820, canvas: solid(220, 90, '#E8590C') },
      text('offer', '20% OFF', 840, 60, 40, { r: 255, g: 255, b: 255 }, { bold: true }),
    ] },
    text('title', 'Product title goes here', 60, 790, 56, { r: 255, g: 255, b: 255 }, { box: [960, 80] }),
    text('description', 'Short description of the product', 60, 880, 30, { r: 220, g: 225, b: 235 }, { box: [700, 80] }),
    text('sale_price', '₹1,999', 60, 980, 52, { r: 255, g: 212, b: 59 }, { bold: true }),
    text('price', '₹2,499', 300, 990, 34, { r: 180, g: 186, b: 200 }),
    text('cta', 'SHOP NOW', 800, 985, 34, { r: 255, g: 255, b: 255 }, { align: 'left' }),
  ],
};
fs.writeFileSync(process.argv[2] || 'sample-template.psd', writePsdBuffer(psd, { invalidateTextLayers: true }));
const back = readPsd(fs.readFileSync(process.argv[2] || 'sample-template.psd'));
const walk = (ls, d = 0) => ls.forEach((l) => { console.log(' '.repeat(d * 2) + l.name, l.left, l.top, l.right, l.bottom, l.text ? JSON.stringify({ t: l.text.text, tf: l.text.transform, st: l.text.style, ps: l.text.paragraphStyle?.justification, box: l.text.boxBounds, shape: l.text.shapeType }) : '', l.canvas ? 'canvas' : ''); if (l.children) walk(l.children, d + 1); });
walk(back.children);
