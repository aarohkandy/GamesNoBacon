"""The clip list: what the hands do, in which room. Pure Python (Blender and the post step both read it).
Positions are metres in the person's frame: x + = person's LEFT, y - = toward the camera, z = up (the
person is seated; shoulders are about z 1.55, the webcam sits near y -0.85, z 1.55).
Each hand follows keys (t, {pos, curl, point, palm, spread}); between keys everything eases."""

FPS = 30
UP = {'right': (-.21, -.30, 1.50), 'left': (.21, -.30, 1.50)}     # hands up, ready
DOWN = {'right': (-.27, -.22, 1.14), 'left': (.27, -.22, 1.14)}   # in the lap, out of the picture
OPEN, FIST, LOOSE, RELAXED = .02, 1.0, .72, .34
FACE_CAM = {'point': (0, -.12, 1), 'palm': (0, -1, 0)}


class Track:
    def __init__(self, side):
        self.side = side
        self.sign = -1 if side == 'right' else 1
        self.t = 0.0
        self.keys = [(0.0, dict(pos=DOWN[side], curl=RELAXED, spread=.3, **FACE_CAM))]

    def to(self, dur, ease='smooth', **changes):
        self.t += dur
        state = dict(self.keys[-1][1], **changes)
        self.keys.append((self.t, state, ease))
        return self.t

    def hold(self, dur):
        return self.to(dur)

    def until(self, t):
        if t > self.t:
            self.hold(t - self.t)

    def up(self, dur=.6, curl=OPEN, pos=None):
        return self.to(dur, pos=pos or UP[self.side], curl=curl)

    def down(self, dur=.6):
        return self.to(dur, pos=DOWN[self.side], curl=RELAXED)


def throw(track, actions, open_s, direction='forward', loose=False, hold=.7, kind=None, pos=None):
    """close -> wait -> throw open. open_s = how long the opening takes."""
    base = pos or UP[track.side]
    fist = LOOSE if loose else FIST
    track.to(.28, curl=fist, pos=base)
    closed = track.t
    track.hold(hold)
    dx, dy, dz = {'forward': (0, -.11, .01), 'side': (track.sign * .06, -.02, 0),
                  'up': (0, -.02, .10), 'still': (0, -.015, .01)}[direction]
    start = track.t
    track.to(open_s, ease='throw', curl=OPEN, spread=1.0, pos=(base[0] + dx, base[1] + dy, base[2] + dz))
    actions.append(dict(type='burst', hand=track.side, kind=kind or direction, t_close=closed,
                        t_start=start, t_open=start + open_s * .45, t_end=track.t, open_ms=round(open_s * 1000)))
    track.hold(.45)
    track.to(.35, curl=.12, spread=.4, pos=base)
    track.hold(.25)


def m_slow(r, l, a):
    r.up(.7)
    for s in (.25, .22, .18):
        throw(r, a, s, 'still')


def m_fast(r, l, a):
    r.up(.7)
    l.until(.2)
    l.up(.7)
    for track, s, d in ((r, .08, 'forward'), (l, .10, 'forward'), (r, .10, 'still'), (l, .08, 'still')):
        other = l if track is r else r
        throw(track, a, s, d, hold=.55)
        other.until(track.t)


def m_still_move(r, l, a):
    """For position, shake and lag: hold still in three places, then sweep, open and closed."""
    r.up(.6)
    l.up(.6)
    r.hold(1.0)
    l.hold(1.0)
    for rp, lp in (((-.28, -.32, 1.60), (.14, -.28, 1.43)), ((-.13, -.34, 1.45), (.29, -.33, 1.62))):
        r.to(.45, pos=rp)
        l.to(.45, pos=lp)
        r.hold(1.0)
        l.hold(1.0)
    for rp, lp, s in (((-.31, -.30, 1.45), (.31, -.30, 1.45), .5), ((-.10, -.30, 1.62), (.10, -.30, 1.62), .5),
                      ((-.30, -.36, 1.62), (.30, -.26, 1.42), .4), ((-.14, -.26, 1.43), (.14, -.36, 1.62), .35),
                      ((-.26, -.31, 1.52), (.26, -.31, 1.52), .3)):
        r.to(s, ease='linear', pos=rp)
        l.to(s, ease='linear', pos=lp)
    r.to(.3, curl=FIST)
    l.to(.3, curl=FIST)
    r.hold(.8)
    l.hold(.8)
    for rp, lp in (((-.11, -.30, 1.60), (.29, -.30, 1.45)), ((-.30, -.30, 1.45), (.11, -.30, 1.60)), (UP['right'], UP['left'])):
        r.to(.45, ease='linear', pos=rp)
        l.to(.45, ease='linear', pos=lp)


