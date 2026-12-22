#!/usr/bin/env python3
"""sheet.py out.jpg cols cellwidth img... : contact sheet that keeps the 4:5 portrait aspect (ffmpeg)."""
import subprocess, sys
out, cols, w, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
h = w * 5 // 4
cmd = ['ffmpeg', '-v', 'error', '-y']
for f in files: cmd += ['-i', f]
fc = ''.join(f'[{i}:v]scale={w}:{h}[v{i}];' for i in range(len(files)))
if len(files) > 1:
    lay = '|'.join(f'{i % cols * w}_{i // cols * h}' for i in range(len(files)))
    fc += ''.join(f'[v{i}]' for i in range(len(files))) + f'xstack=inputs={len(files)}:fill=black:layout={lay}'
else:
    fc = f'[0:v]scale={w}:{h}'
subprocess.check_call(cmd + ['-filter_complex', fc, '-frames:v', '1', '-update', '1', '-q:v', '3', out])
