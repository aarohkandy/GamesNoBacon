# Lines where no judged take is acceptable. Writes their ids, one file per engine.
import json, glob, collections
from pathlib import Path
from picker_rules import rejects
rows = {r['id']: r for r in json.load(open('full.json'))}
BAD = {'error', 'words', 'clipped', 'cut ending', 'noise', 'rambles'}
takes = collections.defaultdict(list)
for p in glob.glob('out/full/*/*.q.json'):
    t = json.loads(Path(p).read_text()); takes[t['key']].append(t)
for engine in ('maya1', 'qwen3'):
    bad = [r for r in rows.values() if r['engine'] == engine and not any(not BAD & set(rejects(t, r)) for t in takes[r['id']] if t['engine'] == engine)]
    Path(f'retry-{engine}.ids').write_text(' '.join(r['id'] for r in bad))
    print(engine, len(bad), [(r['n'], r['speaker'], r['text']) for r in bad][:60])
