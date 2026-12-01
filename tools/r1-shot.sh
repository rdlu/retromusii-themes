#!/bin/sh
# Save what the HiBy R1 is showing as a PNG, over adb.
# usage: tools/r1-shot.sh out.png
# The framebuffer is 480x800 RGB565; read the page that is panned in. The
# data comes back through `adb shell` as base64 because `adb pull` can't
# write into every directory (e.g. sandboxed temp dirs). Needs ffmpeg.
set -eu
out=${1:?usage: $0 out.png}
raw=$(mktemp)
trap 'rm -f "$raw"' EXIT

adb shell 'y=$(cut -d, -f2 /sys/class/graphics/fb0/pan); dd if=/dev/fb0 bs=960 skip=$y count=800 2>/dev/null | base64' \
    | tr -d '\r' | base64 -d > "$raw"
ffmpeg -loglevel error -y -f rawvideo -pixel_format rgb565le -video_size 480x800 -i "$raw" "$out"
echo "$out"
