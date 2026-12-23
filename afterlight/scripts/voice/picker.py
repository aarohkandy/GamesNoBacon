# Keeps out/final/<id>.m4a at the best judged take per line, dead air cut, tape and telephone colour where the scene has them.
import json, subprocess, time, glob, re
from pathlib import Path
import numpy as np, soundfile as sf
from picker_rules import rejects

rows = json.load(open('full.json'))
radio = {int(x) for x in open('radio.txt').read().split()}
pins = json.load(open('pins.json'))  # line id -> take the owner already heard and chose
final = Path('out/final'); final.mkdir(parents=True, exist_ok=True)
index_path = final / 'index.json'
index = json.loads(index_path.read_text()) if index_path.exists() else {}
LOUD = {'q': -22, 'b': -21, 'n': -20, 'u': -19, 's': -18}
TAPE = {10, 12}  # Oda on the lantern recording
ODA_REF = ['out/maya-vs/oda-qwen.npy']
embs = {}

def emb(p):
    if p not in embs:
        embs[p] = np.load(p)
    return embs[p]

def unit(v):
    return v / np.linalg.norm(v)

def refs_for(row):
    """What the speaker should sound like, per engine: the take the owner chose, else the centre of that speaker's own takes."""
    name = row['speaker']
    p = Path(f'out/voice/{name}.npy')
    return emb(str(p)) if p.exists() else None

def rank(t, row, ref, oda):
    if 'error' in t: return -99
    e = emb(t['wav'][:-4] + '.npy')
    sim = float(e @ ref) if ref is not None else .8
    score = .8 * t['mos'] + 5 * sim + .05 * min(t['pitch_sd'], 5) + .25 * min(t['pace_cv'], 1) - 5 * t['wer'] - 2 * len(rejects(t, row))
    if row['n'] == 12:  # one woman across two models: nearest to her other line, same pitch and pace
        score += 6 * sim - abs(np.log2(max(t['pitch_hz'], 60) / oda['hz'])) * 2 - abs(len(row['text'].split()) / t['tight'] - oda['wps']) * .3
    return score

def compress(y, sr, hold=.35):
    """Trim the ends and cut every hole inside the line down to `hold`. Returns audio and a time map."""
    hop = sr // 100
    rms = np.array([np.sqrt(np.mean(y[i:i + hop] ** 2)) for i in range(0, len(y) - hop, hop)]) + 1e-7
    db = 20 * np.log10(rms / rms.max())
    soft = np.flatnonzero(db > -48)
    a, b = max(0, soft[0] - 5), min(len(db), soft[-1] + 14)
    keep = np.ones(len(db), bool); keep[:a] = keep[b:] = False
    run = 0
    for i in range(a, b):
        if db[i] <= -45:
            run += 1
            continue
        if run > hold * 100:
            half = int(hold * 50)
            keep[i - run + half:i - half] = False
        run = 0
    kept = np.flatnonzero(keep)
    out = np.concatenate([y[i * hop:(i + 1) * hop] for i in kept])
    return out, lambda s: float(np.searchsorted(kept, int(s * 100))) / 100

def encode(t, row, dest):
    y, sr = sf.read(t['wav'], dtype='float32')
    y, moved = compress(y, sr)
    src = dest.with_suffix('.src.wav'); sf.write(src, y, sr)
    tape = row['n'] in TAPE
    tone = ('highpass=f=220,lowpass=f=4200,aecho=0.85:0.75:17|31:0.16|0.1' if tape
            else 'highpass=f=320,lowpass=f=3500,acompressor=threshold=0.1:ratio=3:attack=8:release=120' if row['n'] in radio else 'highpass=f=55')
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(src), '-af', tone + ',apad=pad_dur=0.5,ebur128', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    lufs = float(re.search(r'I:\s+([-\d.]+) LUFS', log.split('Summary:')[-1])[1])
    gain = max(-20.0, min(24.0, LOUD[row['level']] - lufs)) if lufs > -60 else 0
    chain = (f'{tone},volume={gain:.2f}dB,alimiter=limit=0.84:level=false,afade=t=in:d=0.01,areverse,afade=t=in:d=0.03,areverse,apad=pad_dur={0.35 if tape else 0.08}')
    args = ['-i', str(src)]
    if tape:  # a quiet hiss bed under the recording
        args += ['-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.004:sample_rate=24000']
        args += ['-filter_complex', f'[0:a]{chain}[v];[v][1:a]amix=inputs=2:duration=first:normalize=0']
    else:
        args += ['-af', chain]
    part = dest.with_suffix('.part.m4a')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', str(part)], check=True)
    part.replace(dest); src.unlink()
    dur = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=duration', '-of', 'csv=p=0', str(dest)], text=True)
    return round(float(dur), 3), [[w, round(moved(a), 2), round(moved(b), 2)] for w, a, b in t['words']]

quiet = 0
oda = dict(hz=190, wps=2.8)
while quiet < 120:
    found = {}
    for p in glob.glob('out/full/*/*.q.json'):
        t = json.loads(Path(p).read_text()); found.setdefault(t['key'], []).append(t)
    changed = 0
    for row in sorted(rows, key=lambda r: (r['priority'], r['n'])):
        takes = found.get(row['id'], [])
        cast = [t for t in takes if t['engine'] == row['engine']]
        ok = [t for t in cast if not rejects(t, row)]
        need = 2 if row['engine'] == 'maya1' else 3
        stand_in = not (ok or len(cast) >= need * 2)
        pool = cast if not stand_in else [t for t in takes if t['engine'] == 'qwen3'] or cast
        if row['id'] in pins:
            pool = [t for t in takes if t['wav'] == pins[row['id']]] or pool
            stand_in = False
        if not pool:
            continue
        ref = refs_for(row) if not stand_in else None
        best = max(pool, key=lambda t: rank(t, row, ref, oda))
        if best.get('error'):
            continue
        sim = float(emb(best['wav'][:-4] + '.npy') @ ref) if ref is not None else None
        meta = dict(of=len(cast), passed=len(ok), stand_in=stand_in, sim=None if sim is None else round(sim, 3), rejected=rejects(best, row))
        old = index.get(row['id'])
        if old and old['wav'] == best['wav']:
            old.update(meta); continue
        if changed >= 20:
            continue
        seconds, words = encode(best, row, final / f"{row['id']}.m4a")
        index[row['id']] = dict(n=row['n'], speaker=row['speaker'], seconds=seconds, words=words, wav=best['wav'], engine=best['engine'],
                                wer=best['wer'], mos=best['mos'], pitch_hz=best['pitch_hz'], **meta)
        changed += 1
    tmp = index_path.with_suffix('.tmp'); tmp.write_text(json.dumps(index)); tmp.replace(index_path)
    if changed:
        done = sum(not v['stand_in'] for v in index.values())
        print(time.strftime('%T'), f'delivered {len(index)} cast={done} (+{changed})', flush=True)
    quiet = 0 if changed else quiet + 1
    time.sleep(3 if changed else 15)
