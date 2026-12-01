// BDF pixel fonts: parse, scale by whole numbers, and write Rockbox .fnt
// files. A port of Rockbox's tools/convbdf.c (GPL-2.0-or-later) as
// `convbdf -f -l 65535`, with tools/bdfscale.py's scaling folded in; the
// tests check the output byte for byte against the fonts in rockbox/fonts/.

const LIMIT = 65535; // the BMP: Rockbox can't store glyphs above it

/** Parse a BDF file (Uint8Array) into its metrics and glyphs. */
export function parseBdf(bytes) {
  const text = new TextDecoder('latin1').decode(bytes);
  const font = {
    ascent: -1, descent: -1, fbb: [0, 0, 0, 0],
    defaultChar: -1, defaultWidth: -1,
    glyphs: [],   // in file order: {enc, dwidth, bbx: [w, h, x, y], rows}
    asciiWidth: 0, // widest advance of the printable ASCII glyphs
  };
  let g = null, inBitmap = false, header = true;
  let pos = 0;
  const n = text.length;
  while (pos < n) {
    let end = text.indexOf('\n', pos);
    if (end < 0) end = n;
    let line = text.slice(pos, end);
    pos = end + 1;
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (!line || line.startsWith('COMMENT')) continue;
    if (inBitmap) {
      if (line.startsWith('ENDCHAR')) {
        font.glyphs.push(g);
        g = null;
        inBitmap = false;
      } else {
        g.rows.push(line);
      }
      continue;
    }
    const sp = line.indexOf(' ');
    const key = sp < 0 ? line : line.slice(0, sp);
    const nums = () => line.slice(sp + 1).trim().split(/\s+/).map((v) => parseInt(v, 10));
    switch (key) {
      case 'FONT_ASCENT': font.ascent = nums()[0]; break;
      case 'FONT_DESCENT': font.descent = nums()[0]; break;
      case 'FONTBOUNDINGBOX': font.fbb = nums().slice(0, 4); break;
      case 'DEFAULT_CHAR': font.defaultChar = nums()[0]; break;
      case 'STARTCHAR':
        header = false;
        g = { enc: -1, dwidth: null, bbx: null, rows: [] };
        break;
      case 'ENCODING': if (g) g.enc = nums()[0]; break;
      case 'DWIDTH':
        if (g) g.dwidth = nums()[0];
        else if (header) font.defaultWidth = nums()[0];
        break;
      case 'BBX': if (g) g.bbx = nums().slice(0, 4); break;
      case 'BITMAP': if (g) inBitmap = true; break;
      default: break;
    }
  }
  if (font.ascent < 0 || font.descent < 0) throw new Error('not a BDF font: no FONT_ASCENT / FONT_DESCENT');
  for (const gl of font.glyphs) {
    if (gl.enc >= 32 && gl.enc < 127 && gl.dwidth > font.asciiWidth) font.asciiWidth = gl.dwidth;
  }
  return font;
}

/** The glyphs convbdf keeps, by code point, and the font-wide numbers. */
function plan(font, n) {
  if (font._plans?.[n]) return font._plans[n];
  const byCode = new Map();
  let first = 0x10ffff, last = -1, maxwidth = 0;
  for (const g of font.glyphs) {
    if (g.enc < 0 || g.enc > LIMIT) continue;
    if (g.enc < first) first = g.enc;
    if (g.enc > last) last = g.enc;
    const bbx = g.bbx || font.fbb;
    // convbdf sizes the font from the declared advance...
    let w = g.dwidth ?? (font.defaultWidth > 0 ? font.defaultWidth : 0);
    if (bbx[2] < 0) w -= bbx[2];
    if (w * n > maxwidth) maxwidth = w * n;
    if (byCode.has(g.enc)) continue; // a duplicate encoding: the first wins
    // ...but draws a glyph without one as wide as the font's bounding box
    let width = g.dwidth ?? (font.defaultWidth > 0 ? font.defaultWidth : -1);
    if (width <= 0) width = font.fbb[0] - font.fbb[2];
    let x = bbx[2];
    if (x < 0) { width -= x; x = 0; } // Rockbox can't overlap glyphs
    byCode.set(g.enc, { g, bbx, x: x * n, width: (width * n) & 0xff });
  }
  if (last < 0) throw new Error('the font has no glyphs in the Basic Multilingual Plane');
  let def = font.defaultChar;
  if (def < first || def > last) def = first;
  const p = {
    n, byCode, first, last, maxwidth, def,
    ascent: font.ascent * n, height: (font.ascent + font.descent) * n,
  };
  (font._plans ||= {})[n] = p;
  return p;
}

