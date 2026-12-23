# One-screen progress: takes on disk, what is judged, what is delivered and still missing.
import json, glob, os
rows = json.load(open('full.json'))
idx = json.load(open('out/final/index.json')) if os.path.exists('out/final/index.json') else {}
for engine in ('maya1', 'qwen3'):
    mine = [r for r in rows if r['engine'] == engine]
    need = [(4 if r['priority'] <= 2 else 3) if engine == 'maya1' else 5 for r in mine]
    have = [sum(os.path.exists(f"out/full/{engine}/{r['id']}-{i}.wav") for i in range(n)) for r, n in zip(mine, need)]
    cast = [r for r in mine if r['id'] in idx and not idx[r['id']]['stand_in']]
    print(f"{engine}: lines {len(mine)} rendered {sum(h == n for h, n in zip(have, need))} takes {sum(have)}/{sum(need)} delivered-cast {len(cast)}", end=' ')
    print('by priority left', {p: sum(1 for r in mine if r['priority'] == p and r not in cast) for p in range(5)})
print('no file at all', sum(r['id'] not in idx for r in rows))
engines = {r['id']: r['engine'] for r in rows}
print('cast takes waiting for a check', sum(not os.path.exists(w[:-4] + '.q.json') and engines[w.split('/')[-1].rsplit('-', 1)[0]] == w.split('/')[-2] for w in glob.glob('out/full/*/*.wav')))
