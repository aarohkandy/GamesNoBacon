# Full script, many takes per line. usage: full.py qwen3|chatterbox|minorrefs TAKES
# Processes share one queue (a claim file per line) and skip finished lines, so rerunning resumes.
import json, os, sys, time, torch, soundfile as sf
from pathlib import Path
from audition import CAST, plain
from cast_minor import MINOR
engine, takes = sys.argv[1], int(sys.argv[2])
torch.set_num_threads(int(os.environ['OMP_NUM_THREADS']))
out = Path('out/refs' if engine == 'minorrefs' else f'out/full/{engine}'); out.mkdir(parents=True, exist_ok=True)
claims = Path(f'/run/gamesnobacon-voices/claims/{engine}'); claims.mkdir(parents=True, exist_ok=True)

def claim(name):
    try:
        open(claims / name, 'x').close(); return True
    except FileExistsError:
        return False

if engine == 'chatterbox':
    from chatterbox.tts import ChatterboxTTS
    model = ChatterboxTTS.from_pretrained(device='cpu')
else:
    from qwen_tts import Qwen3TTSModel
    model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.bfloat16)

def design(texts, instruct, cap):
    wavs, sr = model.generate_voice_design(text=texts, language=['English'] * len(texts), instruct=[instruct] * len(texts), max_new_tokens=cap)
    return wavs, sr

if engine == 'minorrefs':
    for name, (desc, passage) in MINOR.items():
        if (out / f'{name}-0.wav').exists() or not claim(name):
            continue
        torch.manual_seed(len(name))
        wavs, sr = design([passage] * takes, desc + " Natural, unforced conversation.", 300)
        for i, w in enumerate(wavs):
            sf.write(out / f'{name}-{i}.wav', w, sr)
        print('OK', name, flush=True)
    sys.exit()

for row in sorted((r for r in json.load(open('full.json')) if r['engine'] == 'qwen3'), key=lambda r: (r['priority'], r['n'])):
    key, speaker, text = row['id'], row['speaker'], plain(row['text'])
    if (out / f'{key}-{takes-1}.wav').exists() or not claim(key):
        continue
    t = time.time(); audio = 0
    torch.manual_seed(int(key[:8], 16))
    if engine == 'qwen3':
        desc = CAST.get(speaker) or MINOR[speaker][0]
        wavs, sr = design([text] * takes, f"{desc} {row['direction']} {row['manner']} Sounds like a real person in a film, never announcing or reading aloud.",
                          int((len(text.split()) * .65 + 6) * 12))
    else:
        ex, cfg = row['cb']
        wavs, sr = [], model.sr
        for i in range(takes):
            wavs.append(model.generate(text, audio_prompt_path=f'out/refs/{speaker}.wav', exaggeration=ex, cfg_weight=cfg, temperature=.8).squeeze(0).numpy())
    for i, w in enumerate(wavs):
        sf.write(out / f'{key}-{i}.wav', w, sr)
        audio += len(w) / sr
    print(f'TIME {engine} {key} compute={time.time()-t:.1f} audio={audio:.1f}', flush=True)
