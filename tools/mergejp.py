#!/usr/bin/env fontforge -lang=py -script
"""Add a Japanese font's kana and kanji to a Latin font.

usage: fontforge -lang=py -script tools/mergejp.py latin.ttf japanese.otf out.ttf "Family Name"

Copies the CJK punctuation, kana, kanji and full-width forms of the
Japanese font into the Latin font (scaled to its em size, keeping the
Japanese advance widths) where the Latin font has no glyph, and saves the
result under a new family name. Rockbox can't fall back to a second font
for missing characters, so a theme font has to carry both scripts.

The new name matters: OFL fonts with a Reserved Font Name (e.g. "Plex",
"iA Writer") can't keep it in a modified version.
"""
import sys

import fontforge

JP_RANGES = [
    (0x3000, 0x303F),   # CJK symbols and punctuation
    (0x3040, 0x309F),   # hiragana
    (0x30A0, 0x30FF),   # katakana
    (0x31F0, 0x31FF),   # katakana phonetic extensions
    (0x3400, 0x4DBF),   # CJK extension A
    (0x4E00, 0x9FFF),   # CJK unified ideographs
    (0xF900, 0xFAFF),   # CJK compatibility ideographs
    (0xFF00, 0xFFEF),   # half-width and full-width forms
]

latin_path, jp_path, out_path, family = sys.argv[1:5]
latin = fontforge.open(latin_path)
jp = fontforge.open(jp_path)
if jp.cidfontname:
    jp.cidFlatten()  # CID-keyed (e.g. IBM Plex Sans JP): copying needs plain glyphs
jp.em = latin.em  # rescales the outlines
latin.encoding = 'UnicodeFull'
jp.encoding = 'UnicodeFull'

added = 0
for lo, hi in JP_RANGES:
    for cp in range(lo, hi + 1):
        if cp not in jp or not jp[cp].isWorthOutputting():
            continue
        if cp in latin and latin[cp].isWorthOutputting():
            continue
        jp.selection.select(('unicode',), cp)
        jp.copy()
        latin.selection.select(('unicode',), cp)
        latin.paste()
        added += 1

style = latin.fontname.split('-', 1)[1] if '-' in latin.fontname else 'Regular'
latin.familyname = family
latin.fontname = family.replace(' ', '') + '-' + style
latin.fullname = family + ' ' + style
latin.appendSFNTName('English (US)', 'Family', family)
latin.appendSFNTName('English (US)', 'Fullname', latin.fullname)
latin.appendSFNTName('English (US)', 'PostScriptName', latin.fontname)
latin.generate(out_path)
print('%s: %d Japanese glyphs added' % (out_path, added))
