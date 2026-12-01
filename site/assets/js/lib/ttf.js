// The smooth fonts: TTF/OTF to Rockbox .fnt through tools/ttf2fnt, a Rust
// port of Rockbox's convttf compiled to WebAssembly. This is its JS side.

/** Instantiate the module from its bytes (ArrayBuffer or Uint8Array). */
export async function loadTtf2fnt(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  return new Ttf2fnt(instance.exports);
}

class Ttf2fnt {
  constructor(x) { this.x = x; }

  /** Open a font file. The bytes are copied into the module. */
  open(bytes) {
    const ptr = this.x.alloc(bytes.length);
    new Uint8Array(this.x.memory.buffer, ptr, bytes.length).set(bytes);
    const handle = this.x.font_new(ptr, bytes.length); // takes the buffer over
    if (!handle) throw new Error('not a TrueType or OpenType font');
    return new TtfFace(this.x, handle);
  }
}

class TtfFace {
  constructor(x, handle) { this.x = x; this.handle = handle; }

  /** Line height and ascent at convttf's -p size. */
  metrics(px) {
    const v = this.x.font_metrics(this.handle, px);
    return { h: v & 0xffff, ascent: v >>> 16 };
  }

  /** Glyph cells for code points: [{w, h, a}] (w 0: the font lacks it). */
  glyphs(px, codes) {
    const { h } = this.metrics(px);
    const ptr = this.x.alloc(codes.length * 4);
    new Uint32Array(this.x.memory.buffer, ptr, codes.length).set(codes);
    const len = this.x.font_glyphs(this.handle, px, ptr, codes.length);
    this.x.dealloc(ptr, codes.length * 4);
    const out = new Uint8Array(this.x.memory.buffer, this.x.font_out(this.handle), len);
    const res = [];
    let at = 0;
    for (let i = 0; i < codes.length; i++) {
      const w = out[at++];
      const a = new Uint8Array(w * h);
      for (let p = 0; p < w * h; p++) a[p] = (15 - out[at + p]) * 17; // stored 15 = background
      at += w * h;
      res.push({ w, h, a });
    }
    return res;
  }

  /** The whole font as a .fnt file: `convttf -p px -l 65535`. */
  fnt(px) {
    const len = this.x.font_fnt(this.handle, px, 65535);
    if (!len) throw new Error('the font has no glyphs to convert');
    return new Uint8Array(this.x.memory.buffer, this.x.font_out(this.handle), len).slice();
  }

  free() { this.x.font_free(this.handle); this.handle = 0; }
}
