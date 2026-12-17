"""Synthesize the three stereo field recordings. Requires numpy, scipy and ffmpeg."""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TAU = 2 * np.pi


def unit(x):
    return x / np.sqrt(np.mean(x ** 2))


def clock(seconds):
    return np.arange(round(SR * seconds)) / SR


def decay(t, attack, life):
    return (1 - np.exp(-t / attack)) * np.exp(-t / life)


def circular(signal, kernel):
    y = fftconvolve(signal, kernel)
    y[:len(kernel)-1] += y[len(signal):]
    return y[:len(signal)]


class Field:
    def __init__(self, frames, seed):
        self.n = frames * 1024  # Whole AAC frames for gapless looping.
        self.t = np.arange(self.n) / SR
        self.d = self.n / SR
        self.rng = np.random.default_rng(seed)
        self.rand = self.rng.uniform
        self.mix = np.zeros((self.n, 2))

    def gust(self, knots):
        p = self.rand(-1, 1, knots)
        return CubicSpline(np.linspace(0, self.d, knots+1), np.r_[p, p[0]],
                           bc_type="periodic")(self.t)

    def noise(self, lo, hi, n=None):
        x = self.rng.standard_normal(n or self.n)
        # Warm up the filter with the tail of the same periodic noise.
        warm = min(len(x), int(6 * SR / lo))
        sos = butter(2, [lo, hi], btype="bandpass", fs=SR, output="sos")
        return unit(sosfilt(sos, np.r_[x[-warm:], x])[warm:])

    def bed(self, lo, hi, level, width=.75):
        center = self.noise(lo, hi) * np.sqrt(1-width**2)
        for channel in self.mix.T:
            channel += level * (center + width * self.noise(lo, hi))

    def place(self, when, wave, pan):
        i = round(when * SR) % self.n
        j = min(self.n-i, len(wave))
        gains = np.sqrt([1-pan, 1+pan])
        self.mix[i:i+j] += wave[:j, None] * gains
        self.mix[:len(wave)-j] += wave[j:, None] * gains

    def knock(self, when, pan, strength, modes, life):
        t = clock(7*life)
        x = self.noise(600, 4600, len(t)) * np.exp(-t/.002)
        for k, f in enumerate(modes):
            x += np.sin(TAU*f*t) * np.exp(-t*(1+.55*k)/life) / (1+.24*k)
        self.place(when, x * strength * (1-np.exp(-t/.00033)), pan)

    def room(self, seconds, gain):
        # Directional early reflections give way to a diffuse, darker tail.
        t = clock(seconds)
        mono = self.mix.mean(axis=1)
        for ch in self.mix.T:
            ir = self.noise(130, 3300, len(t)) * decay(t, .025, seconds/7)
            ir[:round(.014*SR)] = 0
            for delay in self.rand(.016, .09, 8):
                ir[round(SR*delay)] += self.rand(-25, 25)
            ch += gain * ch.std() * unit(circular(.6*mono + .4*ch, ir))


def tide(a):
    wind = 1 + .42*a.gust(13)
    a.bed(65, 185, .14*wind, .35)
    a.bed(155, 480, .18*wind)
    a.bed(520, 1750, .067*wind)
    a.bed(1100, 4200, .031*(1+.55*a.gust(21)))

    # Reflected wakes lap at the quay. Each splash leaves rising air bubbles.
    for i in range(28):
        when = (i + a.rand(-.33, .33)) * a.d / 28
        p, vol = a.rand(-.87, .87), a.rand(.32, 1)
        t = clock(5)
        swell = decay(t, a.rand(.07, .55), a.rand(.48, .88))
        swell *= .84 + .16*np.sin(25*t + 2*np.sin(4*t))
        wash = .32*a.noise(185, 640, len(t)) + .19*a.noise(670, 3600, len(t))
        a.place(when, vol*wash*swell, p)
        for _ in range(146):
            f = a.rand(330, 2250)
            life = a.rand(.006, .022) * (500/f)**.6
            b = clock(life*6)
            bubble = np.sin(TAU*f*b*(1+.036*b/life)) * decay(b, .0006, life)
            a.place(when + a.rng.gamma(1.6, .38), vol*a.rand(.03, .32)*bubble,
                    np.clip(p + a.rand(-.22, .22), -.96, .96))

    # A distant vessel and the uneven stick-slip of a wet mooring line.
    t = clock(5)
    phase = TAU*113*t + .35*np.sin(8*t) - 6*np.exp(-t/.18)
    horn = np.sin(phase) + .48*np.sin(2.003*phase) + .14*np.sin(3.002*phase)
    a.place(24.1, .16*horn*decay(t, .28, .97), -.39)
    for when, p in [(3.5, .55), (14.9, -.73), (31.7, .54)]:
        a.knock(when, p, .6, [112, 173, 413, 712], .099)
        for j in range(3):
            t = clock(.82)
            phase = TAU*a.rand(230, 365)*t + 8*np.sin(15*t) + .4*np.sin(103*t)
            rope = np.sin(phase) + .52*np.sin(2*phase) + .1*np.sin(5*phase)
            grip = (.5 + .5*np.sin(193*t + 7*np.sin(17*t)))**2
            a.place(when + .18*j, .43*rope*grip*decay(t, .03, .13), p)
    a.room(1.95, .22)


