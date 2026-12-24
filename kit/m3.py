#!/usr/bin/env python3
"""m3.py: run a browser test on the owner's M3 Pro MacBook. Real graphics card, near real speed.
  m3.py shot <game> [--out DIR] [--timeout S] [--no-build] [--with PATH]... -- node script.mjs ...
  m3.py run  <game> [same options] -- <any command>    heavy work without a build first: node, python3, ffmpeg, blender
  m3.py perf <game> [--out DIR] [--timeout S] [--no-build] -- node script.mjs ...   true speed, frame rate uncapped, at most 240 s (split longer ones): no other page
                                                            runs, renders are paused meanwhile. At most one in 10 minutes. M3_VSYNC=1 keeps 60 a second.
Three queues, oldest first in each: renders (anything that names blender, 1 place), pages over 400 s (2, at most 900 s), short pages (3, so
an honest short --timeout starts sooner). All only while memory is free. --with sends a file or folder under gamebacon/ along (never downloads/).
Blender: "blender -b file.blend -P script.py" renders on the M3 Pro's graphics cores with Cycles and Metal; use it for
one or two frames at a time and farm.py bake for many. Set the device to METAL in your script.
<game>: crosswind, parallax or afterlight. Every job gets its own fresh copy of the working tree, builds the game,
runs your command in the game's folder and is then wiped. Paths under /Users/aaroh/gamebacon are translated.
New files the command makes come back into --out (default round2/leads/<game>/m3/), at their path below gamebacon/.
Playwright launches use the installed Chrome: hidden, muted, a fake camera, a fresh profile, Metal graphics.
The owner said on Dec 23: use this computer fully, fans on all the time. So keep it busy. It is still a personal
computer: only through this script, nothing installed, nothing personal read, no visible window, no camera.
Memory is 18 GB: a job over 6 GB goes to farm.py. Default time limit 300 s, at most 3600.
The M3 Pro is faster than the owner's M5 Air may be: a bad number here is bad, a good number is not yet proof."""
import fcntl, json, os, re, shlex, subprocess, sys, time, uuid
GB = "/Users/aaroh/gamebacon"
CONF = f"{GB}/downloads/m3-ssh.conf"
SSH = ["ssh", "-F", CONF, "m3"]
STATE = f"{GB}/kit/.m3"
# 18 GB hold one render (9 GB) and three pages (3 GB each); five pages and a render once swapped 11 GB
RENDER, LONG, SHORT = (0,), (3, 4), (5, 4, 3)
NEVER = ["--exclude=.git", "--exclude=/*/dist", "--exclude=/kit/out", "--exclude=*.tmp", "--exclude=.env*", "--exclude=*.pem", "--exclude=*_ed25519*",
         "--exclude=__pycache__", "--exclude=.vite", "--exclude=/*/test-results", "--exclude=/*/artifacts"]

HOOK = r"""const Module = require('module'), load = Module._load
const perf = process.env.M3_PERF === '1' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []
const fix = (o = {}) => ({ ...o, channel: 'chrome', executablePath: undefined, headless: true, args: [
  ...(o.args || []).filter(a => !/--use-angle|--use-gl|swiftshader|--headless|--use-file-for-fake/.test(a) || /^--use-file-for-fake/.test(a)),
  '--mute-audio', '--use-fake-device-for-media-stream', '--use-angle=metal', ...perf] })
Module._load = function (...a) {
  const m = load.apply(this, a), c = m && typeof m === 'object' && m.chromium
  if (c && !c.m3) {
    const launch = c.launch.bind(c), keep = c.launchPersistentContext.bind(c)
    c.launch = o => launch(fix(o)); c.launchPersistentContext = (d, o) => keep(d, fix(o)); c.m3 = true
  }
  return m
}
"""

