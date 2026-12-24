"""The clip list: what the hands do, in which room. Pure Python (Blender and the post step both read it).
Positions are metres in the person's frame: x + = person's LEFT, y - = toward the camera, z = up (the
person is seated; shoulders are about z 1.55, the webcam sits near y -0.85, z 1.55).
Each hand follows keys (t, {pos, curl, point, palm, spread}); between keys everything eases."""

import random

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


def move_throw(track, a, open_s, direction, hold=.45, size=1.0, start_at=None):
    """A throw the way people really do it: the fist opens while the whole hand whips one way."""
    base = start_at or UP[track.side]
    track.to(.26, curl=FIST, pos=base)
    closed = track.t
    track.hold(hold)
    s = track.sign
    dx, dy, dz = {'forward': (0, -.13, 0), 'out': (s * .15, -.04, 0), 'in': (-s * .13, -.05, 0), 'up': (0, -.03, .15),
                  'down': (0, -.05, -.15), 'upout': (s * .10, -.05, .11), 'still': (0, -.015, .01)}[direction]
    dx, dy, dz = dx * size, dy * size, dz * size
    start = track.t
    track.to(open_s, ease='throw', curl=OPEN, spread=1.0, pos=(base[0] + dx, base[1] + dy, base[2] + dz))
    a.append(dict(type='burst', hand=track.side, kind=direction, t_close=closed, t_start=start,
                  t_open=start + open_s * .45, t_end=track.t, open_ms=round(open_s * 1000)))
    track.hold(.4)
    track.to(.35, curl=.12, spread=.4, pos=base)
    track.hold(.3)


def m_dirs(r, l, a, order=(('forward', .1), ('out', .12), ('up', .11), ('down', .12), ('in', .13), ('upout', .1))):
    r.up(.6)
    l.until(.2)
    l.up(.6)
    for i, (d, s) in enumerate(order):
        for track in ((r, l) if i % 2 else (l, r)):
            other = l if track is r else r
            track.until(other.t)
            move_throw(track, a, s, d)


def m_dirs2(r, l, a):
    m_dirs(r, l, a, (('out', .08), ('down', .09), ('upout', .16), ('in', .09), ('up', .08), ('forward', .2)))


def m_one(r, l, a):
    """One hand only (the other in the lap), throws every way, then it leaves and comes back."""
    r.up(.6)
    for d, s in (('forward', .1), ('out', .1), ('up', .12), ('down', .1), ('in', .11), ('forward', .07), ('upout', .14), ('still', .12)):
        move_throw(r, a, s, d, hold=.35)
    r.down(.5)
    r.hold(1.0)
    r.up(.5)
    move_throw(r, a, .1, 'forward', hold=.3)


def m_cross(r, l, a):
    """Hands pass each other, stay crossed, throw, and come back."""
    r.up(.6)
    l.up(.6)
    r.hold(.6)
    l.hold(.6)
    r.to(.6, pos=(.10, -.36, 1.56))
    l.to(.6, pos=(-.10, -.26, 1.44))
    r.hold(.5)
    l.hold(.5)
    r.to(.6, pos=(.22, -.34, 1.56))
    l.to(.6, pos=(-.22, -.28, 1.46))
    move_throw(r, a, .12, 'forward', start_at=(.22, -.34, 1.56))
    l.until(r.t)
    r.to(.6, pos=UP['right'])
    l.to(.6, pos=UP['left'])
    for t in (l, r):
        other = l if t is r else r
        t.until(other.t)
        move_throw(t, a, .1, 'forward')


def m_fists_move(r, l, a):
    """Closed fists carried about, dropped to the lap, waved: nothing may fire."""
    r.up(.6)
    l.up(.6)
    r.to(.3, curl=FIST)
    l.to(.3, curl=FIST)
    for rp, lp, s in (((-.31, -.30, 1.45), (.31, -.30, 1.45), .4), ((-.10, -.34, 1.62), (.10, -.34, 1.62), .25),
                      ((-.30, -.40, 1.62), (.30, -.22, 1.42), .2), ((-.14, -.24, 1.40), (.14, -.40, 1.66), .15),
                      ((-.26, -.31, 1.52), (.26, -.31, 1.52), .15)):
        r.to(s, ease='linear', pos=rp)
        l.to(s, ease='linear', pos=lp)
    r.hold(.5)
    l.hold(.5)
    r.down(.5)
    l.down(.5)
    r.hold(.8)
    l.hold(.8)
    r.up(.5, curl=FIST)
    l.up(.5, curl=FIST)
    r.hold(.6)
    l.hold(.6)


