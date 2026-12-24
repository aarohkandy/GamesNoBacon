"""lm.py OUT VIDEO...: MediaPipe hand landmarks for every frame, configured as the game's worker is."""
import sys, os, json, subprocess
from multiprocessing import Pool
import numpy as np
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

MODEL = os.environ.get('MODEL', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hand_landmarker.task'))  # the game's public/vision model
# the game's settings: DET=.25 TRK=.3 CROP=1

def frames(path, width=480):
    p = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path], capture_output=True, text=True)
    w, h = map(int, p.stdout.strip().split(',')[:2])
    nw = min(w, width); nh = round(h * nw / w / 2) * 2
    pipe = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', path, '-vf', f'scale={nw}:{nh}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    n = nw * nh * 3
    while True:
        b = pipe.stdout.read(n)
        if len(b) < n: return
        yield np.frombuffer(b, np.uint8).reshape(nh, nw, 3)

def clahe(f, clip=2.5, n=8):
    """The same thing src/enhance.ts does in the game: contrast on the brightness, colour scaled with it."""
    h, w = f.shape[:2]
    y = (f[..., 0] * 77 + f[..., 1] * 150 + f[..., 2] * 29).astype(np.int32) >> 8
    ex, ey = [w * i // n for i in range(n + 1)], [h * j // n for j in range(n + 1)]
    lut = np.zeros((n, n, 256), np.float32)
    for j in range(n):
        for i in range(n):
            t = y[ey[j]:ey[j + 1], ex[i]:ex[i + 1]]
            hist = np.bincount(t.ravel(), minlength=256).astype(np.float32)
            top = clip * t.size / 256
            hist = np.minimum(hist, top) + np.maximum(hist - top, 0).sum() / 256
            lut[j, i] = np.cumsum(hist) * 255 / t.size
    gx = np.clip((np.arange(w) + .5) * n / w - .5, 0, n - 1)
    gy = np.clip((np.arange(h) + .5) * n / h - .5, 0, n - 1)
    x0, y0 = gx.astype(int), gy.astype(int)
    x1, y1 = np.minimum(x0 + 1, n - 1), np.minimum(y0 + 1, n - 1)
    fx, fy = (gx - x0)[None, :], (gy - y0)[:, None]
    a = lut[y0[:, None], x0[None, :], y] * (1 - fx) + lut[y0[:, None], x1[None, :], y] * fx
    b = lut[y1[:, None], x0[None, :], y] * (1 - fx) + lut[y1[:, None], x1[None, :], y] * fx
    out = a * (1 - fy) + b * fy
    return np.clip(f * ((out + 2) / (y + 2))[..., None], 0, 255).astype(np.uint8)


def one(args):
    out, path = args
    name = os.path.splitext(os.path.basename(path))[0]
    dest = f'{out}/{name}.json'
    if os.path.exists(dest): return
    d = float(os.environ.get('DET', .45))
    lm = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=MODEL), running_mode=vision.RunningMode.VIDEO, num_hands=int(os.environ.get('NUM', 2)),
        min_hand_detection_confidence=d, min_hand_presence_confidence=d, min_tracking_confidence=float(os.environ.get('TRK', .5))))
    img = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=MODEL), running_mode=vision.RunningMode.IMAGE, num_hands=1,
        min_hand_detection_confidence=d, min_hand_presence_confidence=d)) if os.environ.get('CROP') else None
    rows, size, last = [], None, []
    gamma = float(os.environ.get('GAMMA', 0))
    for i, f in enumerate(frames(path)):
        size = [f.shape[1], f.shape[0]]
        if os.environ.get('CLAHE') and f.mean() < float(os.environ['CLAHE']):
            f = clahe(f)
        if gamma and f.mean() < 90:
            f = (255 * (f / 255.0) ** gamma).astype(np.uint8)
        r = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(f)), int(i * 1000 / 30) + 1)
        h_, w_ = f.shape[:2]
        hands = [[[p.x, p.y, p.z] for p in h] for h in r.hand_landmarks]
        world = [[[p.x, p.y, p.z] for p in h] for h in r.hand_world_landmarks]
        def centre(h): return (sum(h[j][0] for j in (0, 5, 9, 13, 17)) / 5 * w_, sum(h[j][1] for j in (0, 5, 9, 13, 17)) / 5 * h_)
        if img:
            # a hand seen lately and not now: look again in a close crop around where it was
            lost = [L for L in last if i - L[2] <= 45 and len(hands) < 2 and all(np.hypot(centre(x)[0] - L[0], centre(x)[1] - L[1]) > .12 * w_ for x in hands)]
            if lost:
                L = max(lost, key=lambda L: L[2])
                side = int(min(h_, max(.3 * w_, L[3] * 4.5)))
                x0 = int(np.clip(L[0] - side / 2, 0, w_ - side)); y0 = int(np.clip(L[1] - side / 2, 0, h_ - side))
                rr = img.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(f[y0:y0 + side, x0:x0 + side])))
                if rr.hand_landmarks:
                    g = [[(p.x * side + x0) / w_, (p.y * side + y0) / h_, p.z * side / w_] for p in rr.hand_landmarks[0]]
                    if all(np.hypot(centre(g)[0] - centre(x)[0], centre(g)[1] - centre(x)[1]) > .1 * w_ for x in hands):
                        hands.append(g); world.append([[p.x, p.y, p.z] for p in rr.hand_world_landmarks[0]])
        now = []
        for x in hands:
            c = centre(x); S = np.hypot((x[9][0] - x[0][0]) * w_, (x[9][1] - x[0][1]) * h_)
            now.append((c[0], c[1], i, S))
        last = now + [L for L in last if i - L[2] <= 45 and all(np.hypot(c[0] - L[0], c[1] - L[1]) > .15 * w_ for c in now)]
        rows.append(dict(h=[[[round(float(v), 4) for v in p] for p in h] for h in hands],
                         w=[[[round(float(v), 4) for v in p] for p in h] for h in world]))
    json.dump(dict(size=size, frames=rows), open(dest, 'w'), separators=(',', ':'))
    print('done', name, len(rows), flush=True)

if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    with Pool(int(os.environ.get('JOBS', 16))) as pool:
        pool.map(one, [(out, p) for p in sys.argv[2:]], chunksize=1)
