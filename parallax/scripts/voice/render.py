"""Renders the lines in jobs.json into final/<id>.m4a. Runs on a render server (scripts/voice/render.mjs sends it there).
The way Afterlight does it (afterlight/scripts/voice-sources.md): invented voices described in words
(Qwen3-TTS VoiceDesign), held by copying their own designed take (Qwen3-TTS Base), several takes a line, each
checked by speech recognition and measurement, the best one kept. Restart-safe: finished takes are skipped.
usage: render.py all    (other stages are what `all` starts)"""
import json, os, re, subprocess, sys, time, zlib
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np

W = Path(__file__).resolve().parent
WORKERS, THREADS = int(os.environ.get('WORKERS', 6)), int(os.environ.get('THREADS', 8))
MODELS = ['Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', 'Qwen/Qwen3-TTS-12Hz-1.7B-Base', 'Systran/faster-whisper-small.en']
MANNER = {'q': 'Quiet and close, almost private.', 'n': 'Conversational, natural.',
          'u': 'Urgent, quicker, under pressure.', 's': 'Raised voice, calling out across a distance.'}
# Close together, so no speaker is more than 2 LU from another; calling out is carried by the voice itself.
LOUD = {'q': -20.75, 'n': -20.25, 'u': -19.75, 's': -19.25}
RADIO = 'Iri'
os.chdir(W)
jobs = json.load(open('jobs.json'))
lines = {l['id']: l for l in jobs['lines']}
CAST = jobs['cast']  # who -> [voice, passage or None]


def slug(who):
    return re.sub(r'\W+', '-', who.lower())


def held(who):
    return len(CAST[who]) > 1


def plan():
    """(folder, key, engine, who, text, instruct, takes): every batch of takes wanted."""
    out = []
    for l in lines.values():
        desc = CAST[l['who']][0]
        instruct = f"{desc} {l['note']} {MANNER[l['level']]} Sounds like a real person in a film, never announcing or reading aloud."
        round_ = jobs.get('round', {}).get(l['id'], 0)
        out.append((f"takes/{l['id']}", f'd{round_}', 'design', l['who'], l['say'], instruct, 3 if held(l['who']) else 5))
        if held(l['who']):
            out.append((f"takes/{l['id']}", f'c{round_}', 'clone', l['who'], l['say'], '', 3))
    return out


def reference_plan():
    return [(f'refs/{slug(who)}', 'd0', 'design', who, v[1], v[0] + ' Natural, unforced conversation.', 8)
            for who, v in CAST.items() if len(v) > 1 and not Path(f'refs/{slug(who)}.flac').exists()]


def make(stage, shard, n):
    """One process of one engine."""
    import torch, soundfile as sf
    from qwen_tts import Qwen3TTSModel
    torch.set_num_threads(THREADS)
    engine = 'clone' if stage == 'clone' else 'design'
    todo = reference_plan() if stage == 'refs' else [j for j in plan() if j[2] == engine]
    # recurring speakers first, one process keeps one speaker's prompt warm
    todo = [j for k, j in enumerate(todo) if k % n == shard and not Path(j[0], f'{j[1]}-{j[6] - 1}.wav').exists()]
    if not todo:
        return
    name = MODELS[1] if engine == 'clone' else MODELS[0]
    model = Qwen3TTSModel.from_pretrained(name, device_map='cpu', dtype=torch.bfloat16)
    prompts = {}
    for folder, key, _, who, text, instruct, takes in todo:
        t = time.time()
        Path(folder).mkdir(parents=True, exist_ok=True)
        torch.manual_seed(zlib.crc32(f'{folder}/{key}'.encode()))
        cap = int((len(text.split()) * .65 + 5) * 12)
        if engine == 'design':
            wavs, sr = model.generate_voice_design(text=[text] * takes, language=['English'] * takes,
                                                   instruct=[instruct] * takes, max_new_tokens=cap)
        else:
            if who not in prompts:
                p = model.create_voice_clone_prompt(ref_audio=f'refs/{slug(who)}.flac', ref_text=CAST[who][1])
                prompts[who] = p if isinstance(p, list) else [p]
            wavs, sr = model.generate_voice_clone(text=[text] * takes, language=['English'] * takes,
                                                  voice_clone_prompt=prompts[who] * takes, max_new_tokens=cap)
        for i, w in enumerate(wavs):
            part = Path(folder, f'{key}-{i}.part')
            sf.write(part, w, sr, format='WAV')
            part.replace(part.with_suffix('.wav'))
        print(f'TAKE {folder} {key} compute={time.time() - t:.1f} audio={sum(len(w) for w in wavs) / sr:.1f}', flush=True)


