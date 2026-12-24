# The roles whose designed takes drifted: every line spoken in the voice of one synthetic reference.
# refs.json: {speaker: [reference wav, the words in it]}. Rows are those of full.json with engine "clone".
# usage: recast.py TAKES SHARD NSHARDS
import json, os, sys, time, torch, soundfile as sf
from pathlib import Path
from qwen_tts import Qwen3TTSModel
from audition import plain
torch.set_num_threads(int(os.environ['OMP_NUM_THREADS']))
takes, shard, n = (int(x) for x in sys.argv[1:4])
refs = json.load(open('refs.json'))
model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.bfloat16)
voices = {k: model.create_voice_clone_prompt(ref_audio=v[0], ref_text=v[1]) for k, v in refs.items()}
out = Path('out/full/clone'); out.mkdir(parents=True, exist_ok=True)
rows = sorted((r for r in json.load(open('full.json')) if r['engine'] == 'clone'), key=lambda r: (r['speaker'], r['n']))
for row in rows[shard::n]:
    if (out / f"{row['id']}-{takes-1}.wav").exists():
        continue
    text, t, v = plain(row['text']), time.time(), voices[row['speaker']]
    torch.manual_seed(int(row['id'][:8], 16))
    wavs, sr = model.generate_voice_clone(text=[text] * takes, language=['English'] * takes,
                                          voice_clone_prompt=v * takes if isinstance(v, list) else v, max_new_tokens=int((len(text.split()) * .65 + 4) * 12))
    for i, w in enumerate(wavs):
        part = out / f"{row['id']}-{i}.part"
        sf.write(part, w, sr, format='WAV'); part.replace(out / f"{row['id']}-{i}.wav")
    print(f"CLONE {row['n']} compute={time.time()-t:.1f}", flush=True)
