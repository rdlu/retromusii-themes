//! TTF/OTF to Rockbox `.fnt`, for the theme builder's smooth fonts.
//!
//! A port of Rockbox's `tools/convttf.c` (GPL-2.0-or-later) as it is run by
//! `tools/variants.py`: `convttf -p <px> -l 65535`. Same header, metrics and
//! glyph cells (4-bit anti-aliased, full line height, glyphs packed at
//! their ink width with digits kept equally wide). The outlines are
//! rasterised unhinted, where convttf's FreeType hints them, so glyph
//! edges differ slightly from a convttf build.
//!
//! Built as a plain `cdylib` for wasm32-unknown-unknown: the exports below
//! are the whole interface, called from `site/assets/js/lib/ttf.js`.

use ab_glyph_rasterizer::{point, Rasterizer};
use ttf_parser::{Face, GlyphId, OutlineBuilder};

/// convttf's default resolution: `-p` is a size in points at 60 dpi.
const DPI: f64 = 60.0;

pub struct Font {
    data: Vec<u8>,
    out: Vec<u8>,
}

/// Line metrics at one pixel size, as FreeType gives them to convttf.
#[derive(Clone, Copy, Debug)]
pub struct Scaled {
    pub scale: f64,
    pub ascent: i32,
    pub height: i32,
}

enum Seg {
    Move(f32, f32),
    Line(f32, f32),
    Quad(f32, f32, f32, f32),
    Cubic(f32, f32, f32, f32, f32, f32),
    Close,
}

struct Collector {
    scale: f64,
    segs: Vec<Seg>,
    min: (f32, f32),
    max: (f32, f32),
}

impl Collector {
    /// Scale to pixels, on FreeType's 1/64 px grid.
    fn p(&mut self, x: f32, y: f32) -> (f32, f32) {
        let q = |v: f32, s: f64| ((v as f64 * s * 64.0).round() / 64.0) as f32;
        let (x, y) = (q(x, self.scale), q(y, self.scale));
        self.min = (self.min.0.min(x), self.min.1.min(y));
        self.max = (self.max.0.max(x), self.max.1.max(y));
        (x, y)
    }
}

impl OutlineBuilder for Collector {
    fn move_to(&mut self, x: f32, y: f32) {
        let (x, y) = self.p(x, y);
        self.segs.push(Seg::Move(x, y));
    }
    fn line_to(&mut self, x: f32, y: f32) {
        let (x, y) = self.p(x, y);
        self.segs.push(Seg::Line(x, y));
    }
    fn quad_to(&mut self, x1: f32, y1: f32, x: f32, y: f32) {
        let (x1, y1) = self.p(x1, y1);
        let (x, y) = self.p(x, y);
        self.segs.push(Seg::Quad(x1, y1, x, y));
    }
    fn curve_to(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, x: f32, y: f32) {
        let (x1, y1) = self.p(x1, y1);
        let (x2, y2) = self.p(x2, y2);
        let (x, y) = self.p(x, y);
        self.segs.push(Seg::Cubic(x1, y1, x2, y2, x, y));
    }
    fn close(&mut self) {
        self.segs.push(Seg::Close);
    }
}

/// A rendered glyph: coverage (0-255) of its ink box, and where the box sits.
struct Ink {
    w: usize,
    h: usize,
    top: i32,     // rows from the baseline up to the box's top edge
    left: i32,    // FreeType's horiBearingX, in whole pixels
    advance: i32, // rounded advance
    cov: Vec<u8>,
}

pub fn scaled(face: &Face, px: u32) -> Scaled {
    let upem = face.units_per_em() as f64;
    // FT_Set_Char_Size(0, px << 6, 60, 60): a 26.6 pixel size
    let size = ((px as i64 * 64 * DPI as i64 + 36) / 72) as f64 / 64.0;
    let (asc, desc) = (face.ascender() as f64, face.descender() as f64);
    // Unhinted line metrics: the ascender rounds up, the descender down
    let scale = size / upem;
    let a = (asc * scale).ceil() as i32;
    let d = (desc * scale).floor() as i32;
    Scaled { scale, ascent: a, height: a - d }
}

