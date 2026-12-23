# Crosswind score (source)

Notes written in code, played by sampled real instruments. No music generator. Nobody has listened to it.
Output: `../crosswind/` (played by `../score.js`). Audition page: `demos/music.html`.

| file | what |
|---|---|
| `strike.py` | Pull the Poles (menu) and the four endings |
| `blackwater.py`, `cape.py`, `ridge.py` | the three fight pieces, each in quiet / contact / last |
| `band.py`, `engine.py` | players, phrase notation, percussion, bus; sampler (copy of `../src/engine.py`) |
| `render.py [piece ...]` | render and write the manifest |
| `check.py crosswind`, `rubs.py`, `balance.py`, `compare.py`, `sections.py`, `spec.py`, `tuning.py` | measurements |

Rebuild on a render server (RAM disk, wiped at shutdown): copy this folder to `/dev/shm/score-crosswind/src`,
then `bash fetch.sh && ../venv/bin/python render.py && ../venv/bin/python check.py crosswind && ../venv/bin/python demo.py`.

Samples: VSCO 2 CE and VCSL (CC0); accordion, bandoneon and reed organ from FluidR3 GM (MIT, Frank Wen).
Licence texts in `../licences/`.

Stems: `menu`; `quiet contact last` (Blackwater), `cape-*`, `ridge-*`; `won lost matchwon matchlost`.
