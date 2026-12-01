#!/usr/bin/env python3
"""Gather what the site's theme builder downloads into site/static/builder/.

usage: tools/site-assets.py

The builder makes themes in the browser from the same sources as
tools/variants.py, so they are published with the site:

  variants.json     the fonts and variants (tools/variants.json)
  fonts/            the font sources (fonts-src/) and their licences
  fonts/merged/     ProtoJP and DuoJP: Latin fonts with Japanese merged in
                    by tools/mergejp.py (needs FontForge when .fontcache/
                    doesn't have them yet)
  skin/             RetroMusii-ModernB's .cfg, .wps, .sbs and images, and
                    the iconsets
  ttf2fnt.wasm      the smooth-font converter (tools/ttf2fnt, needs cargo
                    with the wasm32-unknown-unknown target)
  manifest.json     what is where, and the licence files of each font

site/static/builder/ is generated: it is not committed.
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True  # importing variants.py shouldn't leave a __pycache__

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'site', 'static', 'builder')
SRC = os.path.join(ROOT, 'fonts-src')
RB = os.path.join(ROOT, 'rockbox')
TEMPLATE = 'RetroMusii-ModernB'
FONT_EXT = ('.bdf', '.ttf', '.otf')


def copy(src, rel):
    dst = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not (os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src)
            and os.path.getsize(dst) == os.path.getsize(src)):
        shutil.copy2(src, dst)
    return rel


def licences(font_dir):
    """Every file next to a font that isn't a font: its licence texts."""
    found = []
    for base, _dirs, files in os.walk(os.path.join(SRC, font_dir)):
        for f in sorted(files):
            if not f.lower().endswith(FONT_EXT):
                found.append(os.path.relpath(os.path.join(base, f), SRC))
    return sorted(found)


def build_wasm():
    crate = os.path.join(ROOT, 'tools', 'ttf2fnt')
    subprocess.run(['cargo', 'build', '--release', '--lib', '--target', 'wasm32-unknown-unknown'],
                   cwd=crate, check=True)
    return os.path.join(crate, 'target', 'wasm32-unknown-unknown', 'release', 'ttf2fnt.wasm')


def main():
    data = json.load(open(os.path.join(ROOT, 'tools', 'variants.json'), encoding='utf-8'))
    # variants.py knows how to merge the Japanese fonts (and caches them)
    spec = importlib.util.spec_from_file_location('variants', os.path.join(ROOT, 'tools', 'variants.py'))
    variants = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(variants)

    used = {v[role][0] for v in data['variants'].values() for role in
            ('title', 'body', 'bar', 'label', 'big', 'small', 'date', 'menu')}
    manifest = {'template': TEMPLATE, 'fonts': {}, 'images': [], 'icons': [], 'bytes': {}}
    for label in sorted(used):
        font = data['fonts'][label]
        if 'merge' in font:
            merged = variants.Font.merge_jp(label, *[os.path.join(SRC, p) for p in font['merge']])
            path = copy(merged, 'fonts/merged/%s.ttf' % label)
            dirs = [os.path.dirname(p) for p in font['merge']]
        else:
            path = copy(os.path.join(SRC, font['src']), 'fonts/' + font['src'])
            dirs = [os.path.dirname(font['src'])]
        lic = [p for d in dirs for p in licences(d)]
        for p in lic:
            copy(os.path.join(SRC, p), 'fonts/' + p)
        manifest['fonts'][label] = {'path': path, 'licenses': lic}
        manifest['bytes'][path] = os.path.getsize(os.path.join(OUT, path))

    for ext, where in (('cfg', 'themes'), ('wps', 'wps'), ('sbs', 'wps')):
        copy(os.path.join(RB, where, '%s.%s' % (TEMPLATE, ext)), 'skin/%s.%s' % (TEMPLATE, ext))
    # what a theme for upstream Rockbox has and the fork's template doesn't
    copy(os.path.join(ROOT, 'tools', 'upstream', TEMPLATE + '.wps'), 'skin/upstream.wps')
    for f in sorted(os.listdir(os.path.join(RB, 'wps', TEMPLATE))):
        copy(os.path.join(RB, 'wps', TEMPLATE, f), 'skin/images/' + f)
        manifest['images'].append(f)
    cfg = open(os.path.join(RB, 'themes', TEMPLATE + '.cfg'), encoding='utf-8').read()
    for line in cfg.splitlines():
        if line.startswith(('iconset: ', 'viewers iconset: ')):
            f = os.path.basename(line.split(': ', 1)[1])
            copy(os.path.join(RB, 'icons', f), 'skin/icons/' + f)
            manifest['icons'].append(f)

    copy(os.path.join(ROOT, 'tools', 'variants.json'), 'variants.json')
    copy(build_wasm(), 'ttf2fnt.wasm')
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), indent=1)
    total = sum(os.path.getsize(os.path.join(b, f)) for b, _d, fs in os.walk(OUT) for f in fs)
    print('site/static/builder: %d fonts, %.0f MB' % (len(manifest['fonts']), total / 1e6))


if __name__ == '__main__':
    main()