# Runs on the M3: one job, its own process group, gone when it ends, times out or the connection drops.
REMOTE = r"""
import os, re, select, shutil, signal, subprocess, sys, time
job, game, limit, perf, build, cmd = sys.argv[1:7]
home = os.path.expanduser('~/gamesnobacon'); J = f'{home}/jobs.noindex/{job}'; R = f'{J}/gb'
quiet = f'{home}/quiet'; OTHERS = '[M]acOS/Blender .*gamesnobacon|[g]amesnobacon/fill/|[s]cripts/matches.js 7'
def others(sig): subprocess.run(['pkill', sig, '-f', OTHERS])
def hush():
    open(quiet, 'w').close(); others('-STOP')
    # if this job dies badly, everything still goes on afterwards
    subprocess.Popen(['/bin/sh', '-c', f"sleep {int(limit) + 200}; rm -f '{quiet}'; pkill -CONT -f '{OTHERS}'"], stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
def clean(p=None):
    if p:
        try: os.killpg(p.pid, signal.SIGTERM); time.sleep(1.5); os.killpg(p.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError): pass
    subprocess.run(['pkill', '-9', '-f', J + '/tmp/'])
os.makedirs(f'{J}/tmp')
for base, dirs, files in os.walk(R):
    dirs[:] = [d for d in dirs if d not in ('node_modules', 'public', 'dist')]
    for f in files:
        if f.endswith(('.mjs', '.js', '.cjs', '.ts', '.py', '.sh')):
            p = os.path.join(base, f); b = open(p, 'rb').read()
            if b'/Users/aaroh/gamebacon' in b: open(p, 'wb').write(b.replace(b'/Users/aaroh/gamebacon', R.encode()))
env = {**os.environ, 'PATH': f'{home}/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin', 'TMPDIR': f'{J}/tmp/', 'M3_PERF': '0' if os.environ.get('M3_VSYNC') else perf,
       'NODE_OPTIONS': f'--require={J}/hook.cjs'}
D = f'{R}/GamesNoBacon/{game}'
t0 = time.time(); end = t0 + int(limit); rc = 1
def run(c):
    global end
    p = subprocess.Popen(['/bin/bash', '-c', c], cwd=D, env=env, stdin=subprocess.DEVNULL, start_new_session=True)
    while p.poll() is None:
        if perf == '0' and os.path.exists(quiet): end += .2  # paused time does not count
        if select.select([sys.stdin], [], [], .2)[0] and not os.read(0, 1): clean(p); sys.exit(1)
        if time.time() > end: print(f'TIMEOUT after {limit} s', flush=True); clean(p); return 124
    clean(p); return p.returncode
try:
    if build == '1':
        rc = run(f'npm run build > {J}/tmp/build.log 2>&1')
        if rc: print('BUILD FAILED\n' + open(f'{J}/tmp/build.log').read()[-3000:], flush=True); sys.exit(rc)
        print(f'built in {time.time()-t0:.0f} s', flush=True)
    open(f'{J}/start', 'w').close(); time.sleep(.05)
    if perf == '1': hush(); time.sleep(5); t0 = time.time(); end = t0 + int(limit)
    rc = run(cmd)
finally:
    clean()
    if perf == '1': os.path.exists(quiet) and os.remove(quiet); others('-CONT')
sys.exit(rc)
"""


def roomy(most):
    """Memory decides how many jobs run together; the reading comes from the owner's always-on screen."""
    seen = f"{STATE}/mem.json"  # one reading serves everybody who waits
    try:
        if not (os.path.exists(seen) and time.time() - os.path.getmtime(seen) < 6):
            r = subprocess.run([*SSH, "curl -s -m 3 http://localhost:4700/now.json"], capture_output=True, text=True, timeout=15)
            json.loads(r.stdout)
            with open(f"{seen}.{os.getpid()}", "w") as f: f.write(r.stdout)
            os.replace(f"{seen}.{os.getpid()}", seen)
        m = json.load(open(seen))["mem"]
        return m["pressure"] == "normal" and m["used"] < most
    except (ValueError, KeyError, TypeError, subprocess.TimeoutExpired):
        return True


def away():
    """The M3 went out of reach (another network, lid closed). Nobody waits for that: use the servers. m3-back.sh removes the note."""
    if os.path.exists(f"{STATE}/away"):
        sys.exit("NOT STARTED: the M3 is out of reach. Take pictures on the servers (kit/farm.py shot, several scenes in one job); leave speed numbers until it is back.")


def lock(i):
    f = open(f"{STATE}/slot-{i}", "w")
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return f
    except OSError: f.close()


def waiting():
    """Tickets of living jobs as (time, pid, lane), oldest first."""
    out = []
    for n in os.listdir(f"{STATE}/tickets"):
        t, pid, lane = n.split("_")
        try: os.kill(int(pid), 0); out.append((float(t), int(pid), lane))
        except OSError:
            try: os.remove(f"{STATE}/tickets/{n}")
            except OSError: pass
    return sorted(out)


def age(f):
    try: return time.time() - os.path.getmtime(f"{STATE}/{f}")
    except OSError: return 1e9


def noted(held, limit):
    for f in held:
        with open(f.name.replace("slot-", "end-"), "w") as e: e.write(str(time.time() + limit + 40))
    return held


def busy_until():
    """When the last running page must be over. Its owner wrote that down; a place without a note counts for one minute."""
    out = 0
    for i in SHORT:
        if f := lock(i): f.close(); continue
        try: t = float(open(f"{STATE}/end-{i}").read())
        except (OSError, ValueError): t = 0
        out = max(out, t if t > time.time() else time.time() + 60)
    return out


