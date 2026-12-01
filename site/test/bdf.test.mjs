// The JS converter must write the same .fnt files as Rockbox's convbdf:
// every BDF-built font committed in rockbox/fonts/ is rebuilt and compared
// byte for byte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseBdf, bdfToFnt, bdfMetrics } from '../assets/js/lib/bdf.js';
import { ROOT, data } from './util.mjs';

const wanted = new Map(); // file -> [label, n]
for (const v of Object.values(data.variants)) {
  // every role the fork's themes in rockbox/ load ('big' is only in themes
  // for upstream Rockbox, which the builder makes)
  for (const role of ['title', 'body', 'bar', 'label', 'small', 'date', 'menu']) {
    const [label, n] = v[role];
    const f = data.fonts[label];
    if (!f.src || !f.src.endsWith('.bdf')) continue;
    wanted.set(`${label}@${n}`, [label, n]);
  }
}

const parsed = new Map();
for (const [label, n] of wanted.values()) {
  const f = data.fonts[label];
  test(`${label} x${n} matches convbdf`, () => {
    if (!parsed.has(label)) parsed.set(label, parseBdf(readFileSync(`${ROOT}/fonts-src/${f.src}`)));
    const font = parsed.get(label);
    const { h } = bdfMetrics(font, n);
    const file = `${ROOT}/rockbox/fonts/${String(h).padStart(2, '0')}-${f.file || label}.fnt`;
    assert.ok(existsSync(file), `${file} is missing`);
    // convbdf gets glyphs with a left bearing of 17 px or more wrong (see
    // bdfToFnt): blank up to 32 px, and whatever a shift by a negative
    // count gives beyond that. Leave those out of the comparison.
    const skip = [];
    const ours = bdfToFnt(font, n, (code, at, len, bearing) => { if (bearing >= 17) skip.push([at, len, bearing]); });
    const theirs = new Uint8Array(readFileSync(file));
    assert.equal(ours.length, theirs.length, 'file size');
    for (const [at, len, bearing] of skip) {
      if (bearing <= 32) assert.ok(theirs.subarray(at, at + len).every((b) => b === 0), 'convbdf no longer blanks wide-bearing glyphs');
      ours.fill(0, at, at + len);
      theirs.fill(0, at, at + len);
    }
    assert.ok(Buffer.from(ours.buffer).equals(Buffer.from(theirs.buffer)), 'contents');
  });
}
