#!/usr/bin/env python3
"""farm.py: run anything heavy on the render box instead of the Mac. No slot.py, nothing renders on the Mac.
  farm.py run  <game> -- <any command>     tests, lint, typecheck, build, Blender, node scripts
  farm.py shot <game> -- <capture command> builds the game first     e.g. farm.py shot parallax -- node shot.mjs
  farm.py clip <game> <driver.mjs> <out.mp4> [--seconds 10] [--size 1280x720]
  farm.py bake <script.py|file.blend> [more.py] [-- script args]    Blender 5.3 + MPFB, all 80 cores
  farm.py sim  <game> --seeds 1-64 -- node scripts/matches.js {seed} 4
  farm.py mirror                           the background uploader (starts by itself)
  farm.py setup --box render-2             once per new box (seeded from GitHub)
Options (before --): --out DIR, --no-build, --timeout SECONDS, --box NAME, --cores N, --scale F.
render-2 is filled first. Short shots have their own places.
Every job checks the content of its game's source files (and kit code) against the Mac's, as they were when you
launched it; it sends what differs or stops with NOT STARTED: stale. Each result says "source <hash> built <time>".
A job stops before starting if the box has never had some file of its game (--allow-missing runs it anyway). Jobs queue by kind; time limits start after the wait. A folder argument over 20 MB sends only its scripts: name the data files you need.
A background loop keeps a copy of the working tree on the box: code within seconds, big binaries last (taken from
GitHub when the box can). Jobs never wait for it; your latest small files and the files you name go with the job,
and the job prints what is still uploading.
Write-back: only files the job itself changed (by content). Without --out they return to their place only inside its own
game, demos/ or the scratchpad, and only if the Mac's file is still the one the job was given; every other changed
file (another game, kit/, edited meanwhile) lands in kit/out/kept-<job>/ instead. --out DIR takes them all. Commands run at the SAME absolute paths as on the Mac, where you stand
if that is the game, kit/ or a scratchpad (else the game folder), so scripts work unchanged. /Applications/Blender
and playwright launches are redirected. New images, video, json, models come back to the path they would have here.
Each job has its own network (fixed ports never clash) and everything it started dies with it.
SERVER FRAMES ARE FOR LOOKS AND LAYOUT ONLY (software WebGL). They say NOTHING about Mac frame rate.
Pages render at --scale 0.667 device pixels (same layout and click points, 1440x810 comes back 960x540); 1 = full.
driver.mjs: export default async (page, url) => {menu clicks}; optional export async function frame(page,i,t).
clip steps page and game server 16 ms per frame (62.5 fps, real speed). Audio clocks and CSS animation do not step.
"""
import fcntl, glob, hashlib, io, json, os, re, shlex, shutil, subprocess, sys, tarfile, tempfile, time, uuid

# one line per box: Azure resource group, CPU weight against other services there (100 is normal), cores for
# browsers, cores for everything else, (first Blender core, Blender processes), jobs at once by kind.
# Addresses live in the ssh config.
BOXES = {
    "render-1": ("HOMEBASE-RG", 50, "48-79", "0-79", (0, 2), {"browser": 6, "run": 6, "sim": 1, "blender": 2}),
    "render-2": ("HOMEBASE-RG", 100, "0-79", "0-79", (0, 2), {"browser": 12, "run": 8, "sim": 1, "blender": 2}),
}
# extra browser places that only short single pictures may take, so nobody waits long for one frame
EXPRESS = {"render-2": 4, "render-1": 0}


