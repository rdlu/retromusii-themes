#!/bin/sh
# Switch the R1 to a theme over adb, as Settings > Theme Settings would:
# stop Rockbox, merge rockbox/themes/<name>.cfg into the card's config.cfg,
# start Rockbox again. Extra "key: value" arguments are merged too, e.g.
#   tools/r1-apply.sh OneBitDOS "start in screen: root"
# The theme's files must already be on the card (mise run deploy:adb).
set -eu
name=${1:?usage: $0 theme-name [key: value ...]}
shift
root=$(cd "$(dirname "$0")/.." && pwd)
cfg=$root/rockbox/themes/$name.cfg
[ -f "$cfg" ] || { echo "no $cfg" >&2; exit 1; }
R=${R1_ROCKBOX:-/data/mnt/sd_0/.rockbox}
work=$root/.r1-apply
mkdir -p "$work"
trap 'rm -rf "$work"' EXIT

adb shell "cd /; P=\$(pidof rockbox.r1); if [ -n \"\$P\" ]; then kill -INT \$P; for i in \$(seq 1 100); do [ -d /proc/\$P ] || break; usleep 250000; done; fi; base64 $R/config.cfg" \
    </dev/null | tr -d '\r' | base64 -d > "$work/config.cfg"
python3 -I - "$work/config.cfg" "$cfg" "$@" <<'EOF'
import sys
conf, theme, extra = sys.argv[1], sys.argv[2], sys.argv[3:]
def pairs(lines):
    for l in lines:
        l = l.rstrip('\n')
        if l and not l.startswith('#') and ': ' in l:
            k, v = l.split(': ', 1)
            yield k, v
new = dict(pairs(open(theme, encoding='utf-8'))) | dict(pairs(extra))
out, seen = [], set()
for l in open(conf, encoding='utf-8'):
    k = l.split(': ', 1)[0]
    if k in new:
        out.append('%s: %s\n' % (k, new[k])); seen.add(k)
    else:
        out.append(l)
out += ['%s: %s\n' % (k, v) for k, v in new.items() if k not in seen]
open(conf, 'w', encoding='utf-8').write(''.join(out))
EOF
adb push "$work/config.cfg" "$R/config.cfg" </dev/null >/dev/null
adb shell "cd /; sync; start-stop-daemon -S -b -x /usr/bin/bootloader.rb" </dev/null
echo "applied $name"
