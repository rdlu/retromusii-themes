#!/usr/bin/env python3
"""Scale a BDF bitmap font by an integer factor (each pixel becomes NxN).

usage: bdfscale.py [--bold] in.bdf out.bdf N

--bold emboldens before scaling, the way bitmap fonts make their bold
cuts: each glyph gets one more column, and every pixel also sets the one
to its right.
"""
import sys

SCALED_PROPS = ('PIXEL_SIZE', 'POINT_SIZE', 'FONT_ASCENT', 'FONT_DESCENT',
                'CAP_HEIGHT', 'X_HEIGHT', 'AVERAGE_WIDTH')


def rows_to_bits(rows, width):
    return [bin(int(r, 16))[2:].zfill(len(r) * 4)[:width] for r in rows]


def bits_to_hex(bits):
    if not bits:
        return '00'
    bits += '0' * ((-len(bits)) % 8)
    return '%0*X' % (len(bits) // 4, int(bits, 2))


def emit_glyph(out, glyph, n, bold=False):
    """glyph: dict with header lines, bbx [w, h, x, y], dwidth, rows."""
    w, h, x, y = glyph['bbx']
    bits = rows_to_bits(glyph['rows'], w)
    adv = glyph['dwidth']
    if bold and w > 0:
        bits = [''.join('1' if (b + '0')[i] == '1' or ('0' + b)[i] == '1' else '0'
                        for i in range(w + 1)) for b in bits]
        w += 1
        adv += 1
    for line in glyph['head']:
        k = line.split()[0]
        if k == 'DWIDTH':
            out.append('DWIDTH %d 0' % (adv * n))
        elif k == 'BBX':
            out.append('BBX %d %d %d %d' % (w * n, h * n, x * n, y * n))
        else:
            out.append(line)
    out.append('BITMAP')
    for b in bits:
        row = bits_to_hex(''.join(c * n for c in b))
        out.extend([row] * n)
    out.append('ENDCHAR')


def main(argv):
    bold = '--bold' in argv
    argv = [a for a in argv if a != '--bold']
    src, dst, n = argv[0], argv[1], int(argv[2])

    out = []
    glyph = None
    in_bitmap = False
    for line in open(src, encoding='latin-1'):
        line = line.rstrip('\n')
        f = line.split()
        k = f[0] if f else ''

        if glyph is not None:
            if in_bitmap:
                if k == 'ENDCHAR':
                    emit_glyph(out, glyph, n, bold)
                    glyph, in_bitmap = None, False
                else:
                    glyph['rows'].append(k)
                continue
            if k == 'BITMAP':
                in_bitmap = True
                continue
            if k == 'BBX':
                glyph['bbx'] = [int(v) for v in f[1:5]]
            elif k == 'DWIDTH':
                glyph['dwidth'] = int(f[1])
            glyph['head'].append(line)
            continue

        if k == 'STARTCHAR':
            glyph = {'head': [line], 'rows': [], 'bbx': [0, 0, 0, 0], 'dwidth': 0}
        elif k == 'SIZE':
            out.append('SIZE %d %s %s' % (int(f[1]) * n, f[2], f[3]))
        elif k == 'FONTBOUNDINGBOX':
            out.append('FONTBOUNDINGBOX ' + ' '.join(str(int(v) * n) for v in f[1:5]))
        elif k in SCALED_PROPS:
            out.append('%s %d' % (k, int(f[1]) * n))
        else:
            out.append(line)

    open(dst, 'w', encoding='latin-1').write('\n'.join(out) + '\n')


if __name__ == '__main__':
    main(sys.argv[1:])
