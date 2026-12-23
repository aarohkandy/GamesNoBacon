"""python render.py piece [piece ...]  (all if none given). One process per piece, then the manifest is written."""
import json
import sys
from multiprocessing import Pool

import engine as e
import strike

ALL = dict(strike.PIECES)
for name in ('blackwater', 'cape', 'ridge'):
    try:
        ALL.update(__import__(name).PIECES)
    except ModuleNotFoundError as err:
        if err.name != name:
            raise


def one(name):
    out = e.OUT / 'crosswind'
    real = e.export

    def export(game, stem, x, lufs, *, pad, bitrate, loop):
        # one manifest a process would race: write each piece's entry to its own file
        e.OUT = out / '_parts' / stem
        real(game, stem, x, lufs, pad=pad, bitrate=bitrate, loop=loop)
        e.OUT = out.parent
        d = out / '_parts' / stem / game
        (d / (stem + '.m4a')).replace(out / (stem + '.m4a'))

    e.export = export
    out.mkdir(parents=True, exist_ok=True)
    ALL[name]()
    e.export = real


if __name__ == '__main__':
    names = sys.argv[1:] or list(ALL)
    with Pool(min(8, len(names))) as pool:
        pool.map(one, names, chunksize=1)
    out = e.OUT / 'crosswind'
    stems = {}
    for part in sorted((out / '_parts').glob('*/crosswind/manifest.json')):
        stems.update(json.loads(part.read_text())['stems'])
    # bpm 240 = changes land on a quarter-second grid; sync keeps a map's three layers in step
    (out / 'manifest.json').write_text(json.dumps({'stems': stems, 'bpm': 240, 'sync': True, 'fade': 1.6}, indent=1))
    print('done', len(stems), 'stems, %.2f MB' % (sum(f.stat().st_size for f in out.glob('*.m4a')) / 1e6))
