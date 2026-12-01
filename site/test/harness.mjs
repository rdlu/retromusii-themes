// The builder outside the browser: the same library, reading the gathered
// assets (site/static/builder/, from `mise run site:assets`) from disk.
import { readFileSync, existsSync } from 'node:fs';
import { ROOT } from './util.mjs';
import { FontStore } from '../assets/js/lib/fonts.js';
import { loadTtf2fnt } from '../assets/js/lib/ttf.js';
import { parseBmp } from '../assets/js/lib/bmp.js';
import { design, preview, assemble, variantFonts } from '../assets/js/lib/build.js';

export const ASSETS = `${ROOT}/site/static/builder`;
export const haveAssets = existsSync(`${ASSETS}/manifest.json`);

const bytes = (p) => new Uint8Array(readFileSync(`${ASSETS}/${p}`));
const text = (p) => readFileSync(`${ASSETS}/${p}`, 'utf8');

export function openBuilder() {
  const data = JSON.parse(text('variants.json'));
  const manifest = JSON.parse(text('manifest.json'));
  let wasm = null;
  const store = new FontStore({
    fonts: data.fonts,
    fetch: async (p) => bytes(p),
    ttf2fnt: () => (wasm ||= loadTtf2fnt(bytes('ttf2fnt.wasm'))),
  });
  const t = manifest.template;
  const tpl = { cfg: text(`skin/${t}.cfg`), wps: text(`skin/${t}.wps`), sbs: text(`skin/${t}.sbs`), upstream: text('skin/upstream.wps') };
  const rawImages = Object.fromEntries(manifest.images.map((f) => [f, bytes(`skin/images/${f}`)]));
  const rawIcons = Object.fromEntries(manifest.icons.map((f) => [f, bytes(`skin/icons/${f}`)]));
  const images = Object.fromEntries(Object.entries(rawImages).map(([f, b]) => [f, parseBmp(b)]));
  const icons = parseBmp(rawIcons[manifest.icons[0]]);
  const assets = {
    images: rawImages, icons: rawIcons,
    licenses: async (label) => manifest.fonts[label].licenses.map((p) => ({ name: p, data: bytes(`fonts/${p}`) })),
  };
  return {
    data, manifest, store, tpl,
    async design(variantKey, size = 'comfortable', accent = null, name = null, firmware = 'upstream') {
      const v = data.variants[variantKey];
      await store.load(variantFonts(v));
      return design({ data, variantKey, size, accent: accent || v.accent, name: name || variantKey, store, tpl, by: 'test', firmware });
    },
    preview: (d, sample) => preview(d, { store, images, icons, sample }),
    assemble: (d) => assemble(d, { data, store, assets }),
  };
}
