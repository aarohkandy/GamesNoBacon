"""Build the side-by-side audition page. usage: compare.py <voices dir> (holds <model>/<key>.m4a and chosen-audition.json)"""
import html, json, sys
from pathlib import Path

MODELS = {'qwen3': ('Qwen3-TTS VoiceDesign', 'Apache-2.0', 'https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign'),
          'chatterbox': ('Chatterbox', 'MIT', 'https://huggingface.co/ResembleAI/chatterbox'),
          'maya1': ('Maya1', 'Apache-2.0', 'https://huggingface.co/maya-research/maya1')}
NAMES = {'mara': 'Mara', 'teo': 'Teo', 'sil': 'Sil', 'ines': 'Ines', 'oda': 'Oda', 'tape': 'Oda, last words'}
root = Path(sys.argv[1])
takes = json.loads((root / 'chosen-audition.json').read_text())
byid = {(t['model'], t['key']): t for t in takes}
models = [m for m in MODELS if any(t['model'] == m for t in takes)]
e = html.escape
rows = []
for key, name in NAMES.items():
    text = next(t['text'] for t in takes if t['key'] == key)
    cells = []
    for m in models:
        t = byid.get((m, key))
        if not t or not (root / m / f'{key}.m4a').exists():
            cells.append('<td>no take</td>')
            continue
        note = f"{t['seconds']}s, {t['passed']}/{t['of']} takes passed" + (f", naturalness {t['mos']:.2f}/5" if 'mos' in t else '')
        if t['rejected']:
            note += ', flagged: ' + ', '.join(t['rejected'])
        cells.append(f'<td><audio controls preload="none" src="{m}/{key}.m4a"></audio><small>{e(note)}</small></td>')
    rows.append(f'<tr><th>{e(name)}<p>{e(text)}</p></th>{"".join(cells)}</tr>')
head = ''.join(f'<th><a href="{MODELS[m][2]}">{MODELS[m][0]}</a><small>{MODELS[m][1]}</small></th>' for m in models)
(root / 'compare.html').write_text(f'''<!doctype html><meta charset="utf-8"><title>Afterlight voice audition</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{{font:16px/1.45 system-ui;background:#111;color:#eee;margin:24px}}table{{border-collapse:collapse;width:100%}}
td,th{{border-top:1px solid #333;padding:14px 10px;text-align:left;vertical-align:top}}tbody th{{width:28%}}th p{{font-weight:400;margin:6px 0 0;color:#bbb}}
small{{display:block;color:#888;font-weight:400;margin-top:6px}}a{{color:#e9b44c}}audio{{width:100%;min-width:220px}}</style>
<h1>Afterlight voice audition</h1>
<p>Same six lines, same invented voices, best take per model chosen by machine. Nothing has been listened to by a person yet.</p>
<table><thead><tr><th>Line</th>{head}</tr></thead><tbody>{"".join(rows)}</tbody></table>
<script>document.addEventListener('play',ev=>document.querySelectorAll('audio').forEach(a=>a!==ev.target&&a.pause()),true)</script>
''')
print('compare.html:', ', '.join(models))

# Lines as they ship (scripts/voice/samples.py writes <voices dir>/samples/samples.json), shown above the audition.
samples = root / 'samples' / 'samples.json'
if samples.exists():
    block = '<h1>Final cast, as it is in the game</h1>' + ''.join(
        f'<p><b>{e(s["who"])}</b> {e(s["text"])}<small>{e(s["note"])}</small><audio controls preload="none" src="samples/{s["file"]}"></audio></p>'
        for s in json.loads(samples.read_text()))
    page = (root / 'compare.html').read_text()
    (root / 'compare.html').write_text(page.replace('<h1>Afterlight voice audition</h1>', block + '<h1>Afterlight voice audition</h1>'))
