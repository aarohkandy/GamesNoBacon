from pathlib import Path
from collections import Counter
import json
import re
import statistics

root = Path('full')
expected = json.loads(Path('manifest.json').read_text())
extras = json.loads(Path('extra.json').read_text())
manifest = {**expected, **extras}
done = json.loads((root/'durations.json').read_text())
reports = []
pronunciation = {}
names = {'Sil':'sˈɪl','Venn':'vˈɛn','Oda':'ˈoʊdə','Ines':'ˈiːnɛs','Teo':'tˈeɪoʊ','Mara':'mˈɑːɹə','Voss':'vˈɑːs','Quince':'kwˈɪns'}


def identity(speaker,text):
    encoded=json.dumps([speaker,text],ensure_ascii=False,separators=(',',':')).encode()
    value=0xcbf29ce484222325
    for byte in encoded:
        value=((value^byte)*0x100000001b3)&0xffffffffffffffff
    return f'{value:016x}'


for key, seconds in done.items():
    report = json.loads((root/'reports'/(key+'.json')).read_text())
    assert key == report['id'] == identity(report['speaker'],report['text'])
    assert seconds == report['seconds']
    assert manifest[key]['text']==report['text'] and manifest[key]['speaker']==report['speaker']
    assert (root/(key+'.m4a')).stat().st_size == report['bytes']
    assert report['clipped']==0
    for name, pattern in names.items():
        if re.search(r'\b'+name+r'\b',report['text']) and pattern not in report['phonemes']:
            pronunciation.setdefault(key,[]).append(name)
    reports.append(report)
audit = dict(total=len(done),story=len(expected.keys() & done.keys()),supplemental=len(extras.keys() & done.keys()),
             missing=sorted(manifest.keys()-done.keys()),seconds=round(sum(done.values()),2),bytes=sum(r['bytes'] for r in reports),
             cast=dict(Counter(r['speaker'] for r in reports)),peak=max(r['peak'] for r in reports),
             loudest=max(r['lufs'] for r in reports),quietest=min(r['lufs'] for r in reports),
             median=statistics.median(r['lufs'] for r in reports),clipped=sum(r['clipped'] for r in reports),
             peakRSS=max(r['rss'] for r in reports),pronunciation=pronunciation,
             flagged=[{k:r[k] for k in ('id','speaker','text','flags','wpm','seconds')} for r in reports if r['flags']])
(root/'qa.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
print({k:v for k,v in audit.items() if k not in ('missing','cast','flagged')})
for alert in audit['flagged']: print(alert['id'],alert['flags'],alert['wpm'],alert['text'])
