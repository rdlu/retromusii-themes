// Put a theme together: resolve the fonts, generate the skin files, render
// the preview, and assemble the package to copy onto the player.

import { ROLES, sizedRoles, resolveRoles, generate, listSettings, listLineHeight, TEMPLATE } from './theme.js';
import { parseSkin, renderSkin, renderList, drawArt, Screen, SAMPLE } from './skin.js';

/** A file-name-safe theme name. */
export function cleanName(name) {
  return name.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 48);
}

/** The name the builder suggests for a choice of font set, size and colour. */
export function suggestName(data, variantKey, size, accent) {
  const v = data.variants[variantKey];
  let name = variantKey;
  if (size !== 'comfortable') name += size === 'small' ? '-Small' : '-Extra';
  if (accent.toUpperCase() !== v.accent) {
    const known = data.accents.find((a) => a.hex === accent.toUpperCase());
    name += `-${known ? known.name.replace(/\s+\w?\d+$/, '').replace(/\s+/g, '') : accent.toUpperCase()}`;
  }
  return name;
}

/** The font labels a variant uses (to load before designing with it). */
export function variantFonts(variant) {
  return [...new Set(ROLES.map((r) => variant[r][0]))];
}

// Skin tags that only the R1 Bluetooth fork knows. Rockbox refuses a whole
// skin over one unknown tag, so a theme for upstream Rockbox must not have
// them. %vz: the visualizer over the album art. %ly: whether the track has
// lyrics, used on a line of its own (%?ly<...>).
const FORK_TAG = /^(%vz(\([^)]*\))?|%\?ly<.*>)[ \t]*$/;

/** Does the skin use tags only the fork has? */
export const hasForkTags = (skin) => skin.split('\n').some((l) => FORK_TAG.test(l));

/** The skin without the fork's tags, and without the comments about them. */
export function stripForkTags(skin) {
  const out = [];
  let inComment = false;
  for (const line of skin.split('\n')) {
    if (FORK_TAG.test(line)) continue;
    // a comment that names the tag, and the comment lines that continue it
    inComment = line.startsWith('#') && (inComment || /%vz|%ly/.test(line));
    if (!inComment) out.push(line);
  }
  return out.join('\n');
}

/**
 * Lay a theme out. The variant's fonts must be loaded in the store.
 * firmware: 'upstream' (any Rockbox build for the R1) or 'fork' (keeps the
 * tags only the R1 Bluetooth fork has).
 * Returns {name, roles, list, lineH, art, cfg, wps, sbs, accent, variant}.
 */
export function design({ data, variantKey, size, accent, name, store, tpl, by, firmware = 'upstream' }) {
  const variant = data.variants[variantKey];
  const roles = resolveRoles(sizedRoles(variant, size, data.fonts), data.fonts, store.metrics);
  const list = listSettings(size, roles.menu.h);
  const out = generate({
    name, desc: variant.desc, accent, roles, tpl, by, list,
    upstream: firmware !== 'fork' ? tpl.upstream || null : null,
    // the fork's play screen has no big clock, so no credit for its font
    credits: Object.entries(roles).filter(([r]) => r !== 'big' || firmware !== 'fork').map(([, r]) => data.fonts[r.label].credit),
  });
  if (firmware !== 'fork') out.wps = stripForkTags(out.wps);
  return {
    ...out, name, roles, list, accent: accent.toUpperCase(), variant, variantKey, size,
    firmware: firmware === 'fork' && hasForkTags(tpl.wps) ? 'fork' : 'upstream',
    lineH: listLineHeight(roles.menu.h, list.padding),
  };
}

/**
 * Render a designed theme: the play screen, the lock screen and the main
 * menu, as Screens. images: {file name: parsed BMP}; icons: the parsed
 * iconset; sample: overrides for the sample track.
 */