def speaker_encoder():
    sys.path.append(str(Path.home() / 'gamesnobacon-voices/venv-cb/lib/python3.12/site-packages/chatterbox/models'))
    from voice_encoder import VoiceEncoder
    from huggingface_hub import hf_hub_download
    from safetensors.torch import load_file
    ve = VoiceEncoder()
    ve.load_state_dict(load_file(hf_hub_download('ResembleAI/chatterbox', 've.safetensors')))
    ve.eval()

    def embed(y16):
        e = ve.embeds_from_wavs([y16], sample_rate=16000).mean(0)
        return e / np.linalg.norm(e)
    return embed


def listener():
    from faster_whisper import WhisperModel
    from transformers.models.whisper.english_normalizer import EnglishTextNormalizer
    asr = WhisperModel(MODELS[2], device='cpu', compute_type='int8', cpu_threads=THREADS)
    norm = EnglishTextNormalizer({})

    def hear(y16, text):
        segs, _ = asr.transcribe(y16, language='en', beam_size=5, condition_on_previous_text=False)
        heard = ''.join(s.text for s in segs).strip()
        # the recogniser spells American: the same sounds
        want, got = (norm(re.sub(r'\bmom\b', 'mum', t.replace('’', "'").replace('-', ' '), flags=re.I)).split() for t in (text, heard))
        same = sum(b.size for b in SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
        a, b = (re.sub(r'[^a-z0-9]', '', t.lower()) for t in (heard, text))
        return heard, (max(len(want), len(got)) - same) / max(1, len(want)), SequenceMatcher(None, a, b, autojunk=False).ratio()
    return hear


def levels(y, sr):
    hop = sr // 100
    rms = np.array([np.sqrt(np.mean(y[i:i + hop] ** 2)) for i in range(0, len(y) - hop, hop)]) + 1e-7
    return 20 * np.log10(rms / max(rms.max(), 1e-4))


def judge(shard, n):
    import torch, soundfile as sf, librosa, distillmos
    torch.set_num_threads(THREADS)
    hear, embed = listener(), speaker_encoder()
    mos = distillmos.ConvTransformerSQAModel()
    mos.eval()
    text_of = {f'refs/{slug(w)}': v[1] for w, v in CAST.items() if len(v) > 1}
    text_of.update({f'takes/{i}': l['text'] for i, l in lines.items()})
    wavs = sorted(w for folder in text_of for w in Path(folder).glob('*.wav') if not w.with_suffix('.json').exists())
    for wav in wavs[shard::n]:
        text = text_of[str(wav.parent)]
        y, sr = sf.read(wav, dtype='float32')
        y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
        db = levels(y, sr)
        soft = np.flatnonzero(db > -45)
        if not len(soft) or y.std() < 1e-3:
            wav.with_suffix('.json').write_text(json.dumps(dict(error='silent')))
            continue
        heard, wer, letters = hear(y16, text)
        holes = np.diff(soft) / 100
        f0 = librosa.yin(y16, fmin=65, fmax=500, sr=16000, frame_length=1024, hop_length=160)
        r16 = librosa.feature.rms(y=y16, frame_length=1024, hop_length=160)[0]
        st = 12 * np.log2(f0[r16 > r16.max() * .1])
        with torch.inference_mode():
            quality = float(mos(torch.from_numpy(y16)[None]).squeeze())
        np.save(wav.with_suffix('.npy'), embed(y16))
        wav.with_suffix('.json').write_text(json.dumps(dict(
            heard=heard, wer=round(wer, 3), letters=round(letters, 3), mos=round(quality, 3),
            span=round((soft[-1] - soft[0]) / 100, 2), hole=round(float(holes.max(initial=0)), 2),
            clipped=int((np.abs(y) >= .999).sum()), end_db=round(float(db[-4:].max()), 1),
            floor_db=round(float(np.percentile(db, 3)), 1), pitch_hz=round(float(2 ** (np.median(st) / 12))),
            pitch_sd=round(float(st.std()), 2))))
        print('OK', wav, round(wer, 2), flush=True)


def rejects(t, text):
    if 'error' in t:
        return ['silent']
    words = len(text.split())
    why = []
    if t['wer'] > (.01 if words <= 3 else .13) and t['letters'] < .93: why.append('words')
    if t['clipped'] > 3: why.append('clipped')
    if t['end_db'] > -8: why.append('cut ending')
    if t['floor_db'] > -28: why.append('noise')
    if t['hole'] > 1.1: why.append('dead air')
    if t['span'] > words * .55 + 2.2: why.append('too long')
    if t['span'] < words * .18: why.append('rushed')
    return why


def takes_of(folder):
    return [(p.with_suffix('.wav'), json.loads(p.read_text())) for p in sorted(Path(folder).glob('*.json'))]


def references():
    """The designed take each recurring speaker keeps: right words, clean, natural, and the most typical of them."""
    import soundfile as sf
    for who, v in CAST.items():
        dest = Path(f'refs/{slug(who)}.flac')
        if len(v) < 2 or dest.exists():
            continue
        takes = [(w, t) for w, t in takes_of(f'refs/{slug(who)}') if 'error' not in t]
        good = [x for x in takes if not rejects(x[1], v[1])] or takes
        emb = {w: np.load(w.with_suffix('.npy')) for w, _ in good}
        middle = sum(emb.values())
        middle = middle / np.linalg.norm(middle)
        wav, t = max(good, key=lambda x: x[1]['mos'] + 4 * float(emb[x[0]] @ middle) - 4 * x[1]['wer'])
        y, sr = sf.read(wav, dtype='float32')
        sf.write(dest, y, sr)
        print('REF', who, wav, t['mos'], t['pitch_hz'], t['heard'], flush=True)


def best(line, embed_ref):
    out = []
    for wav, t in takes_of(f"takes/{line['id']}"):
        if 'error' in t:
            continue
        why = rejects(t, line['text'])
        sim = float(np.load(wav.with_suffix('.npy')) @ embed_ref) if embed_ref is not None else None
        score = .9 * t['mos'] - 10 * t['wer'] - 3 * len(why) + .06 * min(t['pitch_sd'], 4)
        if sim is not None:
            score += 6 * sim
        out.append((score, str(wav), wav, t, why, sim))
    return max(out) if out else None


def radio(y, sr, seed):
    """Key up, her voice over a faint carrier, squelch tail. Quiet and dull-edged: heard for an hour."""
    rng = np.random.default_rng(seed)

    def band(n):
        x = rng.standard_normal(n)
        f = np.fft.rfft(x)
        hz = np.fft.rfftfreq(n, 1 / sr)
        f *= np.clip((hz - 500) / 500, 0, 1) * np.clip((3400 - hz) / 900, 0, 1)
        x = np.fft.irfft(f, n)
        return x / (np.abs(x).std() * 3 + 1e-9)
    key = band(int(.07 * sr)) * np.hanning(int(.07 * sr)) * .035
    tail_n = int(.11 * sr)
    tail = band(tail_n) * np.minimum(1, np.arange(tail_n) / (.004 * sr)) * np.exp(-np.arange(tail_n) / (.035 * sr)) * .045
    body = np.concatenate([np.zeros(int(.02 * sr)), y, np.zeros(int(.03 * sr))])
    body = body + band(len(body)) * .0022
    return np.concatenate([key, body, tail]).astype(np.float32)


def encode(line, wav, dest):
    import soundfile as sf
    y, sr = sf.read(wav, dtype='float32')
    db = levels(y, sr)
    soft = np.flatnonzero(db > -45)
    hop = sr // 100
    y = y[max(0, soft[0] - 4) * hop:min(len(db), soft[-1] + 14) * hop].copy()
    fade = int(.012 * sr)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-3 * fade:] *= np.linspace(1, 0, 3 * fade)
    on_radio = line['who'] == RADIO
    tone = ('highpass=f=260,highpass=f=220,lowpass=f=4300,lowpass=f=4800,equalizer=f=550:t=q:w=1:g=1.5,'
            'equalizer=f=2200:t=q:w=1.2:g=1.5,acompressor=threshold=0.1:ratio=2.5:attack=8:release=140'
            if on_radio else 'highpass=f=65')
    src, mid = dest.with_suffix('.src.wav'), dest.with_suffix('.mid.wav')
    sf.write(src, y, sr)
    # some takes come out fizzy: turn the top down by as much as they exceed ordinary sibilance
    power = np.abs(np.fft.rfft(y)) ** 2
    share = 10 * np.log10(power[np.fft.rfftfreq(len(y), 1 / sr) > 7000].sum() / power.sum() + 1e-12)
    if share > -21 and not on_radio:
        tone += f',highshelf=f=6000:g={-min(10.0, share + 21):.1f}'
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(src), '-af', tone + ',apad=pad_dur=0.6,ebur128', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    lufs = float(re.search(r'I:\s+([-\d.]+) LUFS', log.split('Summary:')[-1])[1])
    gain = max(-20.0, min(20.0, LOUD[line['level']] - lufs)) if lufs > -60 else 0
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-af', f'{tone},volume={gain:.2f}dB,alimiter=limit=0.8:level=false',
                    '-ar', str(sr), str(mid)], check=True)
    y, sr = sf.read(mid, dtype='float32')
    if on_radio:
        y = radio(y, sr, int(line['id'], 16))
    sf.write(src, y, sr)
    part = dest.with_suffix('.part.m4a')
    # held under full scale after the radio's own noise and with room for what aac adds back
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-af', 'alimiter=limit=0.75:level=false', '-ar', '24000', '-ac', '1', '-c:a', 'aac', '-b:a', '56k',
                    '-movflags', '+faststart', str(part)], check=True)
    part.replace(dest)
    src.unlink()
    mid.unlink()
    return round(len(y) / sr, 2)