/** One glyph as width x height pixels (0 or 1), the way convbdf lays it out. */
function cell(p, e) {
  const { n, height, ascent } = p;
  const { g, bbx, x, width } = e;
  const out = new Uint8Array(width * height);
  // convbdf keeps a glyph row in 16-bit words: it reads only as many bits
  // as the advance needs, and ink pushed past the last word by the left
  // bearing lands at the start of the next row. Glyphs wider than their
  // advance (combining marks) rely on it, so it is reproduced here.
  const wordBits = ((width + 15) >> 4) * 16;
  // bdfscale.py crops each row to the glyph's box before scaling it
  const srcBits = n > 1 ? bbx[0] : Infinity;
  for (let li = 0; li < g.rows.length; li++) {
    const y = bbx[3] + bbx[1] - 1 - li; // row above the baseline, unscaled
    const top = ascent - (y + 1) * n;
    if (top + n <= 0 || top >= height) continue;
    const hex = g.rows[li];
    const bits = Math.min(hex.length * 4, srcBits);
    for (let c = 0; c < bits && c * n < wordBits; c++) {
      const nib = parseInt(hex[c >> 2], 16) || 0;
      if (!((nib >> (3 - (c & 3))) & 1)) continue;
      for (let dx = 0; dx < n; dx++) {
        const sc = c * n + dx;
        if (sc >= wordBits) break;
        let col = x + sc, down = 0;
        if (col >= wordBits) { col -= wordBits; down = 1; }
        if (col >= width) continue;
        for (let dy = 0; dy < n; dy++) {
          const r = top + dy + down;
          if (r >= 0 && r < height && top + dy >= 0 && top + dy < height) out[r * width + col] = 1;
        }
      }
    }
  }
  return out;
}

/** Line height and widest ASCII advance at scale n (what the layout needs). */
export function bdfMetrics(font, n) {
  return { h: (font.ascent + font.descent) * n, cw: font.asciiWidth * n };
}

/**
 * A glyph for the preview: {w, h, a} with a = w*h coverage bytes (0-255).
 * Characters the font lacks give its default glyph, as on the player.
 */
export function bdfGlyph(font, n, cp) {
  const p = plan(font, n);
  const e = p.byCode.get(cp) || p.byCode.get(p.def);
  const cache = (p.cells ||= new Map());
  let c = cache.get(e);
  if (!c) {
    const bits = cell(p, e);
    const a = new Uint8Array(bits.length);
    for (let i = 0; i < bits.length; i++) a[i] = bits[i] ? 255 : 0;
    c = { w: e.width, h: p.height, a };
    cache.set(e, c);
  }
  return c;
}

/**
 * Convert the font, scaled by n, to a Rockbox .fnt file (Uint8Array).
 * onGlyph(code, offset, length, bearing), if given, is called with each
 * glyph's place in the file and its scaled left bearing (for the tests).
 *
 * One deliberate difference from convbdf: a glyph whose scaled left
 * bearing is 17 px or more comes out blank there (it shifts a 16-bit word
 * by a negative count), and is drawn properly here.
 */
export function bdfToFnt(font, n = 1, onGlyph = null) {
  const p = plan(font, n);
  const { first, last, height, maxwidth } = p;
  const size = last - first + 1;
  const bands = (height + 7) >> 3;
  const defWidth = p.byCode.get(p.def).width;

  // The offset and width tables are left out of a font that doesn't need
  // them: every glyph present, in order, and as wide as the widest.
  let needOffsets = false, needWidths = false, bitsSize = 0;
  {
    let i = 0, ofr = 0;
    for (const [enc, e] of p.byCode) { // file order
      if (enc - first !== i || ofr !== i * maxwidth * bands) needOffsets = true;
      ofr += e.width * bands;
      i++;
    }
    if (i !== size) needOffsets = true;
    bitsSize = ofr;
    for (let c = first; c <= last && !needWidths; c++) {
      const e = p.byCode.get(c);
      if ((e ? e.width : defWidth) !== maxwidth) needWidths = true;
    }
  }
  const long = bitsSize >= 0xffdb;
  const align = long ? 4 : 2;
  const pad = (align - ((36 + bitsSize) % align)) % align;
  const out = new Uint8Array(36 + bitsSize + pad + (needOffsets ? size * align : 0) + (needWidths ? size : 0));
  const dv = new DataView(out.buffer);
  out.set([0x52, 0x42, 0x31, 0x32]); // "RB12"
  dv.setUint16(4, maxwidth, true);
  dv.setUint16(6, height, true);
  dv.setUint16(8, p.ascent, true);
  dv.setUint16(10, 0, true); // depth 0: 1-bit
  dv.setUint32(12, first, true);
  dv.setUint32(16, p.def, true);
  dv.setUint32(20, size, true);
  dv.setUint32(24, bitsSize, true);
  dv.setUint32(28, needOffsets ? size : 0, true);
  dv.setUint32(32, needWidths ? size : 0, true);

  // Glyphs in code order, each rotated: bands of 8 rows, one byte per column
  const offsets = new Uint32Array(size);
  const present = new Uint8Array(size);
  let at = 36;
  for (let c = first; c <= last; c++) {
    const e = p.byCode.get(c);
    if (!e) continue;
    offsets[c - first] = at - 36;
    present[c - first] = 1;
    const bits = cell(p, e);
    const w = e.width;
    if (onGlyph) onGlyph(c, at, w * bands, e.x);
    for (let b = 0; b < bands; b++) {
      const rows = Math.min(8, height - b * 8);
      for (let r = 0; r < rows; r++) {
        const row = (b * 8 + r) * w;
        const mask = 1 << r;
        for (let j = 0; j < w; j++) if (bits[row + j]) out[at + j] |= mask;
      }
      at += w;
    }
  }
  at += pad;
  if (needOffsets) {
    const defOff = offsets[p.def - first];
    for (let i = 0; i < size; i++) {
      const o = present[i] ? offsets[i] : defOff;
      if (long) dv.setUint32(at, o, true); else dv.setUint16(at, o & 0xffff, true);
      at += align;
    }
  }
  if (needWidths) {
    for (let c = first; c <= last; c++) {
      const e = p.byCode.get(c);
      out[at++] = e ? e.width : defWidth;
    }
  }
  return out;
}