def take(lane, limit):
    """A place in the job's lane, oldest ticket first. M3_FIRST=1 (the look test) counts as having waited 15 minutes already.
    A speed job needs all page places at once. Until the last running page ends, others that finish before then may go first (backfill)."""
    os.makedirs(f"{STATE}/tickets", exist_ok=True)
    me = time.time() - (900 if os.environ.get("M3_FIRST") else 0)
    ticket, told = f"{STATE}/tickets/{me:.3f}_{os.getpid()}_{lane}", None
    open(ticket, "w").close()
    try:
        while True:
            away(); q = waiting(); ahead = sum(l == lane and (t, p) < (round(me, 3), os.getpid()) for t, p, l in q)
            # emptying the machine costs up to 5 idle minutes: once in 25 minutes, then all waiting speed jobs one after the other
            rested = age("speed-last") > 1500 or (age("speed-last") < 45 and age("speed-first") < 900); rested = rested or not any(l in ("short", "long") for _, _, l in q)  # nobody waits: no reason to rest
            due = rested and any(l == "speed" for _, _, l in q)
            fits = due and lane != "speed" and lane != "render" and time.time() + limit + 40 < busy_until()
            if (ahead and not fits) or (lane == "speed" and not rested): pass
            elif lane == "speed":
                held = [lock(i) for i in SHORT]
                if all(held) and roomy(16.6e9):
                    if age("speed-last") >= 45: open(f"{STATE}/speed-first", "w").close()
                    return noted(held, limit)
                for f in held: f and f.close()
            elif lane == "render" or not due or fits:
                for i in {"render": RENDER, "long": LONG, "short": SHORT}[lane]:
                    if f := lock(i):
                        # a page needs under 2 GB; a render brings its own turn (bin/blender) and up to 9 GB
                        if roomy({"render": 14.5e9, "long": 15.5e9, "short": 16.2e9}[lane]): return noted([f], limit)
                        f.close(); break
            if told != ahead:
                print(f"waiting for a place on the M3: {ahead} ahead in the {lane} queue", flush=True); told = ahead
            time.sleep(4)
    finally: os.remove(ticket)


def names_blender(cmd):
    for c in cmd:
        if "blender" in c.lower(): return True
        if os.path.isfile(c) and os.path.getsize(c) < 1e6 and "blender" in open(c, errors="ignore").read().lower(): return True
    return False


