// Render a theme's preview to PNG files, to look at the renderer's work:
//   node scripts/render.mjs RetroMusii-DOS [size] [RRGGBB] [out-dir]
// FIRMWARE=fork renders the theme as built for the R1 Bluetooth fork.
import { writeFileSync, mkdirSync } from 'node:fs';
import { openBuilder } from '../test/harness.mjs';
import { png } from '../test/png.mjs';

const [key = 'RetroMusii-ModernB', size = 'comfortable', accent = '', out = 'shots'] = process.argv.slice(2);
const b = openBuilder();
const d = await b.design(key, size, accent || null, null, process.env.FIRMWARE === 'fork' ? 'fork' : 'upstream');
mkdirSync(out, { recursive: true });
for (const [screen, scr] of Object.entries(b.preview(d, process.env.TITLE ? { title: process.env.TITLE } : {}))) {
  const file = `${out}/${key}-${size}-${screen}.png`;
  writeFileSync(file, png(scr));
  console.log(file);
}
