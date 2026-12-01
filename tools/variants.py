#!/usr/bin/env python3
"""Generate the RetroMusii theme variants from RetroMusii-ModernB.

usage: tools/variants.py [name ...]     (default: every variant)

Each variant swaps RetroMusii-ModernB's fonts for one of picopadii's font pairs,
scaled by whole numbers so the pixels stay square, and adds an accent colour
(Material 200-300 tones, which read well on black). The layout follows the
fonts: the track title is always larger than the rest and in a different
font from the artist and album; the top bar packs its labels by character width, and the artist /
title / album rows stack by font height.

Writes rockbox/themes/<name>.cfg, rockbox/wps/<name>.wps and .sbs, the
images in rockbox/wps/<name>/ (copied from RetroMusii-ModernB), and the scaled
fonts in rockbox/fonts/. Needs Rockbox's convbdf (RB_TOOLS, as in
build-fonts.sh).
"""
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RB = os.path.join(ROOT, 'rockbox')
SRC = os.path.join(ROOT, 'fonts-src')
RB_TOOLS = os.environ.get('RB_TOOLS', os.path.join(ROOT, '..', 'rockbox', 'tools'))
CONVBDF = os.path.join(RB_TOOLS, 'convbdf')
CONVTTF = os.path.join(RB_TOOLS, 'convttf')
# convttf output, kept between runs: converting a CJK font takes a while
CACHE = os.path.join(ROOT, '.fontcache')
TEMPLATE = 'RetroMusii-ModernB'

# label, source BDF (in fonts-src/), and the licence line for the headers
FONTS = {
    'IBMVGA':   ('oldschool/ibm-vga-8x14.bdf', 'BmPlus IBM VGA 8x14 (CC BY-SA 4.0, VileR)'),
    'IBMBIOS':  ('oldschool/ibm-bios-8x8.bdf', 'BmPlus IBM BIOS 8x8 (CC BY-SA 4.0, VileR)'),
    'Fixed6x13B': ('misc-fixed/misc-fixed-6x13B.bdf', 'misc-fixed 6x13B (public domain)'),
    'Fixed5x8': ('misc-fixed/misc-fixed-5x8.bdf', 'misc-fixed 5x8 (public domain)'),
    'Departure': ('departure-mono/departure-mono-11.bdf', 'Departure Mono (OFL 1.1, Helena Zhang)'),
    'Tiny5':    ('tiny5/tiny5.bdf', 'Tiny5 (OFL 1.1, the Tiny5 Project Authors)'),
    'BESCII':   ('bescii/bescii-mono.bdf', 'BESCII Mono (CC0, Damian Vila)'),
    'Arcade':   ('arcade/arcade.bdf', 'Arcade, from Press Start 2P (OFL 1.1, CodeMan38)'),
    'Pico8':    ('pico8/pico8.bdf', 'PICO-8 font (CC0, Lexaloffle Games)'),
    'Ark10':    ('ark-pixel/ark-pixel-10px-proportional-ja.bdf', 'Ark Pixel 10px (OFL 1.1, TakWolf)'),
    'Ark12':    ('ark-pixel/ark-pixel-12px-proportional-ja.bdf', 'Ark Pixel 12px (OFL 1.1, TakWolf)'),
    'Galmuri7': ('galmuri/Galmuri7.bdf', 'Galmuri7 (OFL 1.1, Lee Minseo)'),
    'Galmuri9': ('galmuri/Galmuri9.bdf', 'Galmuri9 (OFL 1.1, Lee Minseo)'),
    'Galmuri11': ('galmuri/Galmuri11.bdf', 'Galmuri11 (OFL 1.1, Lee Minseo)'),
    'Fusion8':  ('fusion-pixel/fusion-pixel-8px-monospaced-ja.bdf', 'Fusion Pixel 8px (OFL 1.1, TakWolf)'),
    'Fusion12': ('fusion-pixel/fusion-pixel-12px-monospaced-ja.bdf', 'Fusion Pixel 12px (OFL 1.1, TakWolf)'),
    # Moralerspace HW (Monaspace + IBM Plex Sans JP). "Moralerspace" is a
    # Reserved Font Name and the .fnt conversion is a Modified Version, so
    # the converted fonts are called MonaJP.
    'MonaJPKrypton':  ('moralerspace/MoralerspaceKryptonHW-Regular.ttf', 'MonaJP Krypton, from Moralerspace HW (OFL 1.1, Yuko Otawara)'),
    'MonaJPKryptonB': ('moralerspace/MoralerspaceKryptonHW-Bold.ttf', 'MonaJP Krypton Bold, from Moralerspace HW (OFL 1.1, Yuko Otawara)'),
    # Latin fonts with IBM Plex Sans JP's kana and kanji merged in by
    # tools/mergejp.py: (latin, japanese) sources. "iA Writer" and "Plex" are
    # Reserved Font Names, hence ProtoJP and DuoJP.
    'ProtoJP':   (('0xproto/0xProto-Regular.ttf', 'plex-sans-jp/IBMPlexSansJP-Regular.otf'),
                  'ProtoJP: 0xProto (OFL 1.1, 0xType) + IBM Plex Sans JP (OFL 1.1, IBM)'),
    'ProtoJPB':  (('0xproto/0xProto-Bold.ttf', 'plex-sans-jp/IBMPlexSansJP-Bold.otf'),
                  'ProtoJP Bold: 0xProto (OFL 1.1, 0xType) + IBM Plex Sans JP (OFL 1.1, IBM)'),
    'DuoJP':     (('ia-writer-duo/iAWriterDuoS-Regular.ttf', 'plex-sans-jp/IBMPlexSansJP-Regular.otf'),
                  'DuoJP: iA Writer Duo (OFL 1.1, iA) + IBM Plex Sans JP (OFL 1.1, IBM)'),
    'DuoJPB':    (('ia-writer-duo/iAWriterDuoS-Bold.ttf', 'plex-sans-jp/IBMPlexSansJP-Bold.otf'),
                  'DuoJP Bold: iA Writer Duo (OFL 1.1, iA) + IBM Plex Sans JP (OFL 1.1, IBM)'),
    'MonaJPRadonB':   ('moralerspace/MoralerspaceRadonHW-Bold.ttf', 'MonaJP Radon Bold, from Moralerspace HW (OFL 1.1, Yuko Otawara)'),
}
# fonts to embolden with bdfscale --bold (none at the moment)
BOLD = set()