def rain(a):
    spray = 1 + .25*a.gust(17) + .055*a.gust(99)
    a.bed(115, 510, .19*spray, .45)
    a.bed(420, 1780, .18*spray)
    a.bed(1540, 4500, .12*spray)
    a.bed(4100, 12100, .061*spray, .95)

    # A veil of small impacts on copper flashing, at different distances.
    for _ in range(16):
        t = clock(.091)
        f = a.rand(750, 3900)
        hit = a.noise(1450, 10500, len(t))*decay(t, .00022, .003)
        hit += .48*np.sin(TAU*t*f)*decay(t, .00045, .012)
        hit += .25*np.sin(TAU*t*1.67*f)*decay(t, .00019, .007)
        spots = a.rng.integers(0, a.n, round(a.d*a.rand(14, 35)))
        impulses = np.zeros(a.n)
        impulses[spots] = spray[spots]*a.rand(.07, .47, len(spots))
        a.place(0, circular(impulses, hit), a.rand(-.91, .91))

    # Larger drops, then delayed, rolling thunder from across the basin.
    for i in range(205):
        edge = a.rng.choice([.84, 1, 1.24])
        modes = np.array([468, 769, 1381, 2116, 3307]) * edge
        a.knock(a.rand(0, a.d), a.rand(-.95, .95), a.rand(.08, .42), modes, .018)
    for when, volume in [(6.2, 1), (26.35, .55)]:
        for j in range(6):
            t = clock(7)
            thunder = a.noise(35, 112, len(t)) + .32*a.noise(98, 240, len(t))
            wave = decay(t, a.rand(.05, .36), a.rand(.8, 1.46))
            a.place(when + j*.49 + a.rand(-.2, .2), volume*thunder*wave*.62,
                    a.rand(-.55, .55))
    a.room(1.1, .19)


def pump(a):
    # Both the slow cam and the geared rotor complete whole cycles.
    t = a.t
    cam = TAU*17*t/a.d + .28*np.sin(TAU*3*t/a.d)
    shaft = TAU*round(23.4*a.d)*t/a.d + .6*np.sin(cam) + .29*a.gust(36)
    stroke = (.5 + .5*np.cos(cam))**2
    motor = .38*np.sin(2*shaft) + .2*np.sin(3*shaft) + .12*np.sin(6*shaft)
    motor += .068*np.sin(9*shaft) + .035*np.sin(17*shaft)
    a.place(0, motor*(.55+.36*stroke), -.14)
    a.bed(52, 117, .125 + .082*stroke, .45)
    a.bed(210, 485, .078 + .1*stroke)
    a.bed(610, 1540, .04 + .085*(1-stroke))
    a.bed(1900, 4550, .031*(1+.7*a.gust(19)))
    for i in range(17):
        when = i*a.d/17 + a.rand(-.028, .028)
        p = a.rand(.22, .53)
        a.knock(when, p, a.rand(.34, .65), [64, 114, 230, 520], .115)
        a.knock(when+.93, -.58, a.rand(.15, .36), [245, 482, 883, 2024], .047)
        t = clock(1.26)
        air = a.noise(490, 1660, len(t)) + .47*a.noise(1650, 6300, len(t))
        a.place(when+.92, a.rand(.12, .27)*air*decay(t, .029, .18), -.52)
    for when in [4.39, 16.21, 23.93]:
        t = clock(3.3)
        steam = a.noise(900, 3700, len(t)) + .38*a.noise(4000, 9900, len(t))
        a.place(when, .305*steam*decay(t, .07, .54), .73)
        for j in range(4):
            a.knock(when+j*.073, .71, .7/(j+1), [390, 1014, 1540, 2640], .08)
    a.room(2.45, .38)


def ffmpeg(x, *args):
    result = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-y",
                             "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                             *args], input=x.astype("<f4").tobytes(),
                            stderr=subprocess.PIPE, check=True)
    return result.stderr.decode()


def render(scene, frames, seed):
    a = Field(frames, seed)
    scene(a)
    # Ease the codec boundary over ~1 ms in case a decoder pads the edit list.
    x = a.mix
    ramp = np.sin(np.linspace(0, np.pi/2, 48))[:, None]**2
    x[:48] *= ramp
    x[-48:] *= ramp[::-1]
    x = .17*np.tanh(x / (x.std()*5.5))
    measure = ffmpeg(x, "-af", "loudnorm=I=-22:TP=-3:print_format=json", "-f", "null", "-")
    stats = json.loads(measure[measure.rindex("{"):measure.rindex("}")+1])
    x *= 10**((-22-float(stats["input_i"]))/20)
    target = Path(__file__).with_name(scene.__name__+".m4a")
    ffmpeg(x, "-c:a", "aac", "-b:a", "144k", "-movflags", "+faststart", str(target))
    print(target.name, "%.3fs" % a.d, "peak %.1f dB" % (20*np.log10(abs(x).max())))


if __name__ == "__main__":
    render(tide, 1648, 72813)
    render(rain, 1537, 99228)
    render(pump, 1371, 41879)