def short(mode, cmd, limit):
    """A shot that will be over in about a minute and a half: a tight --timeout, or the same script ran that fast."""
    if mode != "shot":
        return False
    if limit <= 150:
        return True
    script = next((os.path.basename(t) for t in cmd if t.endswith((".mjs", ".js", ".py"))), None)
    try:
        with open(os.path.join(STATE, "farm.log"), errors="replace") as f:
            runs = [int(m.group(1)) for line in f if script and " shot " in line and script in line
                    for m in [re.search(r" rc=0 .* run=(\d+)s ", line)] if m][-5:]
    except OSError:
        return False
    return bool(runs) and sorted(runs)[len(runs) // 2] < 90


def core_count(spec):
    lo, hi = map(int, spec.split("-"))
    return hi - lo + 1


# Stands in for the Blender binary inside every job: 4 Blender processes in all across the boxes, 16 threads each,
# on cores browsers do not rely on. It counts processes, so one job that starts nine waits like nine jobs.
BLENDER_WRAP = """#!/bin/sh
real=/blender-real/blender
case "$1" in -v|--version) exec $real "$@";; esac
[ -n "$FARM_BLENDER_SLOT" ] && exec $real "$@"
while :; do for i in @SLOTS@; do exec 9>>@B@/lock/blender_proc_$i; flock -n 9 && break 2; done; sleep 2; done
export FARM_BLENDER_SLOT=$i
exec taskset -c $((@LO@+i*16))-$((@LO@+i*16+15)) $real -t 16 "$@"
"""
HERE = os.path.dirname(os.path.realpath(__file__))
REPO = next((p for p in (os.path.join(os.path.dirname(HERE), "GamesNoBacon"), os.path.dirname(HERE))
             if os.path.isdir(os.path.join(p, "crosswind"))), None)
GB = os.path.dirname(REPO or HERE)
STATE = os.path.join(HERE, "out")
CONF = os.environ.get("FARM_SSH_CONF", os.path.join(GB, "downloads", "render-ssh.conf"))
# three shared connections: sshd allows about ten sessions on each, and every waiting job holds one
SSH = ["ssh", "-F", CONF, "-o", "ControlMaster=auto", "-o", f"ControlPath=~/.ssh/farm-%C-{os.getpid() % 3}", "-o", "ControlPersist=120"]
# a broken shared connection fails every retry the same way, so retries go direct
DIRECT = ["ssh", "-F", CONF, "-o", "ControlMaster=no", "-o", "ControlPath=none"]
# Mesa llvmpipe through ANGLE: about 400 ms a frame at 1440x810, SwiftShader was 2600
GL = os.environ.get("FARM_GL", "--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist --enable-gpu")
BLENDER = "$HOME/blender-5.3.1-linux-x64/blender"
KEEP = "jpg jpeg png webp gif mp4 webm json txt csv log exr hdr glb gltf bin ktx2 blend npy wav ogg mp3".split()
SKIP_DIRS = {"node_modules", "dist", ".git", "test-results", "artifacts", ".cache", "__pycache__", "Gameplay",
             "handoff", ".queue", "face-test"}
SCRIPT = (".mjs", ".js", ".cjs", ".py", ".json", ".sh", ".ts")
SMALL = 3e5
# what a job must see exactly as the Mac has it, checked by content
CODE = (".js", ".mjs", ".cjs", ".py", ".sh")
SOURCE = CODE + (".ts", ".tsx", ".jsx", ".css", ".html", ".json", ".glsl", ".vert", ".frag", ".wgsl", ".svg")

SHIM = r"""// redirect every playwright launch to the box's own Chromium and software GL
const Module = require('module'), load = Module._load, gl = process.env.FARM_GL.split(' ')
const fix = o => ({ ...o, channel: undefined, executablePath: process.env.FARM_CHROME,
  args: [...(o.args || []).filter(a => !/--use-angle|--use-gl|--enable-gpu|swiftshader/.test(a)), ...gl] })
// same CSS layout and click coordinates, fewer device pixels: software GL cost is per pixel
const k = +process.env.FARM_SCALE, small = (o = {}) => o.viewport === null ? o : { ...o, deviceScaleFactor: (o.deviceScaleFactor || 1) * k }
Module._load = function (...a) {
  const m = load.apply(this, a), c = m && typeof m === 'object' && m.chromium
  if (c && c.launch && !c.__farm) {
    const launch = c.launch.bind(c), persist = c.launchPersistentContext.bind(c)
    c.__farm = true; c.launchPersistentContext = (d, o = {}) => persist(d, small(fix(o)))
    c.launch = async (o = {}) => {
      const b = await launch(fix(o)), ctx = b.newContext.bind(b)
      b.newContext = o => ctx(small(o))  // browser.newPage goes through here too: wrapping it as well scales twice
      return b
    }
  }
  return m
}
"""

CLIP = r"""// fixed-step capture: one 16 ms tick of server and page per encoded frame
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
const [repo, game, driver, out, seconds, size] = process.argv.slice(2), dir = `${repo}/${game}`
const realNow = performance.now.bind(performance); let virtual = null
performance.now = () => virtual ?? realNow()  // the game servers step off this clock
const { chromium } = createRequire(`${dir}/package.json`)('playwright')
const load = p => import(pathToFileURL(`${dir}/${p}`))
let port
if (game === 'afterlight') {
  const s = (await load('scripts/server.mjs')).createGameServer(`${dir}/dist`)
  s.listen(0, '127.0.0.1'); await once(s, 'listening'); port = s.address().port
} else {
  const m = await load(game === 'crosswind' ? 'server/host.js' : 'tactical/server/host.js')
  port = (await m.startHost({ port: 0, root: `${dir}/dist` })).port
}
const url = `http://127.0.0.1:${port}/`, drive = await import(pathToFileURL(driver))
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] })
const page = await browser.newPage({ viewport: { width, height } })
page.on('pageerror', e => console.error('page error:', e.message))
page.setDefaultTimeout(180000)
await page.clock.install()
await page.goto(url)
await drive.default(page, url)
await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
virtual = realNow()
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '125/2', '-i', '-',
  '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] })
const frames = Math.round(seconds * 62.5), began = realNow()
for (let i = 0; i < frames; i++) {
  await drive.frame?.(page, i, i * 0.016)
  virtual += 16; await new Promise(r => setTimeout(r, 10))
  await page.clock.runFor(16)
  if (!ff.stdin.write(await page.screenshot({ type: 'jpeg', quality: 94 }))) await once(ff.stdin, 'drain')
}
ff.stdin.end(); await once(ff, 'close')
console.log(`clip: ${frames} frames, ${((realNow() - began) / 1000).toFixed(1)} s`)
await browser.close(); process.exit(ff.exitCode)
"""


def die(msg):
    sys.exit("farm: " + msg)


def run(cmd, **kw):
    # stderr goes to a file: the lingering ssh master keeps a pipe open and would stall every first call
    with tempfile.TemporaryFile() as err:
        r = subprocess.run(cmd, stderr=err, **kw)
        err.seek(0)
        r.stderr = err.read()
    return r


def ssh(box, script, data=None, out=subprocess.PIPE, tries=4):
    """Run a bash script on the box. Retries only when ssh itself fails (255)."""
    for n in range(tries):
        if hasattr(data, "read"):
            data.seek(0)
            kw = {"stdin": data}
        else:
            kw = {"input": data} if data is not None else {"stdin": subprocess.DEVNULL}
        r = run((DIRECT if n else SSH) + [box, "bash -c " + shlex.quote(script)], stdout=out, **kw)
        if r.returncode != 255 or n == tries - 1:
            return r
        time.sleep(3 * (n + 1))


def wake(box):
    if ssh(box, "true", tries=2).returncode == 0:
        return
    az = os.path.expanduser("~/.local/bin/az")
    print(f"farm: {box} not answering, starting it", flush=True)
    r = subprocess.run([az if os.path.exists(az) else "az", "vm", "start", "-g", BOXES[box][0], "-n", box],
                       capture_output=True, text=True)
    for _ in range(24):
        if ssh(box, "true", tries=1).returncode == 0:
            return
        time.sleep(5)
    die(f"cannot reach {box} (Tailscale signed out, or az failed: {r.stderr.strip()[-200:]})")


def inside(path, root):
    return path == root or path.startswith(root + os.sep)


# ---------------------------------------------------------------- the mirror

def scan(game=".", assets=True):
    """{path relative to the workspace: [mtime_ns, size]} of everything the box should have."""
    top = "GamesNoBacon" if game == "." else "GamesNoBacon/" + game
    roots = [(os.path.join(GB, top), top), (os.path.join(GB, "kit"), "kit"),
             (os.path.join(GB, "GamesNoBacon", "kit", "people"), "GamesNoBacon/kit/people")]  # the shared cast every game imports
    if assets:  # only these: downloads/ also holds the ssh config
        roots += [(d, "downloads/" + os.path.basename(d)) for d in glob.glob(os.path.join(GB, "downloads", "*"))
                  if os.path.basename(d) == "mpfb" or os.path.basename(d).startswith(("polyhaven", "blackwater"))]
    found = {}
    for root, name in roots:
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.startswith(".dist-") and not (x == "kit" and d in (REPO, os.path.join(GB, "kit")))
                       and not (d == os.path.join(GB, "kit") and x == "out")]
            for n in files:
                if n.startswith(".slot") or n == ".DS_Store" or n.endswith((".zip", ".pyc")):
                    continue
                p = os.path.join(d, n)
                try:
                    st = os.lstat(p)
                except OSError:
                    continue
                if st.st_mode & 0o170000 == 0o100000:
                    found[name + "/" + os.path.relpath(p, root)] = [st.st_mtime_ns, st.st_size]
    for e in os.scandir(os.path.join(REPO, "kit")):  # and the single files beside it that games import (first-start.js, frame.js ...)
        if e.is_file(follow_symlinks=False) and e.name.endswith((".js", ".mjs", ".json")):
            found["GamesNoBacon/kit/" + e.name] = [e.stat().st_mtime_ns, e.stat().st_size]
    return found


def read_state(box):
    try:
        return json.load(open(os.path.join(STATE, f"mirror-{box}.json")))
    except (OSError, ValueError):
        return None


def write_state(box, state):
    path = os.path.join(STATE, f"mirror-{box}.json")
    with open(path + ".tmp", "w") as f:
        json.dump(state, f)
    os.replace(path + ".tmp", path)


def tarball(files):
    """files: {name in tar: local path, bytes or (bytes, mtime)}. Returns a temp file, so nothing big sits in memory."""
    buf = tempfile.TemporaryFile()
    with tarfile.open(fileobj=buf, mode="w:gz", compresslevel=1) as tar:
        for name, src in files.items():
            if isinstance(src, (bytes, tuple)):
                data, mtime = src if isinstance(src, tuple) else (src, int(time.time()))
                info = tarfile.TarInfo(name)
                info.size, info.mtime = len(data), mtime
                tar.addfile(info, io.BytesIO(data))
            else:
                try:
                    tar.add(src, name, recursive=False)
                except OSError:
                    pass  # deleted while we were reading
    buf.seek(0)
    return buf


