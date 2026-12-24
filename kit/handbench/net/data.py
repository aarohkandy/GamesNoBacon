"""data.py OUT.npz SPEC...: 160x120 grey pictures with where each hand is and whether it is a fist, half or open.
  SPEC = synth:<frames dir>:<truth dir>            renders (kit/handbench/render.py, TRAIN clips)
         vid:<videos dir>[:every]                  rendered sequences as post.py leaves them (mp4 and truth side by side)
         ipn:<video dir>:<landmarks dir>[:every]   real people (IPN Hand, CC BY 4.0), labelled by MediaPipe where it saw them
Each hand is (x, y, size) in pixels of the 160x120 picture, unmirrored, and a class 0 fist, 1 half, 2 open."""
import glob, json, os, sys
from multiprocessing import Pool
import numpy as np
import cv2

W, H = 160, 120
TIPS, MCPS, PALM = (8, 12, 16, 20), (5, 9, 13, 17), (0, 5, 9, 13, 17)


def ratios(p):
    d = lambda a, b: float(np.linalg.norm(p[a] - p[b]))
    return [d(t, 0) / max(d(m, 0), d(0, 9) * .3) for t, m in zip(TIPS, MCPS)]


def hand(xy, o2, o3=None, straightest=0.0):
    """xy: 21 points in 160x120 pixels."""
    c = xy[list(PALM)].mean(0)
    S = max(float(np.linalg.norm(xy[0] - xy[9])), .6 * float(np.linalg.norm(xy[5] - xy[17])) * 1.6)
    o3 = o2 if o3 is None else o3
    # one finger out (pointing) is not a fist
    cls = 0 if min(o2, o3) < 1.28 and max(o2, o3) < 1.55 and straightest < 1.65 else 2 if min(o2, o3) > 1.6 else 1
    return (float(c[0]), float(c[1]), S, cls)


def synth(args):
    folder, truth = args
    name = os.path.basename(folder)
    path = f'{truth}/{name}.json'
    if not os.path.exists(path):
        return []
    frames = json.load(open(path))['frames']
    out = []
    for f in sorted(glob.glob(f'{folder}/*.png')):
        img = cv2.imread(f, cv2.IMREAD_GRAYSCALE)
        if img is None:
            continue
        img = cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA)
        hands = []
        for h in frames[int(os.path.basename(f)[:-4])].values():
            if h['inside'] < 12:
                continue
            xy = np.array(h['lm']) * (W, H)
            x = hand(xy, h['o'], straightest=max(ratios(xy)) if h['o'] < 1.28 else 0)
            if 0 <= x[0] < W and 0 <= x[1] < H:
                hands.append(x)
        out.append((img, hands, 0))
    return out


def vid(args):
    video, every = args
    path = video[:-4] + '.json'
    if not os.path.exists(path):
        return []
    data = json.load(open(path))
    lead = data.get('lead', 0)
    cap = cv2.VideoCapture(video)
    out, k = [], -1
    while True:
        ok, f = cap.read()
        k += 1
        if not ok:
            break
        if (k + len(video)) % every or not 0 <= k - lead < len(data['frames']):
            continue
        img = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (W, H), interpolation=cv2.INTER_AREA)
        hands = []
        for h in data['frames'][k - lead].values():
            if h['inside'] < 12:
                continue
            xy = np.array(h['lm']) * (W, H)
            x = hand(xy, h['o'], straightest=max(ratios(xy)) if h['o'] < 1.28 else 0)
            if 0 <= x[0] < W and 0 <= x[1] < H:
                hands.append(x)
        out.append((img, hands, 0))
    return out


def ipn(args):
    video, lm, every = args
    name = os.path.splitext(os.path.basename(video))[0]
    path = f'{lm}/{name}.json'
    if not os.path.exists(path):
        return []
    data = json.load(open(path))
    cap = cv2.VideoCapture(video)
    out, k = [], -1
    while True:
        ok, f = cap.read()
        k += 1
        if not ok or k >= len(data['frames']):
            break
        if k % every:
            continue
        row = data['frames'][k]
        # nothing seen: a picture with no hand only if nothing was seen around it either
        if not row['h'] and (k // every) % 4:
            continue
        if not row['h'] and any(data['frames'][j]['h'] for j in range(max(0, k - 20), min(len(data['frames']), k + 20))):
            continue
        img = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (W, H), interpolation=cv2.INTER_AREA)
        hands = []
        for h, w in zip(row['h'], row['w']):
            xy = np.array(h)[:, :2] * (W, H)
            p = np.array(w)
            a, b = ratios(xy), ratios(p) if len(p) == 21 else None
            x = hand(xy, sum(a) / 4, sum(b) / 4 if b else None, max(b or a))
            if x[2] > 4:
                hands.append(x)
        out.append((img, hands, 1))
    return out


if __name__ == '__main__':
    jobs, kinds = [], []
    for spec in sys.argv[2:]:
        p = spec.split(':')
        if p[0] == 'synth':
            jobs += [(synth, (d, p[2])) for d in sorted(glob.glob(p[1] + '/*'))]
        elif p[0] == 'vid':
            jobs += [(vid, (v, int(p[2]) if len(p) > 2 else 4)) for v in sorted(glob.glob(p[1] + '/*.mp4'))]
        else:
            jobs += [(ipn, (v, p[2], int(p[3]) if len(p) > 3 else 3)) for v in sorted(glob.glob(p[1] + '/*.avi'))]
    cv2.setNumThreads(1)
    with Pool(16) as pool:
        results = [pool.apply_async(f, (a,)) for f, a in jobs]
        rows = [r for x in results for r in x.get()]
    X = np.stack([r[0] for r in rows])
    Y = np.full((len(rows), 4, 4), -1, np.float32)
    for i, r in enumerate(rows):
        for j, h in enumerate(r[1][:4]):
            Y[i, j] = h
    src = np.array([r[2] for r in rows])
    np.savez(sys.argv[1], X=X, Y=Y, src=src)
    cls = Y[:, :, 3]
    print(len(rows), 'pictures;', {n: int((cls == n).sum()) for n in (0, 1, 2)}, 'hands fist/half/open; synth', int((src == 0).sum()), 'ipn', int((src == 1).sum()))
