// The theme builder page: choose a font set, a size and a colour, watch the
// preview, download the theme. The work is in ./lib/; this file is the page.

import { FontStore } from './lib/fonts.js';
import { loadTtf2fnt } from './lib/ttf.js';
import { parseBmp } from './lib/bmp.js';
import { zip } from './lib/zip.js';
import { SIZES, isTtf } from './lib/theme.js';
import { design, preview, assemble, variantFonts, suggestName, cleanName, hasForkTags } from './lib/build.js';
import { Visualizer, FPS } from './lib/viz.js';

const root = document.getElementById('rm-builder');
const BASE = root.dataset.assets;
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};

const SIZE_NOTES = {
  small: 'One step down. Menus get tighter lines, so more of a list fits on screen.',
  comfortable: 'The sizes the themes were tuned with on the player.',
  extra: 'One step up, for reading at arm\'s length. The album art gives up some room to the text.',
};
const FIRMWARE = [
  ['fork', 'R1 Bluetooth fork', 'A music visualizer over album art as wide as the screen, with volume and progress at the bottom. Needs the R1 Bluetooth fork of Rockbox: on any other build the play screen does not load.'],
  ['upstream', 'Rockbox', 'Works on upstream Rockbox for the R1 and on the fork, without the visualizer: peak meters and seek buttons at the bottom of the play screen, and smaller album art.'],
];
const SAMPLES = [
  ['English', {}],
  ['Japanese', { title: '夜のドライブ', artist: 'ナイトクラブ', album: '整数' }],
  ['Accents', { title: 'Où est l\'été ?', artist: 'Señor Coração', album: 'Größe' }],
  ['A long title', { title: 'A Title Long Enough That It Has To Scroll', artist: 'Night Drive Club', album: 'Whole Numbers' }],
];

const state = { variant: null, size: 'comfortable', accent: null, firmware: 'fork', screen: 'play', sample: 0, named: false };
let data, manifest, store, tpl, images, icons, rawImages, rawIcons;
let current = null;   // the designed theme on screen
let generation = 0;   // to drop the result of a stale refresh

async function get(path, as = 'bytes') {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`could not download ${path} (${res.status})`);
  if (as === 'json') return res.json();
  if (as === 'text') return res.text();
  return new Uint8Array(await res.arrayBuffer());
}

const mb = (bytes) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} kB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`);

/** Size of the font sources a variant downloads. */
function downloadSize(variant) {
  return variantFonts(variant).reduce((n, label) => n + (manifest.bytes[manifest.fonts[label].path] || 0), 0);
}

function status(text, error = false) {
  const s = $('rm-status');
  s.textContent = text;
  s.classList.toggle('rm-error', error);
}

function busy(text) {
  const b = $('rm-busy');
  b.hidden = !text;
  b.textContent = text || '';
}

// WCAG contrast of a colour on the black background
function contrastOnBlack(hex) {
  const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const v = parseInt(hex, 16);
  return (0.2126 * lin(v >> 16) + 0.7152 * lin((v >> 8) & 255) + 0.0722 * lin(v & 255) + 0.05) / 0.05;
}

// ---- the URL keeps the choices, so a theme can be linked to ----------------

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  const key = `RetroMusii-${p.get('fonts')}`;
  if (data.variants[key]) state.variant = key;
  if (SIZES.includes(p.get('size'))) state.size = p.get('size');
  if (/^[0-9a-f]{6}$/i.test(p.get('color') || '')) state.accent = p.get('color').toUpperCase();
  if (p.get('build') === 'upstream' || !hasForkTags(tpl.wps)) state.firmware = 'upstream';
}

function writeHash() {
  const p = new URLSearchParams({ fonts: state.variant.replace('RetroMusii-', ''), size: state.size, color: state.accent });
  if (state.firmware === 'upstream') p.set('build', 'upstream');
  history.replaceState(null, '', `#${p}`);
}

// ---- controls ---------------------------------------------------------------

