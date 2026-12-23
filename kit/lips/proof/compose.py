# compose.py frames_dir out.jpg   |   compose.py --plot manifest.json voices_dir data_dir id out.jpg
import base64, json, sys
from PIL import Image, ImageDraw, ImageFont

def font(n):
    return ImageFont.load_default(size=n)

def sheet(folder, out):
    rows = json.load(open(f'{folder}/index.json'))
    w, h, top = 300, 334, 26
    img = Image.new('RGB', (w * len(rows[0]['frames']), (h + top) * len(rows)))
    g = ImageDraw.Draw(img)
    for r, row in enumerate(rows):
        y = r * (h + top)
        for i, f in enumerate(row['frames']):
            img.paste(Image.open(f"{folder}/{f['file']}"), (i * w, y + top))
            g.text((i * w + 6, y + 4), f['label'], font=font(16), fill='white')
            g.text((i * w + 6, y + top + h - 18), f['num'], font=font(13), fill='white')
        g.text((6, y + top + 6), row['title'], font=font(16), fill=(255, 216, 144))
    img.save(out, quality=90)

def plot(manifest, voices, data, line, out):
    import numpy as np
    sys.path.insert(0, '.')
    import align
    d = json.load(open(f'{data}/{line}.json'))
    db = align.analyse(align.load(f'{voices}/{line}.m4a'))[0]
    text = next(l['text'] for l in json.load(open(manifest)) if l['id'] == line)
    W, H, dur = 1800, 640, d['dur']
    img = Image.new('RGB', (W, H), (14, 16, 20))
    g = ImageDraw.Draw(img)
    x = lambda t: 10 + t / dur * (W - 20)
    g.text((10, 8), text, font=font(20), fill='white')
    for s, e, p, w in d['mbp']:
        g.rectangle([x(s), 40, x(e), H - 10], fill=(60, 30, 34))
        g.text((x(s), 40), p, font=font(16), fill=(255, 150, 150))
    for t, w in d['words']:
        g.text((x(t), H - 28), w, font=font(14), fill=(170, 170, 170))
    level = np.clip((db + 55) / 45, 0, 1)
    g.line([(x(i / 100), 210 - v * 130) for i, v in enumerate(level) if i / 100 <= dur], fill=(120, 160, 220), width=2)
    g.text((10, 70), 'voice loudness', font=font(16), fill=(120, 160, 220))
    for name, base, scale, colour in (('jawOpen', 390, 260, (255, 216, 144)), ('mouthClose', 390, 260, (255, 90, 90)),
                                      ('mouthPucker', 480, 70, (150, 220, 150)), ('mouthStretchLeft', 540, 100, (200, 150, 255)),
                                      ('eyeBlinkLeft', 600, 40, (200, 200, 200)), ('browInnerUp', 600, 160, (90, 200, 200))):
        if name in d['ch']:
            v = base64.b64decode(d['ch'][name])
            g.line([(x(i / d['fps']), base - b / 255 * scale) for i, b in enumerate(v)], fill=colour, width=2)
    for i, (label, colour) in enumerate((('jaw', (255, 216, 144)), ('lips sealing (red = m b p)', (255, 90, 90)), ('round', (150, 220, 150)),
                                         ('spread', (200, 150, 255)), ('blink', (200, 200, 200)), ('brow', (90, 200, 200)))):
        g.text((10 + i * 230, 222), label, font=font(16), fill=colour)
    img.save(out, quality=92)

if __name__ == '__main__':
    if sys.argv[1] == '--plot':
        plot(*sys.argv[2:])
    else:
        sheet(*sys.argv[1:])