# Font roles (WPS slot): title (2), body: artist and album (3), top bar (4),
# label: the lock screen's Battery (5), big: the lock-screen clock and
# battery (6), small: badges, times, volume (7), date: the lock screen's (8),
# menu: the theme font.
VARIANTS = {
    'RetroMusii-DOS': {
        'desc': "picopadii's DOS fonts, amber",
        'accent': 'FFD54F',  # Material Amber 300
        'title': ('IBMBIOS', 4), 'body': ('IBMVGA', 2), 'bar': ('IBMBIOS', 2),
        'label': ('IBMBIOS', 1), 'big': ('IBMVGA', 3), 'small': ('IBMBIOS', 1),
        'date': ('IBMVGA', 1), 'menu': ('IBMVGA', 3),
    },
    'RetroMusii-Unix': {
        'desc': "picopadii's Unix fonts, terminal green",
        'accent': 'AED581',  # Material Light Green 300
        'title': ('Fixed5x8', 4), 'body': ('Fixed6x13B', 2), 'bar': ('Fixed6x13B', 2),
        'label': ('Fixed5x8', 1), 'big': ('Fixed6x13B', 3), 'small': ('Fixed6x13B', 1),
        'date': ('Fixed6x13B', 1), 'menu': ('Fixed6x13B', 3),
    },
    'RetroMusii-ModernA': {
        'desc': "picopadii's Modern A fonts, indigo",
        'accent': '9FA8DA',  # Material Indigo 200
        'title': ('Tiny5', 4), 'body': ('Departure', 2), 'bar': ('Departure', 2),
        'label': ('Tiny5', 1), 'big': ('Departure', 3), 'small': ('Tiny5', 2),
        'date': ('Departure', 1), 'menu': ('Departure', 3),
    },
    'RetroMusii-Commodore': {
        'desc': "picopadii's Commodore font, C64 blue",
        'accent': '8C9EFF',  # Material Indigo A100
        'title': ('Arcade', 4), 'body': ('BESCII', 3), 'bar': ('BESCII', 2),
        'label': ('BESCII', 1), 'big': ('BESCII', 4), 'small': ('BESCII', 1),
        'date': ('BESCII', 2), 'menu': ('BESCII', 4),
    },
    # Latin with accents, kana and kanji: Galmuri for the playful title,
    # Ark Pixel for the rest
    'RetroMusii-Kana': {
        'desc': 'Galmuri and Ark Pixel (Latin, kana, kanji), deep purple',
        'accent': 'B39DDB',  # Material Deep Purple 200
        'title': ('Galmuri11', 2), 'body': ('Ark10', 2), 'bar': ('Galmuri9', 2),
        'label': ('Galmuri7', 1), 'big': ('Galmuri11', 2), 'small': ('Galmuri9', 1),
        'date': ('Ark10', 1), 'menu': ('Ark12', 2),
    },
    # Fusion Pixel: the 8 px monospaced at 4x is the closest to PICO-8
    'RetroMusii-Fusion': {
        'desc': 'Fusion Pixel (Latin, kana, kanji), indigo',
        'accent': '9FA8DA',  # Material Indigo 200
        'title': ('Fusion8', 4), 'body': ('Fusion12', 2), 'bar': ('Fusion12', 2),
        'label': ('Fusion8', 1), 'big': ('Fusion8', 4), 'small': ('Fusion12', 1),
        'date': ('Fusion12', 1), 'menu': ('Fusion12', 3),
    },
    # Smooth (anti-aliased) fonts from TTF: sizes are in pixels, not scales
    'RetroMusii-MonaJP': {
        'desc': 'MonaJP Krypton, from Moralerspace (Monaspace + IBM Plex Sans JP), cyan',
        'accent': '80DEEA',  # Material Cyan 200
        'title': ('MonaJPKryptonB', 40), 'body': ('MonaJPKrypton', 30), 'bar': ('MonaJPKrypton', 26),
        'label': ('MonaJPKrypton', 14), 'big': ('MonaJPKryptonB', 40), 'small': ('MonaJPKrypton', 16),
        'date': ('MonaJPKrypton', 20), 'menu': ('MonaJPKrypton', 40),
    },
    # the same with Radon (Monaspace's handwriting face) for the track title
    'RetroMusii-MonaJP-Radon': {
        'desc': 'MonaJP Krypton with a Radon title, from Moralerspace (Monaspace + IBM Plex Sans JP), cyan',
        'accent': '80DEEA',  # Material Cyan 200
        'title': ('MonaJPRadonB', 40), 'body': ('MonaJPKrypton', 30), 'bar': ('MonaJPKrypton', 26),
        'label': ('MonaJPKrypton', 14), 'big': ('MonaJPKryptonB', 40), 'small': ('MonaJPKrypton', 16),
        'date': ('MonaJPKrypton', 20), 'menu': ('MonaJPKrypton', 40),
    },
    # 0xProto and iA Writer Duo with Japanese (see ProtoJP / DuoJP above)
    'RetroMusii-ProtoJP': {
        'desc': 'ProtoJP (0xProto + IBM Plex Sans JP), teal',
        'accent': '80CBC4',  # Material Teal 200
        'title': ('ProtoJPB', 46), 'body': ('ProtoJP', 30), 'bar': ('ProtoJP', 26),
        'label': ('ProtoJP', 14), 'big': ('ProtoJPB', 40), 'small': ('ProtoJP', 16),
        'date': ('ProtoJP', 20), 'menu': ('ProtoJP', 40),
    },
    'RetroMusii-DuoJP': {
        'desc': 'DuoJP (iA Writer Duo + IBM Plex Sans JP), indigo',
        'accent': '9FA8DA',  # Material Indigo 200
        'title': ('DuoJPB', 40), 'body': ('DuoJP', 30), 'bar': ('DuoJP', 26),
        'label': ('DuoJP', 14), 'big': ('DuoJPB', 40), 'small': ('DuoJP', 16),
        'date': ('DuoJP', 20), 'menu': ('DuoJP', 40),
    },
    'RetroMusii-DuoJP-Proto': {
        'desc': 'DuoJP with a ProtoJP Bold title, indigo',
        'accent': '9FA8DA',  # Material Indigo 200
        'title': ('ProtoJPB', 46), 'body': ('DuoJP', 30), 'bar': ('DuoJP', 26),
        'label': ('DuoJP', 14), 'big': ('ProtoJPB', 40), 'small': ('DuoJP', 16),
        'date': ('DuoJP', 20), 'menu': ('DuoJP', 40),
    },
    'RetroMusii-Arcade': {
        'desc': "picopadii's Arcade fonts, pink",
        'accent': 'F48FB1',  # Material Pink 200
        'title': ('Arcade', 4), 'body': ('Pico8', 4), 'bar': ('Arcade', 2),
        'label': ('Pico8', 1), 'big': ('Arcade', 4), 'small': ('Pico8', 2),
        'date': ('Pico8', 3), 'menu': ('Arcade', 4),
    },
}