def m_toward(r, l, a):
    r.up(.7)
    l.until(.3)
    l.up(.7)
    for track, s in ((r, .14), (l, .12), (r, .09)):
        other = l if track is r else r
        throw(track, a, s, 'forward', hold=.8)
        other.until(track.t)


def m_side_up(r, l, a):
    r.up(.7)
    l.until(.3)
    l.up(.7)
    for track, s, d in ((r, .12, 'side'), (l, .15, 'up'), (r, .11, 'up'), (l, .10, 'side')):
        other = l if track is r else r
        throw(track, a, s, d, hold=.55)
        other.until(track.t)


def m_loose(r, l, a):
    r.up(.7)
    for s, d in ((.2, 'still'), (.13, 'forward'), (.1, 'still')):
        throw(r, a, s, d, loose=True, hold=.8, kind='loose')


def m_shield_big(r, l, a):
    r.up(.7, pos=(-.21, -.30, 1.63))     # palm in the top half of the picture, where the shield rule looks
    start = r.t
    r.hold(1.6)
    a.append(dict(type='shield', hand='right', kind='shield', t_close=start, t_start=start, t_open=start, t_end=r.t, open_ms=0))
    r.down(.5)
    l.until(r.t + .3)
    r.until(l.t)
    for s, hold in ((.12, 1.1), (.16, 1.4)):
        together = {'right': (-.075, -.30, 1.50), 'left': (.075, -.30, 1.50)}
        for t in (r, l):
            t.to(.6, pos=together[t.side], curl=FIST)
        closed = r.t
        for t in (r, l):
            t.hold(hold)
        start = r.t
        for t in (r, l):
            t.to(s, ease='throw', curl=OPEN, spread=1.0, pos=(together[t.side][0] + t.sign * .06, -.37, 1.52))
        a.append(dict(type='big', hand='both', kind='both fists', t_close=closed, t_start=start,
                      t_open=start + s * .45, t_end=r.t, open_ms=round(s * 1000)))
        for t in (r, l):
            t.hold(.6)
            t.to(.4, pos=UP[t.side], curl=.15)
        for t in (r, l):
            t.hold(.9)


def m_relaxed(r, l, a):
    """Relaxed hands doing desk things. Nothing may fire."""
    r.to(.8, pos=(-.20, -.34, 1.40), curl=.38, point=(.1, -.5, 1), palm=(.3, -.8, -.4))
    l.to(1.0, pos=(.22, -.33, 1.38), curl=.30, point=(-.1, -.5, 1), palm=(-.3, -.8, -.3))
    r.to(.7, pos=(-.14, -.30, 1.47), curl=.50)
    r.to(.5, pos=(-.26, -.30, 1.50), curl=.22)
    l.to(.6, pos=(.10, -.30, 1.48), curl=.55)
    l.to(.5, pos=(.27, -.28, 1.42), curl=.2)
    r.to(.6, pos=(-.05, -.28, 1.44), curl=.6, palm=(1, -.3, 0))
    l.to(.6, pos=(.05, -.28, 1.44), curl=.6, palm=(-1, -.3, 0))
    r.hold(.8)
    l.hold(.8)
    r.to(.7, pos=UP['right'], curl=.42, palm=(0, -1, 0))
    l.to(.7, pos=UP['left'], curl=.3, palm=(-.6, -.6, 0))
    r.to(.5, curl=.25)
    r.to(.4, curl=.45)
    r.down(.8)
    l.down(.8)


def m_face(r, l, a):
    """Scratching the face, rubbing an eye, resting a chin. Nothing may fire."""
    cheek = dict(pos=(-.11, -.245, 1.64), point=(.35, .25, 1), palm=(.8, .5, 0))
    r.to(.9, curl=.55, **cheek)
    for i in range(6):
        r.to(.14, curl=.72 if i % 2 else .42, pos=(-.11, -.245, 1.66 if i % 2 else 1.63))
    r.to(.5, pos=(-.10, -.26, 1.70), curl=.8)
    r.hold(.4)
    r.to(.3, curl=.35)
    r.to(.6, pos=(-.06, -.27, 1.54), curl=.75, point=(.4, .1, 1), palm=(.2, .9, .3))
    r.hold(.7)
    r.to(.35, curl=.3)
    r.down(.7)
    l.until(2.2)
    l.to(.8, pos=(.10, -.25, 1.66), curl=.45, point=(-.35, .25, 1), palm=(-.8, .5, 0))
    for i in range(5):
        l.to(.15, curl=.6 if i % 2 else .3)
    l.down(.8)


