"""post.py CLIP...  (server, venv python): turn rendered frames into webcam video.
Adds exposure, sensor noise, webcam JPEG, a 1.5 s lead-in and a frame number bottom-left.
Writes videos/CLIP.{y4m,mp4,mjpeg,json} and videos/frames/CLIP/*.jpg."""
import io, json, os, subprocess, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
LEAD = 45
LOOK = dict(bright=(.47, 2.0), lamp=(.30, 4.0), screen=(.24, 8.0), window=(.42, 3.0), dim=(.13, 12.0))   # mean level, noise (of 255)
SLOW = 6   # y4m frame rate: the harness slows the page clock by 30/6 to match


def one(clip):
    meta = json.load(open(f'{HERE}/truth/{clip}.json'))
    n = len(meta['frames'])
    mean, sigma = LOOK[meta['light']]
    first = np.asarray(Image.open(f'{HERE}/frames/{clip}/0000.png').convert('RGB'), np.float32) / 255
    gain = float(np.clip(mean / max(first.mean(), .02), .5, 3.0))
    unlit = f'{HERE}/frames/{clip}/unlit.png'
    if os.path.exists(unlit):    # the screen lights the hands: the camera needs less gain, and shot noise falls with it
        before = np.asarray(Image.open(unlit).convert('RGB'), np.float32).mean() / 255
        sigma *= float(np.sqrt(min(1.0, before / max(first.mean(), 1e-4))))
        print(clip, 'screen light: mean %.3f -> %.3f, noise %.1f' % (before, first.mean(), sigma))
    out = f'{HERE}/videos/frames/{clip}'
    os.makedirs(out, exist_ok=True)
    rng = np.random.default_rng(sum(clip.encode()))
    cache = {}
    for k in range(LEAD + n):
        i = max(0, k - LEAD)
        a = np.asarray(Image.open(f'{HERE}/frames/{clip}/{i:04d}.png').convert('RGB').filter(ImageFilter.GaussianBlur(.5)), np.float32)
        a = a * gain
        h, w = a.shape[:2]
        luma = rng.normal(0, sigma, (h, w, 1))
        chroma = np.repeat(np.repeat(rng.normal(0, sigma * .6, (h // 4, w // 4, 3)), 4, 0), 4, 1)
        a = np.clip(a + luma + chroma, 0, 255).astype(np.uint8)
        buf = io.BytesIO()
        Image.fromarray(a).save(buf, 'JPEG', quality=82)
        a = np.array(Image.open(buf).convert('RGB'))
        block = round(w / 64)
        bits = [1] + [(k >> (11 - j)) & 1 for j in range(12)] + [0]
        for j, bit in enumerate(bits):
            a[h - block:h, j * block:(j + 1) * block] = 255 if bit else 0
        Image.fromarray(a).save(f'{out}/{k:04d}.jpg', quality=92)
    run = lambda rate, args, name: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(rate), '-i', f'{out}/%04d.jpg',
                                                   *args, f'{HERE}/videos/{name}'], check=True)
    bare = os.environ.get('BARE')   # training sequences: the mp4 and truth only, the big files go
    if not bare:
        run(SLOW, ['-pix_fmt', 'yuv420p'], f'{clip}.y4m')
    run(30, ['-c:v', 'libx264', '-crf', '26', '-pix_fmt', 'yuv420p'], f'{clip}.mp4')
    for a in meta['actions']:
        for key in ('t_close', 't_start', 't_open', 't_end'):
            a[key] = round(a[key] + LEAD / 30, 4)
    meta['lead'] = LEAD
    meta['frames'] = meta['frames']
    json.dump(meta, open(f'{HERE}/videos/{clip}.json', 'w'), separators=(',', ':'))
    for i in range(n):
        os.remove(f'{HERE}/frames/{clip}/{i:04d}.png')     # the renders are large and now unused
    if bare:
        for k in range(LEAD + n):
            os.remove(f'{out}/{k:04d}.jpg')
    print('posted', clip, n, 'gain %.2f' % gain)


if __name__ == '__main__':
    with Pool(min(8, len(sys.argv) - 1)) as pool:
        pool.map(one, sys.argv[1:])
