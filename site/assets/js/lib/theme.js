// The RetroMusii generator: a theme's .cfg, .wps and .sbs from the
// hand-written RetroMusii-ModernB skin, a set of fonts and an accent colour.
//
// This is tools/variants.py's make() in JS, plus what the theme builder
// adds: font sizes, and room for them (the album art shrinks when the text
// rows grow). With a stock variant at the comfortable size it must write the
// same files as variants.py; test/theme.test.mjs checks that.

export const ROLES = ['title', 'body', 'bar', 'label', 'big', 'small', 'date', 'menu'];
export const SIZES = ['small', 'comfortable', 'extra'];
export const TEMPLATE = 'RetroMusii-ModernB';

// The roles a size changes: the texts you read. The top bar, badges and
// lock-screen clock keep their size, which the layout around them assumes.
const SIZED = ['title', 'body', 'menu'];
// Smooth fonts scale freely; pixel fonts only by whole numbers
const TTF_FACTOR = { small: 0.75, comfortable: 1, extra: 1.25 };
const BDF_STEP = { small: -1, comfortable: 0, extra: 1 };

const div = (a, b) => Math.floor(a / b);
const pad2 = (n) => String(n).padStart(2, '0');
const halfUp = (x) => Math.floor(x + 0.5);

export function isTtf(fontDef) {
  return !!fontDef.merge || /\.(ttf|otf)$/i.test(fontDef.src);
}

/**
 * A variant's roles at a size: {role: [font label, n]}, n being a scale
 * (pixel fonts) or a line height in pixels (smooth fonts). The title's
 * minimum over the body is applied later, once the real heights are known.
 */
export function sizedRoles(variant, size, fonts) {
  const out = {};
  for (const role of ROLES) {
    const [label, n] = variant[role];
    let m = n;
    if (SIZED.includes(role)) {
      m = isTtf(fonts[label]) ? halfUp(n * TTF_FACTOR[size]) : Math.max(1, n + BDF_STEP[size]);
    }
    out[role] = [label, m];
  }
  return out;
}

/**
 * Resolve roles to fonts. metrics(label, n) gives {h, cw, n} for a font at
 * a scale or height (n may come back adjusted). The track title has to
 * stand out, so it is bumped until it is taller than the artist and album.
 */
export function resolveRoles(roles, fonts, metrics) {
  const out = {};
  for (const role of ROLES) {
    const [label, n] = roles[role];
    const m = metrics(label, n);
    out[role] = { label, n: m.n ?? n, h: m.h, cw: m.cw };
  }
  const T = out.title, B = out.body;
  for (let i = 0; T.h <= B.h && i < 40; i++) {
    const m = metrics(T.label, T.n + 1);
    T.n = m.n ?? T.n + 1; T.h = m.h; T.cw = m.cw;
  }
  for (const r of Object.values(out)) {
    r.file = `${pad2(r.h)}-${fonts[r.label].file || r.label}.fnt`;
    r.ttf = isTtf(fonts[r.label]);
  }
  return out;
}

function sub(text, pairs, what) {
  for (const [from, to] of pairs) {
    const parts = text.split(from);
    if (parts.length !== 2) throw new Error(`${what}: expected one ${JSON.stringify(from)}`);
    text = parts.join(to);
  }
  return text;
}

/** Viewports of the top bar for a font: x positions packed by width. */
function topbar(f) {
  const { h, cw } = f;
  const y = Math.max(0, 29 - div(h + 2, 2));
  const vh = h + 2;
  const clockW = 5 * cw + 4;
  const clockX = 432 - clockW;
  let track, shuf, rep, mode = null, x;
  if (cw <= 12) { // RetroMusii-ModernB's layout
    track = `%Vl(metadata,56,${y},${9 * cw + 12},${vh},4)\n%al%pp %Sx(of) %pe`;
    x = 56 + 9 * cw + 12 + 2;
    shuf = `%Vl(controls,${x},${y},${4 * cw + 2},${vh},4)\n%al%?ps<SHUF>`;
    x += 4 * cw + 2 + 2;
    rep = `%Vl(controls,${x},${y},${6 * cw + 4},${vh},4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>`;
    x += 6 * cw + 4 + 2;
    mode = `%Vl(controls,${x},${y},${4 * cw + 4},${vh},4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>`;
  } else { // wide fonts: "7/13", SHUF, R:ALL
    track = `%Vl(metadata,56,${y},${7 * cw},${vh},4)\n%al%pp/%pe`;
    x = 56 + 7 * cw + 8;
    shuf = `%Vl(controls,${x},${y},${4 * cw},${vh},4)\n%al%?ps<SHUF>`;
    x += 4 * cw + 8;
    rep = `%Vl(controls,${x},${y},${5 * cw},${vh},4)\n%al%?mm<|R:ALL|R:ONE|R:SHF|A-B>`;
  }
  const clock = `%Vl(metadata,${clockX},${y},${clockW},${vh},4)`;
  const badgeW = 6 * cw + 8;
  const badge = `%Vl(lockscreen,${240 - div(badgeW, 2)},${Math.max(0, y - 1)},${badgeW},${vh + 2},4)`;
  return { y, vh, clockX, clockW, badgeW, track, shuf, rep, mode, clock, badge };
}