def pick():
    import librosa
    embed = speaker_encoder()
    refs = {who: embed(librosa.load(f'refs/{slug(who)}.flac', sr=16000)[0]) for who, v in CAST.items() if len(v) > 1}
    return {i: best(l, refs.get(l['who'])) for i, l in lines.items()}


def finish():
    Path('final').mkdir(exist_ok=True)
    hear = listener()
    index = {}
    for i, chosen in pick().items():
        line = lines[i]
        if not chosen or chosen[4]:
            print('NOTAKE', i, line['who'], line['text'], chosen and (chosen[4], chosen[3]['heard']), flush=True)
            continue
        _, _, wav, t, _, sim = chosen
        dest = Path(f'final/{i}.m4a')
        seconds = encode(line, wav, dest)
        # read the finished file back: it must still say the line
        y16 = np.frombuffer(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(dest), '-f', 'f32le', '-ac', '1', '-ar', '16000', '-']),
                            np.float32).copy()
        heard, wer, letters = hear(y16, line['text'])
        index[i] = dict(who=line['who'], text=line['text'], seconds=seconds, take=wav.stem, takes=len(takes_of(f'takes/{i}')),
                        heard=heard, wer=round(wer, 3), letters=round(letters, 3), mos=t['mos'], pitch_hz=t['pitch_hz'],
                        peak=round(float(np.abs(y16).max()), 3), similarity=None if sim is None else round(sim, 3))
    Path('final/index.json').write_text(json.dumps(index, indent=1))
    print('FINAL', len(index), 'of', len(lines), flush=True)
    print('RENDER_DONE', flush=True)


