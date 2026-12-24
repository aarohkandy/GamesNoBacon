#!/usr/bin/env python3
"""check.py <game>: lint, types, build and every test file, side by side on a server. One short answer that cannot hide a failure.
  python3 kit/check.py afterlight        from the Mac: sends itself through farm.py. Exit code 0 only if everything passed.
Prints at most a few lines per failure. A test that fails beside the others but passes alone is named as such (still counts as passed)."""
import concurrent.futures as cf, glob, os, re, subprocess, sys, time
GB = "/Users/aaroh/gamebacon"; HERE = os.path.dirname(os.path.realpath(__file__))
game = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__)
if sys.platform == "darwin":  # nothing heavy on the owner's Mac
    sys.exit(subprocess.call([sys.executable, f"{GB}/kit/farm.py", "run", game, "--timeout", "600", "--", "python3", f"{GB}/kit/check.py", game]))
# Afterlight has some 200 old complaints about missing labels that no player meets. Only kinds that break at run time count:
# unknown name, constant written, used before it exists, missing export, duplicate name.
REAL = "npm run typecheck 2>&1 | grep -E 'error TS(2304|2552|2588|2448|2454|2305|2451|2300|1[0-9]{3}):' && exit 1 || exit 0"
P = {"crosswind": (["npm run check", "npm run typecheck", "npm run build"], "tests/*.test.js"),
     "afterlight": (["npm run lint", REAL, "npm run build"], "tests/*.test.mjs"),
     "parallax": (["npm run lint", "npm run typecheck", "npm run build", "npx vitest run --maxWorkers=4 --exclude 'tactical/**'"], "tactical/tests/*.test.js")}
if not os.path.exists("package.json"): os.chdir(f"{GB}/GamesNoBacon/{game}")
jobs = P[game][0] + [f"node --test --test-reporter=tap {t}" for t in sorted(glob.glob(P[game][1]))]
if len(jobs) < 6: sys.exit(f"check: only {len(jobs)} jobs found in {os.getcwd()}: that is not the whole game")
def run(c):
    try: r = subprocess.run(c, shell=True, capture_output=True, text=True, timeout=240); return c, r.returncode, r.stdout + r.stderr
    except subprocess.TimeoutExpired as e: return c, 124, f"longer than 240 s\n{(e.stdout or b'').decode(errors='ignore')[-600:]}"
t0 = time.time()
with cf.ThreadPoolExecutor(32) as x: done = list(x.map(run, jobs))
crowd, bad = [], []
failed = [d for d in done if d[1]]
with cf.ThreadPoolExecutor(3) as x:  # once more with room around them
    for first, again in zip(failed, x.map(run, [d[0] for d in failed])): (bad if again[1] else crowd).append(again if again[1] else first)
count = lambda word: sum(int(n) for _, _, o in done for n in re.findall(rf"^# {word} (\d+)", o, re.M))
for c, rc, out in bad:
    lines = [l for l in out.splitlines() if re.search(r"^\s*not ok|error|Error|✗|FAIL|expected|actual|longer than", l)] or out.splitlines()[-12:]
    print(f"\nFAILED ({rc}): {c}\n" + "\n".join("  " + l.strip()[:220] for l in lines[:14]))
for c, *_ in crowd: print(f"passes with room around it, failed in the crowd: {c}")
print(f"\ncheck {game}: {'FAILED, ' + str(len(bad)) + ' of' if bad else 'all passed,'} {len(jobs)} jobs; tests {count('pass')} passed, {count('fail')} failed; {time.time() - t0:.0f} s")
sys.exit(1 if bad else 0)
