// A small Rockbox skin renderer for the theme builder's preview: it draws
// the generated .wps and .sbs themselves, with the generated fonts, so the
// preview shows what the files say rather than a mock-up of it.
//
// It knows the tags RetroMusii uses, not the whole skin language. Screens
// are 480x800 RGBA buffers, with no DOM involved, so node can render too.

export const LCD_W = 480;
export const LCD_H = 800;

// Tags that take no line of their own: a skin line holding only these
// doesn't move the text down.
// (%vz is the R1 build's visualizer over the album art: off by default, so
// the preview leaves the art as it is.)
const SILENT = new Set(['wd', 'X', 'Fl', 'xl', 'xd', 'T', 'Vf', 'Vb', 'Vd', 'VI', 'Cl', 'Cd', 'pb', 'pL', 'pR', 'vz']);
// Longest names first, so %ss isn't read as %s
const TAGS = ['Vl', 'Vi', 'Vd', 'VI', 'Vf', 'Vb', 'Vs', 'Fl', 'xl', 'xd', 'wd', 'mh', 'mp', 'mm', 'al', 'ac', 'ar',
  'pp', 'pe', 'pv', 'pb', 'pL', 'pR', 'pc', 'pt', 'ps', 'Sx', 'ss', 'cH', 'cM', 'cl', 'cp', 'cf', 'cu', 'cb', 'cd', 'cs',
  'bl', 'bc', 'Cl', 'Cd', 'vz', 'ly', 'ia', 'it', 'id', 'iy', 'ig', 'pn', 'fc', 'fb', 'Lt', 'lh', 'if',
  'V', 'X', 'T', 's', 't'];
const ESCAPES = '%<>|(),#;';

// ---- parsing ------------------------------------------------------------

/** Parse skin text from position i until one of the stop characters. */
function parse(src, i, stops) {
  const out = [];
  let text = '';
  const flush = () => { if (text) { out.push({ text }); text = ''; } };
  while (i < src.length) {
    const ch = src[i];
    if (stops.includes(ch)) break;
    if (ch === '#') { i = src.length; break; } // a comment runs to the end of the line
    if (ch !== '%') { text += ch; i++; continue; }
    const next = src[i + 1];
    if (next !== undefined && ESCAPES.includes(next)) { text += next; i += 2; continue; }
    flush();
    i++;
    const cond = src[i] === '?';
    if (cond) i++;
    const name = TAGS.find((t) => src.startsWith(t, i));
    if (!name) throw new Error(`skin tag not supported by the preview: %${src.slice(i, i + 2)}`);
    i += name.length;
    const el = { tag: name, args: [] };
    if (src[i] === '(') {
      // arguments: raw strings, split on top-level commas
      let depth = 0, arg = '';
      for (i++; i < src.length; i++) {
        const c = src[i];
        if (c === '%' && i + 1 < src.length) { arg += c + src[++i]; continue; }
        if (c === '(') depth++;
        if (c === ')') { if (depth === 0) break; depth--; }
        if (c === ',' && depth === 0) { el.args.push(arg.trim()); arg = ''; continue; }
        arg += c;
      }
      el.args.push(arg.trim());
      i++;
    }
    if (cond) {
      if (src[i] !== '<') throw new Error(`%?${name} without <...>`);
      el.branches = [];
      do {
        const r = parse(src, i + 1, '|>');
        el.branches.push(r.out);
        i = r.i;
      } while (src[i] === '|');
      i++; // the closing >
    }
    out.push(el);
  }
  flush();
  return { out, i };
}

/** Split a skin into viewports, each with its parsed lines. */
export function parseSkin(source) {
  const skin = { fonts: {}, images: {}, viewports: [{ kind: 'default', args: [], lines: [] }] };
  for (const raw of source.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    let els = parse(line, 0, '').out;
    const first = els[0];
    if (first && ['V', 'Vl', 'Vi'].includes(first.tag) && !first.branches) {
      const labelled = first.tag !== 'V';
      skin.viewports.push({
        kind: first.tag, label: labelled ? first.args[0] : null,
        args: labelled ? first.args.slice(1) : first.args, lines: [],
      });
      els = els.slice(1);
    }
    for (const el of els) {
      if (el.tag === 'Fl') skin.fonts[el.args[0]] = el.args[1];
      if (el.tag === 'xl') {
        skin.images[el.args[0]] = { file: el.args[1], x: +el.args[2] || 0, y: +el.args[3] || 0, frames: +el.args[4] || 1 };
      }
    }
    if (els.length) skin.viewports[skin.viewports.length - 1].lines.push(els);
  }
  return skin;
}