export function preview(d, { store, images, icons, sample = {} }) {
  let viz = null;   // where the fork's visualizer goes, if the skin has one
  const cfg = Object.fromEntries(d.cfg.split('\n').filter((l) => l.includes(': ') && !l.startsWith('#'))
    .map((l) => l.split(': ')));
  const theme = { fg: cfg['foreground color'], bg: cfg['background color'] };
  const faces = new Map();
  const face = (r) => {
    if (!faces.has(r.file)) faces.set(r.file, store.face(r.label, r.n));
    return faces.get(r.file);
  };
  const byFile = Object.fromEntries(Object.values(d.roles).map((r) => [r.file, r]));
  const draw = (source, state) => {
    const skin = parseSkin(source);
    const res = {
      font: (slot) => face(slot === 1 ? d.roles.menu : byFile[skin.fonts[slot]]),
      image: (id) => images[skin.images[id]?.file || id],
      art: (scr, x, y, w, h) => drawArt(scr, x, y, w, h, d.accent),
      viz: (rect) => { viz = rect; },
    };
    const scr = new Screen();
    const ui = renderSkin(scr, skin, { ...SAMPLE, ...sample, ...state }, res, theme);
    if (ui) {
      renderList(scr, ui, {
        font: face(d.roles.menu), lineH: d.lineH, icons, fg: theme.fg, bg: theme.bg,
        selBar: cfg['line selector start color'], selText: cfg['line selector text color'],
      });
    }
    return scr;
  };
  return { play: draw(d.wps, {}), lock: draw(d.wps, { hold: true }), menu: draw(d.sbs, {}), viz };
}