function buildControls() {
  const fonts = $('rm-fonts');
  for (const [key, v] of Object.entries(data.variants)) {
    const smooth = isTtf(data.fonts[v.menu[0]]);
    const input = el('input', { type: 'radio', name: 'rm-font', value: key });
    input.addEventListener('change', () => { state.variant = key; state.accent = v.accent; sync(); refresh(); });
    fonts.append(el('label', { className: 'rm-font', title: v.desc },
      input,
      el('img', { src: `${BASE}thumbs/${key}.png`, alt: `${v.name}: sample of the track title, artist and album`, width: 480, height: 150, loading: 'lazy' }),
      el('span', { className: 'rm-font-meta' },
        el('strong', {}, v.name),
        el('span', { title: 'Font sources downloaded for this set' }, mb(downloadSize(v))),
        el('span', { className: 'rm-covers' }, `${smooth ? 'Smooth' : 'Pixel'} · ${v.covers}`))));
  }

  const sizes = $('rm-sizes');
  for (const size of SIZES) {
    const input = el('input', { type: 'radio', name: 'rm-size', value: size });
    input.addEventListener('change', () => { state.size = size; sync(); refresh(); });
    sizes.append(el('label', {}, input, size[0].toUpperCase() + size.slice(1)));
  }

  const swatches = $('rm-swatches');
  for (const a of data.accents) {
    const input = el('input', { type: 'radio', name: 'rm-accent', value: a.hex });
    input.addEventListener('change', () => { state.accent = a.hex; sync(); refresh(); });
    const sw = el('label', { className: 'rm-swatch', title: `${a.name} (#${a.hex})` }, input);
    sw.style.background = `#${a.hex}`;
    input.setAttribute('aria-label', a.name);
    swatches.append(sw);
  }
  $('rm-color').addEventListener('input', (e) => { state.accent = e.target.value.slice(1).toUpperCase(); sync(); refresh(); });
  $('rm-hex').addEventListener('change', (e) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(e.target.value.trim());
    if (m) { state.accent = m[1].toUpperCase(); refresh(); }
    sync();
  });

  // the fork's choice only exists while the skin has something of the fork's
  const firmware = $('rm-firmware');
  for (const [key, label] of FIRMWARE) {
    if (key === 'fork' && !hasForkTags(tpl.wps)) continue;
    const input = el('input', { type: 'radio', name: 'rm-firmware', value: key });
    input.addEventListener('change', () => { state.firmware = key; sync(); refresh(); });
    firmware.append(el('label', {}, input, label));
  }

  $('rm-name').addEventListener('input', () => { state.named = $('rm-name').value.trim() !== ''; });
  $('rm-name').addEventListener('change', () => { if (!state.named) sync(); refresh(); });
  $('rm-build').addEventListener('click', build);

  for (const tab of root.querySelectorAll('.rm-tabs button')) {
    tab.addEventListener('click', () => {
      state.screen = tab.dataset.screen;
      for (const t of root.querySelectorAll('.rm-tabs button')) t.setAttribute('aria-selected', String(t === tab));
      paint();
    });
  }
  const sample = $('rm-sample');
  SAMPLES.forEach(([name], i) => sample.append(el('option', { value: i }, name)));
  sample.addEventListener('change', () => { state.sample = +sample.value; paint(); });
}

/** Make the controls show the state. */
function sync() {
  for (const i of root.querySelectorAll('input[name="rm-font"]')) i.checked = i.value === state.variant;
  for (const i of root.querySelectorAll('input[name="rm-size"]')) i.checked = i.value === state.size;
  for (const i of root.querySelectorAll('input[name="rm-accent"]')) i.checked = i.value === state.accent;
  $('rm-color').value = `#${state.accent.toLowerCase()}`;
  $('rm-hex').value = `#${state.accent}`;
  $('rm-size-note').textContent = SIZE_NOTES[state.size];
  for (const i of root.querySelectorAll('input[name="rm-firmware"]')) i.checked = i.value === state.firmware;
  $('rm-firmware-note').textContent = FIRMWARE.find(([k]) => k === state.firmware)[2];
  const ratio = contrastOnBlack(state.accent);
  $('rm-contrast').textContent = ratio < 4.5 ? 'Dark for a black background: it may be hard to read.' : '';
  if (!state.named) $('rm-name').value = suggestName(data, state.variant, state.size, state.accent);
  writeHash();
}

const themeName = () => cleanName($('rm-name').value) || suggestName(data, state.variant, state.size, state.accent);

// ---- preview ----------------------------------------------------------------

/** Load what the choices need and lay the theme out again. */
async function refresh() {
  const mine = ++generation;
  const variant = data.variants[state.variant];
  const labels = variantFonts(variant);
  const missing = labels.filter((l) => !store.loaded.has(l));
  $('rm-build').disabled = true;
  try {
    if (missing.length) {
      const bytes = missing.reduce((n, l) => n + (manifest.bytes[manifest.fonts[l].path] || 0), 0);
      busy(`Loading the fonts (${mb(bytes)})…`);
      await store.load(labels);
    }
    if (mine !== generation) return;
    current = design({
      data, variantKey: state.variant, size: state.size, accent: state.accent, name: themeName(), store, tpl,
      by: 'built with the RetroMusii theme builder', firmware: state.firmware,
    });
    paint();
    busy('');
    $('rm-build').disabled = false;
  } catch (e) {
    if (mine !== generation) return;
    busy('');
    status(`Something went wrong: ${e.message}`, true);
  }
}

