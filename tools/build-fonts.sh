#!/bin/sh
# Regenerate the Rockbox .fnt files in rockbox/fonts/ from the BDF sources
# in fonts-src/. Needs Rockbox's convbdf (RB_TOOLS, default: the rockbox
# checkout next to this one) and python3.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
convbdf=${RB_TOOLS:-$root/../rockbox/tools}/convbdf
out=$root/rockbox/fonts
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

if [ ! -x "$convbdf" ]; then
    echo "convbdf not found at $convbdf (build it with 'make -C <rockbox>/tools convbdf', or set RB_TOOLS)" >&2
    exit 1
fi

# Cozette: native 13 px, plus exact 2x (26 px) and 3x (39 px, the menus).
# -l 65535: the BMP only; convbdf can't store glyphs above it.
"$convbdf" -f -l 65535 -o "$out/13-Cozette.fnt" "$root/fonts-src/cozette/cozette.bdf"
python3 -I "$root/tools/bdfscale.py" "$root/fonts-src/cozette/cozette.bdf" "$tmp/cozette-x2.bdf" 2
"$convbdf" -f -l 65535 -o "$out/26-Cozette.fnt" "$tmp/cozette-x2.bdf"
python3 -I "$root/tools/bdfscale.py" "$root/fonts-src/cozette/cozette.bdf" "$tmp/cozette-x3.bdf" 3
"$convbdf" -f -l 65535 -o "$out/39-Cozette.fnt" "$tmp/cozette-x3.bdf"

# PICO-8 (3x5 glyphs on a 4x6 cell), scaled 5x: a 30 px line. ASCII only.
# Needs convbdf with the fix for monospaced glyphs wider than 16 px (rockbox
# commit "convbdf: fix glyph offsets ..."); older ones garble it.
python3 -I "$root/tools/bdfscale.py" "$root/fonts-src/pico8/pico8.bdf" "$tmp/pico8-x5.bdf" 5
"$convbdf" -f -o "$out/30-Pico8.fnt" "$tmp/pico8-x5.bdf"

# Spleen: every native size, named by pixel height.
for sz in 5x8 6x12 8x16 12x24 16x32; do
    h=${sz#*x}
    "$convbdf" -f -o "$out/$(printf %02d "$h")-Spleen.fnt" "$root/fonts-src/spleen/spleen-$sz.bdf"
done

ls -l "$out"/*-Cozette.fnt "$out"/*-Spleen.fnt "$out"/*-Pico8.fnt
