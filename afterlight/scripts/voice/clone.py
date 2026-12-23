# Extra takes for one Qwen3-cast character, spoken in the voice of the audition take the owner chose (a designed, synthetic voice).
# usage: clone.py Speaker audition-wav audition-key
import json, sys, os, time, torch, soundfile as sf
from pathlib import Path
from qwen_tts import Qwen3TTSModel
from audition import LINES, plain

torch.set_num_threads(int(os.environ['OMP_NUM_THREADS']))
speaker, ref, key = sys.argv[1:4]
model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.bfloat16)
voice = model.create_voice_clone_prompt(ref_audio=ref, ref_text=LINES[key][1])
claims = Path(f'/run/gamesnobacon-voices/claims/clone-{speaker}'); claims.mkdir(parents=True, exist_ok=True)
out = Path('out/full/qwen3')
for row in sorted(json.load(open('full.json')), key=lambda r: (r['priority'], r['n'])):
    if row['speaker'] != speaker or row['engine'] != 'qwen3' or (out / f"{row['id']}-23.wav").exists():
        continue
    try:
        open(claims / row['id'], 'x').close()
    except FileExistsError:
        continue
    text, t = plain(row['text']), time.time()
    torch.manual_seed(int(row['id'][:8], 16) + 1)
    wavs, sr = model.generate_voice_clone(text=[text] * 4, language=['English'] * 4, voice_clone_prompt=voice * 4 if isinstance(voice, list) else voice,
                                          max_new_tokens=int((len(text.split()) * .65 + 4) * 12))
    for i, w in enumerate(wavs):
        sf.write(out / f"{row['id']}-{20+i}.part", w, sr, format='WAV'); (out / f"{row['id']}-{20+i}.part").replace(out / f"{row['id']}-{20+i}.wav")
    print(f"CLONE {row['n']} compute={time.time()-t:.1f}", flush=True)