let anim = null;   // the running visualizer: { viz, frame, timer }

function paint() {
  if (!current) return;
  const screens = preview(current, { store, images, icons, sample: SAMPLES[state.sample][1] });
  const scr = screens[state.screen];
  const ctx = $('rm-canvas').getContext('2d');
  const frame = new ImageData(scr.data, scr.w, scr.h);
  ctx.putImageData(frame, 0, 0);
  animate(screens.viz && state.screen !== 'menu' ? { rect: screens.viz, frame, ctx, color: current.accent } : null);
}

/** Run the fork's visualizer over the album art, or stop it. */
function animate(on) {
  if (anim) clearInterval(anim.timer);
  anim = null;
  if (!on) return;
  const viz = new Visualizer(on.rect);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  const tick = () => {
    if (document.hidden) return;
    viz.step(still ? 1.03 : (performance.now() - t0) / 1000);
    on.ctx.putImageData(on.frame, 0, 0);
    viz.draw(on.ctx, on.color);
  };
  tick();
  anim = { timer: still ? null : setInterval(tick, 1000 / FPS) };
}

// ---- download ---------------------------------------------------------------

async function build() {
  const d = current;
  if (!d) return;
  const button = $('rm-build');
  button.disabled = true;
  try {
    const assets = {
      images: rawImages, icons: rawIcons,
      licenses: (label) => Promise.all(manifest.fonts[label].licenses.map(async (p) => ({ name: p, data: await get(`fonts/${p}`) }))),
    };
    const entries = await assemble(d, { data, store, assets, site: new URL('..', new URL(BASE, location.href)).href, onStep: status });
    status('Packing the zip…');
    const blob = new Blob(await zip(entries, (n, total) => status(`Packing the zip… ${n} of ${total}`)), { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = el('a', { href: url, download: `${d.name}.zip` }, `${d.name}.zip`);
    link.click();
    const s = $('rm-status');
    s.classList.remove('rm-error');
    s.replaceChildren('Built ', link, ` (${mb(blob.size)}). Extract it into the top folder of the player's SD card, then pick it under Settings > Theme Settings > Browse Theme Files. `,
      el('a', { href: root.dataset.docs }, 'Full install steps'), '.');
  } catch (e) {
    status(`The build failed: ${e.message}`, true);
  } finally {
    button.disabled = false;
  }
}

// ---- start --------------------------------------------------------------------

async function start() {
  busy('Loading…');
  try {
    [data, manifest] = await Promise.all([get('variants.json', 'json'), get('manifest.json', 'json')]);
    const t = manifest.template;
    const [cfg, wps, sbs, upstream, imgs, icns] = await Promise.all([
      get(`skin/${t}.cfg`, 'text'), get(`skin/${t}.wps`, 'text'), get(`skin/${t}.sbs`, 'text'), get('skin/upstream.wps', 'text'),
      Promise.all(manifest.images.map((f) => get(`skin/images/${f}`))),
      Promise.all(manifest.icons.map((f) => get(`skin/icons/${f}`))),
    ]);
    tpl = { cfg, wps, sbs, upstream };
    rawImages = Object.fromEntries(manifest.images.map((f, i) => [f, imgs[i]]));
    rawIcons = Object.fromEntries(manifest.icons.map((f, i) => [f, icns[i]]));
    images = Object.fromEntries(Object.entries(rawImages).map(([f, b]) => [f, parseBmp(b)]));
    icons = parseBmp(rawIcons[manifest.icons[0]]);
    let wasm = null;
    store = new FontStore({
      fonts: data.fonts,
      fetch: (p) => get(p),
      ttf2fnt: () => (wasm ||= get('ttf2fnt.wasm').then(loadTtf2fnt)),
    });
    state.variant = Object.keys(data.variants)[0];
    readHash();
    state.accent ||= data.variants[state.variant].accent;
    buildControls();
    sync();
    await refresh();
  } catch (e) {
    busy('');
    status(`The builder could not start: ${e.message}`, true);
  }
}

start();
