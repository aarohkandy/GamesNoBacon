#!/usr/bin/env python3
"""farm.py: run captures, video, Blender bakes and bot sims on the render box, not the Mac.
  farm.py shot <game> -- <capture command>        farm.py shot crosswind -- node scripts/_shot-weapons.js vector
  farm.py clip <game> <driver.mjs> <out.mp4> [--seconds 10] [--size 1280x720]
  farm.py bake <script.py|file.blend> [more.py] [-- script args]
  farm.py sim  <game> --seeds 1-64 -- node scripts/matches.js {seed} 4
  farm.py setup --box NAME                       once per new box
Options (before --): --out DIR, --no-build (server copy has no dist, so only if your script builds itself), --timeout SECONDS, --box NAME, --cores N (default 8).
SERVER FRAMES ARE FOR LOOKS AND LAYOUT ONLY (software WebGL on CPU). They say NOTHING about Mac frame rate.
Your command runs in the game folder on a fresh copy of the Mac's working tree, at the SAME absolute paths,
so scripts in your scratchpad work unchanged; do not wrap them in slot.py. playwright launches are redirected
to the box's Chromium. New images, video, json and bake outputs come back to the path they would have on the Mac.
Each capture gets its own cores, its own network (fixed ports never clash) and is killed, children included, when it ends.
driver.mjs: export default async (page, url) => {menu clicks, waits}; optional export async function frame(page,i,t).
clip steps the page and game server 16 ms per frame (62.5 fps, real speed). Audio clocks and CSS animation do not step.
"""
import fcntl, glob, io, os, re, shlex, subprocess, sys, tarfile, tempfile, time, uuid

BOXES = {  # name: (Azure resource group, first core we may use, how many). Addresses live in the ssh config.
    "render-1": ("HOMEBASE-RG", 0, 80),
    "render-2": ("HOMEBASE-RG", 64, 16),  # shared with voice work
}
HERE = os.path.dirname(os.path.realpath(__file__))
REPO = next((p for p in (os.path.join(os.path.dirname(HERE), "GamesNoBacon"), os.path.dirname(HERE))
             if os.path.isdir(os.path.join(p, "crosswind"))), None)
GB = os.path.dirname(REPO or HERE)
CONF = os.environ.get("FARM_SSH_CONF", os.path.join(GB, "downloads", "render-ssh.conf"))
SSH = ["ssh", "-F", CONF, "-o", "ControlMaster=auto", "-o", "ControlPath=~/.ssh/farm-%C", "-o", "ControlPersist=20"]
# Mesa llvmpipe through ANGLE: about 400 ms a frame at 1440x810, SwiftShader was 2600
GL = os.environ.get("FARM_GL", "--use-gl=angle --use-angle=gl-egl --ignore-gpu-blocklist --enable-gpu")
BLENDER = "$HOME/blender-5.3.1-linux-x64/blender"
KEEP = "jpg jpeg png webp gif mp4 webm json txt csv log exr hdr glb gltf bin ktx2 blend npy wav ogg".split()