def m_talk(r, l, a, seconds=40, seed=3):
    """A person talking with their hands: any pose, any speed, fingers never thrown from a held fist."""
    rng = random.Random(seed)
    while min(r.t, l.t) < seconds:
        for track in (r, l):
            track.until(min(r.t, l.t))
        for track in (r, l):
            s = track.sign
            if rng.random() < .15:
                track.down(rng.uniform(.3, .8))
            else:
                pos = (s * rng.uniform(.05, .34), rng.uniform(-.42, -.2), rng.uniform(1.25, 1.66))
                curl = rng.choice((OPEN, .15, RELAXED, RELAXED, .5, .62))
                turn = rng.choice(((0, -1, 0), (-.7, -.7, 0), (.7, -.7, 0), (0, -.3, 1), (0, 1, .3)))
                track.to(rng.uniform(.18, .9), ease=rng.choice(('smooth', 'throw', 'linear')), pos=pos, curl=curl,
                         palm=turn, spread=rng.uniform(0, 1))
            track.hold(rng.uniform(0, .5))


def m_talk2(r, l, a):
    m_talk(r, l, a, 40, 11)


def m_rand(r, l, a, seconds=12):
    """Training only: any pose a hand can be in, fists from every side included."""
    rng = random.Random(random.random())
    while min(r.t, l.t) < seconds:
        track = r if r.t <= l.t else l
        s = track.sign
        if rng.random() < .06:
            track.down(rng.uniform(.3, .6))
            continue
        pos = (s * rng.uniform(-.02, .36), rng.uniform(-.48, -.2), rng.uniform(1.25, 1.7))
        curl = rng.choice((OPEN, OPEN, .12, FIST, FIST, FIST, .88, LOOSE, .5, RELAXED))
        palm = rng.choice(((0, -1, 0), (0, -1, 0), (-.7, -.7, 0), (.7, -.7, 0), (1, 0, 0), (-1, 0, 0), (0, 1, .2), (0, .2, 1), (0, -.5, -.8)))
        point = rng.choice(((0, -.12, 1), (0, -.12, 1), (.6, -.1, .8), (-.6, -.1, .8), (0, -.8, .6), (0, -1, .1), (.9, -.2, .3)))
        track.to(rng.uniform(.15, .6), ease=rng.choice(('smooth', 'throw', 'linear')), pos=pos, curl=curl, palm=palm, point=point,
                 spread=rng.uniform(0, 1))
        track.hold(rng.uniform(0, .25))


def m_randthrow(r, l, a, seconds=12):
    """Training only: fists thrown open every which way from anywhere, mostly what a bad room makes hard."""
    rng = random.Random(random.random())
    while min(r.t, l.t) < seconds:
        track = r if r.t <= l.t else l
        s = track.sign
        base = (s * rng.uniform(.04, .3), rng.uniform(-.42, -.24), rng.uniform(1.34, 1.66))
        palm = rng.choice(((0, -1, 0), (0, -1, 0), (-.6, -.7, 0), (.6, -.7, 0), (0, -.5, -.8), (1, -.3, 0)))
        track.to(rng.uniform(.2, .45), pos=base, curl=rng.choice((FIST, FIST, .9, LOOSE)), palm=palm, point=(0, -.12, 1), spread=.3)
        track.hold(rng.uniform(.1, .5))
        d = [rng.uniform(-.13, .13), rng.uniform(-.14, 0), rng.uniform(-.13, .13)]
        track.to(rng.uniform(.07, .18), ease='throw', curl=OPEN, spread=1.0, pos=tuple(b + x for b, x in zip(base, d)))
        track.hold(rng.uniform(.15, .5))


