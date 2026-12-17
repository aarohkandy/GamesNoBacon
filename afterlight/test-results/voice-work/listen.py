from pathlib import Path
import json
import subprocess
import sys
import re

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'pilot')
review = json.loads((root/'review.json').read_text())
mix = bytearray()
for row in review:
    key = row['id']
    path = root/(key+'.m4a')
    args = ['ffmpeg','-hide_banner','-nostats','-threads','1','-filter_threads','1',
            '-i',str(path),'-af','ebur128=peak=true','-ac','1','-ar','24000','-f','s16le','-']
    data = subprocess.run(args, check=True, capture_output=True)
    summary = data.stderr.decode().split('Summary:')[-1]
    row.update(start=round(len(mix)/48000,3),lufs=float(re.search(r'I:\s+([-\d.]+) LUFS',summary)[1]),
               peak=float(re.search(r'Peak:\s+([-\d.]+) dBFS',summary)[1]))
    assert abs(len(data.stdout)/48000-row['seconds']) < .08
    print(f"{row['start']:6.2f} {row['speaker']:14} {row['id']} {row['lufs']:5.1f} LUFS  {row['peak']:5.1f} dBTP  {row['text']}")
    mix.extend(data.stdout)
    mix.extend(bytes(2*int(.35*24000)))
(root/'review.json').write_text(json.dumps(review,indent=2,ensure_ascii=False)+'\n')
args = ['ffmpeg','-y','-loglevel','error','-threads','1','-filter_threads','1','-f','s16le','-ar','24000',
        '-ac','1','-i','-','-c:a','aac','-b:a','96k','-threads','1','-movflags','+faststart',str(root/'listen.m4a')]
subprocess.run(args, input=mix,check=True)
for sample in [review,review[3:]]:
    if sample:
        elapsed=sum(row['elapsed'] for row in sample)
        seconds=sum(row['seconds'] for row in sample)
        print(len(sample), 'clips', round(seconds,3),'seconds',round(elapsed,3),'wall seconds',round(elapsed/seconds,3),'RTF',round(sum(row['render'] for row in sample)/seconds,3),'inference RTF')
