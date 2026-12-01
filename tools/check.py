#!/usr/bin/env python3
"""Check the themes in rockbox/ before deploying them.

usage: tools/check.py

For every theme .cfg: the files it names (wps, sbs, font, iconsets) are in
rockbox/ or are Rockbox's own. For every skin (.wps, .sbs): each %Fl font is
in rockbox/fonts/, each %xl / %X image is in wps/<skin name>/, no font slot
is loaded twice, and every font slot a viewport uses is loaded. Prints the
problems and exits 1 if there are any.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RB = os.path.join(ROOT, 'rockbox')
# What a Rockbox install has on its own (not in this repo)
STOCK = {'-'}
# Fonts we don't commit (see .gitignore): present on the card, not here
IGNORED_FONTS = {'07-LanaPixel.fnt', '14-LanaPixel.fnt', '21-LanaPixel.fnt', '29-squaredot.fnt',
                 '20-digital7mono.fnt', '12-Sazanami-Mincho.fnt'}

problems = []


def problem(where, msg):
    problems.append('%s: %s' % (os.path.relpath(where, ROOT), msg))


def check_cfg(path):
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        if ': ' not in line or line.startswith('#'):
            continue
        key, val = (s.strip() for s in line.split(': ', 1))
        if key in ('wps', 'sbs', 'font', 'iconset', 'viewers iconset', 'backdrop') and val not in STOCK:
            if not val.startswith('/.rockbox/'):
                problem(path, 'line %d: %s is not under /.rockbox/' % (n, val))
                continue
            rel = val[len('/.rockbox/'):]
            if os.path.basename(rel) in IGNORED_FONTS:
                continue
            if not os.path.exists(os.path.join(RB, rel)):
                problem(path, 'line %d: %s: %s is not in rockbox/' % (n, key, rel))


def check_skin(path):
    name = os.path.splitext(os.path.basename(path))[0]
    imgdir = os.path.join(RB, 'wps', name)
    loaded = {}
    used = set()
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        code = line.split('#', 1)[0] if line.lstrip().startswith('#') else line
        for slot, font in re.findall(r'%Fl\((\d+),([^)]+)\)', code):
            if slot in loaded:
                problem(path, 'line %d: font slot %s loaded twice' % (n, slot))
            loaded[slot] = font
            if font not in IGNORED_FONTS and not os.path.exists(os.path.join(RB, 'fonts', font)):
                problem(path, 'line %d: font %s is not in rockbox/fonts/' % (n, font))
        for img in re.findall(r'%xl\([^,]+,([^,)]+)', code) + re.findall(r'%X\(([^)]+)\)', code):
            if img in ('d', '-'):
                continue
            if not os.path.exists(os.path.join(imgdir, img)):
                problem(path, 'line %d: image %s is not in wps/%s/' % (n, img, name))
        # the font slot is the 6th argument of %V / %Vl / %Vi
        for args in re.findall(r'%V[li]?\(([^)]*)\)', code):
            parts = args.split(',')
            if len(parts) >= 6 and parts[0].isidentifier():
                parts = parts[1:]   # %Vl(label, ...)
            if len(parts) >= 5:
                font = parts[-1].strip()
                if font.isdigit() and int(font) > 1:
                    used.add((font, n))
    for font, n in sorted(used):
        if font not in loaded:
            problem(path, 'line %d: viewport uses font slot %s, which no %%Fl loads' % (n, font))


def main():
    for f in sorted(os.listdir(os.path.join(RB, 'themes'))):
        if f.endswith('.cfg'):
            check_cfg(os.path.join(RB, 'themes', f))
    for f in sorted(os.listdir(os.path.join(RB, 'wps'))):
        if f.endswith(('.wps', '.sbs')):
            check_skin(os.path.join(RB, 'wps', f))
    for p in problems:
        print(p)
    print('%d problem(s)' % len(problems) if problems else 'all themes check out')
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
