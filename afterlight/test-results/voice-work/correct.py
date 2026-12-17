import json
from pathlib import Path
import time
import pilot

root = Path('pilot')
review = json.loads((root/'review.json').read_text())
engine = pilot.session()
for row in review:
    key = row['id']
    speaker = row['speaker']
    phones = pilot.pronunciation(engine.tokenizer, row['text'])
    speed = pilot.speed_for(key, speaker)
    if phones == row['phonemes'] and speed == row['speed']:
        continue
    tick = time.monotonic()
    signal, rate = engine.create(phones,voice=speaker,speed=speed,is_phonemes=True,trim=False)
    inference = time.monotonic()-tick
    seconds = pilot.encode(signal,rate,root/(key+'.m4a'))
    elapsed = time.monotonic()-tick
    print(f"{speaker:14} {key} {row['seconds']}s -> {seconds}s, {elapsed:.2f}s wall, {pilot.mem_mib():.1f} MiB. {phones}",flush=True)
    row.update(phonemes=phones,speed=speed,seconds=seconds,render=round(inference,3),
               elapsed=round(elapsed,3),rss=round(pilot.mem_mib(),1))
(root/'durations.json').write_text(json.dumps({row['id']:row['seconds'] for row in review},indent=2)+'\n')
(root/'review.json').write_text(json.dumps(review,indent=2,ensure_ascii=False)+'\n')
