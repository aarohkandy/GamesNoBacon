#!/bin/sh
# Rebuild every line's face curves from the installed voices. Run after new voices land:
#   sh kit/lips/rerun.sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
GAME=$ROOT/GamesNoBacon/afterlight
CONF=$ROOT/downloads/render-ssh.conf
TMP=$(mktemp -d)
(cd "$GAME" && node --input-type=module -e "
const {voiceManifest}=await import('./scripts/voices.mjs');
const {transmissions}=await import('./scripts/transmissions.mjs');
process.stdout.write(JSON.stringify(Object.entries({...voiceManifest(),...transmissions()}).map(([id,l])=>({id,speaker:l.speaker,text:l.text}))));
") > "$TMP/manifest.json"
rsync -a --delete -e "ssh -F $CONF" "$GAME/assets/voices/" render-2:gamesnobacon-lips/voices/
rsync -a -e "ssh -F $CONF" "$TMP/manifest.json" "$HERE/align.py" render-2:gamesnobacon-lips/
# detached unit on the cores the voice job leaves free
ssh -F "$CONF" render-2 'cd ~/gamesnobacon-lips && rm -rf data && systemd-run --user --wait -q -p WorkingDirectory=$PWD -p StandardOutput=truncate:$PWD/align.log -p StandardError=truncate:$PWD/align.log -E OMP_NUM_THREADS=1 taskset -c 64-79 $PWD/venv/bin/python align.py manifest.json voices data $HOME/gamesnobacon-voices/full.json; s=$?; cat align.log; exit $s'
rsync -a --delete -e "ssh -F $CONF" render-2:gamesnobacon-lips/data/ "$HERE/data/"
rsync -a -e "ssh -F $CONF" render-2:gamesnobacon-lips/report.json "$HERE/report.json"
rm -rf "$TMP"
# once the game has been hooked up, refresh its copy too
[ -d "$GAME/assets/lips" ] && rsync -a --delete "$HERE/data/" "$GAME/assets/lips/"
exit 0
