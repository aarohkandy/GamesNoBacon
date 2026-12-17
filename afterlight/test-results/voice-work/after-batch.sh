#!/bin/zsh
set -eu
# Wait for the first worker and its memory guard to terminate. No overlap.
while kill -0 "$1" 2>/dev/null; do
  sleep 4
done
if ! grep -q 'Finished 404 clips' batch.log; then
  printf 'Main run still incomplete. Leaving supplemental lines queued.\n'
  exit 0
fi
cap=$(date -j -f "%Y-%m-%d %H:%M:%S" "2026-12-16 19:39:38" +%s)
remaining=$(( cap - $(date +%s) ))
if [ "$remaining" -le 12 ]; then
  printf 'Insufficient time for supplemental lines.\n'
  exit 0
fi
export AUDIO_MAX_SECONDS="$remaining"
.venv/bin/python -B bounded.py ../../scripts/render-voices.py manifest.json extra.json --output full --seconds "$((remaining - 10))"
