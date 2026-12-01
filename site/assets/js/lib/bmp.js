// Read the skin's BMP images: 1-bit (drawn in the viewport's colours, as
// Rockbox does) and 32-bit with alpha.

export function parseBmp(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d) throw new Error('not a BMP file');
  const dataAt = dv.getUint32(10, true);
  const hdr = dv.getUint32(14, true);
  const w = dv.getInt32(18, true);
  const rawH = dv.getInt32(22, true);
  const h = Math.abs(rawH);
  const bpp = dv.getUint16(28, true);
  const compression = dv.getUint32(30, true);
  const stride = (((w * bpp + 31) >> 5) << 2);
  const rowAt = (y) => dataAt + (rawH < 0 ? y : h - 1 - y) * stride;

  if (bpp === 1) {
    // Ink is the darker of the two palette entries
    const pal = 14 + hdr;
    const lum = (i) => (pal + i * 4 + 2 < dataAt ? bytes[pal + i * 4] + bytes[pal + i * 4 + 1] + bytes[pal + i * 4 + 2] : 765);
    const inkBit = lum(1) < lum(0) ? 1 : 0;
    const ink = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const at = rowAt(y);
      for (let x = 0; x < w; x++) {
        const bit = (bytes[at + (x >> 3)] >> (7 - (x & 7))) & 1;
        ink[y * w + x] = bit === inkBit ? 1 : 0;
      }
    }
    return { w, h, ink };
  }
  if (bpp === 24 || bpp === 32) {
    const n = bpp >> 3;
    // BI_BITFIELDS: channel masks follow the 40-byte header
    let shifts = [16, 8, 0, 24];
    if (compression === 3 && bpp === 32) {
      shifts = [0, 1, 2, 3].map((i) => {
        const m = dv.getUint32(54 + i * 4, true);
        return m ? Math.log2(m & -m) | 0 : -1;
      });
    }
    const rgba = new Uint8ClampedArray(w * h * 4);
    let anyAlpha = false;
    for (let y = 0; y < h; y++) {
      const at = rowAt(y);
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        if (n === 3) {
          rgba[o] = bytes[at + x * 3 + 2]; rgba[o + 1] = bytes[at + x * 3 + 1]; rgba[o + 2] = bytes[at + x * 3]; rgba[o + 3] = 255;
        } else {
          const v = dv.getUint32(at + x * 4, true);
          for (let c = 0; c < 4; c++) rgba[o + c] = shifts[c] < 0 ? 255 : (v >>> shifts[c]) & 255;
          if (rgba[o + 3]) anyAlpha = true;
        }
      }
    }
    if (n === 4 && !anyAlpha) for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
    return { w, h, rgba };
  }
  throw new Error(`unsupported BMP depth: ${bpp}`);
}