def m_held(r, l, a):
    """A fist held for twenty seconds, drifting a little, then thrown. One shot, and it must come."""
    rng = random.Random(random.random())
    r.up(.6)
    r.to(.3, curl=FIST)
    closed = r.t
    while r.t < closed + 20:
        r.to(rng.uniform(.8, 2.0), pos=(-.21 + rng.uniform(-.05, .05), -.30 + rng.uniform(-.03, .03), 1.50 + rng.uniform(-.05, .05)))
        r.hold(rng.uniform(.3, 1.2))
    r.to(.35, pos=UP['right'])
    r.hold(.3)
    start = r.t
    r.to(.11, ease='throw', curl=OPEN, spread=1.0, pos=(-.21, -.42, 1.52))
    a.append(dict(type='burst', hand='right', kind='held', t_close=closed, t_start=start, t_open=start + .05, t_end=r.t, open_ms=110))
    r.hold(.5)
    r.down(.5)


def m_oneheld(r, l, a):
    """One fist held still while the other throws, three times; then the held one goes."""
    r.up(.6)
    l.up(.6)
    l.to(.3, curl=FIST)
    for d in ('forward', 'out', 'up'):
        r.until(l.t + .2)
        move_throw(r, a, .1, d)
        l.until(r.t)
    move_throw(l, a, .11, 'forward', hold=.5)


def m_lrl(r, l, a):
    """Left, right, left, right, quickly."""
    r.up(.6)
    l.up(.6)
    t = max(r.t, l.t)
    for i in range(8):
        track = l if i % 2 == 0 else r
        track.until(t)
        base = UP[track.side]
        track.to(.22, curl=FIST, pos=base)
        closed = track.t
        track.hold(.3)
        start = track.t
        track.to(.1, ease='throw', curl=OPEN, spread=1.0, pos=(base[0], base[1] - .12, base[2]))
        a.append(dict(type='burst', hand=track.side, kind='alternate', t_close=closed, t_start=start, t_open=start + .045, t_end=track.t, open_ms=100))
        t = track.t + .12
        track.hold(.25)
        track.to(.3, curl=.12, pos=base)


def m_slowopen(r, l, a):
    """Fists opened slowly: a gift, never a throw."""
    r.up(.6)
    l.up(.6)
    for i, s in enumerate((1.0, 1.6, 2.4, .8, 1.3, 2.0)):
        track, other = (r, l) if i % 2 == 0 else (l, r)
        track.until(other.t)
        track.to(.3, curl=FIST, pos=UP[track.side])
        track.hold(.6)
        base = UP[track.side]
        track.to(s, ease='linear' if i % 2 else 'smooth', curl=OPEN, spread=.8, pos=(base[0], base[1] - .05, base[2] + .02))
        track.hold(.4)
        track.to(.4, curl=.2, pos=base)
    r.down(.5)
    l.down(.5)


def m_far(r, l, a):
    """For distance: open hands held still, moved slowly, then four throws. See far.py."""
    r.up(.5)
    l.up(.5)
    l.until(r.t)
    start = r.t + .2
    for t in (r, l):
        t.hold(2.2)
    a.append(dict(type='hold', hand='both', kind='still', t_close=start, t_start=start, t_open=start, t_end=r.t, open_ms=0))
    for rp, lp in (((-.34, -.30, 1.58), (.14, -.30, 1.44)), ((-.12, -.30, 1.42), (.34, -.30, 1.56)), (UP['right'], UP['left'])):
        r.to(.7, pos=rp)
        l.to(.7, pos=lp)
    for track, d in ((r, 'forward'), (l, 'still'), (r, 'still'), (l, 'forward')):
        other = l if track is r else r
        track.until(other.t)
        move_throw(track, a, .1, d, hold=.5)


def drink(track, rng):
    """Pick a cup off the desk, drink, put it down, let go."""
    s = track.sign
    desk = (s * rng.uniform(.14, .28), rng.uniform(-.42, -.34), 1.30)
    mouth = (s * rng.uniform(.02, .08), rng.uniform(-.28, -.23), rng.uniform(1.58, 1.66))
    side = (-s * .9, -.3, .1)
    track.to(rng.uniform(.5, .8), pos=desk, curl=.3, palm=side, point=(-s * .6, -.2, .7))
    track.to(.25, curl=rng.uniform(.58, .75))
    track.to(rng.uniform(.6, 1.0), pos=mouth, point=(-s * .8, .1, .5))
    track.hold(rng.uniform(.5, 1.4))
    track.to(rng.uniform(.5, .9), pos=desk)
    track.hold(.2)
    track.to(rng.uniform(.12, .35), ease=rng.choice(('smooth', 'throw')), curl=rng.choice((OPEN, .15, .3)), spread=rng.uniform(.2, 1))
    track.to(rng.uniform(.3, .7), pos=(desk[0] + s * .06, desk[1], 1.42), curl=.3, palm=(0, -1, 0), point=(0, -.12, 1))


