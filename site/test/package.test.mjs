// Build whole packages the way the site does and check they hang together:
// every file a theme names is in its zip, and the zip is a valid one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openBuilder, haveAssets } from './harness.mjs';
import { parseFnt } from '../assets/js/lib/fnt.js';
import { zip } from '../assets/js/lib/zip.js';
import { SIZES } from '../assets/js/lib/theme.js';
import { data } from './util.mjs';

const skip = haveAssets ? false : 'run `mise run site:assets` first';

/** What tools/check.py checks, on a package's entries. */
function check(d, entries) {
  const names = new Set(entries.map((e) => e.name));
  const has = (p) => assert.ok(names.has(`.rockbox/${p}`), `${d.name}: ${p} is not in the package`);
  for (const line of d.cfg.split('\n')) {
    const m = /^(wps|sbs|font|iconset|viewers iconset): \/\.rockbox\/(.+)$/.exec(line);
    if (m) has(m[2]);
  }
  for (const skin of [d.wps, d.sbs]) {
    const slots = new Set(['1']);
    for (const [, slot, font] of skin.matchAll(/^%Fl\((\d+),([^)]+)\)/gm)) {
      assert.ok(!slots.has(slot), `${d.name}: font slot ${slot} loaded twice`);
      slots.add(slot);
      has(`fonts/${font}`);
    }
    for (const [, img] of skin.matchAll(/^%xl\([^,]+,([^,)]+)/gm)) has(`wps/${d.name}/${img}`);
    for (const [, args] of skin.matchAll(/^%V[li]?\(([^)]*)\)/gm)) {
      const font = args.split(',').pop().trim();
      if (/^\d+$/.test(font)) assert.ok(slots.has(font), `${d.name}: viewport uses unloaded font slot ${font}`);
    }
  }
}

test('pixel-font packages: every variant and size', { skip }, async () => {
  const b = openBuilder();
  for (const [key, v] of Object.entries(b.data.variants)) {
    if (/JP/.test(key)) continue;
    for (const size of SIZES) {
      const d = await b.design(key, size, null, `${key}-${size}`);
      b.preview(d);
      if (size !== 'comfortable' && key !== 'RetroMusii-Fusion') continue; // converting takes a while
      const entries = await b.assemble(d);
      check(d, entries);
      for (const e of entries) if (e.name.endsWith('.fnt')) assert.equal(parseFnt(e.data).depth, 0);
    }
    assert.ok(v.accent);
  }
});

test('smooth-font package: metrics, fonts and a valid zip', { skip }, async () => {
  const b = openBuilder();
  // the wasm converter's line heights are convttf's: the stock variant
  // names the same font files as the one in rockbox/
  for (const key of Object.keys(data.variants).filter((k) => /JP/.test(k))) {
    const d = await b.design(key);
    const repo = Object.fromEntries(['title', 'body', 'bar', 'label', 'big', 'small', 'date', 'menu'].map((r) => [r, d.roles[r].file]));
    assert.deepEqual(Object.values(repo).sort(), [...d.wps.matchAll(/^%Fl\(\d+,([^)]+)\)/gm)].map((m) => m[1]).concat(d.roles.menu.file).sort());
    for (const size of SIZES) b.preview(await b.design(key, size));
  }
  const d = await b.design('RetroMusii-DuoJP-Proto', 'small', '80CBC4', 'Zip-Test');
  const entries = await b.assemble(d);
  check(d, entries);
  const fonts = entries.filter((e) => e.name.endsWith('.fnt'));
  assert.ok(fonts.length >= 4);
  for (const e of fonts) {
    const f = parseFnt(e.data);
    assert.equal(f.depth, 1);
    assert.ok(f.glyph(0x30d7).w > 0, 'has katakana');
  }
  assert.ok(entries.some((e) => /licenses\/plex-sans-jp\//.test(e.name)), 'the licences come along');
  const dir = mkdtempSync(join(tmpdir(), 'retromusii-'));
  try {
    const file = join(dir, 'theme.zip');
    writeFileSync(file, Buffer.concat(await zip(entries)));
    const listing = execFileSync('unzip', ['-t', file], { encoding: 'utf8' });
    assert.match(listing, /No errors detected/);
    assert.match(listing, /\.rockbox\/themes\/Zip-Test\.cfg/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('a theme for upstream Rockbox has no tags of the fork', async () => {
  const { stripForkTags, hasForkTags } = await import('../assets/js/lib/build.js');
  const skin = '# Album Art\n# %vz is the visualizer\n# of the fork\n%V(20,52,440,440,-)\n%Cd\n%vz\n%vz(0,0,50%,-)\n\n%T(0,0,440,440,playlist)\n';
  assert.equal(hasForkTags(skin), true);
  assert.equal(stripForkTags(skin), '# Album Art\n%V(20,52,440,440,-)\n%Cd\n\n%T(0,0,440,440,playlist)\n');
  const b = openBuilder();
  const up = await b.design('RetroMusii-DOS');
  assert.equal(hasForkTags(up.wps), false);
  assert.equal(up.firmware, 'upstream');
  const fork = await b.design('RetroMusii-DOS', 'comfortable', null, null, 'fork');
  assert.equal(hasForkTags(fork.wps), hasForkTags(b.tpl.wps));
  // upstream keeps the peak meters and seek buttons; the fork's visualizer
  // replaces them, and its date and clock strip is always on
  for (const tag of ['%pL(', '%pR(', ',rwd,', ',ffwd,', '%xl(I,seek.bmp', '%Vl(lockscreen,20,718']) {
    assert.equal(up.wps.includes(tag), true, `upstream has ${tag}`);
    assert.equal(fork.wps.includes(tag), false, `the fork has no ${tag}`);
  }
  assert.equal(fork.wps.includes(',718,'), false, 'the fork has no date and clock strip');
  assert.equal(fork.wps.includes('%ig'), true);
  for (const size of SIZES) for (const key of Object.keys(b.data.variants)) b.preview(await b.design(key, size, null, null, 'fork'));
});
