"""Original boat layers. Run with Python 3, numpy, scipy, and ffmpeg."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TAU = 2*np.pi


def clock(seconds):
    return np.arange(round(seconds*SR))/SR


def env(t, rise, decay):
    return (1-np.exp(-t/rise))*np.exp(-t/decay)


def circular(x, kernel):
    y = fftconvolve(x, kernel)
    y[:len(kernel)-1] += y[len(x):]
    return y[:len(x)]


class Loop:
    def __init__(self, frames, seed):
        self.n = frames*1024
        self.t = np.arange(self.n)/SR
        self.d = self.n/SR
        self.rng = np.random.default_rng(seed)
        self.u = self.rng.uniform
        self.bus = np.zeros((self.n, 2))

    def drift(self, count):
        points = self.u(-1, 1, count)
        return CubicSpline(np.linspace(0, self.d, count+1), np.r_[points, points[0]],
                           bc_type="periodic")(self.t)

    def noise(self, lo, hi, n=None):
        x = self.rng.standard_normal(n or self.n)
        # Recycle the tail through the filter to establish periodic state.
        warm = min(len(x), int(8*SR/lo))
        sos = butter(2, [lo, hi], btype="bandpass", fs=SR, output="sos")
        y = sosfilt(sos, np.r_[x[-warm:], x])[warm:]
        return y/y.std()

    def bed(self, lo, hi, gain, width=.8):
        center = self.noise(lo, hi)*np.sqrt(1-width**2)
        for ch in self.bus.T:
            ch += gain*(center+width*self.noise(lo, hi))

    def add(self, x, pan, when=0):
        i = round(when*SR) % self.n
        k = min(self.n-i, len(x))
        gains = np.sqrt([1-pan, 1+pan])
        self.bus[i:i+k] += x[:k, None]*gains
        self.bus[:len(x)-k] += x[k:, None]*gains


def diesel(a):
    # Four-stroke straight six. A whole number of combustion and prop cycles
    # keeps both crank angle and blade angle continuous across the edit.
    crank = 294*a.t/a.d + .038*a.drift(9) + .008*a.drift(45)
    load = 1 + .085*a.drift(10) + .043*a.drift(41)
    firings = np.interp(np.arange(882)/3, crank, a.t)
    # Invert the phase modulo the period, including cylinder 1 at the seam.
    if crank[0] > 0:
        firings[0] = np.interp(294, np.r_[crank, 294+crank[0]], np.r_[a.t, a.d])
    t = clock(.166)
    for c, torque in enumerate([1, .78, .99, .86, 1.06, .92]):
        times = firings[c::6] + a.u(-.00044, .00044, 147)
        idx = np.rint(times*SR).astype(int) % a.n
        train = np.zeros(a.n)
        train[idx] = torque*load[idx]*a.u(.9, 1.1, 147)
        # Pressure wave through the block, the exhaust elbow and a valve tap.
        block = np.sin(TAU*(72+c*.8)*t-.64*np.exp(-t/.0021))*env(t, .00047, .013)
        block += .47*np.sin(TAU*(128+c)*t)*env(t, .00031, .0086)
        block += .26*np.sin(TAU*193*t)*env(t, .00015, .0067)
        a.add(circular(train, block), -.18 + .042*c)
        exhaust = a.noise(175, 650, len(t))*env(t, .0009, .0078)
        exhaust += .55*np.sin(TAU*(303+9*c)*t)*env(t, .00023, .009)
        a.add(circular(train, exhaust)*.23, .32, .008)
        valve = a.noise(1150, 3640, len(t))*env(t, .00026, .0023)
        valve += .5*np.sin(TAU*(811+54*c)*t)*env(t, .00011, .004)
        a.add(circular(train, valve)*.108, -.43+.14*c, .0024)
    # The 7:3 reduction gear drives a three-blade screw.
    blade = TAU*crank*9/7
    prop = .092*np.sin(blade) + .15*np.sin(2*blade) + .064*np.sin(3*blade)
    a.add(prop*(1+.16*a.drift(15)), .02)
    a.bed(43, 110, .078*(1+.5*np.cos(blade)), .34)
    a.bed(110, 440, .1*load*(1+.29*np.sin(TAU*crank)), .61)
    a.bed(560, 1230, .044*load)
    a.bed(1470, 3910, .025*load)
    # A distant turbo spool is mostly air passing through the compressor.
    a.bed(1240, 1490, .018*(1+.32*a.drift(12)))
    a.add(.012*np.sin(TAU*crank*62 + 2*a.drift(57)), -.35)
    # Cabinet reflections are short and asymmetric in the engine well.
    mono = a.bus.mean(axis=1)
    for delay, gain, p in [(.0037, .14, .68), (.0072, -.093, -.49), (.0181, .067, .51)]:
        a.add(gain*mono, p, delay)
    # The rubber mounts isolate the lowest order. Keep enough block and
    # valve detail to carry the engine on small speakers at low throttle.
    response = np.interp(np.fft.rfftfreq(a.n, 1/SR),
                         [0, 30, 45, 85, 120, 300, 700, 4000, 11000, 17000],
                         [0, .34, .47, .45, 1.06, 1.06, 1.31, 1.42, .9, .08])
    for ch in a.bus.T:
        ch[:] = np.fft.irfft(np.fft.rfft(ch)*response)


def wind(a):
    front = 1 + .38*a.drift(7) + .17*a.drift(21) + .058*a.drift(63)
    eddy = 1 + .24*a.drift(33) + .067*a.drift(104)
    a.bed(46, 143, .33*front, .54)
    a.bed(125, 418, .34*front*eddy, .76)
    a.bed(371, 990, .21*front*eddy)
    a.bed(860, 2320, .146*front**1.55, .9)
    a.bed(2170, 7100, .075*front**1.69, .94)
    # Narrow, wandering strips of wind across the rails and cabin edges.
    for i, p in enumerate([-.77, .68]):
        air = a.noise(33, 71)
        phase = TAU*round(a.d*(381+i*149))*a.t/a.d + 31*a.drift(15)
        a.add(.125*air*np.sin(phase)*np.maximum(0, front-.4)**1.7, p)
        a.add(.053*a.noise(935, 1270)*np.maximum(0, a.drift(9)), -p)


def wake(a):
    roll = 1 + .19*a.drift(11) + .09*a.drift(43)
    a.bed(73, 232, .134*roll, .48)
    a.bed(213, 770, .175*roll)
    a.bed(690, 2060, .142*roll, .89)
    a.bed(1570, 4540, .107*roll, .9)
    a.bed(3860, 9940, .055*roll, .96)
    t = clock(1.95)
    for j in range(28):
        when = (j+a.u(-.3, .3))*a.d/28
        side = (-1)**j*a.u(.52, .87)
        force = a.u(.58, 1.13)
        # The first pressure front strikes the chine. Whitewater follows.
        shove = a.noise(71, 246, len(t))*env(t, .037, .173)
        sheet = a.noise(385, 1930, len(t))*env(t, .077, .326)
        foam = a.noise(1590, 7310, len(t))*env(t, .142, .36)
        ripple = .79 + .21*np.sin(a.u(43, 69)*t + 6*np.sin(9*t))
        a.add(force*(.48*shove + .45*sheet + .26*foam)*ripple, side, when)
        # Bubbles contract as they reach the surface, raising their pitch.
        for _ in range(161):
            f = a.u(302, 2470)
            life = a.u(.006, .024)*(500/f)**.65
            b = clock(7*life)
            bubble = np.sin(TAU*f*b*(1+.048*b/life))*env(b, .00041, life)
            p = np.clip(side+a.u(-.29, .29), -.98, .98)
            a.add(force*a.u(.032, .248)*bubble, p, when+a.rng.gamma(2.2, .138))


def loudness(x):
    proc = subprocess.run(["ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(SR),
                           "-ac", "2", "-i", "-", "-af", "loudnorm=I=-21:TP=-3:print_format=json",
                           "-f", "null", "-"], input=x.astype("<f4").tobytes(),
                          stderr=subprocess.PIPE, check=True)
    log = proc.stderr.decode()
    stats = json.loads(log[log.rindex("{"):log.rindex("}")+1])
    return float(stats["input_i"]), float(stats["input_tp"])


def render(layer, frames, seed):
    a = Loop(frames, seed)
    layer(a)
    assert np.isfinite(a.bus).all()
    # Put the codec edit at a quiet crossing without dipping the loop volume.
    energy = (a.bus**2).sum(axis=1)
    seam = np.argmin(energy+np.roll(energy, 1)+circular(energy, np.ones(72)/72))
    x = np.roll(a.bus, -seam, axis=0)
    x = .56*np.tanh(x/(5*x.std()))
    x *= 10**((-20.86-loudness(x)[0])/20)
    target = str(Path(__file__).with_name(layer.__name__+".m4a"))
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR),
                    "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "160k", "-movflags",
                    "+faststart", target], input=x.astype("<f4").tobytes(), check=True)
    pcm = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", target, "-f", "f32le", "-"])
    decoded = np.frombuffer(pcm, dtype="<f4").reshape(-1, 2)
    level, peak = loudness(decoded)
    jump = np.max(np.abs(decoded[0]-decoded[-1]))
    print("%s   %.3fs   %.2f LUFS   %.2f dBTP   seam %.5f" % (layer.__name__, a.d, level, peak, jump))
    assert decoded.shape == x.shape and abs(level+21) < .4 and peak <= -3
    assert jump < np.percentile(np.abs(np.diff(decoded, axis=0)), 95)


if __name__ == "__main__":
    render(diesel, 593, 6803)
    render(wind, 653, 6271)
    render(wake, 515, 2493)
