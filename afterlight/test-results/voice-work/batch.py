"""Resumable production run. The manifest is immutable for the duration of the run."""
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

import pilot
from pilot import np

pilot.CAST.update({
    'Watchman': ('am_granite', 'am_slate', .45, .983),
    'Mrs Pike': ('af_quartz', 'af_amber', .48, .917),
    'Porter': ('am_ash', 'am_slate', .21, .973),
    'Girl': ('af_quartz', 'af_mica', .28, 1.031),
    'Bride': ('af_mica', 'af_quartz', .45, .91),
    'Clerk': ('af_amber', 'af_quartz', .27, 1.026),
    'Nurse': ('af_amber', 'af_mica', .37, .971),
    'Pilot station': ('am_slate', 'am_granite', .18, 1.057),
    'Market porter': ('am_ash', 'am_granite', .36, .978),
    'Gatekeeper': ('am_granite', 'am_slate', .27, 1.024),
    'Magistrate': ('am_granite', 'am_ash', .44, .941),
    'Hill keeper': ('af_mica', 'am_slate', .18, .949),
    'Attendant': ('am_slate', 'am_ash', .14, .931),
    'Old man': ('am_ash', 'am_granite', .23, .9),
    'Trader': ('af_mica', 'af_amber', .34, 1.058),
    'Courier': ('af_amber', 'af_quartz', .48, .904),
    'Keeper': ('am_granite', 'am_ash', .56, 1.013),
})
main_cast = {'Sil','Teo','Mara','Ines','Oda'}
root = Path('full')
root.mkdir(exist_ok=True)
records = root/'reports'
records.mkdir(exist_ok=True)


def atomic(path, value):
    tmp = path.with_suffix('.part')
    tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    tmp.replace(path)


def decode(path, duration, text):
    # Inspect the compressed result, including the codec's reconstruction peaks.
    args = ['ffmpeg','-hide_banner','-nostats','-threads','1','-filter_threads','1','-i',str(path),'-af',
            'ebur128=peak=true','-ac','1','-ar','24000','-f','f32le','-']
    result = subprocess.run(args, check=True, capture_output=True)
    raw = np.frombuffer(result.stdout, dtype='<f4')
    summary = result.stderr.decode().split('Summary:')[-1]
    lufs = float(re.search(r'I:\s+([-\d.]+) LUFS',summary)[1])
    peak = float(re.search(r'Peak:\s+([-\d.]+) dBFS',summary)[1])
    clipped = int(np.count_nonzero(np.abs(raw) >= 1.0))
    if abs(len(raw)/24000-duration)>.075 or not np.isfinite(raw).all() or raw.std()<.001 or clipped:
        raise ValueError(f'Unusable audio {path} RMS {raw.std()} clipped samples {clipped}')
    words = len(re.findall(r"[\w]+(?:[’'][\w]+)*",text))
    wpm = round(60*words/duration,1)
    flags = []
    if wpm>256 or (wpm<85 and words>=5): flags.append('pace')
    if duration>max(5,.87*words) or duration<.48: flags.append('duration')
    if peak>-.6: flags.append('peak')
    if lufs < -27 or lufs > -17: flags.append('level')
    activity = np.abs(raw)>.009
    first = int(np.argmax(activity))/24000
    tail = int(np.argmax(activity[::-1]))/24000
    if max(first,tail)>.39: flags.append('padding')
    return dict(peak=peak,lufs=lufs,wpm=wpm,clipped=clipped,flags=flags)


def order(item):
    key, data = item
    opening = any(not ref['scene'].startswith(('pump-','spire-','ferry-')) for ref in data['uses'])
    return (not opening, data['speaker'] not in main_cast)


def main():
    start = time.monotonic()
    manifest = json.loads(Path('manifest.json').read_text())
    unknown = set(row['speaker'] for row in manifest.values())-set(pilot.CAST)
    if unknown:
        raise ValueError('Uncast roles: '+str(unknown))
    approved = {row['id']:row for row in json.loads(Path('pilot/review.json').read_text())}
    pilot.speaker_styles()
    engine = pilot.session()
    catalog = {}
    recent = []
    tracks = sorted(manifest.items(), key=order)
    print(f'Working through {len(tracks)} lines in one sequential CPU session',flush=True)
    for key, row in tracks:
        if time.monotonic()-start > 2690 or Path('STOP').exists():
            print('Reached requested stopping point',flush=True)
            break
        if not re.fullmatch('[0-9a-f]{16}',key):
            raise ValueError(key)
        report = records/(key+'.json')
        path = root/(key+'.m4a')
        text, speaker = row['text'],row['speaker']
        if path.exists() and report.exists():
            record = json.loads(report.read_text())
            if record['text']==text and record['speaker']==speaker and record['bytes']==path.stat().st_size:
                catalog[key]=record['seconds']
                continue
        tick = time.monotonic()
        phones = pilot.pronunciation(engine.tokenizer,text)
        speed = pilot.speed_for(key,speaker)
        temp = root/(key+'.working.m4a')
        reused = key in approved and approved[key]['phonemes']==phones and approved[key]['speed']==speed
        if reused:
            shutil.copyfile(Path('pilot')/(key+'.m4a'),temp)
            seconds = approved[key]['seconds']
        else:
            signal, rate = engine.create(phones,voice=speaker,speed=speed,is_phonemes=True,trim=False)
            seconds=pilot.encode(signal,rate,temp)
        metrics = decode(temp,seconds,text)
        temp.replace(path)
        elapsed = time.monotonic()-tick
        record = dict(id=key,speaker=speaker,text=text,phonemes=phones,speed=speed,seconds=seconds,
                      elapsed=round(elapsed,3),rss=round(pilot.mem_mib(),1),reused=reused,
                      bytes=path.stat().st_size,**metrics)
        atomic(report,record)
        catalog[key]=seconds
        atomic(root/'durations.json',catalog)
        if not reused: recent.append((elapsed,seconds))
        rtf=sum(t for t,d in recent[-20:])/max(.001,sum(d for t,d in recent[-20:]))
        print(f'{len(catalog):3}/{len(tracks)} {speaker:14} {key} {seconds:5.2f}s in {elapsed:5.2f}s  '
              f'rtf20={rtf:.2f} peak={pilot.mem_mib():.0f} MiB clock={time.monotonic()-start:.1f}s '
              f'flags={metrics["flags"]}',flush=True)
        if pilot.mem_mib()>1800:
            raise MemoryError('Approaching speech budget')
    atomic(root/'durations.json',catalog)
    print(f'Finished {len(catalog)} clips, {sum(catalog.values()):.2f}s audio in {time.monotonic()-start:.2f}s',flush=True)


if __name__ == '__main__':
    main()
