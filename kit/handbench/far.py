#!/usr/bin/env python3
"""Hands at a distance (Parallax). On the server, after far_render.sh (see far_bench.sh):
  far.py post HB               renders -> webcam video, twice: HB/videos (1280x720, what the game asks for now) and
                               HB/videos-before (the 640x480 middle of the same picture, what it asked for before)
  far.py score VIDEOS TRACES [VIDEOS TRACES]...   one table per pair: distance x light
Found = in the frames where a held open hand is on camera, a tracked hand lies within one hand size of the true palm."""
import glob, io, json, os, subprocess, sys
from multiprocessing import Pool
import numpy as np

FPS, LEAD, PALM, SIDES = 30, 45, (0, 5, 9, 13, 17), ('left', 'right')
LOOK = dict(bright=(.47, 2.0), dim=(.13, 12.0))  # as post.py


def post(job):
    from PIL import Image, ImageFilter
    hb, clip = job
    meta = json.load(open(f'{hb}/truth/{clip}.json'))
    n = len(meta['frames'])
    mean, sigma = LOOK[meta['light']]
    first = np.asarray(Image.open(f'{hb}/frames/{clip}/0000.png').convert('RGB'), np.float32) / 255
    gain = float(np.clip(mean / max(first.mean(), .02), .5, 3.0))
    pipes = {}
    for folder, size in (('videos', '1280x720'), ('videos-before', '640x480')):
        os.makedirs(f'{hb}/{folder}', exist_ok=True)
        # 6 frames a second: trace.mjs slows the page's clock to match
        pipes[folder] = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', size,
                                          '-framerate', '6', '-i', '-', '-pix_fmt', 'yuv420p', f'{hb}/{folder}/{clip}.y4m'], stdin=subprocess.PIPE)
    rng = np.random.default_rng(sum(clip.encode()))
    last = None
    for k in range(LEAD + n):
        i = max(0, k - LEAD)
        if last is None or last[0] != i:
            last = (i, np.asarray(Image.open(f'{hb}/frames/{clip}/{i:04d}.png').convert('RGB').filter(ImageFilter.GaussianBlur(.5)), np.float32) * gain)
        h, w = last[1].shape[:2]
        luma = rng.normal(0, sigma, (h, w, 1))
        chroma = np.repeat(np.repeat(rng.normal(0, sigma * .6, (h // 4, w // 4, 3)), 4, 0), 4, 1)
        a = np.clip(last[1] + luma + chroma, 0, 255).astype(np.uint8)
        # a camera's small mode is its large one averaged down, noise and all
        small = Image.fromarray(a[:, 160:1120]).resize((640, 480), Image.BOX)
        for folder, picture in (('videos', Image.fromarray(a)), ('videos-before', small)):
            buf = io.BytesIO()
            picture.save(buf, 'JPEG', quality=82)
            b = np.array(Image.open(buf).convert('RGB'))
            block = round(b.shape[1] / 64)
            for j, bit in enumerate([1] + [(k >> (11 - x)) & 1 for x in range(12)] + [0]):
                b[b.shape[0] - block:, j * block:(j + 1) * block] = 255 if bit else 0
            pipes[folder].stdin.write(b.tobytes())
    for p in pipes.values():
        p.stdin.close()
        assert p.wait() == 0
    for a in meta['actions']:
        for key in ('t_close', 't_start', 't_open', 't_end'):
            a[key] = round(a[key] + LEAD / FPS, 4)
    meta['lead'] = LEAD
    json.dump(meta, open(f'{hb}/videos/{clip}.json', 'w'), separators=(',', ':'))
    for f in meta['frames']:
        for hand in f.values():
            hand['lm'] = [[(x * 1280 - 160) / 960, y] for x, y in hand['lm']]
            hand['palm'] = [(hand['palm'][0] * 1280 - 160) / 960, hand['palm'][1]]
            hand['inside'] = sum(0 <= x <= 1 and 0 <= y <= 1 for x, y in hand['lm'])
    meta['size'] = [640, 480]
    json.dump(meta, open(f'{hb}/videos-before/{clip}.json', 'w'), separators=(',', ':'))
    print('posted', clip, n, 'gain %.2f' % gain, flush=True)


def judge(videos, path):
    T = json.load(open(path))
    name = os.path.basename(path)[:-len('.trace.json')]
    M = json.load(open(f'{videos}/{name}.json'))
    W, H = M['size']
    start = T['from']
    # page time at which video frame 0 arrived, from the frame numbers printed in the picture (as score.py)
    points = sorted((c['t'], c['f']) for c in T['captures'] if c['t'] >= start)
    end, top = float('inf'), -1
    for i, (t, f) in enumerate(points):
        if f < top - 30 and i + 2 < len(points) and points[i + 1][1] < top - 30 and points[i + 2][1] < top - 30:
            end = t
            break
        top = max(top, f)
    zero = float(np.percentile([t - f * 1000 / FPS for t, f in points if t < end], 10))
    vt = lambda t: (t - zero) / 1000
    truth = lambda seconds: M['frames'][int(min(max(round(seconds * FPS) - M['lead'], 0), len(M['frames']) - 1))]
    found = frames = 0
    hold = next(a for a in M['actions'] if a['type'] == 'hold')
    for x in T['raw']:
        s = vt(x['t'])
        if not (start <= x['t'] < end and hold['t_start'] + .3 <= s <= hold['t_end']):
            continue
        palms = [np.array([sum(h[j][0] for j in PALM) / 5 * W, sum(h[j][1] for j in PALM) / 5 * H]) for h in x['hands']]
        for side in SIDES:
            hand = truth(s)[side]
            if hand['inside'] < 18:
                continue
            lm = np.array(hand['lm']) * (W, H)
            size = np.linalg.norm(lm[9] - lm[0])
            frames += 1
            found += any(np.linalg.norm(p - np.array(hand['palm']) * (W, H)) < size for p in palms)
    bursts = [(vt(e['t']), e['hand']) for e in T['events'] if e['type'] == 'burst' and start <= e['t'] < end]
    used, caught, throws = set(), 0, 0
    for a in M['actions']:
        if a['type'] != 'burst':
            continue
        throws += 1
        for i, (s, hand) in enumerate(bursts):
            if i not in used and hand == a['hand'] and a['t_start'] - .1 <= s <= a['t_end'] + .5:
                used.add(i)
                caught += 1
                break
    spans = [x for x in T.get('errors', [])]
    return dict(name=name, dist=M.get('dist'), light=M['light'], found=found, frames=frames, caught=caught, throws=throws,
                false=len(bursts) - len(used), errors=spans[:2])


if __name__ == '__main__':
    if sys.argv[1] == 'post':
        hb = sys.argv[2]
        clips = sorted(c for c in (os.path.basename(p)[:-5] for p in glob.glob(f'{hb}/truth/far-*.json'))
                       if len(glob.glob(f'{hb}/frames/{c}/*.png')) >= len(json.load(open(f'{hb}/truth/{c}.json'))['frames']))
        with Pool(min(10, len(clips))) as pool:
            pool.map(post, [(hb, c) for c in clips])
    else:
        args = sys.argv[2:]
        for videos, traces in zip(args[::2], args[1::2]):
            rows = [judge(videos, p) for p in sorted(glob.glob(f'{traces}/far-*.trace.json'))]
            print(f'\n{traces}\nclip                 m    light   held open hand found   throws caught   false shots')
            for r in rows:
                print(f"{r['name']:20} {r['dist']:<4} {r['light']:7} {100 * r['found'] / max(r['frames'], 1):6.0f}% of {r['frames']:<4}"
                      f"       {r['caught']}/{r['throws']}             {r['false']}" + (f"   ERRORS {r['errors']}" if r['errors'] else ''))