// ---- drawing ------------------------------------------------------------

export function hexRgb(hex) {
  const v = parseInt(hex, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export class Screen {
  constructor(w = LCD_W, h = LCD_H) {
    this.w = w; this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
    this.fill(0, 0, w, h, [0, 0, 0]);
  }

  fill(x, y, w, h, [r, g, b]) {
    const x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
    for (let py = Math.max(0, y); py < y1; py++) {
      for (let px = Math.max(0, x); px < x1; px++) {
        const o = (py * this.w + px) * 4;
        this.data[o] = r; this.data[o + 1] = g; this.data[o + 2] = b; this.data[o + 3] = 255;
      }
    }
  }

  /** Blend a colour at coverage a (0-255), inside the clip rectangle. */
  blend(x, y, [r, g, b], a, clip) {
    if (x < clip.x || y < clip.y || x >= clip.x + clip.w || y >= clip.y + clip.h) return;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const o = (y * this.w + x) * 4, d = this.data;
    if (a >= 255) { d[o] = r; d[o + 1] = g; d[o + 2] = b; return; }
    d[o] += ((r - d[o]) * a) / 255; d[o + 1] += ((g - d[o + 1]) * a) / 255; d[o + 2] += ((b - d[o + 2]) * a) / 255;
  }

  /** Part of an image at (dx, dy). 1-bit images are drawn solid: ink in fg, the rest in bg. */
  image(img, sx, sy, sw, sh, dx, dy, fg, bg, clip) {
    sw = Math.min(sw, img.w - sx); sh = Math.min(sh, img.h - sy);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const p = (sy + y) * img.w + sx + x;
        if (img.ink) this.blend(dx + x, dy + y, img.ink[p] ? fg : bg, 255, clip);
        else this.blend(dx + x, dy + y, [img.rgba[p * 4], img.rgba[p * 4 + 1], img.rgba[p * 4 + 2]], img.rgba[p * 4 + 3], clip);
      }
    }
  }

  textWidth(font, str) {
    let w = 0;
    for (const ch of str) w += font.glyph(ch.codePointAt(0)).w;
    return w;
  }

  text(font, str, x, y, color, clip) {
    for (const ch of str) {
      const g = font.glyph(ch.codePointAt(0));
      if (x + g.w > clip.x && x < clip.x + clip.w) {
        for (let r = 0; r < g.h; r++) {
          for (let c = 0; c < g.w; c++) {
            const a = g.a[r * g.w + c];
            if (a) this.blend(x + c, y + r, color, a, clip);
          }
        }
      }
      x += g.w;
    }
    return x;
  }
}

// ---- the player's state, as the skin sees it -----------------------------

export const SAMPLE = {
  hold: false,        // the lock switch
  status: 2,          // %mp: 1 stop, 2 play, 3 pause, 4 fast forward, 5 rewind
  shuffle: true,
  repeat: 2,          // %mm: 1 off, 2 all, 3 one, 4 shuffle, 5 A-B
  track: 7, tracks: 13,
  hour: 21, minute: 47, clock24: true,
  weekday: 2, month: 'Dec', day: 1, // %cu: 1 = Monday
  battery: 84, charging: false,
  codec: 7,           // %fc: FLAC
  bitrate: 912,
  volume: -24.5, volumeFill: 0.42,
  elapsed: '1:24', total: '3:52', progress: 0.36,
  peakL: 0.82, peakR: 0.74,
  artist: 'Night Drive Club', title: 'Square Pixels', album: 'Whole Numbers', year: '2025',
  genre: 'Synthwave', playlist: 'Late Night',
  lyrics: true,       // %ly: the track has lyrics (the fork's tag)
  listTitle: 'Rockbox',
  screen: 1,          // %cs: 1 menus, 21 USB
};

const two = (n) => String(n).padStart(2, '0');