SHIM = r"""// redirect every playwright launch to the box's own Chromium and software GL
const Module = require('module'), load = Module._load, gl = process.env.FARM_GL.split(' ')
const fix = o => ({ ...o, channel: undefined, executablePath: process.env.FARM_CHROME,
  args: [...(o.args || []).filter(a => !/--use-angle|--use-gl|--enable-gpu|swiftshader/.test(a)), ...gl] })
Module._load = function (...a) {
  const m = load.apply(this, a), c = m && typeof m === 'object' && m.chromium
  if (c && c.launch && !c.__farm) {
    const launch = c.launch.bind(c), persist = c.launchPersistentContext.bind(c)
    c.__farm = true; c.launch = (o = {}) => launch(fix(o)); c.launchPersistentContext = (d, o = {}) => persist(d, fix(o))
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


def ssh(box, script, data=None, out=subprocess.PIPE, tries=4):
    """Run a bash script on the box. Retries only when ssh itself fails (255)."""
    for n in range(tries):
        r = run(SSH + [box, "bash -c " + shlex.quote(script)], input=data, stdout=out)
        if r.returncode != 255 or n == tries - 1:
            return r
        time.sleep(3 * (n + 1))


def run(cmd, **kw):
    # stderr goes to a file: the lingering ssh master keeps a pipe open and would stall every first call
    with tempfile.TemporaryFile() as err:
        r = subprocess.run(cmd, stderr=err, **kw)
        err.seek(0)
        r.stderr = err.read()
    return r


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


def arc(path):
    """Mac path -> place in the job folder, which is bind-mounted back to the same Mac path."""
    if inside(path, GB):
        return "gb/" + os.path.relpath(path, GB)
    if inside(path, "/private"):
        return path.lstrip("/")
    die(f"{path}: put scripts and inputs under {GB} or a /private/tmp scratchpad")


def externals(cmd, cwd):
    """Files the command names that the sync does not carry (scratchpad scripts and their neighbours)."""
    named = re.findall(r"/(?:private|tmp|Users)/[^\s'\"]+", " ".join(cmd)) + [os.path.join(cwd, t) for t in cmd]
    files = set()
    for p in named:
        p = os.path.realpath(p)
        synced = inside(p, REPO) or inside(p, os.path.join(GB, "kit"))
        if synced or not os.path.isfile(p):
            continue
        files.add(p)
        m = re.match(r"(.*/scratchpad)/", p)
        root = m.group(1) if m else os.path.dirname(p)
        if root == GB:
            continue
        for d, dirs, names in os.walk(root):
            dirs[:] = [x for x in dirs if x != "node_modules" and d[len(root):].count(os.sep) < 3]
            for n in names:
                f = os.path.join(d, n)
                if n.endswith((".mjs", ".js", ".cjs", ".py", ".json", ".sh", ".ts")) and os.path.isfile(f) and os.path.getsize(f) < 3e5:
                    files.add(f)
    return files


def remote_url():
    try:
        m = re.search(r"url = (https://github\.com/\S+)", open(os.path.join(REPO, ".git", "config")).read())
        return m.group(1) if m else None
    except OSError:
        return None


def sync(box):
    url = remote_url()
    if url:  # the box pulls what GitHub already has; rsync then only sends what differs
        ssh(box, f"""M=$HOME/gamesnobacon/mirror/GamesNoBacon; mkdir -p $M && cd $M || exit 0
[ -d .git ] || {{ git init -q && git remote add origin {shlex.quote(url)}; }}
[ -n "$(find .git/FETCH_HEAD -mmin -5 2>/dev/null)" ] && exit 0
git fetch -q --depth 1 origin full-games || exit 0
[ "$(git rev-parse FETCH_HEAD)" = "$(git rev-parse -q --verify HEAD)" ] || git checkout -qf FETCH_HEAD""")
    skip = "node_modules dist .git test-results artifacts Gameplay .cache handoff __pycache__ .DS_Store".split()
    base = ["rsync", "-az", "--delete", "-e", shlex.join(SSH)] + [f"--exclude={x}" for x in skip]
    for src, name, extra in ((REPO, "GamesNoBacon", ["--exclude=/kit"]),
                             (os.path.join(GB, "kit"), "kit", ["--exclude=out", "--exclude=.slot*", "--exclude=face-test"])):
        for n in range(3):
            r = run(base + extra + [src + "/", f"{box}:gamesnobacon/mirror/{name}/"], stdout=subprocess.DEVNULL)
            if r.returncode in (0, 23, 24):  # 23/24: a file changed or vanished while agents edit the tree
                break
            time.sleep(3)
        else:
            die("rsync failed: " + r.stderr.decode(errors="replace")[-400:])


def shared_sync(box):
    """One sync at a time; a job that queued behind a sync which started after it asked just uses that one."""
    asked = time.time()
    with open(os.path.join(HERE, ".slot-farm-" + box), "a+") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        lock.seek(0)
        if float(lock.read() or 0) >= asked:
            return
        began = time.time()
        ssh(box, "mkdir -p ~/gamesnobacon/{mirror,jobs,lock}")
        sync(box)
        lock.seek(0)
        lock.truncate()
        lock.write(str(began))


SETUP = r"""set -e
B=$HOME/gamesnobacon; mkdir -p $B/{tools/node,jobs,lock,pw,mirror}
command -v ffmpeg >/dev/null && command -v rsync >/dev/null || { sudo apt-get update -q; sudo apt-get install -y -q ffmpeg rsync; }
if [ ! -x $B/tools/node/bin/node ]; then
  cd $B/tools; S=https://nodejs.org/dist/latest-v22.x; curl -fsSLO $S/SHASUMS256.txt
  f=$(awk '/linux-x64.tar.xz$/{print $2}' SHASUMS256.txt); curl -fsSLO $S/$f
  grep " $f\$" SHASUMS256.txt | sha256sum -c; tar -xJf $f -C node --strip-components=1; rm $f
