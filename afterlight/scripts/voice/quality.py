# What the machine checks say about the judged takes and the current picks.
import json, glob, collections, numpy as np
from pathlib import Path
from picker_rules import rejects
rows = {r['id']: r for r in json.load(open('full.json'))}
idx = json.load(open('out/final/index.json'))
takes = [json.loads(Path(p).read_text()) for p in glob.glob('out/full/maya1/*.q.json')]
why = collections.Counter(w for t in takes for w in rejects(t, rows[t['key']]))
print('maya takes judged', len(takes), 'clean', sum(not rejects(t, rows[t['key']]) for t in takes), dict(why))
sims = collections.defaultdict(list); hz = collections.defaultdict(list)
for k, v in idx.items():
    if not v['stand_in']:
        if v['sim'] is not None: sims[(v['speaker'], v['engine'])].append(v['sim'])
        if v['speaker'] in ('Mara', 'Teo', 'Sil', 'Ines', 'Oda'): hz[v['speaker']].append(v['pitch_hz'])
for k, v in sorted(sims.items()):
    print(k, 'n', len(v), 'similarity median %.3f low10 %.3f' % (np.median(v), np.percentile(v, 10)))
print('pitch', {k: (round(float(np.median(v))), round(float(np.percentile(v, 10))), round(float(np.percentile(v, 90)))) for k, v in hz.items()})
print('delivered with a rejection', sum(bool(v['rejected']) for v in idx.values()), collections.Counter(w for v in idx.values() for w in v['rejected']))
for k, v in idx.items():
    if v['n'] in (10, 12): print('TAPE', v['n'], v['engine'], v['sim'], v['pitch_hz'], v['seconds'], v['rejected'], v['passed'], '/', v['of'], v['wav'], v['words'])
