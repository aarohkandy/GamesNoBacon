#!/bin/bash
# Run with Bash 3.2+. All executable probes, including Azure, use local stubs.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export calls="$tmp/calls"
bin="$tmp/bin"
repo="$tmp/fresh clone"
mkdir -p "$bin" "$repo/handoff" "$repo/launcher/compute"
cp handoff/check-mac.sh "$repo/handoff/"
sed -E "s/'-g', '[^']+'/'-g', 'fixture-rg'/" launcher/compute/render.mjs > "$repo/launcher/compute/render.mjs"
for path in launcher/{server.mjs,one-browser.py,bot-trials/build.mjs,compute/maps.mjs} \
    crosswind/server/start.js parallax/scripts/serve.mjs afterlight/scripts/{build,server}.mjs \
    {crosswind,parallax,afterlight,launcher/bot-trials}/package{,-lock}.json; do
  mkdir -p "$repo/${path%/*}"
  touch "$repo/$path"
done
cp -R "$repo" "$tmp/before"
ln -s /usr/bin/dirname "$bin/dirname"
cat > "$bin/probe" <<'STUB'
#!/bin/bash
printf '%s %s\n' "${0##*/}" "$*" >> "$calls"
case "${0##*/} $*" in
  'uname -s') echo Darwin ;;
  'uname -m') echo arm64 ;;
  'node --version') echo "${version:-v24.18.0}" ;;
  'python3 --version') echo 'Python 3.12.0' ;;
  'git --version'|'npm --version') echo '1.0' ;;
  'az vm list -d -g fixture-rg --query [].[name,hardwareProfile.vmSize,powerState] -o tsv --only-show-errors')
    if [[ ${login:-ok} = expired ]]; then echo 'private-login-detail' >&2; exit 1; fi
    printf '%s\n' "${inventory-$'render-1\tStandard_D48s_v5\tVM deallocated'}" ;;
  *) echo 'unexpected command' >> "$calls"; exit 99 ;;
esac
STUB
chmod +x "$bin/probe"
for cmd in uname node python3 git npm az; do ln -s probe "$bin/$cmd"; done
unset RENDER_GROUP version login inventory

check() {
  local status=0 output expected=$1 pattern=$2
  shift 2
  : > "$calls"
  output=$(PATH="$bin" /bin/bash "$repo/handoff/check-mac.sh" "$@" 2>&1) || status=$?
  if [[ $status != "$expected" || $output != *"$pattern"* || $output == *private-* ]] ||
     grep -q '^unexpected command' "$calls"; then
    printf 'Expected status %s and %s, got %s\n%s\n' "$expected" "$pattern" "$status" "$output" >&2
    cat "$calls" >&2
    exit 1
  fi
}

check 0 'Node v24'
if grep -q '^az ' "$calls"; then exit 1; fi
version=v22.13.0 check 0 'recommend'
version=v22.12.0 check 1 '22.13'
check 0 'Usage' --help
check 2 'Usage' --wrong
check 2 'Usage' --azure extra
check 0 'VM deallocated' --azure
[[ $(grep -c '^az ' "$calls") = 1 ]]
RENDER_GROUP=fixture-rg inventory=$'render-1\tStandard_D48s_v5\tVM running' check 0 'VM running' --azure
inventory=$'render-10\tStandard_D4s_v5\tVM running' check 1 'render-1' --azure
inventory='' check 1 'render-1' --azure
inventory='private-malformed-output' check 1 'Unexpected VM inventory format' --azure
login=expired check 1 'az login' --azure
RENDER_GROUP=private-wrong-group check 1 'RENDER_GROUP' --azure
if grep -q '^az ' "$calls"; then exit 1; fi
diff -r "$tmp/before" "$repo"
echo 'changed runner' > "$repo/launcher/compute/render.mjs"
check 1 'Cannot identify' --azure
if grep -q '^az ' "$calls"; then exit 1; fi
cp "$tmp/before/launcher/compute/render.mjs" "$repo/launcher/compute/"
rm "$bin/az" "$bin/python3"
check 0 'Python 3'
check 1 'Azure CLI' --azure
rm "$repo/launcher/server.mjs"
check 1 'launcher/server.mjs'
rm "$bin/node" "$bin/npm" "$bin/git"
check 1 'npm'
echo 'Mac preflight tests passed (mock tools only).'
