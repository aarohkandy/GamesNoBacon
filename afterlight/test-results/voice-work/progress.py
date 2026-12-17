from pathlib import Path
import json, datetime as dt, statistics as st, re
full=Path('full')
manifest=json.loads(Path('manifest.json').read_text())
durations=json.loads((full/'durations.json').read_text())
reports=[json.loads((full/'reports'/(k+'.json')).read_text()) for k in durations]
processed=[r for r in reports if not r['reused']]
print(dt.datetime.now(),len(reports),'clips,',round(sum(durations.values()),2),'s,',sum(r['bytes'] for r in reports),'bytes')
print('peak RSS',max(r['rss'] for r in reports),'highest dBTP',max(r['peak'] for r in reports),'LUFS range',min(r['lufs'] for r in reports),max(r['lufs'] for r in reports))
print('flags',[(r['id'],r['flags'],r['wpm']) for r in reports if r['flags']][:30])
def words(text):return len(re.findall("[\\w]+(?:[’'][\\w]+)*",text))
sample=reports[-80:]
mult=(sum(r['seconds']-.37 for r in sample)/sum(words(r['text']) for r in sample))
remaining=sum(.37+mult*words(r['text']) for k,r in manifest.items() if k not in durations)
for count in sorted(set(min(len(processed),n) for n in (8,24,64,len(processed)))):
 tail=processed[-count:]
 if not tail: continue
 factor=sum(r['elapsed'] for r in tail)/sum(r['seconds'] for r in tail)
 print(count,'fresh clips RTF',round(factor,3),'ETA', (dt.datetime.now()+dt.timedelta(seconds=factor*remaining)).strftime('%H:%M:%S'))
