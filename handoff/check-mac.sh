#!/bin/bash
# Read-only checks for a fresh clone. Only --azure contacts a remote service.
set -eu
usage() { echo 'Usage: bash handoff/check-mac.sh [--azure]'; }
if (( $# > 1 )); then usage >&2; exit 2; fi
case ${1-} in
  --help|-h) usage; exit 0 ;;
  ''|--azure) ;;
  *) usage >&2; exit 2 ;;
esac
cd "$(dirname "$0")/.."
failed=0
fail() { echo "ERROR  $*" >&2; failed=1; }
warn() { echo "WARN   $*"; }
ok() { echo "OK     $*"; }

if [[ $(uname -s) = Darwin ]]; then
  ok "macOS ($(uname -m))"
  [[ $(uname -m) = arm64 ]] || warn 'Mac packaging requires Apple Silicon.'
  for tool in xcrun codesign iconutil ditto plutil; do
    command -v "$tool" >/dev/null || warn "Mac packaging tool missing: $tool"
  done
else
  warn 'This is not macOS. Mac packaging and shortcuts require a Mac.'
fi

if git --version >/dev/null 2>&1; then ok Git; else fail 'Git unavailable.'; fi
if version=$(node --version 2>/dev/null) && [[ $version =~ ^v([0-9]+)\.([0-9]+)\.[0-9]+$ ]]; then
  major=${BASH_REMATCH[1]}
  minor=${BASH_REMATCH[2]}
  if (( major < 22 || (major == 22 && minor < 13) )); then
    fail "Node $version is too old. Use Node 24 (minimum 22.13)."
  elif (( major != 24 )); then
    warn "Node $version meets the launcher minimum. Node 24 is recommended."
  else
    ok "Node $version"
  fi
else
  fail 'Node unavailable or unrecognized. Use Node 24.'
fi
if COREPACK_ENABLE_NETWORK=0 npm_config_offline=true npm_config_update_notifier=false \
    npm_config_logs_max=0 npm --version >/dev/null 2>&1; then ok npm; else fail 'npm unavailable.'; fi
if python=$(python3 --version 2>/dev/null) && [[ $python = 'Python 3.'* ]]; then
  ok 'Python 3'
else
  warn 'Python 3 is required for serial browser QA.'
fi
if [[ -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
  ok 'Google Chrome'
else
  warn 'Browser QA expects Google Chrome in /Applications.'
fi

for path in launcher/{server.mjs,one-browser.py,bot-trials/build.mjs,compute/{maps,render}.mjs} \
    crosswind/server/start.js parallax/scripts/serve.mjs afterlight/scripts/{build,server}.mjs \
    {crosswind,parallax,afterlight,launcher/bot-trials}/package{,-lock}.json; do
  [[ -f $path ]] || fail "Missing $path"
done
if (( ! failed )); then ok 'Source prerequisites found. See README.md for install steps.'; fi

check_azure() {
  local runner=launcher/compute/render.mjs group rows name size power found=0
  local target="'invoke', '-g', '([[:alnum:]_.-]+)', '-n', 'render-1'"
  if [[ ! -r $runner || ! $(<"$runner") =~ $target ]]; then
    fail "Cannot identify the render-1 group in $runner."
    return
  fi
  group=${BASH_REMATCH[1]}
  if [[ ${RENDER_GROUP-$group} != "$group" ]]; then
    fail 'RENDER_GROUP differs from the fixed runner target. Unset it and retry.'
    return
  fi
  if ! command -v az >/dev/null; then
    fail 'Azure CLI missing. Install it before using --azure.'
    return
  fi
  if ! rows=$(az vm list -d -g "$group" --query '[].[name,hardwareProfile.vmSize,powerState]' \
      -o tsv --only-show-errors 2>/dev/null); then
    fail 'Azure inventory failed. Run az login privately and check the subscription and VM read access.'
    return
  fi
  printf '%-24s %-24s %s\n' NAME SIZE POWER
  while IFS=$'\t' read -r name size power; do
    [[ -n $name ]] || continue
    if [[ ! $name =~ ^[[:alnum:]_.-]+$ || ! $size =~ ^[[:alnum:]_.-]+$ || ! $power =~ ^[[:alpha:][:blank:]]+$ ]]; then
      fail 'Unexpected VM inventory format. Check the Azure CLI version.'
      return
    fi
    printf '%-24s %-24s %s\n' "$name" "$size" "$power"
    if [[ $name = render-1 ]]; then found=1; fi
  done <<< "$rows"
  (( found )) || fail 'Missing render-1. Check your selected subscription and permissions.'
}

if [[ ${1-} = --azure ]]; then
  echo 'Azure inventory only. This does not verify Run Command access or start any VM.'
  check_azure
else
  command -v az >/dev/null || warn 'Azure CLI missing. Only remote bot trials need it.'
  echo 'Azure skipped. Use --azure for read-only VM inventory.'
fi
exit "$failed"
