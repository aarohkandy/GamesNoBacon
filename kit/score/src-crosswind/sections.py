"""Level and brightness of the strike song section by section (does the last chorus really lift?)."""
import json
import subprocess

import numpy as np

import band
import engine as e

got = []
band.Piece.done = lambda self, *a, **k: got.append(self)
import strike  # noqa: E402

strike.menu()
p = got[0]
d = e.OUT / 'crosswind'
meta = json.loads((d / 'manifest.json').read_text())['stems']['menu']
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(d / 'menu.m4a'), '-f', 'f32le', '-ac', '1', '-ar', str(e.SR), '-'],
                     capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32)[int(meta['start'] * e.SR):]
for name, a, b in (('boots', 0, 4), ('verse 1', 4, 20), ('chorus 1', 20, 36), ('verse 2', 36, 52), ('chorus 2', 52, 68),
                   ('funeral', 68, 76), ('drunk dance', 76, 84), ('climb', 84, 88), ('last chorus', 88, 104), ('tag', 104, 108)):
    y = x[int(p.sec(a * 4) * e.SR):int(p.sec(b * 4) * e.SR)]
    s = np.abs(np.fft.rfft(y)) ** 2
    f = np.fft.rfftfreq(len(y), 1 / e.SR)
    print('%-12s %5.1f-%5.1f s  rms %5.1f dB  centroid %4.0f Hz  peak %5.1f' % (
        name, p.sec(a * 4), p.sec(b * 4), 20 * np.log10(np.sqrt(np.mean(y ** 2))), (s * f).sum() / s.sum(),
        20 * np.log10(np.abs(y).max())))
