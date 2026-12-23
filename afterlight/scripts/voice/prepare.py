# The voices the owner chose become the reference every other line is measured against; their exact takes are pinned.
import json, shutil
from pathlib import Path
import numpy as np, librosa, sys
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file
sys.path.append('venv-cb/lib/python3.12/site-packages/chatterbox/models')
from voice_encoder import VoiceEncoder
from audition import LINES
ve = VoiceEncoder(); ve.load_state_dict(load_file(hf_hub_download('ResembleAI/chatterbox', 've.safetensors'))); ve.eval()
def emb(p):
    y, _ = librosa.load(p, sr=16000)
    e = ve.embeds_from_wavs([y], sample_rate=16000).mean(0)
    return e / np.linalg.norm(e)
chosen = {(t['model'], t['key']): t['wav'] for t in json.load(open('out/chosen-audition.json'))}
rows = json.load(open('full.json'))
byline = {(r['speaker'], r['text']): r for r in rows}
Path('out/voice').mkdir(exist_ok=True); Path('out/maya-vs').mkdir(exist_ok=True)
pins = {}
for key, model in [('mara', 'maya1'), ('teo', 'maya1'), ('sil', 'maya1'), ('ines', 'qwen3'), ('oda', 'qwen3')]:
    speaker, text = LINES[key][0], LINES[key][1]
    wav = chosen[(model, key)]
    np.save(f'out/voice/{speaker}.npy', emb(wav))
    # the take joins that line's pool under a take number the renderers never use
    row = byline[(speaker, text)]
    dest = f"out/full/{model}/{row['id']}-90.wav"
    Path(dest).parent.mkdir(parents=True, exist_ok=True); shutil.copy(wav, dest)
    pins[row['id']] = dest
qwen_oda = emb(chosen[('qwen3', 'oda')]); long_oda = emb('out/refs/Oda.wav')
v = qwen_oda + long_oda
np.save('out/maya-vs/oda-qwen.npy', v / np.linalg.norm(v))
np.save('out/voice/Oda.npy', v / np.linalg.norm(v))
for p in Path('out/refs').glob('*.wav'):  # minor roles cast to Qwen3 keep their designed reference
    name = p.stem
    if '-' not in name and not Path(f'out/voice/{name}.npy').exists() and any(r['speaker'] == name and r['engine'] == 'qwen3' for r in rows):
        np.save(f'out/voice/{name}.npy', emb(p))
json.dump(pins, open('pins.json', 'w'))
print('PREPARED', len(pins), 'pins')
