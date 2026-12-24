#!/usr/bin/env bash
# Save the shared working tree to GitHub. usage: autosave.sh once|loop
# Public repo: every save is secret-scanned first; a hit stops that save.
set -uo pipefail
R=$HOME/gamebacon/GamesNoBacon K=$HOME/gamebacon/kit B=full-games
save() {
  cd "$R" || return 1
  [ "$(git branch --show-current)" = "$B" ] || { echo "SAVE FAILED: not on $B"; return 1; }
  mkdir -p kit && rsync -a --exclude out --exclude dump --exclude .queue --exclude .farm-ok --exclude '.slot*' --exclude __pycache__ "$K/" kit/
  # a file may vanish while git reads it (other programs write all the time): try again
  for try in 1 2 3 4; do git add -A && break; [ $try = 4 ] && { echo "SAVE FAILED: git add"; return 1; }; sleep 5; done
  git diff --cached --quiet || {
    big=$(git diff --cached --name-only --diff-filter=AM -z | xargs -0 stat -f '%z %N' 2>/dev/null | awk '$1>50000000')
    [ -z "$big" ] || { git reset -q; echo "SAVE FAILED: file over 50 MB: $big"; return 1; }
    gitleaks git --staged --no-banner --redact -l error . >/tmp/gl.$$ 2>&1 || { git reset -q; echo "SAVE FAILED: secret scan"; tail -5 /tmp/gl.$$; rm -f /tmp/gl.$$; return 1; }
    rm -f /tmp/gl.$$
    n=$(git diff --cached --name-only | wc -l | tr -d ' ')
    games=$(git diff --cached --name-only | cut -d/ -f1 | sort -u | grep -E 'crosswind|parallax|afterlight|kit|launcher' | paste -sd, -)
    git commit -q -m "Work in progress: ${games:-repo} ($n files)" -m "Automatic save during the build. May not run on its own." -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" || { echo "SAVE FAILED: commit"; return 1; }
  }
  git -c http.postBuffer=209715200 -c http.version=HTTP/1.1 push -q -u origin "$B" 2>&1 || { echo "SAVE FAILED: push"; return 1; }
  [ "${1:-}" = quiet ] || echo "saved $(git log -1 --format='%h %s')"
}
case "${1:-once}" in once) save ;; loop) while :; do save quiet; sleep 600; done ;; esac
