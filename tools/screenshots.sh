#!/bin/sh
# Refresh docs/screenshots/: for every theme in rockbox/themes, its play
# screen (<theme>-wps.png) and main menu (<theme>-menu.png), over adb.
# Each shot switches the theme and restarts Rockbox, so this takes a few
# minutes; it waits between restarts, since restarting Rockbox in quick
# succession has wedged the R1's USB gadget. Afterwards the theme that was
# active before is put back. Deploy first (mise run deploy:adb).
#   tools/screenshots.sh [theme ...]
# With PLAY set to a track on the card (as Rockbox names it, e.g.
# "/Music/Artist/Album/01. Track.m4a"), the shots show that track, from its
# start, instead of whatever was playing; what was playing, and where, is
# put back afterwards. A theme can name its own track instead:
#   tools/screenshots.sh "RetroMusii-DOS=/Music/Artist/Album/01. Track.m4a"
# VIEWS picks the shots ("wps menu" by default) and
# SUFFIX is added to their names (<theme>-wps<SUFFIX>.png).
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
out=$root/docs/screenshots
mkdir -p "$out"
R=${R1_ROCKBOX:-/data/mnt/sd_0/.rockbox}

prev=$(adb shell "grep '^wps:' $R/config.cfg" </dev/null | tr -d '\r' | sed 's#.*/##; s#\.wps$##')
start=$(adb shell "grep '^start in screen:' $R/config.cfg" </dev/null | tr -d '\r' | sed 's/^start in screen: //')

# Rockbox keeps what it plays in .playlist_control and where in .resume.cfg;
# a .new file is the newer one, renamed over the other at the next start.
stash() {
    adb shell "cd $R; for f in .playlist_control .resume.cfg .resume.cfg.new; do rm -f \$f.shots; [ -f \$f ] && cp \$f \$f.shots; done; true" </dev/null
}
unstash() {
    adb shell "cd /; P=\$(pidof rockbox.r1); if [ -n \"\$P\" ]; then kill -INT \$P; for i in \$(seq 1 160); do [ -d /proc/\$P ] || break; usleep 250000; done; fi; cd $R; rm -f .resume.cfg.new; for f in .playlist_control .resume.cfg .resume.cfg.new; do [ -f \$f.shots ] && mv \$f.shots \$f; done; true" </dev/null
}
play() {
    # resume at index 0 of a one-track playlist; CRC -1 means "trust the index"
    adb shell "cd /; P=\$(pidof rockbox.r1); if [ -n \"\$P\" ]; then kill -INT \$P; for i in \$(seq 1 160); do [ -d /proc/\$P ] || break; usleep 250000; done; fi" </dev/null
    vol=$(adb shell "cd $R; grep -h '^volume:' .resume.cfg.new .resume.cfg 2>/dev/null | head -1" </dev/null | tr -d '\r')
    printf 'P:6::\nA:0:0:%s\n' "$1" > "$root/.shots-control"
    printf '%s\npitch: 10000\nspeed: 10000\nIDX: 0\nCRC: -1\nELA: 0\nOFF: 0\nPLM: 0\n' "${vol:-volume: -300}" > "$root/.shots-resume"
    adb push "$root/.shots-control" "$R/.playlist_control" </dev/null >/dev/null
    adb push "$root/.shots-resume" "$R/.resume.cfg" </dev/null >/dev/null
    adb shell "rm -f $R/.resume.cfg.new" </dev/null
    rm -f "$root/.shots-control" "$root/.shots-resume"
}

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
case "${PLAY:-} $*" in
    *=*|[!\ ]*) stash; stashed=1 ;;
    *) stashed= ;;
esac
[ -n "${PLAY:-}" ] && play "$PLAY"
for t in "$@"; do
    case "$t" in
        *=*) play "${t#*=}"; t=${t%%=*} ;;
    esac
    for view in ${VIEWS:-wps menu}; do
        [ $view = wps ] && screen=wps || screen=root
        "$root/tools/r1-apply.sh" "$t" "start in screen: $screen" >/dev/null
        wait_up
        "$root/tools/r1-shot.sh" "$out/$t-$view${SUFFIX:-}.png"
    done
done
[ -n "$stashed" ] && unstash
[ -f "$root/rockbox/themes/$prev.cfg" ] && "$root/tools/r1-apply.sh" "$prev" "start in screen: ${start:-wps}" >/dev/null
echo "restored $prev"