fi"""
BROWSER = r"""set -e
B=$HOME/gamesnobacon; export PATH=$B/tools/node/bin:$PATH PLAYWRIGHT_BROWSERS_PATH=$B/pw
cd $B/mirror/GamesNoBacon/crosswind
[ -d node_modules ] || { npm ci --no-audit --no-fund; sha1sum < package-lock.json > node_modules/.farm-lock; }
ls $B/pw/chromium-*/chrome-linux64/chrome >/dev/null 2>&1 || {
  npx playwright install --no-shell chromium; sudo env PATH=$PATH npx playwright install-deps chromium; }"""


def main():
    argv = sys.argv[1:]
    if not argv or argv[0] not in ("shot", "clip", "bake", "sim", "setup"):
        sys.exit(__doc__)
    if not REPO:
        die("game repo not found next to kit/")
    mode, argv = argv[0], argv[1:]
    cut = argv.index("--") if "--" in argv else len(argv)
    head, tail = argv[:cut], argv[cut + 1:]
    opt = {"--out": None, "--timeout": "1800" if mode in ("bake", "sim") else "900", "--box": next(iter(BOXES)),
           "--seconds": "10", "--size": "1280x720", "--seeds": "1-16", "--jobs": None, "--cores": "8"}
    build, pos = True, []
    while head:
        a = head.pop(0)
        if a == "--no-build":
            build = False
        elif a in opt:
            if not head:
                die(a + " needs a value")
            opt[a] = head.pop(0)
        elif a.startswith("-"):
            die("unknown option " + a)
        else:
            pos.append(a)
    box, job = opt["--box"], time.strftime("%H%M%S-") + uuid.uuid4().hex[:6]
    if box not in BOXES:
        die("unknown box " + box)
    _, first, ncores = BOXES[box]
    if mode == "setup":
        wake(box)
        for step in (SETUP, None, BROWSER):
            if step is None:
                sync(box)
            elif ssh(box, step, out=None).returncode:
                die("setup failed")
        print(f"farm: {box} ready")
        return

    if mode == "bake":
        if not pos:
            die("bake needs a .py or .blend")
        cwd, build = REPO, False
        paths = [os.path.realpath(p) for p in pos]
        blend = [p for p in paths if p.endswith(".blend")]
        scripts = [x for p in paths if p.endswith(".py") for x in ("-P", p)]
        cmd = [*blend, "--python-exit-code", "1", *scripts, "--", *tail]
        inputs = externals(paths, cwd)
    else:
        if not pos or not os.path.isdir(os.path.join(REPO, pos[0])):
            die("first argument must be a game: crosswind, parallax or afterlight")
        game, cwd = pos[0], os.path.realpath(os.path.join(REPO, pos[0]))
        if mode == "clip":
            if len(pos) != 3:
                die("usage: farm.py clip <game> <driver.mjs> <out.mp4>")
            driver, mp4 = (os.path.realpath(p) for p in pos[1:])
            cmd = ["node", "/private/farm/clip.mjs", REPO, game, driver, mp4, opt["--seconds"], opt["--size"]]
            inputs = externals([driver], cwd)
        else:
            cmd = tail or pos[1:]
            if len(cmd) > 3 and cmd[1].endswith("slot.py"):
                cmd = cmd[3:]
            if not cmd:
                die(mode + " needs a command after --")
            cmd = [os.path.realpath(t) if t.startswith("/tmp/") else t for t in cmd]
            inputs = externals(cmd, cwd)

    cores = max(2, min(int(opt["--cores"]), ncores))
    J = f"$HOME/gamesnobacon/jobs/{job}"
    lines = [f"cd {shlex.quote(cwd)}",
             "export PATH=$HOME/gamesnobacon/tools/node/bin:$PATH",
             "export FARM_CHROME=$(ls $HOME/gamesnobacon/pw/chromium-*/chrome-linux64/chrome | sort -V | tail -1)",
             f"export FARM_GL={shlex.quote(GL)} NODE_OPTIONS=--require=/private/farm/shim.cjs LP_NUM_THREADS={cores}"]
    if mode in ("shot", "clip"):  # queue for a free block of cores, then pin everything to it
        lines.append(f"""while :; do for ((i=0;i<{ncores // cores};i++)); do exec 9>$HOME/gamesnobacon/lock/cpu{cores}_$i
  flock -n 9 && break 2; done; sleep 1; done; taskset -pc $(({first}+i*{cores}))-$(({first}+i*{cores}+{cores - 1})) $$ >/dev/null""")
    if build:
        lines.append("npm run --silent --if-present build || exit 90")
    if mode == "bake":
        lines.append(f"export BLENDER_USER_RESOURCES={J}/blender")
        lines.append(f"{BLENDER} -b --factory-startup " + shlex.join(cmd))
    elif mode == "sim":
        lo, _, hi = opt["--seeds"].partition("-")
        seeds = range(int(lo), int(hi or lo) + 1)
        logs = os.path.join(GB, "kit", "out", "sim-" + job)
        todo = "\n".join(f"{shlex.join([t.replace('{seed}', str(s)) for t in cmd])} > {shlex.quote(logs)}/seed-{s}.log 2>&1; "
                         f"echo {s} $? >> {shlex.quote(logs)}/status.txt" for s in seeds)
        lines += [f"mkdir -p {shlex.quote(logs)}", f"xargs -d '\\n' -P {int(opt['--jobs'] or ncores)} -n 1 bash -c <<'TODO'\n{todo}\nTODO",
                  f"cd {shlex.quote(logs)}; echo \"sim: $(grep -c ' 0$' status.txt)/{len(seeds)} seeds passed\"",
                  "for s in $(awk '$2!=0{print $1}' status.txt | head -5); do echo \"--- seed $s failed\"; tail -5 seed-$s.log; done",
                  "! grep -qv ' 0$' status.txt"]
    else:
        lines.append(shlex.join(cmd))

    t0 = time.time()
    wake(box)
    pads = [arc(p) for p in glob.glob("/private/tmp/claude-*/*/*/scratchpad")]
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        def add(name, text):
            info = tarfile.TarInfo(name)
            info.size, info.mtime = len(text), int(t0)
            tar.addfile(info, io.BytesIO(text))
        for f in sorted(inputs):
            tar.add(f, arc(f))
        add("private/farm/shim.cjs", SHIM.encode())
        add("private/farm/clip.mjs", CLIP.encode())
        add("job.sh", ("\n".join(lines[:-1]) + "\n" + lines[-1] + "\nrc=$?\n" + f"echo $rc > {J}/rc\n").encode())

    shared_sync(box)
    game_dir = os.path.relpath(cwd, REPO)
    prep = f"""set -e; B=$HOME/gamesnobacon; J={J}
find $B/jobs -mindepth 1 -maxdepth 1 -mmin +720 -exec rm -rf {{}} +
export PATH=$B/tools/node/bin:$PATH
cd $B/mirror/GamesNoBacon/{shlex.quote(game_dir)}
if [ -f package-lock.json ] && [ "$(sha1sum < package-lock.json)" != "$(cat node_modules/.farm-lock 2>/dev/null)" ]; then
  npm ci --no-audit --no-fund >&2; sha1sum < package-lock.json > node_modules/.farm-lock; fi
mkdir -p $J/gb $J/private/tmp {' '.join('$J/' + shlex.quote(p) for p in pads)}
rsync -a --exclude=.git --link-dest=$B/mirror/ $B/mirror/ $J/gb/ || [ $? = 24 ]
tar -xzf - -C $J
touch $J/stamp"""
    r = ssh(box, prep, data=buf.getvalue())
    if r.returncode:
        die("prepare failed: " + r.stderr.decode(errors="replace")[-600:])
    t1 = time.time()

    start = f"""J={J}; [ -e $J/started ] && exit 0; touch $J/started
sudo -n systemd-run --quiet --collect --unit=farm-{job} --uid=$(id -u) --gid=$(id -g) --setenv=HOME=$HOME \
 -p BindPaths="$J/gb:{GB} $J/private:/private" -p Nice=5 -p AllowedCPUs={first}-{first + ncores - 1} -p PrivateNetwork=yes -p PrivateTmp=yes -p RuntimeMaxSec={int(opt['--timeout'])} \
 -p StandardOutput=file:$J/log -p StandardError=file:$J/log /bin/bash $J/job.sh"""
    r = ssh(box, start)
    if r.returncode:
        die("could not start job: " + r.stderr.decode(errors="replace")[-600:])
    wait = f"""J={J}; while [ ! -e $J/rc ] && systemctl is-active -q farm-{job}; do sleep 1; done
sleep .2; tail -n 120 $J/log; echo; cat $J/rc 2>/dev/null || echo 124"""
    r = ssh(box, wait, tries=20)  # the unit survives a dropped link; we just reattach
    if r.returncode:
        die(f"lost contact; job {job} keeps running on {box}, results in ~/gamesnobacon/jobs/{job}")
    log, _, rc = r.stdout.decode(errors="replace").rstrip().rpartition("\n")
    rc = int(rc)
    print(log.strip())
    t2 = time.time()

    names = " -o ".join(f"-iname '*.{e}'" for e in KEEP)
    pull = f"""cd {J} && find gb private -type f -newer stamp ! -path '*/node_modules/*' ! -path '*/dist/*' ! -path '*/.vite/*' \
 ! -path 'private/farm/*' ! -name package-lock.json \\( {names} \\) -print0 | tar --null -T - -cf -"""
    with tempfile.TemporaryFile() as tmp:
        r = ssh(box, pull, out=tmp)
        if r.returncode:
            die(f"fetch failed; results stay in ~/gamesnobacon/jobs/{job}: " + r.stderr.decode(errors="replace")[-300:])
        tmp.seek(0)
        got = []
        with tarfile.open(fileobj=tmp) as tar:
            for m in tar:
                top, _, rest = m.name.partition("/")
                if not m.isfile() or ".." in rest.split("/"):
                    continue
                dest = os.path.join(opt["--out"], rest) if opt["--out"] else \
                    os.path.join(GB, rest) if top == "gb" else os.path.join("/private", rest)
                os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
                with open(dest, "wb") as f:
                    f.write(tar.extractfile(m).read())
                got.append(dest)
    if rc == 0:
        ssh(box, f"rm -rf {J}")
    for p in got[:40]:
        print("got", p)
    if len(got) > 40:
        print(f"... and {len(got) - 40} more")
    state = "ok" if rc == 0 else "TIMED OUT" if rc == 124 else f"FAILED ({rc}), job kept at {box}:~/gamesnobacon/jobs/{job}"
    print(f"farm: {state}; sync {t1 - t0:.1f}s, run {t2 - t1:.1f}s, fetch {time.time() - t2:.1f}s, {len(got)} files. "
          "Server frames say nothing about Mac frame rate.")
    sys.exit(rc)


if __name__ == "__main__":
    main()
