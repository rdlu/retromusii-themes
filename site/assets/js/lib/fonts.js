// The fonts of tools/variants.json, loaded on demand: their metrics for the
// layout, their glyphs for the preview, and their .fnt files for the
// package. Pixel fonts (BDF) are handled in JS, smooth ones (TTF/OTF) by
// the ttf2fnt WebAssembly module.

import { parseBdf, bdfMetrics, bdfGlyph, bdfToFnt } from './bdf.js';
import { isTtf } from './theme.js';

const ASCII = Uint32Array.from({ length: 95 }, (_, i) => 32 + i);
// Python's round(): halves go to the even neighbour
const roundEven = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 ? r - 1 : r; };

/** Where a font's source is served, relative to the builder's assets. */
export function fontPath(label, def) {
  return def.merge ? `fonts/merged/${label}.ttf` : `fonts/${def.src}`;
}

export class FontStore {
  /**
   * fonts     the "fonts" table of variants.json
   * fetch     (path) => Promise<Uint8Array>, for font sources
   * ttf2fnt   () => Promise<the loaded module>: only called for smooth fonts
   */
  constructor({ fonts, fetch, ttf2fnt }) {
    this.fonts = fonts; this.fetch = fetch; this.ttf2fnt = ttf2fnt;
    this.loading = new Map(); // label -> Promise
    this.loaded = new Map();  // label -> {bdf} | {face, at: Map}
  }

  /** Fetch and parse fonts. Everything else here needs it done first. */
  load(labels) {
    return Promise.all([...new Set(labels)].map((label) => {
      if (!this.loading.has(label)) {
        const def = this.fonts[label];
        const job = (async () => {
          const bytes = await this.fetch(fontPath(label, def));
          if (isTtf(def)) {
            const face = (await this.ttf2fnt()).open(bytes);
            this.loaded.set(label, { face, at: new Map() });
          } else {
            this.loaded.set(label, { bdf: parseBdf(bytes) });
          }
        })();
        job.catch(() => this.loading.delete(label)); // let a failed download be retried
        this.loading.set(label, job);
      }
      return this.loading.get(label);
    }));
  }

  /**
   * A smooth font at a line height of about n: the convttf size whose line
   * height comes closest, as tools/variants.py picks it (fonts differ a lot
   * in line spacing).
   */
  ttfAt(label, n) {
    const f = this.loaded.get(label);
    if (!f.at.has(n)) {
      let px = n;
      let h = f.face.metrics(px).h;
      if (Math.abs(h - n) > 1) {
        px = Math.max(6, roundEven((n * n) / h));
        h = f.face.metrics(px).h;
      }
      const cw = Math.max(...f.face.glyphs(px, ASCII).map((g) => g.w));
      f.at.set(n, { px, h, cw, glyphs: new Map() });
    }
    return f.at.get(n);
  }

  /** {h, cw}: line height and widest ASCII character at scale or height n. */
  metrics = (label, n) => {
    const f = this.loaded.get(label);
    if (f.bdf) return bdfMetrics(f.bdf, n);
    const { h, cw } = this.ttfAt(label, n);
    return { h, cw };
  };

  /** A font for the preview renderer: {h, glyph(cp)}. */
  face(label, n) {
    const f = this.loaded.get(label);
    if (f.bdf) return { h: bdfMetrics(f.bdf, n).h, glyph: (cp) => bdfGlyph(f.bdf, n, cp) };
    const at = this.ttfAt(label, n);
    const glyph = (cp) => {
      let g = at.glyphs.get(cp);
      if (!g) {
        [g] = f.face.glyphs(at.px, [cp]);
        if (!g.w && cp !== 32) g = glyph(32); // a font without it shows a blank
        at.glyphs.set(cp, g);
      }
      return g;
    };
    return { h: at.h, glyph };
  }

  /** The .fnt file for a font at scale or height n. */
  fnt(label, n) {
    const f = this.loaded.get(label);
    return f.bdf ? bdfToFnt(f.bdf, n) : f.face.fnt(this.ttfAt(label, n).px);
  }
}