def m_drink(r, l, a):
    rng = random.Random(random.random())
    for track in (r, l, r, l, r):
        other = l if track is r else r
        track.until(other.t)
        drink(track, rng)
        track.hold(rng.uniform(.2, .8))
    r.down(.5)
    l.down(.5)


def m_leavethrow(r, l, a):
    """Throws so big that the open hand leaves the picture."""
    r.up(.6)
    l.up(.6)
    for i, (d, s, size) in enumerate((('out', .14, 2.6), ('out', .14, 2.6), ('up', .12, 2.4), ('up', .12, 2.4),
                                      ('down', .14, 2.6), ('down', .14, 2.6), ('upout', .12, 2.4), ('upout', .1, 2.4))):
        track, other = (r, l) if i % 2 == 0 else (l, r)
        track.until(other.t)
        move_throw(track, a, s, d, size=size)


def m_mix(r, l, a, seconds=11):
    """Training only: throws of every sort in among everything that is not one."""
    rng = random.Random(random.random())
    r.up(rng.uniform(.3, .7))
    l.until(rng.uniform(0, .5))
    l.up(.5)
    while min(r.t, l.t) < seconds:
        track = r if r.t <= l.t else l
        s = track.sign
        k = rng.random()
        base = (s * rng.uniform(.04, .3), rng.uniform(-.42, -.24), rng.uniform(1.34, 1.66))
        palm = rng.choice(((0, -1, 0), (0, -1, 0), (-.6, -.7, 0), (.6, -.7, 0), (0, -.5, -.8), (1, -.3, 0)))
        fist = rng.choice((FIST, FIST, FIST, .9, LOOSE))
        if k < .46:                                                   # a throw
            track.to(rng.uniform(.2, .45), pos=base, curl=fist, palm=palm, point=(0, -.12, 1), spread=.3)
            closed = track.t
            track.hold(rng.choice((.15, .3, .5, .8, 1.5)) * rng.uniform(.8, 1.4))
            dur = rng.uniform(.06, .2)
            size = rng.choice((0, .6, 1, 1, 1.2, 2.4))
            d = rng.choice(((0, -1, 0), (s, -.3, 0), (-s, -.3, 0), (0, -.2, 1), (0, -.3, -1), (s * .7, -.3, .7)))
            start = track.t
            track.to(dur, ease='throw', curl=rng.choice((OPEN, OPEN, .12)), spread=1.0,
                     pos=tuple(b + x * .13 * size for b, x in zip(base, d)))
            a.append(dict(type='burst', hand=track.side, kind='mix', t_close=closed, t_start=start,
                          t_open=start + dur * .45, t_end=track.t, open_ms=round(dur * 1000)))
            track.hold(rng.uniform(.15, .6))
        elif k < .54:                                                 # a slow opening
            track.to(rng.uniform(.2, .45), pos=base, curl=fist, palm=palm, point=(0, -.12, 1))
            track.hold(rng.uniform(.2, .8))
            track.to(rng.uniform(.6, 2.0), ease=rng.choice(('smooth', 'linear')), curl=OPEN, spread=rng.uniform(.3, 1))
            track.hold(rng.uniform(.1, .5))
        elif k < .60:                                                 # a fist carried about
            track.to(rng.uniform(.2, .4), pos=base, curl=fist, palm=palm, point=(0, -.12, 1))
            for _ in range(rng.randint(1, 3)):
                track.to(rng.uniform(.12, .5), ease=rng.choice(('smooth', 'throw', 'linear')),
                         pos=(s * rng.uniform(-.02, .36), rng.uniform(-.48, -.2), rng.uniform(1.2, 1.7)))
            track.to(rng.uniform(.3, .8), pos=base if rng.random() < .5 else DOWN[track.side])
        elif k < .82:                                                 # talking
            for _ in range(rng.randint(2, 6)):
                pos = (s * rng.uniform(.05, .34), rng.uniform(-.42, -.2), rng.uniform(1.25, 1.66))
                turn = rng.choice(((0, -1, 0), (-.7, -.7, 0), (.7, -.7, 0), (0, -.3, 1), (0, 1, .3)))
                track.to(rng.uniform(.1, .7), ease=rng.choice(('smooth', 'throw', 'linear')), pos=pos,
                         curl=rng.choice((OPEN, .15, RELAXED, RELAXED, .5, .62, .75)), palm=turn, spread=rng.uniform(0, 1))
                track.hold(rng.uniform(0, .3))
        elif k < .90:                                                 # face
            face = (s * rng.uniform(.04, .13), rng.uniform(-.27, -.23), rng.uniform(1.54, 1.72))
            track.to(rng.uniform(.4, .9), pos=face, curl=rng.uniform(.4, .8), point=(-s * .35, .25, 1), palm=(-s * .8, .5, 0))
            for i in range(rng.randint(2, 6)):
                track.to(rng.uniform(.1, .2), curl=rng.uniform(.25, .85))
            if rng.random() < .5:
                track.to(rng.uniform(.1, .3), curl=OPEN)
            track.to(rng.uniform(.3, .7), pos=base, curl=rng.uniform(.1, .4), point=(0, -.12, 1), palm=(0, -1, 0))
        elif k < .95:
            drink(track, rng)
        else:
            track.to(rng.uniform(.3, .7), pos=DOWN[track.side], curl=RELAXED, point=(0, -.12, 1), palm=(0, -1, 0))
            track.hold(rng.uniform(.2, 1.0))


