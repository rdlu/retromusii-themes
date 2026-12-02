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
import json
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

# The fonts and variants are in tools/variants.json, which the site's theme
# builder reads too (its header describes the format).
with open(os.path.join(ROOT, 'tools', 'variants.json'), encoding='utf-8') as _f:
    _DATA = json.load(_f)
# label -> {src | merge, credit, file}
FONTS = _DATA['fonts']
# name -> accent, description and font roles; without the hand-written template
VARIANTS = {k: v for k, v in _DATA['variants'].items() if not v.get('template')}
# fonts to embolden with bdfscale --bold (none at the moment)
BOLD = set()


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
        spec = FONTS[label]
        if 'merge' in spec:   # [latin, japanese]: merge first
            self.src = self.merge_jp(label, *[os.path.join(SRC, p) for p in spec['merge']])
        else:
            self.src = os.path.join(SRC, spec['src'])
        self.bold = label in BOLD
        self.ttf = self.src.lower().endswith(('.ttf', '.otf'))
        if self.ttf:
            self.cached = self.convert_ttf()
            self.h, self.cw = fnt_metrics(self.cached)
        else:
            h, w = bdf_metrics(self.src)
            self.h, self.cw = h * n, (w + self.bold) * n
        self.file = '%02d-%s.fnt' % (self.h, spec.get('file', label))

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
        shuf = '%Vl(controls,{x},{y},{w},{vh},4)\n%al%?ps<SHUF>'.format(x=x, y=y, w=4 * cw + 2, vh=vh)
        x += 4 * cw + 2 + 2
        rep = '%Vl(controls,{x},{y},{w},{vh},4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>'.format(
            x=x, y=y, w=6 * cw + 4, vh=vh)
        x += 6 * cw + 4 + 2
        mode = '%Vl(controls,{x},{y},{w},{vh},4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>'.format(
            x=x, y=y, w=4 * cw + 4, vh=vh)
    else:          # wide fonts: "7/13", SHUF, R:ALL
        track = '%Vl(metadata,56,{y},{w},{vh},4)\n%al%pp/%pe'.format(y=y, w=7 * cw, vh=vh)
        x = 56 + 7 * cw + 8
        shuf = '%Vl(controls,{x},{y},{w},{vh},4)\n%al%?ps<SHUF>'.format(x=x, y=y, w=4 * cw, vh=vh)
        x += 4 * cw + 8
        rep = '%Vl(controls,{x},{y},{w},{vh},4)\n%al%?mm<|R:ALL|R:ONE|R:SHF|A-B>'.format(
            x=x, y=y, w=5 * cw, vh=vh)
        mode = None
    clock = '%Vl(metadata,{x},{y},{w},{vh},4)'.format(x=clock_x, y=y, w=clock_w, vh=vh)
    badge_w = 6 * cw + 8
    badge = '%Vl(lockscreen,{x},{y},{w},{vh},4)'.format(x=240 - badge_w // 2, y=max(0, y - 1), w=badge_w, vh=vh + 2)
    return y, vh, clock_x, clock_w, badge_w, track, shuf, rep, mode, clock, badge


def bottom(f):
    """The fork's volume and progress rows, at the bottom of the play screen,
    in the top bar's font: VOL- and the level around the volume bar, the
    elapsed and total time around the progress bar."""
    rh = f.h + 2
    yp = 790 - rh                  # the progress row, 10 px above the bottom
    yv = yp - max(rh + 8, 36)      # the volume row: 36 px apart, or 8 px between tall rows
    wl, wd, wt = 4 * f.cw + 2, 7 * f.cw + 2, 5 * f.cw + 2   # VOL-, -24.5dB, 12:34
    vx = 20 + wl + 12
    px = 20 + wt + 12
    return dict(rh=rh, yp=yp, yv=yv, wl=wl, wd=wd, wt=wt,
                vx=vx, vw=460 - wd - 12 - vx, px=px, pw=460 - wt - 12 - px)


def make(name, v, tmp):
    acc = v['accent']
    roles = {r: Font(*v[r]) for r in ('title', 'body', 'bar', 'label', 'big', 'small', 'date', 'menu')}
    T, B, S, D = roles['title'], roles['body'], roles['small'], roles['date']
    if T.h <= B.h or T.label == B.label:
        raise SystemExit('%s: the title must be larger than the artist/album text, '
                         'in another font' % name)
    # the fork's play screen has no big clock: its font isn't needed
    roles.pop('big')
    for f in {f.file: f for f in roles.values()}.values():
        f.build(tmp)
    used = sorted({FONTS[f.label]['credit'] for f in roles.values()})
    head = ('# {n}: OneBitMono with {d} (generated by tools/variants.py).\n# Fonts: {f}.\n'
            .format(n=name, d=v['desc'], f='; '.join(used)))

    # --- WPS
    wps = open(os.path.join(RB, 'wps', TEMPLATE + '.wps'), encoding='utf-8').read()
    old_head = wps[:wps.index('# Theme by:')]
    y, vh, clock_x, clock_w, badge_w, track, shuf, rep, mode, clock, badge = topbar(roles['bar'])
    # rows: artist, title, album, and the badges with genre and playlist,
    # between the album art (480 px wide from y=48, so down to 528) and the
    # volume row; the space left is shared evenly by the five gaps around them
    bt = bottom(roles['bar'])
    room = bt['yv'] - 528
    bh = max(15, S.h + 3)          # the codec and bitrate badges
    ih = max(bh, D.h + 2)          # their row
    rows_h = 2 * B.h + T.h + ih
    # rows too tall to leave 6 px gaps take the room from the album art
    over = max(0, rows_h + 5 * 6 - room)
    art = max(240, 480 - over)
    gap = (room + 480 - art - rows_h) // 5
    y_art = 48 + art + gap         # the artist row
    y_tit = y_art + B.h + gap
    y_alb = y_tit + T.h + gap
    y_inf = y_alb + B.h + gap
    pairs = [
        (old_head, head),
        ('%Fl(2,42-Tiny8.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,24-Spleen.fnt)\n%Fl(5,08-Spleen.fnt)\n'
         '%Fl(7,12-Spleen.fnt)\n%Fl(8,13-Cozette.fnt)',
         '\n'.join('%%Fl(%d,%s)' % (i, roles[r].file) for i, r in
                   ((2, 'title'), (3, 'body'), (4, 'bar'), (5, 'label'), (7, 'small'), (8, 'date')))),
        ('%Vl(metadata,24,22,25,13,-)', '%%Vl(metadata,24,%d,25,13,-)' % (y + vh // 2 - 6)),
        ('%Vl(metadata,56,16,120,26,4)\n%al%pp %Sx(of) %pe', track),
        ('%Vl(metadata,-114,16,64,26,4)', clock),
        ('%Vl(controls,178,16,50,26,4)\n%al%?ps<SHUF>', shuf),
        ('%Vl(controls,230,16,76,26,4)\n%ac%?mm<|REPEAT|REPEAT|REPEAT|REPEAT>', rep),
        ('%Vl(controls,308,16,52,26,4)\n%ar%?mm<|ALL|ONE|SHUF|A-B>', mode or '# (repeat mode is in the label above)'),
        ('%Vl(metadata,437,23,23,10,-)', '%%Vl(metadata,437,%d,23,10,-)' % (y + vh // 2 - 5)),
        ('%Vl(lockscreen,200,15,80,28,4)\n%acLOCKED%Vs(invert)', badge + '\n%%Vf(%s)\n%%acLOCKED%%Vs(invert)' % acc),
        ('%Vl(metadata,20,546,440,28,3)', '%%Vl(metadata,20,%d,440,%d,3)' % (y_art, B.h + 2)),
        ('%Vl(metadata,20,694,40,15,7)', '%%Vl(metadata,20,%d,40,%d,7)' % (y_inf + (ih - bh) // 2, bh)),
        ('%Vl(metadata,66,694,40,15,7)', '%%Vl(metadata,66,%d,40,%d,7)' % (y_inf + (ih - bh) // 2, bh)),
        ('%Vl(metadata,114,694,298,15,8)', '%%Vl(metadata,114,%d,298,%d,8)' % (y_inf + (ih - D.h - 2) // 2, D.h + 2)),
        ('%Vl(lyrics,420,694,40,15,7)', '%%Vl(lyrics,420,%d,40,%d,7)' % (y_inf + (ih - bh) // 2, bh)),
        ('%Vl(metadata,20,590,440,44,2)\n%al%s%it\n%T(0,0,420,42,trackinfo)',
         '%%Vl(metadata,20,%d,440,%d,2)\n%%Vf(%s)\n%%al%%s%%it\n%%T(0,0,420,%d,trackinfo)' % (y_tit, T.h + 2, acc, T.h)),
        ('%Vl(metadata,20,650,440,28,3)', '%%Vl(metadata,20,%d,440,%d,3)' % (y_alb, B.h + 2)),
        ('%Vl(metadata,374,728,86,26,4)\n%ar%?if',
         '%%Vl(metadata,%d,%d,%d,%d,4)\n%%ar%%?if' % (460 - bt['wd'], bt['yv'], bt['wd'], bt['rh'])),
        ('%T(0,0,86,26,volup)', '%%T(0,0,%d,%d,volup)' % (bt['wd'], bt['rh'])),
        ('%Vl(metadata,20,728,50,26,4)', '%%Vl(metadata,20,%d,%d,%d,4)' % (bt['yv'], bt['wl'], bt['rh'])),
        ('%T(0,0,50,26,voldown)', '%%T(0,0,%d,%d,voldown)' % (bt['wl'], bt['rh'])),
        ('%Vl(metadata,82,741,280,1,-)\n%pv(0,0,280,1,vol,backdrop,volbg)\n%T(0,-13,280,26,volume)',
         '%%Vl(metadata,%d,%d,%d,1,-)\n%%Vf(%s)\n%%pv(0,0,%d,1,vol,backdrop,volbg)\n%%T(0,-%d,%d,%d,volume)' % (
             bt['vx'], bt['yv'] + bt['rh'] // 2, bt['vw'], acc, bt['vw'], bt['rh'] // 2, bt['vw'], bt['rh'])),
        ('%Vl(metadata,20,764,62,26,4)', '%%Vl(metadata,20,%d,%d,%d,4)' % (bt['yp'], bt['wt'], bt['rh'])),
        ('%Vl(metadata,398,764,62,26,4)\n%ar%pt', '%%Vl(metadata,%d,%d,%d,%d,4)\n%%ar%%pt' % (460 - bt['wt'], bt['yp'], bt['wt'], bt['rh'])),
        ('%Vl(metadata,94,773,292,11,-)\n%pb(0,0,292,9,',
         '%%Vl(metadata,%d,%d,%d,11,-)\n%%Vf(%s)\n%%pb(0,0,%d,9,' % (bt['px'], bt['yp'] + bt['rh'] // 2 - 4, bt['pw'], acc, bt['pw'])),
        # the album art, and the visualizer (%vz) in the accent colour
        ('%V(0,48,480,480,-)\n%Cl(0,0,480,480,c,c)',
         '%%V(%d,48,%d,%d,-)\n%%Vf(%s)\n%%Cl(0,0,%d,%d,c,c)' % ((480 - art) // 2, art, art, acc, art, art)),
        ('%T(0,0,480,480,playlist)', '%%T(0,0,%d,%d,playlist)' % (art, art)),
    ]
    wps = sub(wps, pairs, name + '.wps')
    open(os.path.join(RB, 'wps', name + '.wps'), 'w', encoding='utf-8').write(wps)

    # --- SBS (the menus' status bar)
    sbs = open(os.path.join(RB, 'wps', TEMPLATE + '.sbs'), encoding='utf-8').read()
    title_w = clock_x - 8 - badge_w - 8 - 24
    np_h = B.h + 2
    np_y = 774 - np_h // 2
    pairs = [
        (sbs[:sbs.index('# Theme by:')], head),
        ('%Fl(2,08-Spleen.fnt)\n%Fl(3,26-Cozette.fnt)\n%Fl(4,12-Spleen.fnt)\n%Fl(5,24-Spleen.fnt)',
         '%%Fl(2,%s)\n%%Fl(3,%s)\n%%Fl(4,%s)\n%%Fl(5,%s)' % (roles['label'].file, B.file, S.file, roles['bar'].file)),
        ('%Vl(info,24,16,300,26,5)', '%%Vl(info,24,%d,%d,%d,5)' % (y, title_w, vh)),
        ('%V(260,16,80,26,5)\n%Vf(ffffff)', '%%V(%d,%d,%d,%d,5)\n%%Vf(%s)' % (clock_x - 8 - badge_w, y, badge_w, vh, acc)),
        ('%Vl(info,-114,16,64,26,5)', '%%Vl(info,%d,%d,%d,%d,5)' % (clock_x, y, clock_w, vh)),
        ('%Vl(info,437,23,23,10,-)', '%%Vl(info,437,%d,23,10,-)' % (y + vh // 2 - 5)),
        ('%Vl(info,60,760,380,28,3)', '%%Vl(info,60,%d,380,%d,3)' % (np_y, np_h)),
    ]
    # a tall now-playing line at the bottom takes its room from the menu
    if np_y < 756:
        pairs.append(('%Vi(menu,20,50,440,710,-)', '%%Vi(menu,20,50,440,%d,-)' % (np_y - 50)))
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
            make(name, {r: tuple(x) if isinstance(x, list) else x for r, x in VARIANTS[name].items()}, tmp)


if __name__ == '__main__':
    main(sys.argv[1:])
