"""Which instruments loaded: notes per bank, range, and how many recordings the pitch check threw out."""
import band
import engine as e

for name, (folder, pattern) in band.B.items():
    files = len(list((e.SAMPLES / folder).glob(pattern)))
    bank = band.bank(folder, pattern)
    mids = [s.midi for s in bank]
    print('%-10s files %3d used %3d  midi %.1f-%.1f  layers %s' % (name, files, len(bank), min(mids), max(mids),
                                                                  sorted({round(s.vel, 2) for s in bank})))
