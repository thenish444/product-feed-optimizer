import fs from 'fs';
import path from 'path';
import { GlobalFonts } from './canvas';

/**
 * Fonts used by templates. Each PSD font (by its PostScript name, e.g. "Montserrat-Bold") is
 * registered under that exact name so the renderer can ask for it directly.
 */
const registered = new Set<string>();

export function registerFont(psdName: string, file: string): boolean {
  if (registered.has(psdName)) return true;
  if (!fs.existsSync(file)) return false;
  const ok = GlobalFonts.registerFromPath(file, psdName);
  if (ok) registered.add(psdName);
  return Boolean(ok);
}

export function isRegistered(psdName: string) {
  return registered.has(psdName);
}

/** Fonts that ship with the repo, used when a template font hasn't been uploaded. */
const BUNDLED_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'assets', 'fonts');
let bundled = false;
export function registerBundled() {
  if (bundled) return;
  bundled = true;
  if (!fs.existsSync(BUNDLED_DIR)) return;
  for (const f of fs.readdirSync(BUNDLED_DIR)) {
    if (!/\.(ttf|otf|woff2?)$/i.test(f)) continue;
    GlobalFonts.registerFromPath(path.join(BUNDLED_DIR, f), /bold/i.test(f) ? 'Fallback Bold' : 'Fallback');
  }
}

/** The CSS font string for a text spec, falling back to the bundled font. */
export function fontFor(psdName: string, size: number, bold: boolean, italic: boolean): string {
  const family = registered.has(psdName) ? `"${psdName}"` : bold ? '"Fallback Bold", "Fallback"' : '"Fallback"';
  // A registered font file already carries its weight; only synthesize bold for the fallback.
  const weight = !registered.has(psdName) && bold ? '700 ' : '';
  return `${italic ? 'italic ' : ''}${weight}${Math.max(1, Math.round(size * 10) / 10)}px ${family}, sans-serif`;
}