def bdf_metrics(path):
    """(line height, widest ASCII advance) of a BDF font. Only ASCII counts
    for the width: the layout sizes its fields for digits and Latin, and a
    CJK font's full-width glyphs would double it."""
    asc = desc = width = 0
    enc = -1
    for line in open(path, encoding='latin-1'):
        f = line.split()
        if not f:
            continue
        if f[0] == 'FONT_ASCENT':
            asc = int(f[1])
        elif f[0] == 'FONT_DESCENT':
            desc = int(f[1])
        elif f[0] == 'ENCODING':
            enc = int(f[1])
        elif f[0] == 'DWIDTH' and 32 <= enc < 127:
            width = max(width, int(f[1]))
    return asc + desc, width


def fnt_metrics(path):
    """(line height, widest ASCII advance) of a Rockbox .fnt file."""
    import struct
    d = open(path, 'rb').read()
    maxw, h, _asc, _depth, first, _dflt, size, nbits, noff, nwid = struct.unpack('<HHHHIIIIII', d[4:36])
    if not nwid:
        return h, maxw
    pos = 36 + nbits
    if noff:
        wide = nbits >= 0xFFDB
        pos += (-pos) % (4 if wide else 2)
        pos += noff * (4 if wide else 2)
    widths = d[pos:pos + nwid]
    return h, max(widths[c - first] for c in range(32, 127) if 0 <= c - first < len(widths))