/**
 * The fork's play screen (rockbox/wps/RetroMusii-ModernB.wps), as
 * tools/variants.py lays it out: album art as wide as the screen; artist,
 * title, album and a row of badges with genre and playlist spread evenly
 * below it; volume and progress at the bottom.
 */
/**
 * The fork's volume and progress rows, at the bottom of the play screen, in
 * the top bar's font: VOL- and the level around the volume bar, the elapsed
 * and total time around the progress bar.
 */
export function bottom(f) {
  const rh = f.h + 2;
  const yp = 790 - rh; // the progress row, 10 px above the bottom
  const yv = yp - Math.max(rh + 8, 36); // the volume row: 36 px apart, or 8 px between tall rows
  const wl = 4 * f.cw + 2, wd = 7 * f.cw + 2, wt = 5 * f.cw + 2; // VOL-, -24.5dB, 12:34
  const vx = 20 + wl + 12, px = 20 + wt + 12;
  return { rh, yp, yv, wl, wd, wt, vx, vw: 460 - wd - 12 - vx, px, pw: 460 - wt - 12 - px };
}

function forkLayout(roles, acc) {
  const T = roles.title, B = roles.body, S = roles.small, D = roles.date;
  // rows: artist, title, album, and the badges with genre and playlist,
  // between the album art (480 px wide from y=48, so down to 528) and the
  // volume row; the space left is shared evenly by the five gaps around them
  const bt = bottom(roles.bar);
  const room = bt.yv - 528;
  const bh = Math.max(15, S.h + 3); // the codec and bitrate badges
  const ih = Math.max(bh, D.h + 2); // their row
  const rowsH = 2 * B.h + T.h + ih;
  // rows too tall to leave 6 px gaps take the room from the album art
  const over = Math.max(0, rowsH + 5 * 6 - room);
  const art = Math.max(240, 480 - over);
  const gap = div(room + 480 - art - rowsH, 5);
  const yArt = 48 + art + gap; // the artist row
  const yTit = yArt + B.h + gap;
  const yAlb = yTit + T.h + gap;
  const yInf = yAlb + B.h + gap;
  return {
    art,
    pairs: [
      ['%Vl(metadata,20,546,440,28,3)', `%Vl(metadata,20,${yArt},440,${B.h + 2},3)`],
      ['%Vl(metadata,20,590,440,44,2)\n%al%s%it\n%T(0,0,420,42,trackinfo)',
        `%Vl(metadata,20,${yTit},440,${T.h + 2},2)\n%Vf(${acc})\n%al%s%it\n%T(0,0,420,${T.h},trackinfo)`],
      ['%Vl(metadata,20,650,440,28,3)', `%Vl(metadata,20,${yAlb},440,${B.h + 2},3)`],
      ['%Vl(metadata,20,694,40,15,7)', `%Vl(metadata,20,${yInf + div(ih - bh, 2)},40,${bh},7)`],
      ['%Vl(metadata,66,694,40,15,7)', `%Vl(metadata,66,${yInf + div(ih - bh, 2)},40,${bh},7)`],
      ['%Vl(metadata,114,694,298,15,8)', `%Vl(metadata,114,${yInf + div(ih - D.h - 2, 2)},298,${D.h + 2},8)`],
      ['%Vl(lyrics,420,694,40,15,7)', `%Vl(lyrics,420,${yInf + div(ih - bh, 2)},40,${bh},7)`],
      ['%Vl(metadata,374,728,86,26,4)\n%ar%?if', `%Vl(metadata,${460 - bt.wd},${bt.yv},${bt.wd},${bt.rh},4)\n%ar%?if`],
      ['%T(0,0,86,26,volup)', `%T(0,0,${bt.wd},${bt.rh},volup)`],
      ['%Vl(metadata,20,728,50,26,4)', `%Vl(metadata,20,${bt.yv},${bt.wl},${bt.rh},4)`],
      ['%T(0,0,50,26,voldown)', `%T(0,0,${bt.wl},${bt.rh},voldown)`],
      ['%Vl(metadata,82,741,280,1,-)\n%pv(0,0,280,1,vol,backdrop,volbg)\n%T(0,-13,280,26,volume)',
        `%Vl(metadata,${bt.vx},${bt.yv + div(bt.rh, 2)},${bt.vw},1,-)\n%Vf(${acc})\n%pv(0,0,${bt.vw},1,vol,backdrop,volbg)\n%T(0,-${div(bt.rh, 2)},${bt.vw},${bt.rh},volume)`],
      ['%Vl(metadata,20,764,62,26,4)', `%Vl(metadata,20,${bt.yp},${bt.wt},${bt.rh},4)`],
      ['%Vl(metadata,398,764,62,26,4)\n%ar%pt', `%Vl(metadata,${460 - bt.wt},${bt.yp},${bt.wt},${bt.rh},4)\n%ar%pt`],
      ['%Vl(metadata,94,773,292,11,-)\n%pb(0,0,292,9,',
        `%Vl(metadata,${bt.px},${bt.yp + div(bt.rh, 2) - 4},${bt.pw},11,-)\n%Vf(${acc})\n%pb(0,0,${bt.pw},9,`],
      // the album art, and the visualizer (%vz) in the accent colour
      ['%V(0,48,480,480,-)\n%Cl(0,0,480,480,c,c)', `%V(${div(480 - art, 2)},48,${art},${art},-)\n%Vf(${acc})\n%Cl(0,0,${art},${art},c,c)`],
      ['%T(0,0,480,480,playlist)', `%T(0,0,${art},${art},playlist)`],
    ],
  };
}

