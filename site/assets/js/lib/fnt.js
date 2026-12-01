// Read Rockbox .fnt files (version RB12): the header, and glyphs for the
// preview. Both kinds: 1-bit (from BDF, rotated) and 4-bit anti-aliased.

export function parseFnt(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RB12') throw new Error('not a Rockbox .fnt (RB12) file');
  const f = {
    maxwidth: dv.getUint16(4, true), height: dv.getUint16(6, true), ascent: dv.getUint16(8, true),
    depth: dv.getUint16(10, true), first: dv.getUint32(12, true), def: dv.getUint32(16, true),
    size: dv.getUint32(20, true), nbits: dv.getUint32(24, true),
    noffset: dv.getUint32(28, true), nwidth: dv.getUint32(32, true),
  };
  const long = f.nbits >= 0xffdb;
  const align = long ? 4 : 2;
  let pos = 36 + f.nbits;
  pos += (align - (pos % align)) % align;
  const offPos = pos;
  const widPos = pos + f.noffset * align;
  const bands = (f.height + 7) >> 3;
  f.width = (cp) => {
    const i = cp - f.first;
    if (i < 0 || i >= f.size) return f.width(f.def);
    return f.nwidth ? bytes[widPos + i] : f.maxwidth;
  };
  const offset = (i) => {
    if (!f.noffset) return f.depth ? i * ((f.maxwidth * f.height + 1) >> 1) : i * f.maxwidth * bands;
    return long ? dv.getUint32(offPos + i * 4, true) : dv.getUint16(offPos + i * 2, true);
  };
  /** {w, h, a}: a = w*h coverage bytes (0-255). Missing: the default glyph. */
  f.glyph = (cp) => {
    let i = cp - f.first;
    if (i < 0 || i >= f.size) i = f.def - f.first;
    const w = f.nwidth ? bytes[widPos + i] : f.maxwidth;
    const h = f.height;
    const a = new Uint8Array(w * h);
    const at = 36 + offset(i);
    if (f.depth) { // 4-bit, row by row, low nibble first; 15 = background
      for (let p = 0; p < w * h; p++) {
        const v = (bytes[at + (p >> 1)] >> ((p & 1) * 4)) & 15;
        a[p] = (15 - v) * 17;
      }
    } else {
      for (let b = 0; b < bands; b++) {
        for (let j = 0; j < w; j++) {
          const byte = bytes[at + b * w + j];
          for (let r = 0; r < 8 && b * 8 + r < h; r++) if (byte & (1 << r)) a[(b * 8 + r) * w + j] = 255;
        }
      }
    }
    return { w, h, a };
  };
  /** Widest advance of the printable ASCII characters. */
  f.asciiWidth = () => {
    let m = 0;
    for (let c = 32; c < 127; c++) m = Math.max(m, f.width(c));
    return m;
  };
  return f;
}
