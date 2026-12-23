"""Render single accordion / reed organ notes out of FluidR3 GM (MIT) so the sampler can treat them like any
other instrument. Run once on the server: python sf2notes.py <outdir>."""
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
PROGRAMS = {'reed': 20, 'accordion': 21, 'tango': 23, 'harmonica': 22}
NOTES, VELS, HOLD, GAP = list(range(36, 91, 3)), [62, 112], 4.0, 1.0


def varlen(n):
    out = [n & 127]
    while n > 127:
        n >>= 7
        out.insert(0, (n & 127) | 128)
    return bytes(out)


def midi(path, program):
    tpb = 500  # ticks per beat; at 120 bpm one tick is 1 ms
    ev = varlen(0) + bytes([0xC0, program])
    wait = 0
    for vel in VELS:
        for n in NOTES:
            ev += varlen(wait) + bytes([0x90, n, vel]) + varlen(int(HOLD * 1000)) + bytes([0x80, n, 0])
            wait = int(GAP * 1000)
    ev += varlen(1000) + b'\xff\x2f\x00'
    path.write_bytes(b'MThd' + struct.pack('>IHHH', 6, 0, 1, tpb) + b'MTrk' + struct.pack('>I', len(ev)) + ev)


out = Path(sys.argv[1])
for name, program in PROGRAMS.items():
    d = out / name
    d.mkdir(parents=True, exist_ok=True)
    mid, wav = d / '_all.mid', d / '_all.wav'
    midi(mid, program)
    subprocess.run(['fluidsynth', '-ni', '-g', '0.7', '-R', '0', '-C', '0', '-r', '44100', '-F', str(wav), SF2, str(mid)],
                   check=True, capture_output=True)
    x, sr = sf.read(wav, dtype='float32', always_2d=True)
    step = int((HOLD + GAP) * sr)
    i = 0
    for vi, vel in enumerate(VELS):
        for n in NOTES:
            seg = x[i * step:i * step + int((HOLD + .25) * sr)]
            i += 1
            if np.abs(seg).max() > 1e-3:
                sf.write(d / f'{name}_{NAMES[n % 12]}{n // 12 - 1}_v{vi + 1}.wav', seg, sr, subtype='FLOAT')
    wav.unlink()
    mid.unlink()
    print(name, len(list(d.glob('*.wav'))), 'notes')
