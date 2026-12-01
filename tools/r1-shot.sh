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

# Copy the frame to a file in one read first: piping dd straight into base64
# reads the rows slowly, and moving content (scrolling text) comes out sheared.
adb shell 'y=$(cut -d, -f2 /sys/class/graphics/fb0/pan); f=/tmp/r1-shot.raw; dd if=/dev/fb0 of=$f bs=$((960*800)) count=1 skip=$((y/800)) 2>/dev/null; base64 $f; rm -f $f' \
    | tr -d '\r' | base64 -d > "$raw"
ffmpeg -loglevel error -y -f rawvideo -pixel_format rgb565le -video_size 480x800 -i "$raw" "$out"
echo "$out"
