# Maya1 takes through llama-server (same prompts, sampling and casting as maya_full.py).
# usage: maya_llama.py PORT SLOTS TAKES SHARD NSHARDS [ids-file]   (START env numbers extra takes)
import json, os, sys, threading, time, urllib.request, torch, soundfile as sf
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from transformers import AutoTokenizer
from snac import SNAC
from maya_common import prompt_text, cap

port, slots, takes, shard, nshards = (int(x) for x in sys.argv[1:6])
first = int(os.environ.get('START', 0))
torch.set_num_threads(2)
tok = AutoTokenizer.from_pretrained('maya-research/maya1')
snac = SNAC.from_pretrained('hubertsiuzdak/snac_24khz').eval()
out = Path('out/full/maya1'); out.mkdir(parents=True, exist_ok=True)
lock = threading.Lock()
BASE, EOS = 128266, 128258
rows = [r for r in json.load(open('full.json')) if r['engine'] == 'maya1']
if len(sys.argv) > 6:
    want = set(open(sys.argv[6]).read().split()); rows = [r for r in rows if r['id'] in want]
rows.sort(key=lambda r: (r['priority'], r['n']))
# every take of a line before the next line, so lines finish (and get delivered) in priority order
jobs = [(r, i) for k, r in enumerate(rows) if k % nshards == shard for i in range(first, first + takes - (r['priority'] > 2))]  # one take fewer for the lines that matter least
if os.environ.get('REVERSE'):  # helper servers start at the far end of the queue and meet the others
    jobs.reverse()

def render(job):
    r, i = job
    dest = out / f"{r['id']}-{i}.wav"
    if dest.exists():
        return
    ids = tok(prompt_text(tok, r), add_special_tokens=False).input_ids
    body = dict(prompt=ids, n_predict=cap(r), temperature=.4, top_p=.9, top_k=0, min_p=0, repeat_penalty=1.1, repeat_last_n=2048,
                seed=(int(r['id'][:7], 16) + i * 7919) % 2**31, cache_prompt=False, return_tokens=True)
    req = urllib.request.Request(f'http://127.0.0.1:{port}/completion', json.dumps(body).encode(), {'Content-Type': 'application/json'})
    t = time.time()
    row = json.load(urllib.request.urlopen(req, timeout=1800))['tokens']
    if EOS in row:
        row = row[:row.index(EOS)]
    c = [(x - BASE) % 4096 for x in row if BASE <= x < BASE + 7 * 4096]
    if len(c) < 70:
        c = [0] * 7  # keep the take numbering; the judge rejects it
    f = [c[k:k + 7] for k in range(0, len(c) // 7 * 7, 7)]
    codes = [torch.tensor([[x[0] for x in f]]), torch.tensor([[x[k] for x in f for k in (1, 4)]]),
             torch.tensor([[x[k] for x in f for k in (2, 3, 5, 6)]])]
    with lock, torch.inference_mode():
        wav = snac.decoder(snac.quantizer.from_codes(codes))[0, 0].numpy()
    wav = wav[2048:] if len(wav) > 4096 else wav
    sf.write(part := dest.with_suffix(f'.{port}.part'), wav, 24000, format='WAV'); part.replace(dest)
    print(f"TAKE {r['n']} {i} compute={time.time()-t:.1f} audio={len(wav)/24000:.1f} tokens={len(row)}", flush=True)

with ThreadPoolExecutor(slots) as pool:
    for x in pool.map(render, jobs):
        pass
print('SHARD_DONE', flush=True)
