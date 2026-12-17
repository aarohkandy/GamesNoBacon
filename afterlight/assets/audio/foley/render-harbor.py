"""One-shot cues for the 3D sequences. Reuses the local spot-effects renderer."""
import sys

import numpy as np

sys.dont_write_bytecode = True
from render import SR, TAU, env, render, time


def bell(s):
    # A finger's brass striker on the rim. Each mode has a second, very close
    # resonance from a minute asymmetry in the bell's turned lip.
    s.hit(.009, -.05, .29, [205, 571, 1660, 3130], .018)
    t = time(3.24)
    for hz, level, decay, split in [(146.8,.34,1.02,.94), (293.7,.85,.705,1.31),
                                    (350.1,.25,.53,1.16), (442.3,.22,.433,1.6),
                                    (588.1,.45,.558,2.47), (800.1,.13,.228,2.97),
                                    (1137.6,.159,.18,3.81), (1561.6,.091,.149,4.72),
                                    (2191.5,.084,.119,5.12)]:
        for detune, gain, pan in [(0, .67, -.15), (split,.33,.23)]:
            voice = np.sin(TAU*(hz+detune)*t) * env(t,.00173,decay)
            s.pan(.0155, level*gain*voice, pan)
    s.room(.72, .224)


def rotate(s):
    # Rope forced through a wet sheave. The spindle turns less quickly as the
    # load catches, with rivulets squeezed from the laid cord between clicks.
    s.hit(.009, -.21, .347, [112, 296, 439, 809], .031)
    t = time(.417)
    spin = TAU*np.cumsum(17.4 - 27*t + 1.72*np.sin(18*t))/SR
    strands = np.maximum(0, np.sin(spin))**3
    grit = .37*s.noise(t,135,590) + .18*s.noise(t,720,2650) + .061*s.noise(t,3400,7300)
    flex = np.sin(14.7*spin + .48*np.sin(spin)) + .39*np.sin(29*spin)
    rub = (.34+.66*strands)*grit + .134*flex
    s.pan(.026, rub*np.sin(np.pi*t/t[-1])**.69, .083)
    for at, level in [(.078,.19),(.156,.114),(.231,.163),(.352,.31),(.375,.11)]:
        s.hit(at, .11, level, [137,385,917,1351], .038)
    for _ in range(82):
        at = .071 + s.rand.beta(1.62,2.13)*.564
        f, life = s.u(615,2083), s.u(.004,.017)
        t = time(life*6)
        skip = np.sin(TAU*f*t*(1+.054*t/life))*env(t,.00072,life)
        s.pan(at, s.u(.018,.092)*skip, s.u(-.64,.64))
    s.room(.345, .169)


def buoy(s):
    # The cylindrical float answers a short electrical ping. A second, darker
    # return from the seawall carries across the channel to the opposite ear.
    t = time(1.59)
    base = TAU*879.8*t - 1.26*np.exp(-t/.009)
    signal = .65*np.sin(base)*env(t,.0036,.216)
    signal += .49*np.sin(.5*base)*env(t,.0083,.285)
    signal += .14*np.sin(1.997*base)*env(t,.0045,.114)
    signal += .121*np.sin(1.273*base)*env(t,.012,.187)
    s.pan(.015, signal, -.196)
    s.pan(.156, signal*.217, .366)
    s.pan(.331, signal*.089, .542)
    s.hit(.021, .04, .123, [197,469,1164], .042)
    s.room(.609, .205)


def thunder(s):
    # One lightning channel heard along its length, then the lower rolling
    # reflections behind the breakwater. High frequencies decay the fastest.
    t = time(6.46)
    floor = s.noise(t, 26, 76)*.42 + s.noise(t, 72, 154)*.27
    s.pan(.03, floor*env(t,.184,1.34))
    for at, level, pan, size in [(.15,1,-.22,.56), (.23,.78,.08,.214), (.355,.57,.25,.32),
                                  (.527,.434,.52,.195), (.687,.46,.35,.425), (.972,.29,.11,.63),
                                  (1.377,.54,-.47,.54), (1.644,.28,-.64,.44),
                                  (2.14,.239,-.13,.87), (2.81,.199,.32,.82), (3.31,.138,.53,.79)]:
        t = time(size*6.27)
        head = s.noise(t,44,132)*env(t,.022,size)
        body = s.noise(t,109,319)*env(t,.011,size*.58)*.674
        crack = s.noise(t,315,1140)*env(t,.008,size*.209)*.194
        roll = s.noise(t,29,78)*env(t,.068,size*1.484)*.83
        pressure = np.sin(TAU*56*t-9*np.exp(-t/.047))*env(t,.01,.143)
        contour = .78+.22*np.sin(s.u(15,24)*t+1.46*np.sin(11*t))
        s.pan(at,(head + body + crack + roll + .57*pressure)*level*contour,pan)
    s.room(.967,.262)


def brass(s):
    # A weighty detent, the rasp of the knurled ring, a second detent locking.
    modes = [146.83, 248.94, 404.1, 754.61, 1132]
    s.hit(.006, -.23, .279, modes, .057)
    t = time(.421)
    turns = np.sin(np.pi*t/t[-1])**.67
    phase = TAU*np.cumsum(89.2+57.64*turns+2.23*np.sin(t*54))/SR
    scrape = .317*s.noise(t,116,530) + .129*s.noise(t,375,985) + .021*s.noise(t,1410,3650)
    groan = .271*np.sin(phase) + .113*np.sin(phase*2.671) + .049*np.sin(phase*3.073)
    s.pan(.015, turns*(groan+scrape*(.61+.39*np.sin(phase*.166)**4)), .062)
    for at in [.048,.082,.109,.135,.159,.182,.207,.236,.269,.31,.357]:
        s.hit(at, s.u(-.21,.21), s.u(.03,.117), modes, .027, .311)
    s.hit(.397, .17, .438, modes, .093, .24)
    s.hit(.425, .113, .193, [73.4, 187.6, 290, 451], .062, .21)
    s.room(.337, .176)


if __name__ == '__main__':
    render(bell, 141, 232)
    render(rotate, 39, 721)
    render(buoy, 81, 713)
    render(thunder, 287, 118)
    render(brass, 43, 185)