def m_leave(r, l, a):
    """Hands going out of the picture, closed and open. Nothing may fire."""
    r.up(.7)
    l.up(.7)
    r.to(.4, curl=FIST)
    r.hold(.8)
    r.to(.35, pos=(-.55, -.30, 1.50))      # fist leaves sideways
    r.hold(.7)
    r.to(.4, pos=UP['right'], curl=OPEN)   # comes back open
    l.until(r.t)
    l.to(.3, curl=FIST)
    l.hold(.8)
    l.to(.3, pos=(.24, -.30, 1.05))        # fist drops out of the bottom
    l.hold(.8)
    l.to(.45, pos=UP['left'], curl=OPEN)
    r.until(l.t)
    r.hold(.4)
    r.to(.25, pos=(-.30, -.42, 2.02))      # open hand out of the top
    r.hold(.5)
    r.down(.5)
    l.down(.6)


MOTIONS = {'slow': m_slow, 'fast': m_fast, 'stillmove': m_still_move, 'toward': m_toward, 'sideup': m_side_up,
           'loose': m_loose, 'shieldbig': m_shield_big, 'relaxed': m_relaxed, 'face': m_face, 'leave': m_leave}


def clip(motion, light='bright', skin='light', body='body_male', size=(640, 480), clutter=1, tag=None, sleeves=False):
    return dict(name=tag or f'{motion}-{light}-{skin}' + ('-hd' if size[0] > 640 else ''), motion=motion,
                light=light, skin=skin, body=body, size=size, clutter=clutter, sleeves=sleeves)


FIRST = [
    clip('slow'), clip('fast'), clip('stillmove'),
    clip('toward', 'lamp', body='body_male', sleeves=True), clip('sideup', 'screen', body='body_female'),
    clip('loose', 'window', 'dark'), clip('shieldbig', 'bright', 'dark', 'body_female', sleeves=True),
    clip('relaxed', 'bright', body='body_female', sleeves=True, clutter=2), clip('face', 'screen', 'dark'),
    clip('leave', 'lamp', 'dark', sleeves=True),
]
MORE = [
    clip('stillmove', 'screen', 'dark', sleeves=True), clip('stillmove', 'window', 'light', 'body_female', (1280, 720)),
    clip('fast', 'screen', 'light', 'body_male'), clip('fast', 'window', 'dark', 'body_female', sleeves=True),
    clip('fast', 'lamp', 'light', 'body_female', (1280, 720)), clip('toward', 'bright', 'dark', 'body_male', (1280, 720)),
    clip('sideup', 'bright', 'light', 'body_male', (1280, 720), clutter=2, sleeves=True), clip('slow', 'screen', 'dark', 'body_female'),
    clip('slow', 'window', 'light', 'body_male', sleeves=True), clip('loose', 'lamp', 'light', 'body_female'),
    clip('shieldbig', 'screen', 'light', 'body_male'), clip('relaxed', 'screen', 'dark', 'body_male'),
    clip('face', 'lamp', 'light', 'body_female', (1280, 720)), clip('leave', 'bright', 'light', 'body_female'),
]
CLIPS = {c['name']: c for c in FIRST + MORE}


def build(name):
    c = CLIPS[name]
    right, left, actions = Track('right'), Track('left'), []
    MOTIONS[c['motion']](right, left, actions)
    end = max(right.t, left.t) + .5
    right.until(end)
    left.until(end)
    return c, {'right': right.keys, 'left': left.keys}, actions, end


def ease(kind, u):
    if kind == 'linear':
        return u
    if kind == 'throw':           # snaps out, settles
        return 1 - (1 - u) ** 2.2
    return u * u * u * (u * (6 * u - 15) + 10)


def sample(keys, t):
    for i in range(1, len(keys)):
        if t <= keys[i][0]:
            t0, a = keys[i - 1][0], keys[i - 1][1]
            t1, b, kind = keys[i]
            u = ease(kind, (t - t0) / (t1 - t0)) if t1 > t0 else 1
            return {k: (tuple(x + (y - x) * u for x, y in zip(a[k], b[k])) if isinstance(a[k], tuple)
                        else a[k] + (b[k] - a[k]) * u) for k in a}
    return keys[-1][1]
