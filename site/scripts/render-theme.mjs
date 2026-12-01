// Render a theme as it is in rockbox/ (its .wps, .sbs, fonts and images,
// not the builder's), to look at a change before deploying it:
//   node scripts/render-theme.mjs RetroMusii-MonaJP-Radon [out-dir]
// TITLE=..., GENRE=..., PLAYLIST=... override the sample track.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { ROOT } from '../test/util.mjs';
import { parseFnt } from '../assets/js/lib/fnt.js';
import { parseBmp } from '../assets/js/lib/bmp.js';
import { parseSkin, renderSkin, renderList, drawArt, Screen, SAMPLE } from '../assets/js/lib/skin.js';
import { png } from '../test/png.mjs';

const [name = 'RetroMusii-ModernB', out = 'shots'] = process.argv.slice(2);
const RB = `${ROOT}/rockbox`;
const cfg = Object.fromEntries(readFileSync(`${RB}/themes/${name}.cfg`, 'utf8').split('\n')
  .filter((l) => l.includes(': ') && !l.startsWith('#')).map((l) => l.split(': ')));
const theme = { fg: cfg['foreground color'], bg: cfg['background color'] };
const fonts = new Map();
const face = (file) => {
  if (!fonts.has(file)) {
    const f = parseFnt(new Uint8Array(readFileSync(`${RB}/fonts/${file}`)));
    fonts.set(file, { h: f.height, glyph: f.glyph });
  }
  return fonts.get(file);
};
const menuFont = face(cfg.font.split('/').pop());
const icons = parseBmp(new Uint8Array(readFileSync(`${RB}/icons/${cfg.iconset.split('/').pop()}`)));
const lineH = Math.max(77, menuFont.h);
const sample = { ...SAMPLE };
for (const k of ['title', 'genre', 'playlist']) if (process.env[k.toUpperCase()] !== undefined) sample[k] = process.env[k.toUpperCase()];

const draw = (ext, state) => {
  const skin = parseSkin(readFileSync(`${RB}/wps/${name}.${ext}`, 'utf8'));
  const images = new Map();
  const res = {
    font: (slot) => (slot === 1 ? menuFont : face(skin.fonts[slot])),
    image: (id) => {
      const file = skin.images[id]?.file || id;
      if (!images.has(file)) {
        const p = `${RB}/wps/${name}/${file}`;
        images.set(file, existsSync(p) ? parseBmp(new Uint8Array(readFileSync(p))) : undefined);
      }
      return images.get(file);
    },
    art: (scr, x, y, w, h) => drawArt(scr, x, y, w, h, cfg['line selector start color'] || 'FFFFFF'),
  };
  const scr = new Screen();
  const ui = renderSkin(scr, skin, { ...sample, ...state }, res, theme);
  if (ui) {
    renderList(scr, ui, {
      font: menuFont, lineH, icons, fg: theme.fg, bg: theme.bg,
      selBar: cfg['line selector start color'], selText: cfg['line selector text color'],
    });
  }
  return scr;
};
mkdirSync(out, { recursive: true });
for (const [screen, scr] of Object.entries({ play: draw('wps', {}), lock: draw('wps', { hold: true }), menu: draw('sbs', {}) })) {
  const file = `${out}/${name}-${screen}.png`;
  writeFileSync(file, png(scr));
  console.log(file);
}
