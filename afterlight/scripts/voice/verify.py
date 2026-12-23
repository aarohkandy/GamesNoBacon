# End-to-end check of the finished files: they still say the line, start and end cleanly, and hold no long silence.
import json, subprocess, sys, numpy as np
from pathlib import Path
from multiprocessing import Pool
from difflib import SequenceMatcher
from picker_rules import letters

def one(row):
    from faster_whisper import WhisperModel
    from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
    global asr
    if 'asr' not in globals():
        asr = WhisperModel('Systran/faster-whisper-small.en', device='cpu', compute_type='int8', cpu_threads=4)
    norm = EnglishTextNormalizer({})
    p = Path(f"out/final/{row['id']}.m4a")
    if not p.exists():
        return dict(n=row['n'], id=row['id'], problem=['no file'])
    y = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(p), '-f', 'f32le', '-ac', '1', '-ar', '16000', '-']), np.float32)
    heard = ''.join(s.text for s in asr.transcribe(y.copy(), language='en', beam_size=5, condition_on_previous_text=False)[0]).strip()
    want, got = (norm(t.replace('’', "'").replace('-', ' ')).split() for t in (row['text'], heard))
    same = sum(b.size for b in SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
    wer = (max(len(want), len(got)) - same) / max(1, len(want))
    rms = np.sqrt(np.convolve(y ** 2, np.ones(160) / 160, 'same'))[::160] + 1e-7
    db = 20 * np.log10(rms / rms.max())
    soft = np.flatnonzero(db > -45)
    hole = max((b - a - 1 for a, b in zip(soft, soft[1:])), default=0) / 100
    problem = []
    if wer > .15 and letters(heard, row['text']) < .92: problem.append('words')
    if hole > .7: problem.append('silence')
    if np.abs(y).max() > .99: problem.append('clipped')
    return dict(n=row['n'], id=row['id'], speaker=row['speaker'], text=row['text'], heard=heard, wer=round(wer, 3), hole=round(hole, 2),
                seconds=round(len(y) / 16000, 2), peak=round(float(np.abs(y).max()), 3), problem=problem)

if __name__ == '__main__':
    rows = json.load(open('full.json'))
    with Pool(12) as pool:
        out = pool.map(one, rows, chunksize=4)
    json.dump(out, open('out/verify.json', 'w'))
    bad = [o for o in out if o['problem']]
    print('checked', len(out), 'clean', len(out) - len(bad), 'exact words', sum(o.get('wer') == 0 for o in out))
    for o in bad:
        print(o['n'], o.get('speaker'), o['problem'], '|', o.get('text', '')[:90], '| heard:', o.get('heard', '')[:90], '| hole', o.get('hole'))