def digest(path, git=False):
    h = hashlib.sha1(b"blob %d\0" % os.path.getsize(path)) if git else hashlib.md5()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def snapshot(now, games):
    """{path: (bytes, mtime)} of every source file of these games and of the kit code, read now."""
    snap = {}
    for p in now:
        part = p.split("/")
        if not (part[0] == "kit" and p.endswith(CODE) or p.startswith("GamesNoBacon/kit/") and p.lower().endswith(SOURCE)
                or part[0] == "GamesNoBacon" and len(part) > 2 and part[1] in games and p.lower().endswith(SOURCE)):
            continue
        path = os.path.join(GB, p)
        for _ in range(5):  # others edit all the time: take a copy that did not change while it was read
            try:
                before = os.stat(path).st_mtime_ns
                with open(path, "rb") as f:
                    snap[p] = (f.read(), before / 1e9)
                if os.stat(path).st_mtime_ns == before:
                    break
            except OSError:
                break  # gone since the scan
    return snap


def source_check(games):
    """Box side, in the job folder: drop sources the Mac no longer has, then list those whose content differs."""
    names = " -o ".join(f"-iname '*{e}'" for e in SOURCE)
    skip = " ".join(f"-not -path '*/{d}/*'" for d in sorted(SKIP_DIRS | {".vite"}))
    finds = "; ".join(f"[ ! -d GamesNoBacon/{g} ] || find GamesNoBacon/{g} -type f \\( {names} \\) {skip}" for g in games)
    return f"""cd $J/gb
{{ {finds or ':'}; }} | {{ grep -vxF -f <(cut -c35- $J/manifest) || true; }} | xargs -d '\\n' -r rm -f
md5sum -c --quiet $J/manifest 2>/dev/null | sed 's/: FAILED.*//; s/^/STALE /'
cd $J"""


def hashes(out):
    """Box side: content of every file a job could send back, listed before it starts and again after."""
    names = " -o ".join(f"-iname '*.{e}'" for e in KEEP)
    skip = "! -path '*/node_modules/*' ! -path '*/dist/*' ! -path '*/.vite/*' ! -path 'gb/downloads/*' ! -path 'private/farm/*'"
    return (f"(cd $J && find gb private -type f {skip} ! -name package-lock.json \\( {names} \\) -print0"
            f" | xargs -0 -r -P 16 -n 16 md5sum > {out})")


def belongs(name, game):
    """May this output be written to its own place on the Mac without --out?"""
    top, _, rest = name.partition("/")
    return top == "private" or rest.startswith(("demos/", "GamesNoBacon/demos/")) or \
        (game != "." and rest.startswith(f"GamesNoBacon/{game}/"))


def remote_url():
    try:
        m = re.search(r"url = (https://github\.com/\S+)", open(os.path.join(REPO, ".git", "config")).read())
        return m.group(1) if m else None
    except OSError:
        return None


def box_has(box, rels):
    """Which of these big files the box already has, or can write from its own GitHub clone."""
    lines = "".join(f"{digest(os.path.join(GB, r))}\t{digest(os.path.join(GB, r), git=True)}\t{r}\n" for r in rels)
    url = remote_url()
    fetch = f"""[ -d $G ] || git clone -q --bare --depth 1 -b full-games {shlex.quote(url)} $G
[ -n "$(find $G/FETCH_HEAD -mmin -1 2>/dev/null)" ] || {{ git -C $G fetch -q --depth 1 origin +full-games:refs/heads/full-games
  [ $(du -sm $G | cut -f1) -lt 800 ] || git -C $G gc -q --prune=now; }}""" if url else ""
    r = ssh(box, f"""G=$HOME/gamesnobacon/github; L=$HOME/gamesnobacon/live; mkdir -p $L
{fetch}
while IFS=$'\\t' read -r md5 sha p; do
  [ "$(md5sum 2>/dev/null < "$L/$p" | cut -c1-32)" = "$md5" ] && {{ echo "$p"; continue; }}
  git -C $G cat-file -e $sha 2>/dev/null || continue
  mkdir -p "$(dirname "$L/$p")" && git -C $G cat-file blob $sha > "$L/$p.part" && mv "$L/$p.part" "$L/$p" && echo "$p"
done""", data=lines.encode(), tries=1)
    if r.returncode == 255:
        raise OSError("box unreachable")
    return set(r.stdout.decode().splitlines())


def first_state(box):
    r = ssh(box, "cd $HOME/gamesnobacon/live 2>/dev/null || exit 0; find . -type f -not -path '*/node_modules/*' -print0 | xargs -0 -r md5sum", tries=1)
    if r.returncode == 255:
        raise OSError("box unreachable")
    there = {l[34:].removeprefix("./"): l[:32] for l in r.stdout.decode(errors="replace").splitlines()}
    files = {p: v for p, v in scan().items() if p in there and digest(os.path.join(GB, p)) == there[p]}
    return {"files": files, "clean": 0}


def mirror_step(box, state, asked):
    """Send one batch (or one big file). Returns False when nothing is left to do."""
    now = scan()
    sent = state["files"]
    gone = [p for p in sent if p not in now]
    if gone:
        r = ssh(box, "cd $HOME/gamesnobacon/live && xargs -0 -r rm -f --", data="\0".join(gone).encode(), tries=1)
        if r.returncode:
            raise OSError("box unreachable")
        for p in gone:
            del sent[p]
    todo = sorted((p for p in now if sent.get(p) != now[p]),
                  key=lambda p: (p.startswith("downloads/"), now[p][1] > SMALL, p in sent, now[p][1]))
    state["pending"] = [len(todo), sum(now[p][1] for p in todo)]
    if not todo:
        state["clean"] = time.time()
        return bool(gone)
    # big game assets would wait for ever behind small files that keep changing: every step takes one, newest first
    games = sorted((p for p in todo if p.startswith("GamesNoBacon/") and now[p][1] > SMALL), key=lambda p: -now[p][0])
    # ask GitHub again every 90 s: a save there gets a file onto the box far faster than this Mac can upload it
    new = [p for p in games if asked.get(p) != now[p] or time.time() - asked.get("when", 0) > 90]
    if new:
        have = box_has(box, new)
        asked["when"] = time.time()
        for p in new:
            asked[p] = now[p]
            if p in have:
                sent[p] = now[p]
    extra = [p for p in games if sent.get(p) != now[p]][:1]
    todo = [p for p in todo if p not in games]
    big = [p for p in todo if now[p][1] > SMALL and asked.get(p) != now[p]]
    if big and not extra and now[todo[0]][1] > SMALL:  # small files are out; ask what need not be uploaded at all
        have = box_has(box, big)
        for p in big:
            asked[p] = now[p]
            if p in have:
                sent[p] = now[p]
        return True
    batch, size = [], 0
    for p in todo:
        if batch and size + now[p][1] > 1.5e6:
            break
        batch.append(p)
        size += now[p][1]
    # a file still being written would cut the archive short: leave it for the next round
    batch = [p for p in batch + extra if time.time() - now[p][0] / 1e9 > 2]
    if not batch:
        time.sleep(1)
        return True
    r = ssh(box, """set -e; B=$HOME/gamesnobacon; S=$(mktemp -d $B/stage.XXXXXX); trap 'rm -rf "$S"' EXIT; mkdir -p $B/live
tar -xzf - -C $S; rsync -a -@-1 $S/ $B/live/""", data=tarball({p: os.path.join(GB, p) for p in batch}), tries=1)
    if r.returncode:
        raise OSError("upload failed: " + r.stderr.decode(errors="replace")[-200:])
    for p in batch:
        sent[p] = now[p]
    return True


