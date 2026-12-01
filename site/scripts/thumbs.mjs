// Draw each font set's sample for the builder's cards: the artist, title
// and album rows of its play screen, into static/builder/thumbs/<key>.png.
// Run by `mise run site:assets`, after the fonts are gathered.
import { writeFileSync, mkdirSync } from 'node:fs';
import { openBuilder, ASSETS } from '../test/harness.mjs';
import { Screen } from '../assets/js/lib/skin.js';
import { png } from '../test/png.mjs';

const TOP = 502, HEIGHT = 150; // the three rows, at the comfortable size
const b = openBuilder();
mkdirSync(`${ASSETS}/thumbs`, { recursive: true });
for (const [key, v] of Object.entries(b.data.variants)) {
  const d = await b.design(key);
  // sets with Japanese show it off
  const sample = /kana/.test(v.covers) ? { title: '夜のドライブ Night Drive', artist: 'ナイトクラブ', album: 'Whole Numbers' } : {};
  const { play } = b.preview(d, sample);
  const crop = new Screen(play.w, HEIGHT);
  crop.data.set(play.data.subarray(TOP * play.w * 4, (TOP + HEIGHT) * play.w * 4));
  writeFileSync(`${ASSETS}/thumbs/${key}.png`, png(crop));
}
console.log(`site/static/builder/thumbs: ${Object.keys(b.data.variants).length} samples`);
