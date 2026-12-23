#!/bin/sh
# one owner-idle slot each: slot.py stops any run at 60 s
cd /Users/aaroh/gamebacon
echo "== old road"; OLDROAD=/private/tmp/claude-501/s/579647489205/scratchpad/oldroad python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/_perf-road.js --no-changes
echo "== new road"; python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/_perf-road.js --no-changes
