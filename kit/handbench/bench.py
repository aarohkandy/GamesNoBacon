#!/usr/bin/env python3
"""Hand bench: play the known-answer webcam clips into hands.html and score camera picture -> shot.

  python3 kit/handbench/bench.py                       recognition, all clips, on render-2
  python3 kit/handbench/bench.py --set first           the first ten only; or name clips
  python3 kit/slot.py perf python3 kit/handbench/bench.py --speed      real time on THIS Mac: tracking fps, lag
  options: --app <parallax dir to test>  --label NAME  --box render-1  --jobs N

Results land in kit/handbench/results/<label>/: report.txt, score.json, worst-1..3.jpg
If the page draws the hand somewhere other than the raw landmarks (smoothing, prediction), give it
window.__HANDS__.drawn = () => ({left:{x,y}|null, right:{x,y}|null})  (?qa only): palm centre = mean of
points 0,5,9,13,17, as fractions of the MIRRORED camera picture. The bench scores that."""
import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CONF = os.path.join(ROOT, 'downloads', 'render-ssh.conf')
sys.path.insert(0, HERE)
import clips

args = sys.argv[1:]


def opt(name, fallback=None):
    if name not in args:
        return fallback
    i = args.index(name)
    value = args[i + 1]
    del args[i:i + 2]
    return value


speed = '--speed' in args
if speed:
    args.remove('--speed')
prepare = '--prepare' in args       # --speed only: convert and build, then stop (do it before taking the slot)
if prepare:
    args.remove('--prepare')
app = os.path.abspath(opt('--app', os.path.join(ROOT, 'GamesNoBacon', 'parallax')))
label = opt('--label', time.strftime('%H%M'))
box = opt('--box', 'render-2')
jobs = opt('--jobs', '6')
which = opt('--set', 'all')
query = opt('--query', '')
names = args or [c['name'] for c in (clips.FIRST if which == 'first' else clips.FIRST + clips.MORE + (clips.WIDE if which in ('all', 'wide') else []) if which != 'wide' else clips.WIDE)]
results = os.path.join(HERE, 'results', label + ('-mac' if speed else ''))
os.makedirs(results, exist_ok=True)
SSH = ['ssh', '-F', CONF]
# the bench folder on the server, holding videos/ and venv/; --remote /dev/shm/<yours> if the shared one is gone
R = opt('--remote', 'gamesnobacon/handbench')
CODE = ['src', 'tactical/client', 'tactical/shared', 'hands.html', 'package.json']
BENCH_CONFIG = """import { defineConfig } from 'vite'
export default defineConfig({ publicDir: false, worker: { format: 'es' }, logLevel: 'warn',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, rollupOptions: { input: { hands: 'hands.html' } } } })
"""


