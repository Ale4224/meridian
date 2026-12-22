#!/usr/bin/env bash
# Bot playthroughs in parallel: hours, activity, seed. About half a minute.
cd "$(dirname "$0")/.."; out=$(mktemp -d)
for c in "8 .5 7" "8 .5 11" "8 .9 3" "12 0 5" "10 .2 9"; do set -- $c; (WALL=50 node tools/sim.js $1 $2 $3 > "$out/active$2-seed$3.txt" 2>&1)& done; wait
for f in "$out"/*; do echo "== $(basename $f .txt)"; grep -E 'orbit 5 run0|orbit [6-9] run' "$f" | awk '!s[$3]++' | tr '\n' ';'; echo; grep -E 'perk (auto|orbit|over|unison)|GREAT|attempt|end|wall' "$f" | cut -c1-90; grep press "$f" | awk 'NR<4||NR%8==0' | cut -c1-125; done