/** The README that goes in the package. */
export function readme(d, data, site = '') {
  const v = d.variant;
  const used = [...new Set(Object.values(d.roles).map((r) => data.fonts[r.label].credit))].sort();
  const fontFiles = [...new Set(Object.values(d.roles).map((r) => r.file))].sort();
  const cjk = /kana/.test(v.covers);
  const line = (role, what) => `  ${what.padEnd(22)}${d.roles[role].file}`;
  return `${d.name}
${'='.repeat(d.name.length)}

A RetroMusii theme for Rockbox on the HiBy R1 (480x800, touch screen),
built with the RetroMusii theme builder${site ? `:\n${site}` : '.'}

  Font set   ${v.name} (${v.covers})
  Size       ${d.size}
  Colour     #${d.accent}
  Built for  ${d.firmware === 'fork' ? 'the R1 Bluetooth fork of Rockbox' : 'any Rockbox build for the R1'}
${d.firmware === 'fork' ? `
This theme uses the visualizer of the R1 Bluetooth fork
(https://github.com/rdlu/rockbox-hiby-r1), over the album art, which goes
across the whole screen; volume and progress are at the bottom. On
upstream Rockbox, or a fork
build from before the visualizer, the play screen does not load and
Rockbox shows its built-in one: build the theme again for "Rockbox" there.
` : `
It works on upstream Rockbox for the R1 and on the R1 Bluetooth fork. The
bottom of the play screen has the peak meters and the seek buttons; the
fork's visualizer is left out.
`}

Install
-------

1. Connect the player (or put its SD card in a reader) so the card shows
   up as a drive.

2. Extract this zip into the top folder of the card, the one that already
   holds the .rockbox folder, and let the two .rockbox folders merge.
   Nothing of yours is replaced: the theme only adds its own files.

   .rockbox starts with a dot, so file managers hide it by default: show
   hidden files (Ctrl+H on Linux, Cmd+Shift+. on macOS, View > Hidden
   items on Windows) to see it. If your unzip tool made a folder named
   after the zip, copy what is inside that folder to the card instead.

3. Eject the card safely, then on the player open
   Settings > Theme Settings > Browse Theme Files and pick ${d.name}.


Rockbox settings
----------------

The theme sets what it needs when you pick it. These are worth checking,
because they are yours and a theme doesn't touch them:

* Touchscreen mode: Absolute Point.
  Settings > General Settings > Display > Touchscreen Settings >
  Touchscreen Mode. The play screen's buttons (seek, volume, the track
  title, the album art) only answer in this mode. It is the R1's default.

* Time format: 12 or 24 hours, as you like; the clocks follow it.
  System > Time & Date > Time Format.

* Show Icons: Yes, for the menu icons.
  Settings > Theme Settings > Show Icons.
${cjk ? `
* Glyphs To Cache: raise it if Japanese titles draw slowly.
  Settings > General Settings > System > Limits > Glyphs To Cache. The
  default of 250 suits Latin text; 1000 or more is comfortable for kana
  and kanji. Rockbox keeps the glyphs it has drawn in memory, and with
  thousands of characters in a font a small cache keeps re-reading the
  card.
` : `
* This font set covers ${v.covers}. Characters outside it (accented
  letters, Japanese) show as boxes or blanks: pick the Kana, Fusion or one
  of the JP font sets in the builder if your library has them.
`}
What the theme sets itself (Settings > Theme Settings shows them): the
menu font, the play screen and status bar skins, the colours and the line
selector, the icons, the status and scroll bars (off), line padding in
lists (${d.list.padding === 'auto' ? 'automatic: finger-sized lines' : `${d.list.padding} px: more lines on screen`}) and the line separator.

${d.firmware === 'fork' ? `While the keys are locked, a LOCKED badge takes the shuffle and repeat
labels' place in the middle of the top bar; the rest of the play screen
stays as it is.` : `While the keys are locked, the play screen is a lock screen: the peak
meters and seek buttons give way to the date, a large clock and the
battery level.`} The
R1's keys have no Key Lock among them; bind one for the play screen with
Rockbox's Keyremap plugin (Plugins > Applications).

Album art is shown at ${d.art}x${d.art}: embedded art, or a cover.jpg next
to the tracks.


Remove
------

Pick another theme, then delete from the card's .rockbox folder:
  themes/${d.name}.cfg
  wps/${d.name}.wps, wps/${d.name}.sbs and the folder wps/${d.name}/
  docs/${d.name}/
The fonts in fonts/ and the icons in icons/ are shared with the other
RetroMusii themes; delete them when the last one goes.


In this package
---------------

${line('menu', 'Menus')}
${line('title', 'Track title')}
${line('body', 'Artist and album')}
${d.firmware === 'fork' ? `${line('bar', 'Top bar, volume and times')}
${line('small', 'Codec and bitrate badges')}
` : `${line('bar', 'Top bar')}
${line('small', 'Badges, volume and times')}
`}${d.firmware === 'fork' ? `${line('date', 'Genre and playlist')}
${line('label', 'Menu bar labels')}` : `${line('big', 'Lock-screen clock')}
${line('date', 'Lock-screen date')}
${line('label', 'Lock-screen label')}`}

.rockbox/themes/${d.name}.cfg        the theme: pick this one
.rockbox/wps/${d.name}.wps           the play screen
.rockbox/wps/${d.name}.sbs           the menus' top and bottom bars
.rockbox/wps/${d.name}/              their images
.rockbox/fonts/                      ${fontFiles.length} font${fontFiles.length === 1 ? '' : 's'}
.rockbox/icons/                      the menu icons
.rockbox/docs/${d.name}/             this file and the fonts' licences


Credits and licences
--------------------

The layout and images are "One Bit Mono" by chronicallyoffline /
Cicumpunct, CC BY-SA, with assets from Chuck Lardo and D0-0K (CC BY-SA
and GPL v3). RetroMusii adapts it under the same licence.

Fonts:
${used.map((c) => `  ${c}`).join('\n')}
Their licence texts are in .rockbox/docs/${d.name}/licenses/. The .fnt
files are conversions of those fonts (renamed where the font's name is
reserved) and stay under their licences.
`;
}

/**
 * Assemble the package: [{name, data}] for zip().
 *   assets.images    {file name: bytes}: the skin's images
 *   assets.icons     {file name: bytes}
 *   assets.licenses  (label) => Promise<[{name, data}]>
 *   onStep(text)     progress, called before each slow step
 */
export async function assemble(d, { data, store, assets, site, onStep = () => {} }) {
  const R = '.rockbox';
  const text = readme(d, data, site);
  const entries = [
    { name: `${d.name}-README.txt`, data: text },
    { name: `${R}/docs/${d.name}/README.txt`, data: text },
    { name: `${R}/themes/${d.name}.cfg`, data: d.cfg },
    { name: `${R}/wps/${d.name}.wps`, data: d.wps },
    { name: `${R}/wps/${d.name}.sbs`, data: d.sbs },
  ];
  for (const [file, bytes] of Object.entries(assets.images)) entries.push({ name: `${R}/wps/${d.name}/${file}`, data: bytes });
  for (const [file, bytes] of Object.entries(assets.icons)) entries.push({ name: `${R}/icons/${file}`, data: bytes });
  const fonts = new Map();
  // only the fonts the theme loads (the fork's play screen has no big clock)
  for (const r of Object.values(d.roles)) if (d.cfg.includes(r.file) || d.wps.includes(r.file) || d.sbs.includes(r.file)) fonts.set(r.file, r);
  for (const [file, r] of [...fonts].sort()) {
    onStep(`Converting ${file}`);
    await new Promise((ok) => setTimeout(ok, 0)); // let the page show the step
    entries.push({ name: `${R}/fonts/${file}`, data: store.fnt(r.label, r.n) });
  }
  const seen = new Set();
  for (const label of new Set(Object.values(d.roles).map((r) => r.label))) {
    for (const lic of await assets.licenses(label)) {
      if (seen.has(lic.name)) continue;
      seen.add(lic.name);
      entries.push({ name: `${R}/docs/${d.name}/licenses/${lic.name}`, data: lic.data });
    }
  }
  return entries;
}

export { TEMPLATE };
