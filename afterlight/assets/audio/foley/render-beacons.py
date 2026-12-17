"""Rebuild the ferry horn and Oda's brass lantern. Requires numpy, scipy, ffmpeg."""
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt, oaconvolve

SR = 44100
ROOT = Path(__file__).parent
rng = np.random.default_rng(1907)


def clock(seconds):
    return np.arange(round(SR*seconds))/SR


def air(t, lo, hi):
    sos = butter(2, [lo, hi], btype='bandpass', fs=SR, output='sos')
    noise = sosfilt(sos, rng.standard_normal(len(t)))
    return noise/noise.std()


def wave(hz):
    return np.cumsum(hz) * (2*np.pi/SR)


def envelope(t, onset, decay):
    return (1-np.exp(-t/onset)) * np.exp(-t/decay)


def put(buffer, time, signal, pan):
    i = round(time*SR)
    count = min(len(buffer)-i, len(signal))
    buffer[i:i+count] += signal[:count,None] * np.array([1-pan,1+pan])


def space(buffer, scale, tail):
    for ch in range(2):
        t = clock(tail * 4)
        ir = air(t,160,2450) * np.minimum(1, np.maximum(0,t-.04)*32) * np.exp(-t/tail)
        ir *= scale / np.linalg.norm(ir)
        buffer[:,ch] += oaconvolve(buffer[:,ch], ir)[:len(buffer)]


def horn():
    buffer = np.zeros((round(4.5*SR),2))
    # Two mismatched bronze bells fed by the same compressor.
    for i, frequency in enumerate([109.65, 146.86]):
        t = clock(2.41)
        gust = .0005*air(t, 3, 22)
        opening = 1-np.exp(-t/ (.088+.041*i))
        release = np.maximum(0, t-(1.59-.026*i))
        pressure = opening * np.exp(-release/.151)
        phase = wave(frequency*(.947+.053*opening + gust - .025*release + .0012*np.sin(17*t)))
        tone = np.zeros_like(t)
        for k, level in enumerate([.54,1,.72,.48,.21,.13,.081,.043,.026,.014],1):
            tone += level * np.sin(k * phase + rng.uniform(-.3,.3)) * pressure ** (1+k*.11)
        tone += pressure*(.093*air(t,245,820) + .035*air(t,700,2800))
        tone += .034*air(t,180,600)*envelope(t,.021,.21)
        tone = .56*np.tanh(.78*tone)
        put(buffer,.08+.046*i, tone, -.082+i*.12)
        for delay, pan, level in [(.198,-.3,.28),(.342,.52,.18),(.598,-.21,.127),(.872,.38,.061)]:
            put(buffer, delay+.047*i, tone*level, pan)
    space(buffer,.25,.54)
    return buffer


def lantern():
    buffer = np.zeros((round(3.62*SR),2))
    # Brass hasp, escapement and the catch opening against its spring.
    for onset, gain, color in [(.017,.72,1.),(.084,.31,1.24),(.192,.48,.79),(.225,.18,1.04)]:
        t = clock(.45)
        sound = .4*air(t,900,6800)*envelope(t,.0004,.006)
        sound += .54*air(t,210,850)*envelope(t,.001,.018)
        for freq, level, decay in [(297,.6,.03),(917,.28,.061),(1598,.27,.07),(2380,.24,.088),(4073,.104,.071)]:
            sound += level*np.sin(t*freq*color*2*np.pi) * envelope(t,.0015,decay)
        put(buffer,onset,gain*sound,rng.uniform(-.18,.18))
    # The rotor takes up slack, then catches. Motor teeth mesh at 11 times shaft speed.
    t = clock(2.71)
    speed = 5.2+21*(1-np.exp(-t/.375)) + .21*np.sin(23*t)
    shaft = wave(speed)
    turning = (.1*np.sin(shaft*5)+.067*np.sin(shaft*11)+.024*np.sin(shaft*22))*(1+.26*np.sin(shaft))
    turning += (.19*air(t,80,550)+.047*air(t,800,4100))*(.36+.64*np.maximum(0,np.sin(shaft))**6)
    turning *= envelope(t,.073,1.24)*np.minimum(1,(2.71-t)*1.52)
    put(buffer,.204,turning,-.16)
    t = clock(2.87)
    # Resonances in the glass slide into tune at the end of the wind-up.
    for index, (frequency, level, decay) in enumerate([(584.2,.29,.63),(877.4,.17,.73),(1186.2,.088,.49),(1911.6,.041,.24)]):
        phase = wave(frequency*(1-.018*np.exp(-t/.078) + .00043*np.sin(16*t)))
        signal = (np.sin(phase) + .43*np.sin(phase*1.0035)) * envelope(t,.039,decay)
        put(buffer,.592+.018*index,level*signal,(index-1)*.2)
    space(buffer,.083,.291)
    return buffer


def render(name, buffer):
    buffer[:40] *= np.linspace(0,1,40)[:,None]
    buffer[-3200:] *= np.linspace(1,0,3200)[:,None]
    data = np.tanh(buffer*.93).astype('f').tobytes()
    base = ['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(SR),'-ac','2','-i','-']
    cmd = base + ['-af','ebur128=peak=true','-f','null','-']
    output = subprocess.run(cmd, input=data, capture_output=True, check=True).stderr.decode().split('Summary:')[-1]
    loud = float(re.search(r'I:\s+([-\d.]+) LUFS',output)[1])
    peak = float(re.search(r'Peak:\s+([-\d.]+) dBFS',output)[1])
    adjust = min(-20.0-loud,-3.6-peak)
    print(name, 'LUFS', loud+adjust, 'dBTP', peak+adjust)
    cmd = base + ['-v','error','-af',f'volume={adjust}dB','-c:a','aac','-b:a','160k',
                  '-movflags','+faststart','-y',str(ROOT / (name+'.m4a'))]
    subprocess.run(cmd, input=data, check=True)


if __name__ == '__main__':
    render('horn', horn())
    render('lantern', lantern())
