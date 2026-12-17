"""Replace only flagged takes when a fresh, slower delivery improves the timing."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import time

start = time.monotonic()
spec = importlib.util.spec_from_file_location("voice", "../../scripts/render-voices.py")
voice = importlib.util.module_from_spec(spec)
spec.loader.exec_module(voice)
origin = Path("full")
revisions = Path("retakes")
(revisions/"reports").mkdir(parents=True, exist_ok=True)
saved = json.loads((origin/"durations.json").read_text())
adjustments = {}
candidates = []
for key in saved:
    record = json.loads((origin/"reports"/(key+".json")).read_text())
    if "pace" in record["flags"]:
        candidates.append(record)
if not candidates:
    print('No pace flags.')
    raise SystemExit
voice.verify_assets()
voice.speaker_styles()
engine = voice.session()
for old in sorted(candidates, key=lambda r: -abs(r["wpm"] - 216)):
    if time.monotonic() - start > int(os.environ['AUDIO_MAX_SECONDS'])-18: break
    key = old["id"]
    ratio = max(.8, min(1.14, 218/old['wpm']))
    target = round(old["speed"]*ratio,4)
    voice.speed_for = lambda key, speaker: target
    candidate = voice.render(engine,key,old,revisions)
    print(f"{key} {old['speaker']:14} {old['wpm']} -> {candidate['wpm']} WPM. {candidate['flags']}",flush=True)
    if not candidate['flags'] and abs(candidate["wpm"]-218) < abs(old["wpm"]-218):
        for suffix in (key+'.m4a', 'reports/'+key+'.json'):
            destination = origin/suffix
            temporary = destination.with_suffix('.replacing')
            shutil.copyfile(revisions/suffix, temporary)
            temporary.replace(destination)
        saved[key] = candidate['seconds']
        voice.atomic(origin/'durations.json',saved)
        adjustments[key] = target
        voice.atomic(revisions/'accepted.json',adjustments)
