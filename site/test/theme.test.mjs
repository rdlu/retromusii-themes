// The JS generator must write the same themes as tools/variants.py: every
// generated variant in rockbox/ is regenerated (at the comfortable size,
// with the metrics of its committed fonts) and compared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFnt } from '../assets/js/lib/fnt.js';
import { generate, resolveRoles, sizedRoles, TEMPLATE, SIZES } from '../assets/js/lib/theme.js';
import { ROOT, data, repoMetrics } from './util.mjs';

const read = (p) => readFileSync(`${ROOT}/rockbox/${p}`, 'utf8');
const tpl = { cfg: read(`themes/${TEMPLATE}.cfg`), wps: read(`wps/${TEMPLATE}.wps`), sbs: read(`wps/${TEMPLATE}.sbs`) };

for (const [name, v] of Object.entries(data.variants)) {
  if (v.template) continue;
  test(`${name} matches tools/variants.py`, () => {
    const roles = resolveRoles(sizedRoles(v, 'comfortable', data.fonts), data.fonts, repoMetrics);
    // the fork's play screen has no big clock: variants.py leaves its font out
    const { big, ...used } = roles;
    const out = generate({
      name, desc: v.desc, accent: v.accent, roles, tpl,
      credits: Object.values(used).map((r) => data.fonts[r.label].credit),
    });
    assert.equal(out.cfg, read(`themes/${name}.cfg`));
    assert.equal(out.wps, read(`wps/${name}.wps`));
    assert.equal(out.sbs, read(`wps/${name}.sbs`));
    for (const r of Object.values(used)) parseFnt(readFileSync(`${ROOT}/rockbox/fonts/${r.file}`));
  });
}

test('every variant generates at every size', () => {
  for (const [name, v] of Object.entries(data.variants)) {
    for (const size of SIZES) {
      const roles = resolveRoles(sizedRoles(v, size, data.fonts), data.fonts, repoMetrics);
      const out = generate({ name, desc: v.desc, accent: v.accent, roles, tpl, credits: [] });
      assert.ok(roles.title.h > roles.body.h, `${name} ${size}: title above body`);
      assert.ok(out.art >= 240 && out.art <= 480, `${name} ${size}: art ${out.art}`);
    }
  }
});