fn render(face: &Face, gid: GlyphId, s: &Scaled) -> Ink {
    let advance = (face.glyph_hor_advance(gid).unwrap_or(0) as f64 * s.scale + 0.5).floor() as i32;
    let mut c = Collector {
        scale: s.scale,
        segs: Vec::new(),
        min: (f32::MAX, f32::MAX),
        max: (f32::MIN, f32::MIN),
    };
    let empty = Ink { w: 0, h: 0, top: 0, left: 0, advance, cov: Vec::new() };
    if face.outline_glyph(gid, &mut c).is_none() || c.segs.is_empty() {
        return empty;
    }
    let (x0, y0) = (c.min.0.floor(), c.min.1.floor());
    let (x1, y1) = (c.max.0.ceil(), c.max.1.ceil());
    let (w, h) = ((x1 - x0) as usize, (y1 - y0) as usize);
    if w == 0 || h == 0 || w > 1024 || h > 1024 {
        return empty;
    }
    let mut r = Rasterizer::new(w, h);
    let t = |x: f32, y: f32| point(x - x0, y1 - y);
    let (mut start, mut cur) = (point(0.0, 0.0), point(0.0, 0.0));
    for seg in &c.segs {
        match *seg {
            Seg::Move(x, y) => {
                start = t(x, y);
                cur = start;
            }
            Seg::Line(x, y) => {
                let p = t(x, y);
                r.draw_line(cur, p);
                cur = p;
            }
            Seg::Quad(a, b, x, y) => {
                let p = t(x, y);
                r.draw_quad(cur, t(a, b), p);
                cur = p;
            }
            Seg::Cubic(a, b, cx, cy, x, y) => {
                let p = t(x, y);
                r.draw_cubic(cur, t(a, b), t(cx, cy), p);
                cur = p;
            }
            Seg::Close => {
                if cur != start {
                    r.draw_line(cur, start);
                }
                cur = start;
            }
        }
    }
    let mut cov = vec![0u8; w * h];
    r.for_each_pixel(|i, a| cov[i] = (a.clamp(0.0, 1.0) * 255.0 + 0.5) as u8);
    Ink { w, h, top: y1 as i32, left: x0 as i32, advance, cov }
}

/// convttf's check_digit_width: the digits' common advance, or 0.
fn digit_width(face: &Face, s: &Scaled) -> i32 {
    let mut last = -1;
    for ch in '0'..='9' {
        let Some(gid) = face.glyph_index(ch) else { return 0 };
        let ink = render(face, gid, s);
        if (last != -1 && last != ink.advance) || ink.left < 0 {
            return 0;
        }
        last = ink.advance;
    }
    last.max(0)
}

/// convttf's glyph_width: the ink width, or the advance of a blank glyph.
fn glyph_width(code: u32, ink: &Ink, digit_w: i32) -> i32 {
    if (0x30..=0x39).contains(&code) && digit_w != 0 {
        return digit_w;
    }
    if ink.w == 0 { ink.advance } else { ink.w as i32 }
}

/// One glyph as a `w` x `height` cell of 4-bit values, 15 = background
/// (the .fnt convention), appended to `cell`. Returns w (0: no glyph).
fn cell(face: &Face, code: u32, s: &Scaled, digit_w: i32, cell: &mut Vec<u8>) -> i32 {
    let Some(gid) = char::from_u32(code).and_then(|c| face.glyph_index(c)).filter(|g| g.0 != 0) else {
        return 0;
    };
    let ink = render(face, gid, s);
    let w = glyph_width(code, &ink, digit_w).min(255);
    if w <= 0 {
        return 0;
    }
    let (w, h) = (w as usize, s.height.max(0) as usize);
    let base = cell.len();
    cell.resize(base + w * h, 15);
    // centre a glyph narrower than its cell (the digits)
    let mut off = w as i32 - ink.w as i32;
    if off > 1 {
        off /= 2;
    }
    let off = off.max(0) as usize;
    let start_y = s.ascent - ink.top;
    for row in 0..ink.h {
        let y = row as i32 + start_y;
        if y < 0 || y >= h as i32 {
            continue;
        }
        for col in 0..ink.w {
            if col + off >= w {
                break;
            }
            let v = 0xff - ink.cov[row * ink.w + col] as u32;
            cell[base + w * y as usize + col + off] = ((v + 8) / 17) as u8;
        }
    }
    w as i32
}

fn pack(cells: &[u8], out: &mut Vec<u8>) {
    for pair in cells.chunks(2) {
        out.push(pair[0] | (pair.get(1).copied().unwrap_or(0) << 4));
    }
}

