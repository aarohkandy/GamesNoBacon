#!/usr/bin/env bash
# The owner plays: agents' work on this Mac waits until Return is pressed. usage: play.sh <url>
exec python3 "$(dirname "$0")/slot.py" play bash -c 'open "$1"; echo "The Mac is yours. Press Return here when you are done, so the agents can use it again."; read -r _' _ "$1"