/** A tag's value: text for display, and a number or flag for conditionals. */
function value(el, st, ctx) {
  const a = el.args;
  switch (el.tag) {
    case 'mh': return { flag: st.hold };
    case 'mp': return { num: st.status, text: String(st.status) };
    case 'mm': return { num: st.repeat };
    case 'ps': return { flag: st.shuffle };
    case 'ly': return { flag: st.lyrics };
    case 'pp': return { text: String(st.track), num: st.track };
    case 'pe': return { text: String(st.tracks), num: st.tracks };
    case 'pc': return { text: st.elapsed };
    case 'pt': return { text: st.total };
    case 'pv': return { text: st.volume.toFixed(1), num: st.volume };
    case 'cH': return { text: two(st.hour) };
    case 'cl': return { text: String(st.hour % 12 || 12) };
    case 'cM': return { text: two(st.minute) };
    case 'cp': return { text: st.hour < 12 ? 'AM' : 'PM' };
    case 'cf': return { flag: st.clock24 };
    case 'cu': return { num: st.weekday };
    case 'cb': return { text: st.month };
    case 'cd': return { text: two(st.day) };
    case 'cs': return { num: st.screen };
    case 'bl': return { text: String(st.battery), num: st.battery };
    case 'bc': return { flag: st.charging };
    case 'fc': return { num: st.codec };
    case 'fb': return { text: String(st.bitrate), num: st.bitrate };
    case 'ia': return { text: st.artist, flag: !!st.artist };
    case 'it': return { text: st.title, flag: !!st.title };
    case 'id': return { text: st.album, flag: !!st.album };
    case 'iy': return { text: st.year, flag: !!st.year };
    case 'ig': return { text: st.genre, flag: !!st.genre };
    case 'pn': return { text: st.playlist, flag: !!st.playlist };
    case 'Lt': return { text: st.listTitle, flag: !!st.listTitle };
    case 'lh': return { flag: false };
    case 'Sx': return { text: a[0] };
    case 'ss': return { text: [...evalText(a[2], st, ctx)].slice(+a[0], +a[0] + +a[1]).join('') };
    default: return {};
  }
}

function evalText(raw, st, ctx) {
  let s = '';
  for (const el of parse(raw, 0, '').out) s += el.text ?? value(el, st, ctx).text ?? '';
  return s;
}

function pickBranch(el, st, ctx) {
  const n = el.branches.length;
  if (el.tag === 'if') {
    const [lhs, op, rhs] = el.args;
    const l = value(parse(lhs, 0, '').out[0], st, ctx).num;
    const r = parseFloat(rhs);
    const ok = { '=': l === r, '!=': l !== r, '>': l > r, '>=': l >= r, '<': l < r, '<=': l <= r }[op];
    return ok ? 0 : 1;
  }
  const v = value(el, st, ctx);
  if (v.flag !== undefined) return v.flag ? 0 : 1;
  if (v.num !== undefined) return Math.max(0, Math.min(n - 1, v.num - 1));
  return n - 1;
}

/** Geometry of a viewport: '-' is the default, negative x or y count from the far edge. */
function geometry(args) {
  const num = (s, d) => (s === undefined || s === '-' ? d : parseInt(s, 10));
  let x = num(args[0], 0), y = num(args[1], 0);
  if (x < 0) x += LCD_W;
  if (y < 0) y += LCD_H;
  const w = num(args[2], LCD_W - x), h = num(args[3], LCD_H - y);
  return { x, y, w, h, font: num(args[4], 1) };
}

function drawBar(scr, vp, colors, el, fraction, res) {
  const a = el.args;
  const num = (s, d) => (s === undefined || s === '-' ? d : parseInt(s, 10));
  const x = vp.x + num(a[0], 0), y = vp.y + num(a[1], 0), w = num(a[2], vp.w), h = num(a[3], 6);
  let fill = null, back = null, invert = false;
  for (let i = 4; i < a.length; i++) {
    if (a[i] === 'backdrop') back = res.image(a[++i]);
    else if (a[i] === 'image') fill = res.image(a[++i]);
    else if (a[i] === 'invert') invert = true;
    else if (!fill) fill = res.image(a[i]);
  }
  if (back) scr.image(back, 0, 0, w, h, x, y, colors.fg, colors.bg, vp);
  const len = Math.round(w * Math.max(0, Math.min(1, fraction)));
  if (fill) {
    const from = invert ? w - len : 0;
    scr.image(fill, from, 0, len, h, x + from, y, colors.fg, colors.bg, vp);
  } else {
    scr.fill(x, y, len, h, colors.fg);
  }
}

