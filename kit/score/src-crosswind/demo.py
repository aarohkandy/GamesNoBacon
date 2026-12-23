"""One Blackwater round as the game would play it, for the audition page: quiet, contact, last one standing, won."""
import subprocess

import engine as e

d = e.OUT / 'crosswind'
# same bars in all three layers, so each excerpt picks up where the last one is
cuts = [('quiet', 0, 22), ('contact', 20, 52), ('last', 50, 70)]
args, chain = [], []
for i, (name, a, b) in enumerate(cuts):
    args += ['-ss', str(a + .5), '-t', str(b - a), '-i', str(d / (name + '.m4a'))]
args += ['-i', str(d / 'won.m4a')]
flt = ('[0][1]acrossfade=d=1.6:c1=tri:c2=tri[a];[a][2]acrossfade=d=1.6:c1=tri:c2=tri[b];'
       '[b][3]concat=n=2:v=0:a=1[out]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', flt, '-map', '[out]', '-c:a', 'aac', '-b:a',
                '96k', '-movie_timescale', '44100', str(e.OUT / 'music-crosswind-round.m4a')], check=True)
