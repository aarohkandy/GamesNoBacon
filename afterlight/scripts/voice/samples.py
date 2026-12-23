# Listening samples: three final-cast lines each for Mara and Teo from the opening, and the three best takes of Oda's last words.
import json, glob, shutil
from pathlib import Path
src = open('picker.py').read()
exec(src.split("quiet = 0\noda")[0])  # the picker's ranking and finishing, without its loop
out = Path('out/samples'); shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
index = json.loads(index_path.read_text())
byid = {r['id']: r for r in rows}
oda = dict(hz=190, wps=2.8)
listing = []
for who in ('Mara', 'Teo'):
    mine = [k for k, v in index.items() if v['speaker'] == who and not v['stand_in'] and not v['rejected'] and len(byid[k]['text'].split()) >= 6]
    for k in sorted(mine, key=lambda k: (byid[k]['priority'], byid[k]['n']))[:3]:
        shutil.copy(f'out/final/{k}.m4a', out / f'{who.lower()}-{len(listing)}.m4a')
        listing.append(dict(file=f'{who.lower()}-{len(listing)}.m4a', who=who, text=byid[k]['text'], note=f"similarity to the voice you chose {index[k]['sim']}"))
row = next(r for r in rows if r['n'] == 12)
takes = [json.loads(Path(p).read_text()) for p in glob.glob(f"out/full/maya1/{row['id']}-*.q.json")]
ref = emb('out/maya-vs/oda-qwen.npy')
good = sorted((t for t in takes if not rejects(t, row)), key=lambda t: rank(t, row, ref, oda), reverse=True)[:3]
for i, t in enumerate(good):
    encode(t, row, out / f'tape-{i}.m4a')
    listing.append(dict(file=f'tape-{i}.m4a', who="Oda's tape", text=row['text'],
                        note=f"{'in the game' if i == 0 else 'alternative'}: similarity to her other voice {float(emb(t['wav'][:-4] + '.npy') @ ref):.2f}, pitch {t['pitch_hz']} Hz"))
if good:  # what the samples page calls "in the game" is what the game gets
    pins[row['id']] = good[0]['wav']; json.dump(pins, open('pins.json', 'w'))
(out / 'samples.json').write_text(json.dumps(listing))
print(len(takes), 'tape takes;', [(t['pitch_hz'], round(float(emb(t['wav'][:-4] + '.npy') @ ref), 3)) for t in good])