def sh(cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def remote(script):
    sh(SSH + [box, 'bash -s'], input=script.encode())


def upload(folder, items, dest):
    tar = subprocess.Popen(['tar', '--no-xattrs', '-czf', '-', '-C', folder, *items], stdout=subprocess.PIPE,
                           env=dict(os.environ, COPYFILE_DISABLE='1'))
    sh(SSH + [box, f'mkdir -p {dest} && tar -xzf - -C {dest}'], stdin=tar.stdout)
    if tar.wait():
        sys.exit('tar failed')


if not speed:
    upload(HERE, ['trace.mjs', 'score.py', 'clips.py'], R)
    under = f'{R}/under/{label}'
    remote(f'cd ~ && rm -rf {under} && mkdir -p {under}')
    upload(app, CODE, under)
    # hands.html draws the crew from the shared people kit, two folders up from the app
    upload(os.path.dirname(app), ['kit'], f'{R}/under')
    remote(f"""set -e; cd ~; cd {under}; here=$PWD; L=$HOME/gamesnobacon/live/GamesNoBacon/parallax
ln -s $L/node_modules node_modules; ln -s $L/public public
ln -sfn $L/node_modules ../kit/node_modules
cat > bench.vite.config.mjs <<'EOF'
{BENCH_CONFIG}EOF
export PATH=$HOME/gamesnobacon/tools/node/bin:$PATH
# a shared server can take minutes to start a model: the copy under test must not give up on it
sed -i 's/^const FRAME_TIMEOUT = 4000/const FRAME_TIMEOUT = 600000/; s/^const INITIALIZATION_TIMEOUT = 60000/const INITIALIZATION_TIMEOUT = 600000/' src/camera.ts
node node_modules/vite/bin/vite.js build -c bench.vite.config.mjs >build.log 2>&1 </dev/null || {{ cat build.log; exit 1; }}
cd ~; cd {R}; rm -rf results/{label}; mkdir -p results/{label}
export PLAYWRIGHT_BROWSERS_PATH=$HOME/gamesnobacon/pw
have=""; for n in {' '.join(names)}; do if [ -f videos/$n.json ]; then have="$have $n"; else echo "not rendered yet: $n"; fi; done
node trace.mjs --app $here --videos $PWD/videos --out results/{label} --jobs {jobs} $have </dev/null
./venv/bin/python score.py --videos videos --traces results/{label} </dev/null | tee results/{label}/report.txt""")
    packed = os.path.join(results, 'out.tgz')
    with open(packed, 'wb') as f:
        sh(SSH + [box, f'cd {R}/results/{label} && tar -czf - report.txt score.json $(ls worst-*.jpg 2>/dev/null)'], stdout=f, stdin=subprocess.DEVNULL)
    sh(['tar', '-xzf', packed, '-C', results])
    os.remove(packed)
else:
    # The Mac: the real camera path in real time. MJPEG video is rebuilt here from the small mp4s in clips/.
    work = os.environ.get('HANDBENCH_WORK') or os.path.join(os.environ.get('TMPDIR', '/tmp'), 'handbench')
    os.makedirs(os.path.join(work, 'videos', 'frames'), exist_ok=True)
    names = [n for n in names if os.path.exists(os.path.join(HERE, 'clips', n + '.mp4'))]
    for n in names:
        src, v = os.path.join(HERE, 'clips', n + '.mp4'), os.path.join(work, 'videos', n + '.mjpeg')
        frames = os.path.join(work, 'videos', 'frames', n)
        if not os.path.exists(v) or os.path.getmtime(v) < os.path.getmtime(src):
            os.makedirs(frames, exist_ok=True)
            sh(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-start_number', '0', '-q:v', '2', os.path.join(frames, '%04d.jpg')])
            sh(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-c:v', 'mjpeg', '-q:v', '3', '-f', 'mjpeg', v])
        sh(['cp', os.path.join(HERE, 'clips', n + '.json'), os.path.join(work, 'videos', n + '.json')])
    build = os.path.join(work, 'dist')
    config = os.path.join(app, '.handbench.vite.config.mjs')
    with open(config, 'w') as f:
        f.write(BENCH_CONFIG)
    try:
        sh(['node', 'node_modules/vite/bin/vite.js', 'build', '-c', config, '--outDir', build, '--emptyOutDir'], cwd=app)
    finally:
        os.remove(config)
    if prepare:
        sys.exit(0)
    # perf slots are 60 s at most: run two clips at a time with the same --label, the score covers them all
    traces = os.path.join(work, 'traces-' + label)
    sh(['node', os.path.join(HERE, 'trace.mjs'), '--speed', '--app', app, '--dist', build,
        '--videos', os.path.join(work, 'videos'), '--out', traces, '--query', query, *names])
    out = sh([sys.executable, os.path.join(HERE, 'score.py'), '--videos', os.path.join(work, 'videos'), '--traces', traces,
              '--out', results], capture_output=True, text=True).stdout
    with open(os.path.join(results, 'report.txt'), 'w') as f:
        f.write(out)

print(open(os.path.join(results, 'report.txt')).read())
print('results in', results)