/**
 * The play screen for upstream Rockbox (tools/upstream/RetroMusii-ModernB.wps):
 * album art with a margin, the codec and bitrate beside the artist, volume
 * and progress under the album, then peak meters between seek buttons; the
 * date, a large clock and the battery take the meters' place while locked.
 */
function upstreamLayout(roles, acc) {
  const T = roles.title, B = roles.body, S = roles.small;
  const sh = Math.max(12, S.h);
  // metadata rows: artist, title, album, from y=508 (16 px under the album
  // art) down to the volume row at 654
  const rowsH = 2 * B.h + T.h;
  const gap = Math.max(0, Math.min(14, div(138 - rowsH, 2)));
  // rows too tall for that space take it from the album art above them
  const over = Math.max(0, rowsH + 2 * gap - 146);
  const art = Math.max(240, 440 - over);
  const yArt = 508 - (440 - art);
  const yTit = yArt + B.h + gap;
  const yAlb = yTit + T.h + gap;
  return {
    art,
    pairs: [
      ['%T(0,0,40,12,volup)', `%T(0,0,70,${sh},volup)`],
      ['%Vl(metadata,20,508,330,30,3)', `%Vl(metadata,20,${yArt},350,${B.h + 2},3)`],
      ['%Vl(metadata,375,511,40,15,7)', `%Vl(metadata,375,${yArt + 3},40,${Math.max(15, S.h + 3)},7)`],
      ['%Vl(metadata,420,511,40,15,7)', `%Vl(metadata,420,${yArt + 3},40,${Math.max(15, S.h + 3)},7)`],
      ['%Vl(metadata,20,548,440,44,2)\n%al%s%it\n%T(0,0,420,42,trackinfo)',
        `%Vl(metadata,20,${yTit},440,${T.h + 2},2)\n%Vf(${acc})\n%al%s%it\n%T(0,0,420,${T.h},trackinfo)`],
      ['%Vl(metadata,20,604,440,28,3)', `%Vl(metadata,20,${yAlb},440,${B.h + 2},3)`],
      ['%Vl(metadata,420,653,42,12,7)\n%ac%?if', `%Vl(metadata,392,${659 - div(sh, 2)},70,${sh},7)\n%ar%?if`],
      ['%Vl(metadata,28,653,35,12,7)', `%Vl(metadata,20,${659 - div(sh, 2)},62,${sh},7)`],
      ['%Vl(metadata,90,658,300,1,-)', `%Vl(metadata,90,658,300,1,-)\n%Vf(${acc})`],
      ['%Vl(metadata,18,685,35,15,7)', `%Vl(metadata,14,${693 - div(sh, 2)},44,${Math.max(15, sh)},7)`],
      ['%Vl(metadata,426,685,35,15,7)\n%ac%pt', `%Vl(metadata,422,${693 - div(sh, 2)},44,${Math.max(15, sh)},7)\n%ar%pt`],
      ['%Vl(metadata,60,688,360,11,-)', `%Vl(metadata,60,688,360,11,-)\n%Vf(${acc})`],
      ['%Vl(controls,100,728,140,30,-)', `%Vl(controls,100,728,140,30,-)\n%Vf(${acc})`],
      ['%Vl(controls,240,728,140,30,-)', `%Vl(controls,240,728,140,30,-)\n%Vf(${acc})`],
      ['%Vl(lockscreen,20,740,200,50,6)', `%Vl(lockscreen,20,740,240,50,6)\n%Vf(${acc})`],
      ['%V(20,52,440,440,-)\n%Cl(0,0,440,440,c,c)', `%V(${20 + div(440 - art, 2)},52,${art},${art},-)\n%Vf(${acc})\n%Cl(0,0,${art},${art},c,c)`],
      ['%T(0,0,440,440,playlist)', `%T(0,0,${art},${art},playlist)`],
    ],
  };
}

