"""Gather the rendered pieces and hand sounds into one game folder with one manifest (out/parallax)."""
import json
import shutil

import engine as e

PIECES = {
    # step: the "next small beat" a burst lands on. change: the boundary layers come and go on. seconds.
    'title': dict(stems=['main'], step=60 / 84 / 4, change=60 / 84, hands='main'),
    'main': dict(stems=['main-' + x for x in ('heart', 'piano', 'hands', 'bass', 'mbira', 'strings', 'voices', 'tune')],
                 step=60 / 84 / 4, change=60 / 84, hands='main', players=True),
    'rain': dict(stems=['rain-walk', 'rain-danger', 'rain-fight'], step=1 / 6, change=1.0, hands='rain'),
    'aphelion': dict(stems=['aphelion-walk', 'aphelion-danger', 'aphelion-fight'], step=1 / 7, change=2.0,
                     hands='aphelion'),
    'port': dict(stems=['port-walk', 'port-danger', 'port-fight'], step=60 / 132 / 4, change=60 / 132, hands='port'),
    'ending': dict(stems=['ending'], step=60 / 84 / 4, change=60 / 84, hands='main'),
}

out = e.OUT / 'parallax'
shutil.rmtree(out, ignore_errors=True)
out.mkdir(parents=True)
stems = {}
for d in ('px-main', 'px-players', 'px-rain', 'px-aphelion', 'px-port', 'px-ending', 'px-hands'):
    for name, meta in json.loads((e.OUT / d / 'manifest.json').read_text())['stems'].items():
        stems[name] = meta
        shutil.copy(e.OUT / d / meta['file'], out / meta['file'])
hands = json.loads((e.OUT / 'px-hands' / 'ladders.json').read_text())
(out / 'manifest.json').write_text(json.dumps(dict(stems=stems, pieces=PIECES, hands=hands, fade=1.5),
                                              separators=(',', ':')))
(out / 'licences').mkdir()
for p in (e.ROOT / 'licences').glob('*'):
    shutil.copy(p, out / 'licences' / p.name)
missing = [s for p in PIECES.values() for s in p['stems'] if s not in stems]
total = sum(f.stat().st_size for f in out.rglob('*') if f.is_file())
print(len(stems), 'files, %.2f MB, missing: %s' % (total / 1e6, missing))