class Font:
    """A font role: a BDF scaled by n, or a TTF/OTF rendered at n px."""
    def __init__(self, label, n):
        self.label, self.n = label, n
        spec = FONTS[label][0]
        if isinstance(spec, tuple):   # (latin, japanese): merge first
            self.src = self.merge_jp(label, *[os.path.join(SRC, p) for p in spec])
        else:
            self.src = os.path.join(SRC, spec)
        self.bold = label in BOLD
        self.ttf = self.src.lower().endswith(('.ttf', '.otf'))
        if self.ttf:
            self.cached = self.convert_ttf()
            self.h, self.cw = fnt_metrics(self.cached)
        else:
            h, w = bdf_metrics(self.src)
            self.h, self.cw = h * n, (w + self.bold) * n
        self.file = '%02d-%s.fnt' % (self.h, label)

    @staticmethod
    def merge_jp(label, latin, jp):
        os.makedirs(CACHE, exist_ok=True)
        out = os.path.join(CACHE, label + '.ttf')
        if not (os.path.exists(out) and os.path.getmtime(out) >= max(
                os.path.getmtime(latin), os.path.getmtime(jp),
                os.path.getmtime(os.path.join(ROOT, 'tools', 'mergejp.py')))):
            family = label[:-1] if label.endswith('B') else label
            subprocess.run(['fontforge', '-lang=py', '-script', os.path.join(ROOT, 'tools', 'mergejp.py'),
                            latin, jp, out, family], check=True,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return out

    def convert_ttf(self):
        """Render at the pixel size whose line height is closest to n: fonts
        differ a lot in line spacing (0xProto's is about 1.5 em)."""
        os.makedirs(CACHE, exist_ok=True)

        def render(px):
            out = os.path.join(CACHE, '%s-%dpx.fnt' % (self.label, px))
            if not (os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(self.src)):
                # BMP only (Rockbox's limit); anti-aliased (4-bit) glyphs
                subprocess.run([CONVTTF, '-p', str(px), '-l', '65535', '-o', out, self.src],
                               check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return out, fnt_metrics(out)[0]

        out, h = render(self.n)
        if abs(h - self.n) > 1:
            out, h = render(max(6, round(self.n * self.n / h)))
        return out

    def build(self, tmp):
        out = os.path.join(RB, 'fonts', self.file)
        if self.ttf:
            shutil.copyfile(self.cached, out)
            return
        src = self.src
        if self.n > 1 or self.bold:
            src = os.path.join(tmp, '%s-x%d.bdf' % (self.label, self.n))
            subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'bdfscale.py')]
                           + (['--bold'] if self.bold else [])
                           + [self.src, src, str(self.n)], check=True)
        subprocess.run([CONVBDF, '-f', '-l', '65535', '-o', out, src], check=True,
                       stdout=subprocess.DEVNULL)


