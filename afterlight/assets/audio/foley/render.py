"""Original Afterlight spot effects. Run with Python 3, numpy, scipy and ffmpeg."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TAU = 2*np.pi


def time(seconds):
    return np.arange(round(seconds*SR))/SR


def env(t, rise, decay):
    return (1-np.exp(-t/rise))*np.exp(-t/decay)


def band(x, low, high):
    y = sosfilt(butter(2, [low, high], btype="bandpass", fs=SR, output="sos"), x)
    return y/np.std(y)


class Spot:
    def __init__(self, frames, seed):
        self.bus = np.zeros((frames*1024, 2))
        self.rand = np.random.default_rng(seed)
        self.u = self.rand.uniform

    def noise(self, t, low, high):
        return band(self.rand.standard_normal(len(t)), low, high)

    def pan(self, at, wave, p=0):
        i = round(at*SR)
        dest = self.bus[i:i+len(wave)]
        dest += wave[:len(dest), None]*np.sqrt([1-p, 1+p])

    def hit(self, at, p, level, freqs, life, hardness=.5):
        t = time(min(life*7, len(self.bus)/SR-at))
        x = hardness*self.noise(t, 850, 5400)*np.exp(-t/.0021)
        for k, f in enumerate(freqs):
            x += np.sin(TAU*f*t)*np.exp(-t*(1+.47*k)/life)/(1+.31*k)
        self.pan(at, level*x*(1-np.exp(-t/.00043)), p)

    def room(self, length, level):
        mono = self.bus.mean(axis=1)
        t = time(length)
        for ch in self.bus.T:
            ir = self.noise(t, 130, 3200)*env(t, .016, length/7.3)
            ir[:320] = 0
            for delay in self.u(.01, .05, 6):
                ir[round(delay*SR)] += self.u(-19, 19)
            wet = fftconvolve(mono, ir)[:len(ch)]
            ch += wet*level*mono.std()/wet.std()


def radio(s):
    s.hit(.018, -.1, .5, [290, 573, 1570, 2861], .018)
    t = time(.715)
    static = s.noise(t, 390, 2850) + .43*s.noise(t, 2050, 4190)
    # A narrow pilot tone and an unstable, hard-limited receiver amplifier.
    chirp = np.sin(TAU*1320*t - 3*np.exp(-t/.009))*env(t, .009, .042)
    fade = np.interp(t, [0, .012, .064, .16, .36, .55, .605, .623, .663, .715],
                    [0, 1, .41, .65, .51, .29, .23, 1, .65, 0])
    crackle = np.zeros_like(t)
    for _ in range(170):
        i = s.rand.integers(0, len(t)-460)
        burst = s.rand.standard_normal(460)*s.u(.16, 2.6)
        crackle[i:i+460] += burst*np.exp(-t[:460]/s.u(.00015, .0038))
    fizz = np.tanh(.45*static + .36*band(crackle, 520, 3220))
    flutter = np.interp(t, t[::250], s.u(.28, 1, len(t[::250])))
    s.pan(.039, fade*flutter*band(fizz, 370, 3090)*.47 + chirp*.58)
    s.hit(.728, .1, .43, [256, 734, 2130], .022)
    s.hit(.765, -.1, .14, [402, 1330], .015)
    s.room(.21, .11)


def phone(s):
    # An oscillating clapper alternates between two inharmonic brass bells.
    bells = ([782, 788, 1217, 2024, 3048, 4097], [945, 949, 1540, 2432, 3502, 4770])
    for start, count in [(.064, 16), (.816, 15)]:
        s.hit(start-.04, -.08, .6, [105, 285, 471], .049)
        for j in range(count):
            at = start + .0261*j + s.u(-.0011, .0011)
            p = .24 if j%2 else -.24
            t = time(1.1)
            x = .57*s.noise(t, 600, 4000)*env(t, .0002, .002)
            for k, f in enumerate(bells[j%2]):
                phase = TAU*f*t + s.u(-.18, .18)
                x += np.sin(phase)*env(t, .00065, .175/(1+.22*k))/(1+.46*k)
            s.pan(at, s.u(.34, .55)*x, p)
            s.hit(at, p, .32, [228, 529], .011)
        s.hit(at+.041, 0, .51, [108, 225, 561], .049)
    s.room(.68, .25)


def door(s):
    # Loose ratchet, drag against a corroded guide, then steel hitting its stop.
    latch = [184, 352, 645, 1134, 1910]
    s.hit(.024, -.32, .59, latch, .071)
    s.hit(.121, -.2, .78, [93, 155, 370, 928], .106)
    t = time(.874)
    weight = np.maximum(0, np.sin(np.pi*t/t[-1]))**.78
    phase = TAU*(81*t+32*t*t-23*t**3) + 1.52*np.sin(21*t) + .18*np.sin(141*t)
    groan = np.sin(phase) + .47*np.sin(2.04*phase) + .19*np.sin(5.17*phase)
    grit = .24*s.noise(t, 113, 850) + .078*s.noise(t, 1320, 3420)
    grip = .42 + .58*np.sin(55*t+2*np.sin(13*t))**4
    s.pan(.108, weight*(grit*grip + .24*groan), -.16)
    for j in range(29):
        s.hit(.17 + .026*j + s.u(0, .01), .19, s.u(.017, .12), latch, .029)
    s.hit(.936, .15, .65, [135, 309, 961, 2140], .062)
    s.hit(.958, .09, 1.18, [58, 103, 177, 385, 817, 1523], .176, .31)
    t = time(.72)
    s.pan(.967, s.noise(t, 41, 176)*env(t, .005, .107)*.74)
    for at, level in [(1.031, .52), (1.095, .18), (1.286, .79), (1.361, .32)]:
        s.hit(at, .34, level, latch, .078)
    s.room(.86, .38)


def splash(s):
    # A low pressure front, a fan of spray, then bubbles and falling droplets.
    t = time(1.42)
    s.pan(.017, s.noise(t, 51, 158)*env(t, .024, .143)*.86)
    for p in [-.68, .02, .6]:
        body = s.noise(t, 183, 760)*env(t, .058, .205)*.46
        sheet = s.noise(t, 590, 3530)*env(t, .078, .27)*.31
        spray = s.noise(t, 2800, 8110)*env(t, .11, .29)*.106
        ripples = .74 + .26*np.sin(s.u(45, 75)*t+3*np.sin(29*t))
        s.pan(s.u(.028, .073), ripples*(body + sheet + spray), p)
    for _ in range(1250):
        at = .035 + s.rand.gamma(2.1, .172)
        if at > 1.68:
            continue
        f = s.u(370, 2650)
        life = s.u(.006, .021)*(600/f)**.65
        t = time(life*6)
        bubble = np.sin(TAU*f*t*(1+.046*t/life))*env(t, .00066, life)
        droplet = .54*s.noise(t, 1240, 6900)*env(t, .00022, .0016)
        width = min(.92, .18 + at*1.5)
        s.pan(at, (bubble+droplet)*s.u(.024, .237), s.u(-width, width))
    s.room(.48, .19)


def measure(x):
    proc = subprocess.run(["ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(SR),
                           "-ac", "2", "-i", "-", "-af", "loudnorm=I=-20:TP=-3:print_format=json",
                           "-f", "null", "-"], input=x.astype("<f4").tobytes(),
                          stderr=subprocess.PIPE, check=True)
    log = proc.stderr.decode()
    stats = json.loads(log[log.rindex("{"):log.rindex("}")+1])
    return float(stats["input_i"]), float(stats["input_tp"])


def render(effect, frames, seed):
    s = Spot(frames, seed)
    effect(s)
    x = s.bus
    x[-2880:] *= np.linspace(1, 0, 2880)[:, None]**2
    assert np.isfinite(x).all() and x.std() > 0
    x *= .08/x.std()
    x = .52*np.tanh(x/.52)
    x *= 10**((-19.91-measure(x)[0])/20)
    path = str(Path(__file__).with_name(effect.__name__+".m4a"))
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR),
                    "-ac", "2", "-i", "-", "-c:a", "aac", "-b:a", "160k", "-movflags",
                    "+faststart", path], input=x.astype("<f4").tobytes(), check=True)
    pcm = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "f32le", "-"])
    decoded = np.frombuffer(pcm, dtype="<f4").reshape(-1, 2)
    loudness, peak = measure(decoded)
    print("%s   %.3fs   %.2f LUFS   %.2f dBTP" % (effect.__name__, len(decoded)/SR, loudness, peak))
    assert decoded.shape == x.shape and abs(loudness+20) < .5 and peak <= -3


if __name__ == "__main__":
    render(radio, 41, 7613)
    render(phone, 93, 3621)
    render(door, 85, 1761)
    render(splash, 83, 5190)