def lock_free():
    """True if no mirror loop holds the lock."""
    with open(os.path.join(STATE, ".mirror.lock"), "a") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            return True
        except BlockingIOError:
            return False


def ready(box):
    return box == "render-1" or os.path.exists(os.path.join(STATE, f"mirror-{box}.json"))


def start_mirror():
    if lock_free():
        with open(os.path.join(STATE, "mirror.log"), "a") as log:
            subprocess.Popen(["nice", sys.executable, os.path.realpath(__file__), "mirror"],
                             stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True)


def mirror():
    with open(os.path.join(STATE, ".mirror.lock"), "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        born, busy, state, asked, down = os.path.getmtime(__file__), time.time(), {}, {}, {}
        used = os.path.join(STATE, ".used")
        # stop after 40 idle minutes, or when farm.py changes (the next job starts the new one)
        while time.time() - max(busy, os.path.getmtime(used) if os.path.exists(used) else 0) < 2400:
            more = False
            for box in [b for b in BOXES if ready(b)]:
                if down.get(box, 0) > time.time():
                    continue
                try:
                    if box not in state:
                        state[box] = read_state(box) or first_state(box)
                        write_state(box, state[box])
                    if mirror_step(box, state[box], asked.setdefault(box, {})):
                        busy, more = time.time(), True
                    write_state(box, state[box])
                except Exception as e:  # box asleep or network gone: wait, never wake it from here
                    print(time.strftime("%H:%M:%S"), box, "mirror:", e, flush=True)
                    down[box] = time.time() + 30
            if os.path.getmtime(__file__) != born:
                return  # the next job starts the new code
            if not more:
                time.sleep(10)


# ---------------------------------------------------------------- jobs

def arc(path):
    """Mac path -> place in the job folder, which is bind-mounted back to the same Mac path."""
    if inside(path, GB):
        return "gb/" + os.path.relpath(path, GB)
    if inside(path, "/private"):
        return path.lstrip("/")
    die(f"{path}: put scripts and inputs under {GB} or a /private/tmp scratchpad")


def words(cmd, cwd):
    """Every word of the command as a path, reading inside `sh -c "cd x && node ../y.mjs"` strings too."""
    for prev, t in zip([""] + cmd, cmd):
        yield os.path.join(cwd, t)
        if prev.endswith("c") and prev.startswith("-") and " " in t:
            try:
                parts = [w.rstrip(";") for w in shlex.split(t, comments=True)]
            except ValueError:
                continue
            base = cwd
            for before, w in zip([""] + parts, parts):
                if before == "cd":
                    base = os.path.join(base, w)
                elif "/" in w or w.endswith(SCRIPT):
                    yield os.path.join(base, w)
            yield base


def externals(cmd, cwd, mirrored):
    """Files and folders the command names, scripts beside them and what they import, that the mirror lacks."""
    named = re.findall(r"/(?:private|tmp|Users)/[^\s'\"]+", " ".join(cmd)) + list(words(cmd, cwd))
    files, todo, direct = set(), [], set()

    def have(p):
        return inside(p, GB) and os.path.relpath(p, GB) in mirrored
    for p in map(os.path.realpath, named):
        if p in (GB, "/private", "/private/tmp", cwd) or not (inside(p, GB) or inside(p, "/private")):
            continue
        if REPO and inside(p, REPO) and "/dist/" in p:
            continue  # the Mac's build is old; a job builds its own
        if os.path.isdir(p):
            if not (REPO and inside(p, REPO)) and not inside(p, os.path.join(GB, "kit")) and not p.endswith("/scratchpad"):
                sizes = {os.path.join(d, n): os.path.getsize(os.path.join(d, n)) for d, _, names in os.walk(p)
                         for n in names if "node_modules" not in d and os.path.isfile(os.path.join(d, n))}
                big = sum(sizes.values()) > 2e7  # an output folder: take only the scripts in it
                if big:
                    print(f"farm: {p} is over 20 MB, sending only its scripts; name data files one by one")
                todo += [f for f, n in sizes.items() if not big or (f.endswith(SCRIPT) and n < SMALL)]
        elif os.path.isfile(p):
            todo.append(p)
            direct.add(p)
            d = os.path.dirname(p)
            if d != GB and not have(p):
                todo += [e.path for e in os.scandir(d) if e.name.endswith(SCRIPT) and e.is_file() and e.stat().st_size < SMALL]
    while todo:
        p = os.path.realpath(todo.pop())
        if p in files or not os.path.isfile(p) or (have(p) and p not in direct) or (REPO and inside(p, REPO) and "/dist/" in p):
            continue
        files.add(p)
        if p.endswith(SCRIPT) and os.path.getsize(p) < SMALL:
            text = open(p, errors="replace").read()
            todo += [os.path.join(os.path.dirname(p), r)
                     for r in re.findall(r"""['"`]((?:\.{1,2}|/private|/tmp)/[^'"`\n$]+)['"`]""", text)]
    return files


def forwarded_env(files, cwd, cmd):
    """Environment variables the named scripts read, if set here. Never anything that looks like a secret."""
    names = {"WIDTH", "HEIGHT", "QUALITY", "PREFIX", "ARENA", "SIZE", "MANUAL", "BLENDER_USER_RESOURCES"}
    for p in set(files) | {os.path.join(cwd, t) for t in cmd if t.endswith(SCRIPT)}:
        if os.path.isfile(p) and os.path.getsize(p) < SMALL:
            names |= set(re.findall(r"(?:process\.env\.|environ(?:\.get\(|\[)['\"])([A-Z][A-Z0-9_]*)", open(p, errors="replace").read()))
    bad = re.compile("KEY|TOKEN|SECRET|PASS|AUTH|COOKIE|^HOME$|PATH$|^USER|^SSH|^ANTHROPIC|^CLAUDE|^AWS|^AZURE")
    return [f"export {n}={shlex.quote(os.environ[n])}" for n in sorted(names) if n in os.environ and not bad.search(n)]


def current_mirror(box):
    open(os.path.join(STATE, ".used"), "w").close()
    start_mirror()
    for _ in range(180):
        state = read_state(box)
        if state is not None:
            return state
        time.sleep(1)
    die("the mirror has no state yet; see kit/out/mirror.log")


def mpfb_missing(box):
    """True while the mirror still owes this box part of the MPFB add-on."""
    have, top = (read_state(box) or {"files": {}})["files"], os.path.join(GB, "downloads", "mpfb", "blender-user")
    return any(os.path.relpath(os.path.join(d, n), GB) not in have
               for d, _, names in os.walk(top) if "__pycache__" not in d and ".cache" not in d for n in names if not n.endswith(".pyc"))


def pick_box(kind):
    """render-2 while it has a free place and is not overloaded, then render-1, then whichever is least busy for its size."""
    ask = (f"systemctl list-units 'farm-{kind}-*' --state=active,activating --no-legend | wc -l; "
           "df --output=avail -k / /dev/shm | tail -n 2; pgrep -fc '^/blender-real/'; cut -d. -f1 /proc/loadavg")
    waiting, low, full, silent = [], [], [], []
    for box in sorted(BOXES, reverse=True):  # render-2 first
        if not ready(box) or (kind == "blender" and mpfb_missing(box)):
            continue
        r = ssh(box, ask, tries=1)
        lines = r.stdout.decode().split()
        if len(lines) < 5:
            silent.append(box)  # asleep or unreachable: only woken if nothing else answers
            continue
        jobs, free, ram, blenders, load = map(int, lines[:5])
        limits, (_, bn) = BOXES[box][5], BOXES[box][4]
        if free < 1500000:
            print(f"farm: WARNING {box} has {free / 1e6:.1f} GB of disk free, not sending work there")
        elif ram < 10e6:
            full.append(box)
        elif ram < 25e6:
            print(f"farm: {box} has only {ram / 1e6:.0f} GB free on its RAM disk")
            low.append((-ram, box))
        elif load < 120 and jobs < limits[kind] and (kind != "blender" or blenders < bn):  # a test job may hold a Blender place
            return box
        else:  # full, or 80 cores with far more work than that whatever the number of jobs says
            waiting.append((max(jobs / max(1, limits[kind]), load / 80), box))
    if waiting and silent and min(waiting)[0] >= 1.5:
        return silent[0]  # worth the two minutes a sleeping box takes to start
    if waiting:
        return min(waiting)[1]
    if silent:
        return silent[0]
    if low:
        return min(low)[1]
    if full:
        die(f"NOT STARTED: under 10 GB free on the RAM disk (/dev/shm) of {', '.join(full)}. Try again later.")
    return "render-1"


SETUP = r"""set -e
B=$HOME/gamesnobacon; mkdir -p $B/{tools/node,jobs,lock,pw,live}
idle() { [ $(cut -d. -f1 /proc/loadavg) -lt 4 ] || { echo "box busy: not running apt (it restarts services)"; false; }; }
command -v ffmpeg >/dev/null && command -v rsync >/dev/null || { idle; sudo apt-get update -q
  sudo NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 apt-get install -y -q ffmpeg rsync; }
if [ ! -x $B/tools/node/bin/node ]; then
  cd $B/tools; S=https://nodejs.org/dist/latest-v22.x; curl -fsSLO $S/SHASUMS256.txt
  f=$(awk '/linux-x64.tar.xz$/{print $2}' SHASUMS256.txt); curl -fsSLO $S/$f
  grep " $f\$" SHASUMS256.txt | sha256sum -c; tar -xJf $f -C node --strip-components=1; rm $f
fi
if [ ! -d $B/live/GamesNoBacon ] && [ -n "$URL" ]; then
  git clone -q --depth 1 -b full-games "$URL" $B/live/GamesNoBacon
  cd $B/live/GamesNoBacon; rm -rf .git Gameplay handoff; [ -d kit ] && mv kit $B/live/kit
fi"""
BROWSER = r"""set -e
B=$HOME/gamesnobacon; export PATH=$B/tools/node/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=$B/pw
for g in crosswind parallax afterlight; do cd $B/live/GamesNoBacon/$g
  [ -d node_modules ] || { npm ci --no-audit --no-fund; sha1sum < package-lock.json > node_modules/.farm-lock; }
done
ls $B/pw/chromium-*/chrome-linux64/chrome >/dev/null 2>&1 || { cd $B/live/GamesNoBacon/crosswind
  npx playwright install --no-shell chromium
  if [ $(cut -d. -f1 /proc/loadavg) -lt 4 ]; then sudo env PATH=$PATH NEEDRESTART_MODE=l NEEDRESTART_SUSPEND=1 npx playwright install-deps chromium
  else echo "box busy: skipped install-deps (apt restarts services)"; fi; }"""


def main():
    argv = sys.argv[1:]
    if not argv or argv[0] not in ("run", "shot", "clip", "bake", "sim", "setup", "mirror"):
        sys.exit(__doc__)
    if not REPO:
        die("game repo not found next to kit/")
    os.makedirs(STATE, exist_ok=True)
    mode, argv = argv[0], argv[1:]
    cut = argv.index("--") if "--" in argv else len(argv)
    head, tail = argv[:cut], argv[cut + 1:]
    opt = {"--out": None, "--timeout": None, "--box": None,
           "--seconds": "10", "--size": "1280x720", "--seeds": "1-16", "--jobs": None, "--cores": None,
           "--scale": None}
    build, pos, allow_missing = mode in ("shot", "clip"), [], False
    while head:
        a = head.pop(0)
        if a == "--allow-missing":
            allow_missing = True
        elif a == "--no-build":
            print("farm: --no-build ignored: a job folder has no dist until it is built from the checked source")
        elif a in opt:
            if not head:
                die(a + " needs a value")
            opt[a] = head.pop(0)
        elif a.startswith("-"):
            die("unknown option " + a)
        else:
            pos.append(a)
    box, job = opt["--box"], time.strftime("%H%M%S-") + uuid.uuid4().hex[:6]
    if box is not None and box not in BOXES:
        die("unknown box " + box)
    if mode == "mirror":
        return mirror()
    if mode == "setup":
        box = box or "render-1"
        wake(box)
        if ssh(box, f"URL={shlex.quote(remote_url() or '')}\n" + SETUP, out=None).returncode:
            die("setup failed")
        if ssh(box, BROWSER, out=None).returncode:
            die("browser setup failed")
        write_state(box, first_state(box))  # marks the box usable; the mirror loop takes it from here
        return print(f"farm: {box} ready")

    here = os.path.realpath(os.getcwd())
    if mode == "bake":
        if not pos:
            die("bake needs a .py or .blend")
        game, cwd = ".", here if inside(here, GB) or inside(here, "/private") else REPO
        paths = [os.path.realpath(p) for p in pos]
        blend = [p for p in paths if p.endswith(".blend")]
        scripts = [x for p in paths if p.endswith(".py") for x in ("-P", p)]
        cmd = ["/Applications/Blender.app/Contents/MacOS/Blender", "-b", *blend, "--python-exit-code", "1", *scripts, "--", *tail]
    else:
        if not pos or not os.path.isdir(os.path.join(REPO, pos[0])):
            die("first argument must be a game: crosswind, parallax or afterlight (or . for the repo)")
        game = pos[0]
        cwd = os.path.realpath(os.path.join(REPO, game))
        # run where the caller stands: inside the game, anywhere else under the workspace but not another game, or a scratchpad
        if inside(here, cwd) or inside(here, "/private") or (inside(here, GB) and here != GB and not inside(here, REPO)):
            cwd = here
        if mode == "clip":
            if len(pos) != 3:
                die("usage: farm.py clip <game> <driver.mjs> <out.mp4>")
            driver, mp4 = (os.path.realpath(p) for p in pos[1:])
            cmd = ["node", "/private/farm/clip.mjs", REPO, game, driver, mp4, opt["--seconds"], opt["--size"]]
        else:
            cmd = tail or pos[1:]
            if len(cmd) > 3 and cmd[1].endswith("slot.py"):
                cmd = cmd[3:]
            if not cmd:
                die(mode + " needs a command after --")
            cmd = [os.path.realpath(t) if t.startswith("/tmp/") else t for t in cmd]
            # called from the workspace root with a path like kit/sheet.sh: stay at the root
            if here == GB and any("/" in t and os.path.exists(os.path.join(GB, t)) and not os.path.exists(os.path.join(cwd, t))
                                  for t in cmd):
                cwd = here

    blender = mode == "bake" or any("lender" in t for t in cmd)
    kind = "browser" if mode in ("shot", "clip") else "sim" if mode == "sim" else "blender" if blender else "run"
    t0 = time.time()
    box = box or pick_box(kind)
    _, weight, webcores, allcores, (blo, bn), limits = BOXES[box]
    if not limits[kind]:
        die(f"{box} does not take {kind} jobs")
    wake(box)
    state = current_mirror(box)
    # three at a time for scanning and packing only, the real work this Mac does; uploads run side by side
    gates = [open(os.path.join(STATE, f".prep{i}"), "w") for i in range(3)]
    while True:
        for gate in gates:
            try:
                fcntl.flock(gate, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                pass
        else:
            time.sleep(2)
            continue
        break
    t_gate = time.time()
    now = scan(game, blender)
    inputs = externals([cmd[4]] if mode == "clip" else cmd, cwd, now)
    if inside(cwd, "/private"):  # small data files beside the script, read by relative name
        inputs |= {e.path for e in os.scandir(cwd) if e.is_file() and e.stat().st_size < SMALL
                   and not e.name.lower().endswith((".jpg", ".jpeg", ".png", ".mp4", ".webm", ".wav", ".log"))}

    # files the mirror has not caught up on: small ones and named ones travel with the job
    stale = sorted((p for p in now if state["files"].get(p) != now[p]), key=lambda p: (p in state["files"], now[p][1]))
    named = {os.path.relpath(f, GB) for f in inputs if inside(f, GB)}
    mine = ("GamesNoBacon/" if game == "." else f"GamesNoBacon/{game}/", "kit/", "GamesNoBacon/kit/") + (("downloads/",) if mode == "bake" else ())
    # files of this game the box has never had: a job without them quietly loads nothing
    absent = [] if game == "." else [p for p in stale if p.startswith(mine[0]) and p not in state["files"]]
    if absent:
        try:
            have = box_has(box, absent)  # GitHub may have them already, which costs no upload
        except OSError:
            have = set()
        stale = [p for p in stale if p not in have]
    # every source file that the mirror may not have goes with the job, however many there are
    games = [game] if game != "." else ["crosswind", "parallax", "afterlight"]
    snap = snapshot(now, games)
    version = hashlib.sha1("".join(f"{p} {hashlib.md5(snap[p][0]).hexdigest()}\n" for p in sorted(snap)
                                   if p.startswith("GamesNoBacon/")).encode()).hexdigest()[:8]
    taken = time.strftime("%H:%M:%S")
    fresh = [p for p in snap if state["files"].get(p) != now[p]]
    absent = [p for p in absent if p not in snap]
    stale = [p for p in stale if p not in snap]
    carry, size = [], 0
    for p in stale:
        if ((p in named or p in absent) and size + now[p][1] <= 2e7) or (p.startswith(mine) and now[p][1] <= SMALL and size < 3e6):
            carry.append(p)
            size += now[p][1]
    lost = [p for p in absent if p in set(stale) - set(carry)]
    if lost and not allow_missing:
        die(f"NOT STARTED: {box} has no copy of {len(lost)} files of {game} "
            f"({sum(now[p][1] for p in lost) / 1e6:.0f} MB, too big to send with the job): {', '.join(lost[:8])}"
            f"{' ...' if len(lost) > 8 else ''}\n  The mirror is uploading them; a GitHub save is quicker. "
            "Retry then, or add --allow-missing if this job does not read them.")
    behind = [p for p in stale if p not in set(carry)]
    age = time.time() - state.get("clean", 0)
    note = "current" if not behind else f"{len(behind)} files ({sum(now[p][1] for p in behind) / 1e6:.0f} MB) still uploading"
    print(f"farm: mirror {note}, last fully current {f'{age:.0f} s ago' if age < 1e8 else 'never'}; "
          f"carrying {len(carry) + len(fresh)} fresh files", flush=True)
    code = [p for p in behind if p.startswith(mine)]
    if code:
        print("farm: the job sees an OLD or NO copy of:", ", ".join(code[:6]) + (" ..." if len(code) > 6 else ""))

    cores = int(opt["--cores"] or 8) if kind == "browser" or opt["--cores"] else None  # llvmpipe threads
    slots = limits[kind]
    limit = int(opt["--timeout"] or {"shot": 600, "run": 1800, "clip": 1800, "bake": 1800, "sim": 1200}[mode])
    R = "/dev/shm/gamesnobacon"  # RAM disk: job folders must not fill the small system disk
    J = f"{R}/jobs/{job}"
    # short stills are for judging looks; long playthroughs pay for every pixel in software, so they draw fewer
    quick = short(mode, cmd, limit)
    scale = float(opt["--scale"] or (1 if mode == "clip" else 0.6667 if quick else 0.4444))
    if kind == "browser":
        print(f"farm: frames at {scale:.0%} of the viewport" + ("" if scale >= 1 else " (--scale 1 for full size)"), flush=True)
    lines = [f"mkdir -p {shlex.quote(cwd)}; cd {shlex.quote(cwd)} || exit 91",
             "export PATH=$HOME/gamesnobacon/tools/node/bin:$PATH",
             "export FARM_CHROME=$(ls $HOME/gamesnobacon/pw/chromium-*/chrome-linux64/chrome | sort -V | tail -1)",
             f"export FARM_GL={shlex.quote(GL)} NODE_OPTIONS=--require=/private/farm/shim.cjs FARM_SCALE={scale}",
             *forwarded_env(inputs, cwd, cmd)]
    if blender:  # the MPFB add-on lives in this user folder; each job gets its own writable copy
        lines.append(f"U=${{BLENDER_USER_RESOURCES:-{shlex.quote(GB)}/downloads/mpfb/blender-user}}; "
                     f"cp -r $U {J}/blender 2>/dev/null; export BLENDER_USER_RESOURCES={J}/blender")
    names = [f"{kind}_{i}" for i in range(slots)]
    if kind == "browser" and quick:
        names = [f"express_{i}" for i in range(EXPRESS[box])] + names
    # one waiter at a time looks for a place, so they are served in the order they came; short shots do not line up
    turn = "" if quick else f"exec 8>$HOME/gamesnobacon/lock/{kind}.turn; flock 8; "
    lines.append(f"""q=$SECONDS; {turn}while :; do for n in {' '.join(names)}; do exec 9>$HOME/gamesnobacon/lock/$n
  flock -n 9 && break 2; done; sleep 1; done; exec 8>&-; echo "farm: waited $((SECONDS-q)) s in the {kind} queue\"""")
    queued = len(lines)  # the time limit covers the work after this line, not the wait
    if cores:
        lines.append(f"export LP_NUM_THREADS={cores}")
    if build:
        lines.append(f"(cd {shlex.quote(os.path.join(REPO, game))} && npm run --silent --if-present build) || exit 90")
    if mode == "sim":
        lo, _, hi = opt["--seeds"].partition("-")
        seeds = range(int(lo), int(hi or lo) + 1)
        logs = os.path.join(GB, "kit", "out", "sim-" + job)
        todo = "\n".join(f"{shlex.join([t.replace('{seed}', str(s)) for t in cmd])} > {shlex.quote(logs)}/seed-{s}.log 2>&1; "
                         f"echo {s} $? >> {shlex.quote(logs)}/status.txt" for s in seeds)
        lines += [f"mkdir -p {shlex.quote(logs)}", f"xargs -d '\\n' -P {int(opt['--jobs'] or min(32, core_count(allcores) // 2))} -n 1 bash -c <<'TODO'\n{todo}\nTODO",
                  f"cd {shlex.quote(logs)}; echo \"sim: $(grep -c ' 0$' status.txt)/{len(seeds)} seeds passed\"",
                  "for s in $(awk '$2!=0{print $1}' status.txt | head -5); do echo \"--- seed $s failed\"; tail -5 seed-$s.log; done",
                  "! grep -qv ' 0$' status.txt"]
    else:
        lines.append(shlex.join(cmd))
    body = "\n".join(lines[queued:])
    lines[queued:] = [f"timeout -k 5 {limit} bash -c {shlex.quote(body)}"]

    # files the mirror covers go only through `carry`: one the box already has is never sent again
    files = {arc(f): f for f in inputs if not (inside(f, GB) and os.path.relpath(f, GB) in now)}
    late = sorted(p for p in named if p in set(behind))
    if late:
        print(f"farm: {len(late)} named files are too big to send with the job (the mirror is still uploading them):",
              ", ".join(late[:5]) + (" ..." if len(late) > 5 else ""))
    files.update({"gb/" + p: os.path.join(GB, p) for p in carry})
    files.update({"gb/" + p: snap[p] for p in fresh})
    files["manifest"] = "".join(f"{hashlib.md5(snap[p][0]).hexdigest()}  {p}\n" for p in sorted(snap)).encode()
    files["private/farm/shim.cjs"] = SHIM.encode()
    files["private/farm/clip.mjs"] = CLIP.encode()
    files["blender-wrap"] = BLENDER_WRAP.encode()
    files["job.sh"] = ("\n".join(lines) + f"\nrc=$?\necho $rc > {J}/rc\n").encode()
    pads = [arc(p) for p in glob.glob("/private/tmp/claude-*/*/*/scratchpad")]
    # output folders a script expects may be empty on the Mac, so no file would create them
    dirs = [os.path.realpath(t) for t in cmd if os.path.isdir(t)]
    for pad in glob.glob("/private/tmp/claude-*/*/*/scratchpad"):
        for d, sub, _ in os.walk(pad):
            sub[:] = [n for n in sub if n not in ("node_modules", ".git")] if d[len(pad):].count(os.sep) < 4 else []
            dirs.append(d)
    files["dirs"] = "".join(arc(d) + "\n" for d in dirs[:3000] if inside(d, "/private") or inside(d, GB)).encode()
    packed = tarball(files)
    gate.close()
    deps = "\n".join(f"""(exec 7>$B/lock/npm-{g}; flock 7; G=GamesNoBacon/{g}
 [ -f $J/gb/$G/package-lock.json ] || exit 0
 if [ "$(sha1sum < $J/gb/$G/package-lock.json)" != "$(cat $B/live/$G/node_modules/.farm-lock 2>/dev/null)" ]; then
   cp $J/gb/$G/package.json $J/gb/$G/package-lock.json $B/live/$G/ && cd $B/live/$G && npm ci --no-audit --no-fund >&2 &&
   sha1sum < package-lock.json > node_modules/.farm-lock && rm -rf $J/gb/$G/node_modules && cp -a node_modules $J/gb/$G/
 fi)""" for g in games)
    # base = a RAM copy of the mirror, refreshed here. A job gets real copies of what it might rewrite (a job writing
    # through a hard link would change every other job's file) and links only to node_modules and downloads.
    skip, link = "", ""
    if kind == "browser":  # what rsync skips and what find links must be the same files: in find -path, * crosses slashes, in rsync only ** does
        types = ("glb", "bin", "m4a", "mp3", "wav", "ogg", "hdr", "exr", "ktx2")
        trees, images = ("assets", "public"), ("png", "jpg")
        skip = " ".join([f"--exclude='*.{e}'" for e in types] +
                        [f"--exclude='/GamesNoBacon/**/{t}/**.{e}'" for t in trees for e in images])
        any_of = lambda flag, pats: "\\( " + " -o ".join(f"{flag} '{x}'" for x in pats) + " \\)"
        link = (f"find GamesNoBacon kit -path 'GamesNoBacon/{game}' -prune -o -type f -not -path '*/node_modules/*' -not -path '*/.dist-*' \\( {any_of('-name', ['*.' + e for e in types])} -o "
                f"{any_of('-path', [f'GamesNoBacon/*/{t}/*' for t in trees])} {any_of('-name', ['*.' + e for e in images])} \\) "
                "-exec cp -al --parents -t $J/gb {} +")
        if game != ".":
            link += f"\nrsync -a --exclude=node_modules --exclude=dist --exclude='.dist-*' GamesNoBacon/{game}/ $J/gb/GamesNoBacon/{game}/"
    prep = f"""set -e; B=$HOME/gamesnobacon; R={R}; J={J}; export PATH=$B/tools/node/bin:$PATH
[ $(df --output=avail -k /dev/shm | tail -1) -ge 10000000 ] || exit 93
mkdir -p $R/base $R/jobs $B/lock $B/live; for d in $(find $R/jobs -mindepth 1 -maxdepth 1 -mmin +60); do systemctl list-units --no-legend "farm-*-$(basename $d)*" | grep -q . || rm -rf $d; done
mkdir -p $J/gb $J/private/tmp $J/apps/Blender.app/Contents/MacOS {' '.join('$J/' + shlex.quote(p) for p in pads)}
ln -s {BLENDER} $J/apps/Blender.app/Contents/MacOS/Blender
# .dist-*: a half-finished build that came along once broke every other game's picture jobs
(flock 8; rsync -a -@-1 --delete --exclude='.dist-*' $B/live/ $R/base/ || [ $? = 24 ]
rsync -a --exclude=node_modules --exclude=/downloads --exclude=dist --exclude='.dist-*' {skip} $R/base/ $J/gb/
cd $R/base; for d in GamesNoBacon/*/node_modules downloads; do [ ! -d $d ] || cp -al --parents $d $J/gb/; done
{link}) 8>$B/lock/base
tar -xzf - -C $J
(cd $J; xargs -d '\\n' -r mkdir -p < dirs)
sed -i "s|@B@|$B|g; s|@LO@|{blo}|g; s|@SLOTS@|{' '.join(map(str, range(bn)))}|" $J/blender-wrap; chmod +x $J/blender-wrap
{deps}
{source_check(games)}
{hashes('given')}
touch $J/stamp"""
    sent, t_up = os.fstat(packed.fileno()).st_size, time.time()
    r = ssh(box, prep, data=packed)
    phases = f"slot={t_gate - t0:.0f}s scan={t_up - t_gate:.0f}s up={time.time() - t_up:.0f}s sent={sent / 1e6:.1f}MB"
    packed.close()
    if r.returncode == 93:
        die(f"NOT STARTED: {box} has under 10 GB free on its RAM disk (/dev/shm). Try again later, or --box the other one.")
    if r.returncode:
        die("prepare failed: " + r.stderr.decode(errors="replace")[-600:])
    wrong = [l[6:] for l in r.stdout.decode(errors="replace").splitlines() if l.startswith("STALE ")]
    if wrong:  # the mirror's record was wrong about these: send them again, and put the copy on the box right
        print(f"farm: {len(wrong)} source files differ on {box}, sending them again: {', '.join(wrong[:6])}", flush=True)
        with tarball({"gb/" + p: snap[p] for p in wrong if p in snap}) as fix:
            r = ssh(box, f"""set -e; B=$HOME/gamesnobacon; J={J}; export PATH=$B/tools/node/bin:$PATH
S=$(mktemp -d $B/stage.XXXXXX); trap 'rm -rf "$S"' EXIT; cat > $S/fix.tgz; tar -xzf $S/fix.tgz -C $J
tar -xzf $S/fix.tgz -C $S
(flock 8; rsync -a --checksum $S/gb/ $B/live/) 8>$B/lock/base
{deps}
{source_check(games)}
{hashes('given')}
touch $J/stamp""", data=fix)
        if r.returncode:
            die("NOT STARTED: stale source could not be replaced: " + r.stderr.decode(errors="replace")[-400:])
        wrong = [l[6:] for l in r.stdout.decode(errors="replace").splitlines() if l.startswith("STALE ")]
        if wrong:
            die(f"NOT STARTED: stale {', '.join(wrong[:12])}{' ...' if len(wrong) > 12 else ''}")
    t1 = time.time()

    start = f"""J={J}; [ -e $J/started ] && exit 0; touch $J/started
sudo -n systemd-run --quiet --collect --unit=farm-{kind}-{job} --uid=$(id -u) --gid=$(id -g) --setenv=HOME=$HOME \
 -p BindPaths="$J/gb:{GB} $J/private:/private $J/apps:/Applications" -p AllowedCPUs={webcores if kind == "browser" else allcores} \
-p BindReadOnlyPaths="$HOME/blender-5.3.1-linux-x64:/blender-real:norbind $J/blender-wrap:$HOME/blender-5.3.1-linux-x64/blender" \
-p Nice=10 -p CPUWeight={weight} \
 -p PrivateNetwork=yes -p TemporaryFileSystem=/tmp:mode=1777 -p TemporaryFileSystem=/var/tmp:mode=1777 -p RuntimeMaxSec={limit + 3600} \
 -p StandardOutput=file:$J/log -p StandardError=file:$J/log /bin/bash $J/job.sh"""
    r = ssh(box, start)
    if r.returncode:
        die("could not start job: " + r.stderr.decode(errors="replace")[-600:])
    wait = f"""J={J}; while [ ! -e $J/rc ] && systemctl is-active -q farm-{kind}-{job}; do sleep 2; done
sleep .2; tail -n {400 if mode == 'run' else 150} $J/log; echo
echo "BUILT $(find $J/gb/GamesNoBacon/{game}/dist -type f -printf '%T@\\n' 2>/dev/null | sort -n | tail -1)"
cat $J/rc 2>/dev/null || echo 125"""
    r = ssh(box, wait, tries=20)  # the unit survives a dropped link; we just reattach
    if r.returncode:
        die(f"lost contact; job {job} keeps running on {box}, results in {J}")
    log, _, rc = r.stdout.decode(errors="replace").rstrip().rpartition("\n")
    rc = int(rc)
    log, _, built = log.rpartition("BUILT")
    built = time.strftime("%H:%M:%S", time.localtime(float(built))) if built.strip() and game != "." else "nothing (no build in this job)"
    print(log.strip())
    t2 = time.time()

    pull = f"""J={J}; cd $J && {hashes('after')}
awk 'NR==FNR {{ g[substr($0,35)]=substr($0,1,32); next }} {{ p=substr($0,35); m=substr($0,1,32); o=(p in g)?g[p]:"-"; if (o!=m) print o" "m" "p }}' given after |
while read -r old new p; do
  case $p in gb/*) [ "$(md5sum 2>/dev/null < "$HOME/gamesnobacon/live/${{p#gb/}}" | cut -c1-32)" = "$new" ] && continue;; esac  # came in by the mirror
  echo "$old $p"
done > changed
cut -d' ' -f2- changed | tr '\\n' '\\0' > outputs
tar -cf - changed --null -T outputs"""
    with tempfile.TemporaryFile() as tmp:
        r = ssh(box, pull, out=tmp)
        if r.returncode:
            die(f"fetch failed; results stay on {box} in {J}: " + r.stderr.decode(errors="replace")[-300:])
        tmp.seek(0)
        got, kept, back = [], [], []
        with tarfile.open(fileobj=tmp) as tar:
            given = {n: old for old, _, n in
                     (l.partition(" ") for l in tar.extractfile("changed").read().decode(errors="replace").splitlines())}
            for m in tar:
                top, _, rest = m.name.partition("/")
                if m.name not in given or not m.isfile() or ".." in rest.split("/"):
                    continue
                data = tar.extractfile(m).read()
                if opt["--out"]:
                    dest = os.path.join(opt["--out"], rest)
                else:
                    dest = os.path.join(GB, rest) if top == "gb" else os.path.join("/private", rest)
                    there = os.path.isfile(dest)
                    if there and digest(dest) == hashlib.md5(data).hexdigest():
                        continue  # the Mac already has exactly this
                    why = None
                    if not belongs(m.name, game):
                        why = "outside this job's game"
                    elif there and (os.path.getmtime(dest) > t0 or given[m.name] not in ("-", digest(dest))):
                        why = "the Mac's file is not the one the job was given"
                    if why:
                        kept.append((dest, why))
                        dest = os.path.join(STATE, "kept-" + job, rest)
                    elif top == "gb" and not rest.lower().endswith((".json", ".txt", ".csv", ".log")):
                        back.append(rest)
                os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
                with open(dest + ".part", "wb") as f:
                    f.write(data)
                os.replace(dest + ".part", dest)
                got.append(dest)
    if back:  # the box learns only what the Mac accepted, so big results are not uploaded back again
        ssh(box, f"cd {J}/gb && rsync -a --from0 --files-from=- ./ $HOME/gamesnobacon/live/", data="\0".join(back).encode())
    for dest, why in kept[:8]:
        print(f"farm: NOT overwritten ({why}): {dest}")
    if kept:
        print(f"farm: {len(kept)} changed files were not written to their place; copies are in {os.path.join(STATE, 'kept-' + job)}")
    if rc == 0:
        ssh(box, f"rm -rf {J}")
    elif rc != 125:  # it ended and its outputs are here: drop its copy of the game, keep log, rc and private
        rest = "gb apps blender blender-wrap job.sh dirs manifest stamp started outputs given after changed"
        ssh(box, f"[ -e {J}/rc ] && cd {J} && rm -rf {rest}")
    for p in got[:40]:
        print("got", p)
    if len(got) > 40:
        print(f"... and {len(got) - 40} more")
    with open(os.path.join(STATE, "farm.log"), "a") as f:  # one line per job: id, box, rc, timings, command
        waited = re.search(r"farm: waited (\d+) s", log)  # empty if the line scrolled off a long log
        f.write(f"{job} {box} rc={rc} wait={waited.group(1) + 's' if waited else '?'} {phases} prep={t1 - t0:.0f}s run={t2 - t1:.0f}s src={version} files={len(got)} {mode} {game} :: {shlex.join(cmd)}\n")
    result = "ok" if rc == 0 else f"TIMED OUT after {limit} s" if rc == 124 else "STOPPED: the unit ended without a result" if rc == 125 else f"FAILED ({rc}), log, rc and private files kept at {box}:{J}"
    print(f"farm: {result}; prep {t1 - t0:.1f}s, run {t2 - t1:.1f}s, fetch {time.time() - t2:.1f}s, {len(got)} files. "
          "Server frames say nothing about Mac frame rate.")
    print(f"farm: source {version} (as of {taken}) built {built}")
    sys.exit(rc)


if __name__ == "__main__":
    main()
