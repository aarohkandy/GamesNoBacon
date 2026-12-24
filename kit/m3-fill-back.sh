#!/bin/bash
# Brings the filler's match results back from the M3 each minute, so nothing is lost when its battery ends.
cd /Users/aaroh/gamebacon; O=round2/leads/crosswind/rules/m3-matches
while :; do
  rsync -a -e "ssh -F downloads/m3-ssh.conf -o ConnectTimeout=20" m3:gamesnobacon/fill/out/ $O/ 2>/dev/null || n=$((n+1)); [ ${n:-0} -ge 10 ] && exit
  sleep 60
done