MOTIONS = {'held': m_held, 'oneheld': m_oneheld, 'lrl': m_lrl, 'slowopen': m_slowopen, 'drink': m_drink,
           'leavethrow': m_leavethrow, 'mix': m_mix, 'randthrow': m_randthrow, 'rand': m_rand, 'dirs': m_dirs, 'dirs2': m_dirs2, 'one': m_one, 'cross': m_cross, 'fists': m_fists_move, 'talk': m_talk,
           'talk2': m_talk2, 'slow': m_slow, 'fast': m_fast, 'stillmove': m_still_move, 'toward': m_toward, 'sideup': m_side_up,
           'loose': m_loose, 'shieldbig': m_shield_big, 'relaxed': m_relaxed, 'face': m_face, 'leave': m_leave, 'far': m_far}


def clip(motion, light='bright', skin='light', body='body_male', size=(640, 480), clutter=1, tag=None, sleeves=False, back=0.0):
    return dict(name=tag or f'{motion}-{light}-{skin}' + ('-hd' if size[0] > 640 else ''), motion=motion,
                light=light, skin=skin, body=body, size=size, clutter=clutter, sleeves=sleeves, back=back)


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
# Round 2: every direction, crossing, one hand, other distances (back = metres further than an arm), dim rooms,
# and long talking clips that must never fire.
WIDE = [
    clip('dirs'), clip('dirs', 'lamp', 'dark', 'body_female', sleeves=True), clip('dirs', 'dim', 'light', 'body_female'),
    clip('dirs', 'screen', 'light', back=.3, tag='dirs-screen-far'), clip('dirs2', 'window', 'dark'),
    clip('dirs2', 'bright', 'light', 'body_female', back=-.2, tag='dirs2-bright-near'), clip('dirs2', 'dim', 'dark', sleeves=True),
    clip('one', 'bright', 'light', 'body_female'), clip('one', 'screen', 'dark'), clip('one', 'lamp', 'light', back=.25, tag='one-lamp-far'),
    clip('cross', 'bright'), clip('cross', 'screen', 'light', 'body_female', sleeves=True),
    clip('fists', 'lamp', 'light'), clip('fists', 'dim', 'dark', 'body_female'),
    clip('talk', 'bright'), clip('talk2', 'screen', 'dark', 'body_female', sleeves=True), clip('talk', 'lamp', 'light', 'body_female', clutter=2),
]
# Training pictures for the light detector: never scored. Each name seeds its own room, camera and poses.
def _train(i):
    g = random.Random(1000 + i)
    return clip('rand', g.choice(('bright', 'lamp', 'lamp', 'screen', 'screen', 'dim', 'dim', 'window')), g.choice(('light', 'dark')),
                g.choice(('body_male', 'body_female')), (320, 240), g.choice((1, 1, 2)), f'train-{i:03d}', g.random() < .5,
                g.uniform(-.25, .4))


