#!/usr/bin/env python3
"""Scale a BDF bitmap font by an integer factor (each pixel becomes NxN)."""
import sys

def scale_hex_row(hexrow, width, n):
    bits = bin(int(hexrow, 16))[2:].zfill(len(hexrow) * 4)[:width]
    wide = ''.join(b * n for b in bits)
    pad = (-len(wide)) % 8
    wide += '0' * pad
    return '%0*X' % (len(wide) // 4, int(wide, 2)) if wide else ''

def main(src, dst, n):
    out = []
    in_bitmap = False
    bbw = 0
    for line in open(src, encoding='latin-1'):
        line = line.rstrip('\n')
        f = line.split()
        if not f:
            out.append(line); continue
        k = f[0]
        if in_bitmap:
            if k == 'ENDCHAR':
                in_bitmap = False
                out.append(line); continue
            row = scale_hex_row(f[0], bbw, n)
            out.extend([row] * n); continue
        if k == 'SIZE':
            out.append('SIZE %d %s %s' % (int(f[1]) * n, f[2], f[3]))
        elif k == 'FONTBOUNDINGBOX' or k == 'BBX':
            vals = [int(v) * n for v in f[1:5]]
            if k == 'BBX':
                bbw = int(f[1])
            out.append(k + ' ' + ' '.join(map(str, vals)))
        elif k in ('DWIDTH', 'SWIDTH'):
            out.append('%s %d %d' % (k, int(f[1]) * n, int(f[2]) * n) if k == 'DWIDTH' else line)
        elif k in ('PIXEL_SIZE', 'FONT_ASCENT', 'FONT_DESCENT', 'POINT_SIZE', 'CAP_HEIGHT', 'X_HEIGHT', 'AVERAGE_WIDTH'):
            out.append('%s %d' % (k, int(f[1]) * n))
        elif k == 'BITMAP':
            in_bitmap = True
            out.append(line)
        else:
            out.append(line)
    open(dst, 'w', encoding='latin-1').write('\n'.join(out) + '\n')

main(sys.argv[1], sys.argv[2], int(sys.argv[3]))
