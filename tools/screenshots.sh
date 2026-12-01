#!/bin/sh
# Refresh docs/screenshots/: for every theme in rockbox/themes, its play
# screen (<theme>-wps.png) and main menu (<theme>-menu.png), over adb.
# Each shot switches the theme and restarts Rockbox, so this takes a few
# minutes; it waits between restarts, since restarting Rockbox in quick
# succession has wedged the R1's USB gadget. Afterwards the theme that was
# active before is put back. Deploy first (mise run deploy:adb).
#   tools/screenshots.sh [theme ...]
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
out=$root/docs/screenshots
mkdir -p "$out"
R=${R1_ROCKBOX:-/data/mnt/sd_0/.rockbox}

prev=$(adb shell "grep '^wps:' $R/config.cfg" </dev/null | tr -d '\r' | sed 's#.*/##; s#\.wps$##')
start=$(adb shell "grep '^start in screen:' $R/config.cfg" </dev/null | tr -d '\r' | sed 's/^start in screen: //')

wait_up() {
    sleep 5
    adb wait-for-device
    for i in $(seq 1 30); do
        [ -n "$(adb shell pidof rockbox.r1 </dev/null | tr -d '\r')" ] && break
        sleep 1
    done
    sleep 15   # skin loaded, playback resumed, album art drawn
}

if [ $# -eq 0 ]; then
    set -- $(cd "$root/rockbox/themes" && ls *.cfg | sed 's/\.cfg$//')
fi
for t in "$@"; do
    for view in wps menu; do
        [ $view = wps ] && screen=wps || screen=root
        "$root/tools/r1-apply.sh" "$t" "start in screen: $screen" >/dev/null
        wait_up
        "$root/tools/r1-shot.sh" "$out/$t-$view.png"
    done
done
[ -f "$root/rockbox/themes/$prev.cfg" ] && "$root/tools/r1-apply.sh" "$prev" "start in screen: ${start:-wps}" >/dev/null
echo "restored $prev"
