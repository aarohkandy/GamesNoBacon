# Persistent checker: claims any unscored take (highest priority first), writes <take>.json beside it.
import json, os, sys, time
from pathlib import Path
import numpy as np, librosa, soundfile as sf, torch, distillmos
from difflib import SequenceMatcher
from faster_whisper import WhisperModel
from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file
sys.path.append('venv-cb/lib/python3.12/site-packages/chatterbox/models')  # only the small speaker encoder
from voice_encoder import VoiceEncoder

n = int(os.environ.get('OMP_NUM_THREADS', 2)); torch.set_num_threads(n)
asr = WhisperModel('Systran/faster-whisper-small.en', device='cpu', compute_type='int8', cpu_threads=n)
ve = VoiceEncoder(); ve.load_state_dict(load_file(hf_hub_download('ResembleAI/chatterbox', 've.safetensors'))); ve.eval()
mos = distillmos.ConvTransformerSQAModel(); mos.eval()
norm = EnglishTextNormalizer({})
rows = {r['id']: r for r in json.load(open('full.json'))}
claims = Path('/run/gamesnobacon-voices/claims/judge2'); claims.mkdir(parents=True, exist_ok=True)

def words(t):
    return norm(t.replace('’', "'").replace('-', ' ')).split()

def check(wav, row):
    y, sr = sf.read(wav, dtype='float32')
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
    segs, _ = asr.transcribe(y16, language='en', word_timestamps=True, beam_size=1, condition_on_previous_text=False)
    ws = [w for s in segs for w in s.words]
    heard = ''.join(w.word for w in ws).strip()
    want, got = words(row['text']), words(heard)
    same = sum(b.size for b in SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
    hop = sr // 100
    rms = np.array([np.sqrt(np.mean(y[i:i + hop] ** 2)) for i in range(0, len(y) - hop, hop)]) + 1e-7
    db = 20 * np.log10(rms / max(rms.max(), 1e-4))
    voiced = np.flatnonzero(db > -40)
    soft = np.flatnonzero(db > -48)
    if not len(voiced):
        return dict(error='silent')
    # longest hole inside the line, and how much of the line is left once holes are cut to 0.35 s
    holes, run = [], 0
    for v in db[soft[0]:soft[-1]] > -45:
        if v:
            if run: holes.append(run / 100)
            run = 0
        else:
            run += 1
    span = (soft[-1] - soft[0]) / 100
    f0 = librosa.yin(y16, fmin=65, fmax=450, sr=16000, frame_length=1024, hop_length=160)
    r16 = librosa.feature.rms(y=y16, frame_length=1024, hop_length=160)[0]
    st = 12 * np.log2(f0[r16 > r16.max() * .1])
    dur = np.array([(w.end - w.start) / max(1, len(w.word.strip())) for w in ws])
    e = ve.embeds_from_wavs([y16], sample_rate=16000).mean(0); e = e / np.linalg.norm(e)
    np.save(Path(wav).with_suffix('.npy'), e)
    with torch.inference_mode():
        quality = float(mos(torch.from_numpy(y16)[None]).squeeze())
    return dict(heard=heard, wer=round((max(len(want), len(got)) - same) / max(1, len(want)), 3), seconds=round(len(y) / sr, 2),
                tight=round(span - sum(h - .35 for h in holes if h > .35), 2), pause=round(max(holes, default=0), 2),
                clipped=int((np.abs(y) >= .999).sum()), end_db=round(float(db[-4:].max()), 1), floor_db=round(float(np.percentile(db, 3)), 1),
                lead=round(float(soft[0]) / 100, 2), trail=round(float(len(db) - 1 - soft[-1]) / 100, 2),
                pitch_hz=round(float(2 ** (np.median(st) / 12))) if len(st) else 0, pitch_sd=round(float(st.std()), 2) if len(st) else 0,
                pace_cv=round(float(dur.std() / dur.mean()), 2) if len(dur) > 2 and dur.mean() else 0, mos=round(quality, 3),
                words=[[w.word.strip(), round(float(w.start), 2), round(float(w.end), 2)] for w in ws])

idle = 0
while idle < 80:
    todo = [w for w in Path('out/full').glob('*/*.wav') if not w.with_suffix('.q.json').exists()]
    # only takes from the engine a line is cast to, plus earlier Qwen3 takes as stand-ins (one per line is enough)
    keyed = []
    for w in todo:
        r = rows[w.stem.rsplit('-', 1)[0]]
        cast = w.parent.name == r['engine']
        if cast or (w.stem.endswith('-0') or w.stem.endswith('-1')):
            keyed.append(((0 if cast else 1, r['priority'], r['n'], w.name), w))
    for _, wav in sorted(keyed):
        engine = wav.parent.name
        if time.time() - wav.stat().st_mtime < 2:
            continue
        try:
            open(claims / f'{engine}-{wav.stem}', 'x').close()
        except FileExistsError:
            continue
        key = wav.stem.rsplit('-', 1)[0]
        try:
            t = check(str(wav), rows[key])
        except Exception as ex:
            t = dict(error=repr(ex))
        t.update(wav=str(wav), key=key, engine=engine, text=rows[key]['text'])
        tmp = wav.with_suffix('.tmp'); tmp.write_text(json.dumps(t)); tmp.replace(wav.with_suffix('.q.json'))
        print('OK', engine, rows[key]['n'], wav.stem, t.get('wer'), t.get('mos'), t.get('error', ''), flush=True)
        idle = 0
        break
    else:
        idle += 1
        time.sleep(10)