def sub(text, pairs, what):
    for old, new in pairs:
        if text.count(old) != 1:
            raise SystemExit('%s: expected one %r' % (what, old))
        text = text.replace(old, new)
    return text


def topbar(f):
    """Viewports of the top bar for a font: x positions packed by width."""
    h, cw = f.h, f.cw
    y = max(0, 29 - (h + 2) // 2)
    vh = h + 2
    clock_w = 5 * cw + 4
    clock_x = 432 - clock_w
    if cw <= 12:   # RetroMusii-ModernB's layout
        track = ('%Vl(metadata,56,{y},{w},{vh},4)\n%al%pp %Sx(of) %pe').format(y=y, w=9 * cw + 12, vh=vh)
        x = 56 + 9 * cw + 12 + 2
        shuf = '%Vl(metadata,{x},{y},{w},{vh},4)\n%al%?ps<SHUF>'.format(x=x, y=y, w=4 * cw + 2, vh=vh)
        x += 4 * cw + 2 + 2
        rep = '%Vl(metadata,{x},{y},{w},{vh},4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>'.format(
            x=x, y=y, w=6 * cw + 4, vh=vh)
        x += 6 * cw + 4 + 2
        mode = '%Vl(metadata,{x},{y},{w},{vh},4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>'.format(
            x=x, y=y, w=4 * cw + 4, vh=vh)
    else:          # wide fonts: "7/13", SHUF, R:ALL
        track = '%Vl(metadata,56,{y},{w},{vh},4)\n%al%pp/%pe'.format(y=y, w=7 * cw, vh=vh)
        x = 56 + 7 * cw + 8
        shuf = '%Vl(metadata,{x},{y},{w},{vh},4)\n%al%?ps<SHUF>'.format(x=x, y=y, w=4 * cw, vh=vh)
        x += 4 * cw + 8
        rep = '%Vl(metadata,{x},{y},{w},{vh},4)\n%al%?mm<|R:ALL|R:ONE|R:SHF|A-B>'.format(
            x=x, y=y, w=5 * cw, vh=vh)
        mode = None
    clock = '%Vl(controls,{x},{y},{w},{vh},4)'.format(x=clock_x, y=y, w=clock_w, vh=vh)
    badge_w = 6 * cw + 8
    badge = '%Vl(lockscreen,{x},{y},{w},{vh},4)'.format(x=434 - badge_w, y=max(0, y - 1), w=badge_w, vh=vh + 2)
    return y, vh, clock_x, clock_w, badge_w, track, shuf, rep, mode, clock, badge


def make(name, v, tmp):
    acc = v['accent']
    roles = {r: Font(*v[r]) for r in ('title', 'body', 'bar', 'label', 'big', 'small', 'date', 'menu')}
    T, B, S = roles['title'], roles['body'], roles['small']
    if T.h <= B.h or T.label == B.label:
        raise SystemExit('%s: the title must be larger than the artist/album text, '
                         'in another font' % name)
    for f in {f.file: f for f in roles.values()}.values():
        f.build(tmp)
    used = sorted({FONTS[f.label][1] for f in roles.values()})
    head = ('# {n}: OneBitMono with {d} (generated by tools/variants.py).\n# Fonts: {f}.\n'
            .format(n=name, d=v['desc'], f='; '.join(used)))

    # --- WPS
    wps = open(os.path.join(RB, 'wps', TEMPLATE + '.wps'), encoding='utf-8').read()
    old_head = wps[:wps.index('# Theme by:')]
    y, vh, clock_x, clock_w, badge_w, track, shuf, rep, mode, clock, badge = topbar(roles['bar'])
    # metadata rows: artist, title, album between y=546 and the volume row
    rows_h = 2 * B.h + T.h
    gap = max(0, min(8, (100 - rows_h) // 2))
    y_art = 546
    y_tit = y_art + B.h + gap
    y_alb = y_tit + T.h + gap
    sh = max(12, S.h)
    pairs = [
        (old_head, head),
        ('%Fl(2,30-Pico8.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,24-Spleen.fnt)\n%Fl(5,08-Spleen.fnt)\n'
         '%Fl(6,32-Spleen.fnt)\n%Fl(7,12-Spleen.fnt)\n%Fl(8,13-Cozette.fnt)',
         '\n'.join('%%Fl(%d,%s)' % (i, roles[r].file) for i, r in
                   ((2, 'title'), (3, 'body'), (4, 'bar'), (5, 'label'), (6, 'big'), (7, 'small'), (8, 'date')))),
        ('%Vl(metadata,24,22,25,13,-)', '%%Vl(metadata,24,%d,25,13,-)' % (y + vh // 2 - 6)),
        ('%Vl(metadata,56,16,120,26,4)\n%al%pp %Sx(of) %pe', track),
        ('%Vl(controls,-114,16,64,26,4)', clock),
        ('%Vl(metadata,178,16,50,26,4)\n%al%?ps<SHUF>', shuf),
        ('%Vl(metadata,230,16,76,26,4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>', rep),
        ('%Vl(metadata,308,16,52,26,4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>', mode or '# (repeat mode is in the label above)'),
        ('%Vl(metadata,437,23,23,10,-)', '%%Vl(metadata,437,%d,23,10,-)' % (y + vh // 2 - 5)),
        ('%Vl(lockscreen,-128,15,80,28,4)\n%acLOCKED%Vs(invert)', badge + '\n%%Vf(%s)\n%%acLOCKED%%Vs(invert)' % acc),
        ('%Vl(metadata,20,546,330,30,3)', '%%Vl(metadata,20,%d,350,%d,3)' % (y_art, B.h + 2)),
        ('%Vl(metadata,375,549,40,15,7)', '%%Vl(metadata,375,%d,40,%d,7)' % (y_art + 3, max(15, S.h + 3))),
        ('%Vl(metadata,420,549,40,15,7)', '%%Vl(metadata,420,%d,40,%d,7)' % (y_art + 3, max(15, S.h + 3))),
        ('%Vl(metadata,20,580,440,30,2)\n%al%s%it\n%T(0,0,420,30,trackinfo)',
         '%%Vl(metadata,20,%d,440,%d,2)\n%%Vf(%s)\n%%al%%s%%it\n%%T(0,0,420,%d,trackinfo)' % (y_tit, T.h + 2, acc, T.h)),
        ('%Vl(metadata,20,614,440,28,3)', '%%Vl(metadata,20,%d,440,%d,3)' % (y_alb, B.h + 2)),
        ('%Vl(metadata,420,653,42,12,7)\n%ac%?if', '%%Vl(metadata,392,%d,70,%d,7)\n%%ar%%?if' % (659 - sh // 2, sh)),
        ('%T(0,0,40,12,volup)', '%%T(0,0,70,%d,volup)' % sh),
        ('%Vl(metadata,28,653,35,12,7)', '%%Vl(metadata,20,%d,62,%d,7)' % (659 - sh // 2, sh)),
        ('%Vl(metadata,90,658,300,1,-)', '%%Vl(metadata,90,658,300,1,-)\n%%Vf(%s)' % acc),
        ('%Vl(metadata,18,685,35,15,7)', '%%Vl(metadata,14,%d,44,%d,7)' % (693 - sh // 2, max(15, sh))),
        ('%Vl(metadata,426,685,35,15,7)\n%ac%pt', '%%Vl(metadata,422,%d,44,%d,7)\n%%ar%%pt' % (693 - sh // 2, max(15, sh))),
        ('%Vl(metadata,60,688,360,11,-)', '%%Vl(metadata,60,688,360,11,-)\n%%Vf(%s)' % acc),
        ('%Vl(controls,100,728,140,30,-)', '%%Vl(controls,100,728,140,30,-)\n%%Vf(%s)' % acc),
        ('%Vl(controls,240,728,140,30,-)', '%%Vl(controls,240,728,140,30,-)\n%%Vf(%s)' % acc),
        ('%Vl(lockscreen,20,740,200,50,6)', '%%Vl(lockscreen,20,740,240,50,6)\n%%Vf(%s)' % acc),
    ]
    wps = sub(wps, pairs, name + '.wps')
    open(os.path.join(RB, 'wps', name + '.wps'), 'w', encoding='utf-8').write(wps)

    # --- SBS (the menus' status bar)
    sbs = open(os.path.join(RB, 'wps', TEMPLATE + '.sbs'), encoding='utf-8').read()
    title_w = clock_x - 8 - badge_w - 8 - 24
    np_h = B.h + 2
    pairs = [
        (sbs[:sbs.index('# Theme by:')], head),
        ('%Fl(2,08-Spleen.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,12-Spleen.fnt)\n%Fl(5,24-Spleen.fnt)',
         '%%Fl(2,%s)\n%%Fl(3,%s)\n%%Fl(4,%s)\n%%Fl(5,%s)' % (roles['label'].file, B.file, S.file, roles['bar'].file)),
        ('%Vl(info,24,16,300,26,5)', '%%Vl(info,24,%d,%d,%d,5)' % (y, title_w, vh)),
        ('%V(260,16,80,26,5)\n%Vf(ffffff)', '%%V(%d,%d,%d,%d,5)\n%%Vf(%s)' % (clock_x - 8 - badge_w, y, badge_w, vh, acc)),
        ('%Vl(info,-114,16,64,26,5)', '%%Vl(info,%d,%d,%d,%d,5)' % (clock_x, y, clock_w, vh)),
        ('%Vl(info,437,23,23,10,-)', '%%Vl(info,437,%d,23,10,-)' % (y + vh // 2 - 5)),
        ('%Vl(info,60,760,380,28,3)', '%%Vl(info,60,%d,380,%d,3)' % (774 - np_h // 2, np_h)),
    ]
    sbs = sub(sbs, pairs, name + '.sbs')
    open(os.path.join(RB, 'wps', name + '.sbs'), 'w', encoding='utf-8').write(sbs)

    # --- theme .cfg
    cfg = open(os.path.join(RB, 'themes', TEMPLATE + '.cfg'), encoding='utf-8').read()
    cfg_head = cfg[:cfg.index('# Theme by:')]
    pairs = [
        (cfg_head, head),
        ('selector type: bar (inverse)', 'selector type: bar (color)\nline selector start color: %s\n'
         'line selector text color: 000000' % acc),
        ('font: /.rockbox/fonts/39-Cozette.fnt', 'font: /.rockbox/fonts/' + roles['menu'].file),
        ('wps: /.rockbox/wps/%s.wps' % TEMPLATE, 'wps: /.rockbox/wps/%s.wps' % name),
        ('sbs: /.rockbox/wps/%s.sbs' % TEMPLATE, 'sbs: /.rockbox/wps/%s.sbs' % name),
    ]
    cfg = sub(cfg, pairs, name + '.cfg')
    open(os.path.join(RB, 'themes', name + '.cfg'), 'w', encoding='utf-8').write(cfg)

    imgs = os.path.join(RB, 'wps', name)
    shutil.rmtree(imgs, ignore_errors=True)
    shutil.copytree(os.path.join(RB, 'wps', TEMPLATE), imgs)
    print('%-16s menu %s, title %s, body %s, bar %s, small %s' % (
        name, roles['menu'].file, T.file, B.file, roles['bar'].file, S.file))


def main(names):
    for tool in (CONVBDF, CONVTTF):
        if not os.access(tool, os.X_OK):
            raise SystemExit('%s not found (build it with make -C <rockbox>/tools %s, or set RB_TOOLS)'
                             % (tool, os.path.basename(tool)))
    with tempfile.TemporaryDirectory() as tmp:
        for name in names or VARIANTS:
            make(name, VARIANTS[name], tmp)


if __name__ == '__main__':
    main(sys.argv[1:])