def main():
    a = sys.argv[1:]
    if "--" not in a or a[0] not in ("shot", "run", "perf") or a[1] not in ("crosswind", "parallax", "afterlight"):
        sys.exit(__doc__)
    cut = a.index("--"); opts, cmd = a[2:cut], a[cut + 1:]
    kind, game = a[:2]
    get = lambda n, d: opts[opts.index(n) + 1] if n in opts else d
    out = os.path.abspath(get("--out", f"{GB}/round2/leads/{game}/m3")); limit = min(int(get("--timeout", 300)), 240 if kind == "perf" else 3600)  # a speed test stops everybody: 4 min at most (05:46, ten jobs once waited 8 min)
    job = f"{game}-{uuid.uuid4().hex[:8]}"; J = f"gamesnobacon/jobs.noindex/{job}"
    # Named scripts outside the repo and kit travel with the job, at the matching place.
    extra = []
    for i, t in enumerate(cmd):
        p = os.path.abspath(t)
        if "/" in t and os.path.isfile(p) and not p.startswith((f"{GB}/GamesNoBacon/", f"{GB}/kit/")):
            if not p.startswith(f"{GB}/"):
                sys.exit(f"NOT STARTED: {p} is outside {GB}; put scripts in round2/leads/{game}/")
            if "/downloads/" in p:
                sys.exit("NOT STARTED: nothing in downloads/ may leave this Mac")
            d = os.path.dirname(p)
            extra += [d if sum(os.path.getsize(os.path.join(b, f)) for b, _, fs in os.walk(d) for f in fs) < 20e6 else p]
        if p.startswith(f"{GB}/") and "/" in t and os.path.exists(p):
            cmd[i] = p
    for i, o in enumerate(opts):
        if o == "--with":
            p = os.path.abspath(opts[i + 1])
            if not p.startswith(f"{GB}/") or "/downloads" in p or "/.git" in p or not os.path.exists(p):
                sys.exit(f"NOT STARTED: cannot send {p}")
            extra.append(p)
    render = kind == "run" and (bool(os.environ.get("M3_FIRST")) or names_blender(cmd))
    if not render: limit = min(limit, 900)  # split longer page work: one long page would hold up every speed test
    away(); slots = None; t0 = time.time()
    rsh = ["-e", f"ssh -F {CONF}"]
    # Copy first, then queue: over Wi-Fi a copy can take minutes, and nobody should hold a place meanwhile. Copies stay away while a speed test runs.
    door, net = open(f"{STATE}/door", "w"), open(f"{STATE}/net", "w")
    try:
        fcntl.flock(door, fcntl.LOCK_EX); fcntl.flock(net, fcntl.LOCK_SH); fcntl.flock(door, fcntl.LOCK_UN)
        with open(f"{STATE}/sync-{game}", "w") as s:
            fcntl.flock(s, fcntl.LOCK_EX)
            subprocess.run([*SSH, f"mkdir -p gamesnobacon/live/GamesNoBacon gamesnobacon/live/kit {J}"], check=True)
            for src, dst in ((f"{GB}/GamesNoBacon/{game}", "GamesNoBacon"), (f"{GB}/GamesNoBacon/kit", "GamesNoBacon")):
                r = subprocess.run(["rsync", "-a", "--delete", *NEVER, *rsh, src, f"m3:gamesnobacon/live/{dst}/"])
                if r.returncode not in (0, 24): sys.exit("NOT STARTED: copying failed")
            kit = [f"{GB}/kit/{f}" for f in os.listdir(f"{GB}/kit") if f.endswith((".mjs", ".js"))]
            subprocess.run(["rsync", "-a", *rsh, *kit, "m3:gamesnobacon/live/kit/"], check=True)
            # APFS clones: a whole copy in a moment that takes no space
            subprocess.run([*SSH, f"mkdir -p {J}/gb/GamesNoBacon && cp -cR gamesnobacon/live/kit {J}/gb/ && "
                            f"cp -cR gamesnobacon/live/GamesNoBacon/{game} gamesnobacon/live/GamesNoBacon/kit {J}/gb/GamesNoBacon/ && mkdir -p {J}/gb/GamesNoBacon/afterlight/src"], check=True)
        for e in dict.fromkeys(extra):
            rel = os.path.relpath(os.path.dirname(e), GB)
            subprocess.run([*SSH, f"mkdir -p {shlex.quote(f'{J}/gb/{rel}')}"], check=True)
            subprocess.run(["rsync", "-a", *NEVER, *rsh, e, f"m3:{J}/gb/{rel}/"], check=True)
        subprocess.run([*SSH, f"cat > {J}/hook.cjs"], input=HOOK.encode(), check=True)
        subprocess.run([*SSH, f"cat > {J}/run.py"], input=REMOTE.encode(), check=True)
        fcntl.flock(net, fcntl.LOCK_UN)
        print(f"copied in {time.time() - t0:.0f} s", flush=True)
        slots = take("speed" if kind == "perf" else "render" if render else "long" if limit > 400 else "short", limit); t0 = time.time()
        if kind == "perf": fcntl.flock(door, fcntl.LOCK_EX); fcntl.flock(net, fcntl.LOCK_EX)
        line = " ".join(shlex.quote(c) for c in cmd).replace(GB, f"$HOME/{J}/gb").replace("'$HOME", '"$HOME"\'')
        go = " ".join(shlex.quote(x) for x in [job, game, str(limit), "1" if kind == "perf" else "0", "0" if kind == "run" or "--no-build" in opts else "1", line])
        p = subprocess.Popen([*SSH, f"M3_VSYNC={'1' if os.environ.get('M3_VSYNC') else ''} /opt/homebrew/bin/python3 -u {J}/run.py {go}"], stdin=subprocess.PIPE)
        rc = p.wait()
        # the machine is free from here on: copying results back over Wi-Fi once kept it reserved for minutes
        for f in slots: f.close()
        if kind == "perf": open(f"{STATE}/speed-last", "w").close()
        fcntl.flock(door, fcntl.LOCK_UN); fcntl.flock(net, fcntl.LOCK_UN)
        new = subprocess.run([*SSH, f"cd {J}/gb && [ -e ../start ] && find . -type f -newer ../start -not -path '*/node_modules/*' -not -path '*/dist/*' -not -path '*/dist-*/*'"],
                             capture_output=True, text=True).stdout
        if new.strip():
            os.makedirs(out, exist_ok=True)
            subprocess.run(["rsync", "-a", "--files-from=-", *rsh, f"m3:{J}/gb/", out + "/"], input=new, text=True, check=True)
            for f in new.split("\n"):
                if f: print("->", os.path.normpath(os.path.join(out, f)))
        print(f"rc={rc} total={time.time() - t0:.0f}s", flush=True)
    finally:
        subprocess.run([*SSH, f"rm -rf {J}"])
        del slots, door, net
    sys.exit(rc)


main()