/// The whole font as a Rockbox .fnt (version RB12, depth 1 = 4-bit).
pub fn fnt(data: &[u8], px: u32, limit: u32) -> Option<Vec<u8>> {
    let face = Face::parse(data, 0).ok()?;
    let s = scaled(&face, px);
    let digit_w = digit_width(&face, &s);
    let limit = limit.min(0xFFFF);

    let mut glyphs: Vec<(u32, u32, u8)> = Vec::new(); // code, offset, width
    let mut bits: Vec<u8> = Vec::new();
    let mut maxwidth = 1;
    let mut buf = Vec::new();
    for code in 0..=limit {
        buf.clear();
        let w = cell(&face, code, &s, digit_w, &mut buf);
        if w == 0 {
            continue;
        }
        maxwidth = maxwidth.max(w);
        glyphs.push((code, bits.len() as u32, w as u8));
        pack(&buf, &mut bits);
    }
    let (first, last) = (glyphs.first()?.0, glyphs.last()?.0);
    let size = (last - first + 1) as usize;
    // characters the font lacks show the default one: the first
    let mut offsets = vec![glyphs[0].1; size];
    let mut widths = vec![glyphs[0].2; size];
    for &(code, off, w) in &glyphs {
        offsets[(code - first) as usize] = off;
        widths[(code - first) as usize] = w;
    }

    let nbits = bits.len() as u32;
    let long = nbits >= 0xFFDB;
    let mut out = Vec::with_capacity(36 + bits.len() + size * 5 + 4);
    out.extend_from_slice(b"RB12");
    for v in [maxwidth as u16, s.height as u16, s.ascent as u16, 1] {
        out.extend_from_slice(&v.to_le_bytes());
    }
    for v in [first, first, size as u32, nbits, size as u32, size as u32] {
        out.extend_from_slice(&v.to_le_bytes());
    }
    out.extend_from_slice(&bits);
    let align = if long { 4 } else { 2 };
    out.resize(out.len() + (align - bits.len() % align) % align, 0);
    for off in offsets {
        if long {
            out.extend_from_slice(&off.to_le_bytes());
        } else {
            out.extend_from_slice(&(off as u16).to_le_bytes());
        }
    }
    out.extend_from_slice(&widths);
    Some(out)
}

// ---- the wasm interface -------------------------------------------------

/// Allocate `len` bytes for the caller to fill (a font file).
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(len);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Take ownership of an `alloc`ed buffer holding a font file. Returns 0 if
/// it doesn't parse.
///
/// # Safety
/// `ptr` must come from `alloc(len)` and be fully written.
#[no_mangle]
pub unsafe extern "C" fn font_new(ptr: *mut u8, len: usize) -> *mut Font {
    let data = Vec::from_raw_parts(ptr, len, len);
    if Face::parse(&data, 0).is_err() {
        return std::ptr::null_mut();
    }
    Box::into_raw(Box::new(Font { data, out: Vec::new() }))
}

/// # Safety
/// `f` must come from `font_new` and not be used afterwards.
#[no_mangle]
pub unsafe extern "C" fn font_free(f: *mut Font) {
    if !f.is_null() {
        drop(Box::from_raw(f));
    }
}

/// Line height in the low 16 bits, ascent in the high 16, at `px`.
///
/// # Safety
/// `f` must be a live pointer from `font_new`.
#[no_mangle]
pub unsafe extern "C" fn font_metrics(f: *const Font, px: u32) -> u32 {
    let face = Face::parse(&(*f).data, 0).unwrap();
    let s = scaled(&face, px);
    (s.height.max(0) as u32 & 0xFFFF) | ((s.ascent.max(0) as u32 & 0xFFFF) << 16)
}

/// Render the glyphs of `n` code points (u32s at `codes`) for the preview.
/// The result, at `font_out`, is per code point: width (u8, 0 = the font
/// lacks it), then width x height bytes, 0 = ink to 15 = background.
///
/// # Safety
/// `f` must be a live pointer from `font_new`; `codes` must hold `n` u32s.
#[no_mangle]
pub unsafe extern "C" fn font_glyphs(f: *mut Font, px: u32, codes: *const u32, n: usize) -> usize {
    let font = &mut *f;
    let face = Face::parse(&font.data, 0).unwrap();
    let s = scaled(&face, px);
    let digit_w = digit_width(&face, &s);
    let mut out = std::mem::take(&mut font.out);
    out.clear();
    for &code in std::slice::from_raw_parts(codes, n) {
        let at = out.len();
        out.push(0);
        out[at] = cell(&face, code, &s, digit_w, &mut out) as u8;
    }
    font.out = out;
    font.out.len()
}

/// Convert the whole font (code points up to `limit`) to a .fnt, left at
/// `font_out`. Returns its length, 0 on failure.
///
/// # Safety
/// `f` must be a live pointer from `font_new`.
#[no_mangle]
pub unsafe extern "C" fn font_fnt(f: *mut Font, px: u32, limit: u32) -> usize {
    let font = &mut *f;
    font.out = fnt(&font.data, px, limit).unwrap_or_default();
    font.out.len()
}

/// # Safety
/// `f` must be a live pointer from `font_new`.
#[no_mangle]
pub unsafe extern "C" fn font_out(f: *const Font) -> *const u8 {
    (*f).out.as_ptr()
}

/// # Safety
/// `ptr` must come from `alloc(len)` and not have been given to `font_new`.
#[no_mangle]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    drop(Vec::from_raw_parts(ptr, 0, len));
}