/**
 * Draw a parsed skin.
 *   res.font(slot)    the font in a %Fl slot (1: the theme's own font)
 *   res.image(name)   a loaded image, by its %xl id or its file name
 *   res.art(scr, x, y, w, h)  draws the album art
 *   theme             {fg, bg}: the theme's colours, RRGGBB
 * Returns the UI viewport (where Rockbox draws its lists), if the skin
 * enabled one.
 */
export function renderSkin(scr, skin, st, res, theme) {
  const base = { fg: hexRgb(theme.fg), bg: hexRgb(theme.bg) };
  scr.fill(0, 0, scr.w, scr.h, base.bg);
  const shown = new Set();
  let ui = null, uiLabel = null;
  const uiVps = {};
  const ctx = { res };

  for (const v of skin.viewports) {
    const vp = v.kind === 'default' ? { x: 0, y: 0, w: LCD_W, h: LCD_H, font: 1 } : geometry(v.args);
    if (v.kind === 'Vi') { uiVps[v.label] = vp; continue; }
    if (v.kind === 'Vl' && !shown.has(v.label)) continue;
    const colors = { fg: base.fg, bg: base.bg };
    // viewport colours apply to the whole viewport, wherever they are set
    for (const line of v.lines) {
      for (const el of line) {
        if (el.tag === 'Vf' && el.args[0] !== '-') colors.fg = hexRgb(el.args[0]);
        if (el.tag === 'Vb' && el.args[0] !== '-') colors.bg = hexRgb(el.args[0]);
      }
    }
    if (v.kind !== 'default') scr.fill(vp.x, vp.y, vp.w, vp.h, colors.bg);
    const font = res.font(vp.font);
    let row = 0;

    for (const line of v.lines) {
      const parts = { l: '', c: '', r: '' };
      let align = 'l', invert = false, takesRow = false;
      const run = (els) => {
        for (const el of els) {
          if (el.text !== undefined) { parts[align] += el.text; takesRow = true; continue; }
          if (el.branches) { takesRow = true; run(el.branches[pickBranch(el, st, ctx)] || []); continue; }
          if (!SILENT.has(el.tag) && !(el.args.length && ['pv'].includes(el.tag))) takesRow = true;
          switch (el.tag) {
            case 'al': align = 'l'; break;
            case 'ac': align = 'c'; break;
            case 'ar': align = 'r'; break;
            case 'Vs': invert = el.args[0] === 'invert'; break;
            case 'Vd': shown.add(el.args[0]); break;
            case 'VI': uiLabel = el.args[0]; break;
            case 'xd': {
              // %xd(id), %xd(id, frame) or the old %xd(Ia): id I, frame a
              let id = el.args[0], frame = 1;
              if (el.args.length > 1) frame = parseInt(evalText(el.args[1], st, ctx), 10) || 1;
              else if (!skin.images[id] && skin.images[id.slice(0, -1)]) {
                frame = id.charCodeAt(id.length - 1) - 96;
                id = id.slice(0, -1);
              }
              const def = skin.images[id], img = res.image(id);
              if (def && img) {
                const fh = img.h / def.frames;
                scr.image(img, 0, (frame - 1) * fh, img.w, fh, vp.x + def.x, vp.y + def.y, colors.fg, colors.bg, vp);
              }
              break;
            }
            case 'Cl': ctx.art = el.args.map((s) => parseInt(s, 10)); break;
            case 'Cd': if (ctx.art) res.art(scr, vp.x + ctx.art[0], vp.y + ctx.art[1], ctx.art[2], ctx.art[3]); break;
            // the fork's visualizer: the page animates it (lib/viz.js)
            case 'vz': if (ctx.art) res.viz?.({ x: vp.x + ctx.art[0], y: vp.y + ctx.art[1], w: ctx.art[2], h: ctx.art[3] }); break;
            case 'pb': if (el.args.length) drawBar(scr, vp, colors, el, st.progress, res); break;
            case 'pL': drawBar(scr, vp, colors, el, st.peakL, res); break;
            case 'pR': drawBar(scr, vp, colors, el, st.peakR, res); break;
            case 'pv':
              if (el.args.length) { drawBar(scr, vp, colors, el, st.volumeFill, res); break; }
              parts[align] += value(el, st, ctx).text; break;
            default: {
              const t = value(el, st, ctx).text;
              if (t !== undefined) parts[align] += t;
            }
          }
        }
      };
      run(line);
      if (!takesRow) continue;
      const y = vp.y + row * font.h;
      row++;
      if (y >= vp.y + vp.h) continue;
      let color = colors.fg;
      if (invert) { scr.fill(vp.x, y, vp.w, Math.min(font.h, vp.y + vp.h - y), colors.fg); color = colors.bg; }
      if (parts.l) scr.text(font, parts.l, vp.x, y, color, vp);
      if (parts.c) {
        const w = scr.textWidth(font, parts.c);
        scr.text(font, parts.c, vp.x + Math.max(0, (vp.w - w) >> 1), y, color, vp);
      }
      if (parts.r) {
        const w = scr.textWidth(font, parts.r);
        scr.text(font, parts.r, vp.x + Math.max(0, vp.w - w), y, color, vp);
      }
    }
    if (uiLabel && uiVps[uiLabel]) ui = uiVps[uiLabel];
  }
  if (uiLabel && uiVps[uiLabel]) ui = uiVps[uiLabel];
  return ui;
}