def _throws(i):
    g = random.Random(5000 + i)
    return clip('randthrow', g.choice(('lamp', 'lamp', 'screen', 'dim', 'dim', 'bright', 'window')), g.choice(('light', 'dark')),
                g.choice(('body_male', 'body_female')), (320, 240), g.choice((1, 2)), f'train-{i:03d}', g.random() < .5,
                g.uniform(-.25, .4))


TRAIN = [_train(i) for i in range(90)] + [_throws(i) for i in range(90, 210)]


def _seq(i):
    """Training only: whole sequences, every frame, for the judge of a whole throw."""
    g = random.Random(9000 + i)
    return clip('mix', g.choice(('bright', 'lamp', 'lamp', 'lamp', 'screen', 'screen', 'dim', 'dim', 'window')), g.choice(('light', 'dark')),
                g.choice(('body_male', 'body_female')), (480, 360), g.choice((1, 1, 2)), f'seq-{i:03d}', g.random() < .5,
                g.uniform(-.25, .4))


SEQ = [_seq(i) for i in range(96)]


def _held():
    """Never trained or tuned on: rooms, cameras, distances and seeds of their own. Scored, and only scored."""
    out = []
    for n, (motion, light, skin, body, back, sleeves, size) in enumerate((
            ('dirs', 'lamp', 'light', 'body_female', .1, False, (640, 480)), ('dirs', 'dim', 'dark', 'body_male', 0, True, (640, 480)),
            ('dirs2', 'screen', 'dark', 'body_female', -.1, True, (640, 480)), ('dirs2', 'bright', 'light', 'body_male', .2, False, (1280, 720)),
            ('one', 'dim', 'light', 'body_male', 0, False, (640, 480)), ('one', 'window', 'dark', 'body_female', .15, True, (640, 480)),
            ('fast', 'lamp', 'dark', 'body_male', 0, True, (640, 480)), ('leavethrow', 'lamp', 'light', 'body_male', 0, False, (640, 480)),
            ('held', 'screen', 'light', 'body_female', 0, False, (640, 480)), ('oneheld', 'lamp', 'light', 'body_female', 0, True, (640, 480)),
            ('lrl', 'dim', 'light', 'body_female', -.1, False, (640, 480)), ('slowopen', 'lamp', 'dark', 'body_male', 0, False, (640, 480)),
            ('drink', 'bright', 'dark', 'body_female', 0, False, (640, 480)), ('drink', 'lamp', 'light', 'body_male', .1, True, (640, 480)),
            ('talk', 'dim', 'light', 'body_male', 0, False, (640, 480)), ('talk2', 'lamp', 'dark', 'body_female', 0, True, (640, 480)),
            ('face', 'dim', 'light', 'body_female', -.15, False, (640, 480)), ('relaxed', 'lamp', 'light', 'body_male', 0, False, (640, 480)),
            ('shieldbig', 'lamp', 'light', 'body_male', 0, False, (640, 480)), ('cross', 'dim', 'dark', 'body_male', 0, True, (640, 480)))):
        out.append(clip(motion, light, skin, body, size, 1 + n % 2, f'held-{motion}-{light}-{skin}', sleeves, back))
    return out


HELD = _held()
# distance from the camera to the player's hands, in metres (the hands are .30 in front of the shoulders, the camera .84 by default)
FAR = [dict(clip('far', light, 'light', 'body_male', (1280, 720), tag=f'far-{int(d * 100):03d}-{light}', back=d + .30 - .84), fov=68, dist=d)
       for d in (.6, 2.0, 1.5, 1.0, 2.5) for light in ('bright', 'dim')]
CLIPS = {c['name']: c for c in FIRST + MORE + WIDE + TRAIN + SEQ + HELD + FAR}


def build(name):
    c = CLIPS[name]
    right, left, actions = Track('right'), Track('left'), []
    random.seed(name)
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