def spread(stage, n=WORKERS):
    Path('logs').mkdir(exist_ok=True)
    procs = [subprocess.Popen(['nice', '-n', '5', sys.executable, __file__, stage, str(i), str(n)],
                              stdout=open(f'logs/{stage}-{i}.log', 'a'), stderr=subprocess.STDOUT) for i in range(n)]
    failed = [i for i, p in enumerate(procs) if p.wait()]
    print(time.strftime('%T'), stage, 'done', 'FAILED ' + str(failed) if failed else '', flush=True)
    if failed:
        sys.exit(f'{stage} failed: see logs/{stage}-{failed[0]}.log')


def everything():
    from huggingface_hub import snapshot_download, hf_hub_download
    for m in MODELS:
        snapshot_download(m)
    hf_hub_download('ResembleAI/chatterbox', 've.safetensors')
    print(time.strftime('%T'), 'models ready', flush=True)
    if reference_plan():
        spread('refs', min(WORKERS, len(reference_plan())))
        spread('judge')
    references()
    for i in jobs.get('retake', []):
        jobs.setdefault('round', {})[i] = len(list(Path(f'takes/{i}').glob('d*-0.wav')))
    Path('jobs.json').write_text(json.dumps(jobs))
    spread('design')
    spread('clone', min(WORKERS, 4))
    spread('judge')
    # lines with no clean take get more rounds with new seeds
    for extra in (1, 2):
        missing = [i for i, c in pick().items() if not c or c[4]]
        if not missing:
            break
        print('round', extra, 'for', len(missing), 'lines', flush=True)
        jobs['round'] = {**jobs.get('round', {}), **{i: jobs.get('round', {}).get(i, 0) + 1 for i in missing}}
        Path('jobs.json').write_text(json.dumps(jobs))
        spread('design')
        spread('clone', min(WORKERS, 4))
        spread('judge')
    finish()


if __name__ == '__main__':
    stage = sys.argv[1]
    if stage == 'all':
        everything()
    elif stage == 'finish':
        Path('final').mkdir(exist_ok=True)
        finish()
    elif stage == 'judge':
        judge(int(sys.argv[2]), int(sys.argv[3]))
    else:
        make(stage, int(sys.argv[2]), int(sys.argv[3]))