/**
 * Generate a theme.
 *   name     the theme's name: its files are <name>.cfg, .wps and .sbs
 *   desc     what the fonts are, for the header ("OneBitMono with <desc>")
 *   accent   RRGGBB
 *   roles    from resolveRoles()
 *   credits  the fonts' credit lines
 *   tpl      {cfg, wps, sbs}: the RetroMusii-ModernB files
 *   by       who generated it, for the header
 *   list     optional {padding, separator}: list settings added to the
 *            .cfg ('auto', 'off' or pixels)
 *   upstream optional: the text of tools/upstream/RetroMusii-ModernB.wps,
 *            to make the play screen for upstream Rockbox (peak meters and
 *            seek buttons, no visualizer) instead of the fork's
 * Returns {cfg, wps, sbs, art}: the three files and the album art's size.
 */
export function generate({ name, desc, accent, roles, credits, tpl, by = 'generated by tools/variants.py', list = null, upstream = null }) {
  const acc = accent.toUpperCase();
  const T = roles.title, B = roles.body, S = roles.small;
  if (T.h <= B.h || T.label === B.label) {
    throw new Error(`${name}: the title must be larger than the artist/album text, in another font`);
  }
  const used = [...new Set(credits)].sort();
  const head = `# ${name}: OneBitMono with ${desc} (${by}).\n# Fonts: ${used.join('; ')}.\n`;

  // --- WPS
  let wps = upstream || tpl.wps;
  const tb = topbar(roles.bar);
  const { y, vh } = tb;
  const { art, pairs: layout } = upstream ? upstreamLayout(roles, acc) : forkLayout(roles, acc);
  const slots = upstream
    ? [[2, 'title'], [3, 'body'], [4, 'bar'], [5, 'label'], [6, 'big'], [7, 'small'], [8, 'date']]
    : [[2, 'title'], [3, 'body'], [4, 'bar'], [5, 'label'], [7, 'small'], [8, 'date']];
  const pairs = [
    [wps.slice(0, wps.indexOf('# Theme by:')), head],
    [upstream
      ? '%Fl(2,42-Tiny8.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,24-Spleen.fnt)\n%Fl(5,08-Spleen.fnt)\n'
        + '%Fl(6,32-Spleen.fnt)\n%Fl(7,12-Spleen.fnt)\n%Fl(8,13-Cozette.fnt)'
      : '%Fl(2,42-Tiny8.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,24-Spleen.fnt)\n%Fl(5,08-Spleen.fnt)\n'
        + '%Fl(7,12-Spleen.fnt)\n%Fl(8,13-Cozette.fnt)',
    slots.map(([i, r]) => `%Fl(${i},${roles[r].file})`).join('\n')],
    ['%Vl(metadata,24,22,25,13,-)', `%Vl(metadata,24,${y + div(vh, 2) - 6},25,13,-)`],
    ['%Vl(metadata,56,16,120,26,4)\n%al%pp %Sx(of) %pe', tb.track],
    ['%Vl(metadata,-114,16,64,26,4)', tb.clock],
    ['%Vl(controls,178,16,50,26,4)\n%al%?ps<SHUF>', tb.shuf],
    ['%Vl(controls,230,16,76,26,4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>', tb.rep],
    ['%Vl(controls,308,16,52,26,4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>', tb.mode || '# (repeat mode is in the label above)'],
    ['%Vl(metadata,437,23,23,10,-)', `%Vl(metadata,437,${y + div(vh, 2) - 5},23,10,-)`],
    ['%Vl(lockscreen,200,15,80,28,4)\n%acLOCKED%Vs(invert)', `${tb.badge}\n%Vf(${acc})\n%acLOCKED%Vs(invert)`],
    ...layout,
  ];
  wps = sub(wps, pairs, `${name}.wps`);

  // --- SBS (the menus' status bar)
  let sbs = tpl.sbs;
  const titleW = tb.clockX - 8 - tb.badgeW - 8 - 24;
  const npH = B.h + 2;
  const npY = 774 - div(npH, 2);
  const sbsPairs = [
    [sbs.slice(0, sbs.indexOf('# Theme by:')), head],
    ['%Fl(2,08-Spleen.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,12-Spleen.fnt)\n%Fl(5,24-Spleen.fnt)',
      `%Fl(2,${roles.label.file})\n%Fl(3,${B.file})\n%Fl(4,${S.file})\n%Fl(5,${roles.bar.file})`],
    ['%Vl(info,24,16,300,26,5)', `%Vl(info,24,${y},${titleW},${vh},5)`],
    ['%V(260,16,80,26,5)\n%Vf(ffffff)', `%V(${tb.clockX - 8 - tb.badgeW},${y},${tb.badgeW},${vh},5)\n%Vf(${acc})`],
    ['%Vl(info,-114,16,64,26,5)', `%Vl(info,${tb.clockX},${y},${tb.clockW},${vh},5)`],
    ['%Vl(info,437,23,23,10,-)', `%Vl(info,437,${y + div(vh, 2) - 5},23,10,-)`],
    ['%Vl(info,60,760,380,28,3)', `%Vl(info,60,${npY},380,${npH},3)`],
  ];
  // A tall now-playing line at the bottom takes its room from the menu
  if (npY < 756) sbsPairs.push(['%Vi(menu,20,50,440,710,-)', `%Vi(menu,20,50,440,${npY - 50},-)`]);
  sbs = sub(sbs, sbsPairs, `${name}.sbs`);

  // --- theme .cfg
  let cfg = sub(tpl.cfg, [
    [tpl.cfg.slice(0, tpl.cfg.indexOf('# Theme by:')), head],
    ['selector type: bar (inverse)', `selector type: bar (color)\nline selector start color: ${acc}\nline selector text color: 000000`],
    ['font: /.rockbox/fonts/39-Cozette.fnt', `font: /.rockbox/fonts/${roles.menu.file}`],
    [`wps: /.rockbox/wps/${TEMPLATE}.wps`, `wps: /.rockbox/wps/${name}.wps`],
    [`sbs: /.rockbox/wps/${TEMPLATE}.sbs`, `sbs: /.rockbox/wps/${name}.sbs`],
  ], `${name}.cfg`);
  if (list) {
    const px = (v) => (typeof v === 'number' ? String(v) : v);
    cfg += `${cfg.endsWith('\n') ? '' : '\n'}list padding: ${px(list.padding)}\nlist separator height: ${px(list.separator)}\n`;
  }
  return { cfg, wps, sbs, art };
}

/** The list settings a size goes with: small fonts get tighter lines. */
export function listSettings(size, menuH) {
  // 'auto' makes every line at least 77 px tall on the R1 (a finger's
  // width); the small size trades that for more lines on screen
  const padding = size === 'small' ? Math.max(8, 2 * halfUp(menuH * 0.3)) : 'auto';
  return { padding, separator: 'auto' };
}

/** Height of a list line on the R1 (LCD_DPI 233) for a font and padding. */
export function listLineHeight(menuH, padding) {
  if (padding === 'auto') return Math.max(div(233 * 4, 12), menuH);
  return menuH + (padding === 'off' ? 0 : padding);
}
