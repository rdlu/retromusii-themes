import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const data = JSON.parse(readFileSync(`${ROOT}/tools/variants.json`, 'utf8'));

import { parseBdf, bdfMetrics } from '../assets/js/lib/bdf.js';
import { parseFnt } from '../assets/js/lib/fnt.js';
import { isTtf } from '../assets/js/lib/theme.js';
import { readdirSync } from 'node:fs';

const bdfs = new Map();
export function bdf(label) {
  if (!bdfs.has(label)) bdfs.set(label, parseBdf(readFileSync(`${ROOT}/fonts-src/${data.fonts[label].src}`)));
  return bdfs.get(label);
}

/**
 * Font metrics without the wasm converter: pixel fonts from their BDF,
 * smooth fonts from the convttf-built .fnt files in rockbox/fonts/ (the
 * nearest height there, since only the stock sizes are committed).
 */
export function repoMetrics(label, n) {
  const f = data.fonts[label];
  if (!isTtf(f)) return bdfMetrics(bdf(label), n);
  const built = readdirSync(`${ROOT}/rockbox/fonts`)
    .map((name) => /^(\d+)-(.+)\.fnt$/.exec(name))
    .filter((m) => m && m[2] === (f.file || label))
    .map((m) => ({ h: +m[1], name: m[0] }))
    .sort((a, b) => Math.abs(a.h - n) - Math.abs(b.h - n) || b.h - a.h);
  const fnt = parseFnt(readFileSync(`${ROOT}/rockbox/fonts/${built[0].name}`));
  const k = Math.abs(built[0].h - n) <= 1 ? 1 : n / built[0].h; // off-size: scale the metrics
  return { h: Math.round(fnt.height * k), cw: Math.round(fnt.asciiWidth() * k), n };
}
