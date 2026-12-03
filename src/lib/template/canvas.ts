import canvasPkg from '@napi-rs/canvas';
import { initializeCanvas } from 'ag-psd';

export const { createCanvas, loadImage, GlobalFonts, ImageData } = canvasPkg;
export type Canvas = ReturnType<typeof createCanvas>;
export type Ctx = ReturnType<Canvas['getContext']>;

let ready = false;
/** ag-psd needs a canvas implementation in Node; use @napi-rs/canvas (no system libraries needed). */
export function initPsdCanvas() {
  if (ready) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initializeCanvas((w: number, h: number) => createCanvas(w, h) as any, ((w: number, h: number) => new ImageData(w, h)) as any);
  ready = true;
}