// Rockbox's main menu on the R1, with each entry's place in the iconset
export const MENU = [
  ['Resume Playback', 25], ['Database', 0], ['Playlists', 2], ['Recent Bookmarks', 10], ['Bluetooth', 28],
  ['Settings', 23], ['Files', 29], ['Plugins', 9], ['System', 24],
];

/**
 * Draw a list the way Rockbox does in the UI viewport: an icon and a line
 * of text per item, a bar on the selected one, a separator under each.
 */
export function renderList(scr, vp, { font, items = MENU, selected = 0, lineH, icons, iconH = 32, fg, bg, selBar, selText, separator = 1, sepColor = '848284' }) {
  const colors = { fg: hexRgb(fg), bg: hexRgb(bg), bar: hexRgb(selBar), barText: hexRgb(selText), sep: hexRgb(sepColor) };
  const iconW = icons ? icons.w + 2 : 0;
  const n = Math.floor(vp.h / lineH);
  for (let i = 0; i < Math.min(n, items.length); i++) {
    const y = vp.y + i * lineH;
    const sel = i === selected;
    const text = sel ? colors.barText : colors.fg;
    const back = sel ? colors.bar : colors.bg;
    if (sel) scr.fill(vp.x, y, vp.w, lineH, colors.bar);
    if (icons) {
      scr.image(icons, 0, items[i][1] * iconH, icons.w, iconH, vp.x + 1, y + ((lineH - iconH) >> 1), text, back, vp);
    }
    scr.text(font, items[i][0], vp.x + iconW, y + ((lineH - font.h) >> 1), text, vp);
    if (separator) scr.fill(vp.x, y + lineH - separator, vp.w, separator, colors.sep);
  }
}

/** A stand-in album cover: a record in its sleeve, tinted with the accent. */
export function drawArt(scr, x, y, w, h, accent = 'FFFFFF') {
  const acc = hexRgb(accent);
  const cx = x + w / 2, cy = y + h / 2, R = Math.min(w, h) * 0.36;
  const clip = { x, y, w, h };
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const t = (px + py) / (w + h);
      let c = [28 + 30 * t, 30 + 34 * t, 38 + 44 * t];
      const d = Math.hypot(x + px + 0.5 - cx, y + py + 0.5 - cy);
      if (d < R) {
        const groove = Math.floor(d / 6) % 2 ? 14 : 22;
        c = [groove, groove, groove + 2];
        if (d < R * 0.36) c = acc.map((v) => v * 0.85);
        if (d < R * 0.05) c = [20, 20, 22];
      }
      scr.blend(x + px, y + py, c, 255, clip);
    }
  }
}
