"""Offline voice pilot. Run with the model, original synthetic .pt styles and
scripts/voices.mjs output manifest.json in an isolated working directory.
Python 3.12 with kokoro-onnx 0.6.1 and ffmpeg. No network access is required.
"""
from pathlib import Path
import hashlib
import json
import math
import os
import re
import resource
import subprocess
import sys
import time
import zipfile

for option in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[option] = '1'

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

PILOT = [
    ('Sil', 'Mara Venn. Nine years'),
    ('Mara', 'That’s how my mother'),
    ('Mara', 'Eight years’ storage'),
    ('Sil', 'I remember. You wore'),
    ('Mara', 'Teo was eighteen'),
    ('Oda', 'My children live down there.'),
    ('Ines', 'I know their names.'),
    ('Oda', 'Teo. If you get the chance'),
    ('Harbor master', 'Breach expected at two thirteen.'),
    ('Teo', 'Please tell me the water on the stairs'),
    ('Teo', 'We’re down to one start'),
    ('Ines', 'Oda Venn. Fitter first class.'),
]

# A style is a linear interpolation of the documented CC0 synthetic presets.
# Use fixed timbres across scenes, with each role's own tempo and articulation.
CAST = {
    'Mara': ('af_amber', 'af_mica', .16, .951),
    'Sil': ('af_mica', 'af_amber', .19, 1.006),
    'Ines': ('af_quartz', 'am_slate', .2, .94),
    'Oda': ('af_amber', 'af_quartz', .48, .904),
    'Teo': ('am_slate', 'am_ash', .39, 1.024),
    'Harbor master': ('am_granite', 'am_ash', .18, 1.023),
}


def load_tensor(path):
    # PyTorch saves contiguous tensors as zip files. Read raw float storage
    # without running pickle or importing a second machine learning framework.
    with zipfile.ZipFile(path) as z:
        storage = [name for name in z.namelist() if name.endswith('/data/0')]
        if len(storage) != 1:
            raise ValueError(f'Unexpected tensor archive layout in {path}')
        raw = z.read(storage[0])
        if len(raw) != 510 * 256 * 4:
            raise ValueError(f'Unexpected tensor byte length in {path}: {len(raw)}')
        data = np.frombuffer(raw, dtype='<f4').reshape(510, 1, 256)
        if not np.isfinite(data).all() or data.std() < .001 or np.max(np.abs(data)) > 1000:
            raise ValueError(f'Invalid style tensor in {path}')
        return data


def speaker_styles():
    styles = {key:load_tensor(Path(key+'.pt')) for key in sorted({key for row in CAST.values() for key in row[:2]})}
    blended = {name:(1-weight)*styles[first]+weight*styles[second] for name,(first,second,weight,_) in CAST.items()}
    np.savez('styles.npz', **blended)


def session():
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    opts.add_session_config_entry('session.intra_op.allow_spinning', '0')
    opts.add_session_config_entry('session.inter_op.allow_spinning', '0')
    opts.enable_cpu_mem_arena = False
    opts.enable_mem_pattern = False
    model = ort.InferenceSession('kokoro-v1.0.onnx', opts, providers=['CPUExecutionProvider'])
    return Kokoro.from_session(model, 'styles.npz')


def pronunciation(tokenizer, text):
    normalized = text.replace('’', "'").replace('“','').replace('”','')
    phones = tokenizer.phonemize(normalized, 'en-us')
    for source, target in [('mˈɑːɹɹə', 'mˈɑːɹə'), ('tˈiːoʊ','tˈeɪoʊ'), ('ɪnˈiːz','ˈiːnɛs')]:
        phones = phones.replace(source,target)
    if re.search(r"\b(?:children|people) live\b", normalized, re.I):
        phones = phones.replace('lˈaɪv', 'lˈɪv')
    if 'with lead.' in normalized:
        phones = phones.replace('lˈiːd', 'lˈɛd')
    if 'with the bow.' in normalized:
        phones = phones.replace('bˈoʊ.', 'bˈaʊ.')
    if 'close the port' in normalized:
        phones = phones.replace('klˈoʊs', 'klˈoʊz')
    if 'close enough' in normalized:
        phones = phones.replace('klˈoʊz', 'klˈoʊs')
    if re.search(r'\bUse\b',normalized):
        phones = phones.replace('jˈuːs ', 'jˈuːz ')
    if 'used to' in normalized:
        phones = phones.replace('jˈuːzd tə', 'jˈuːs tə')
    return phones


def speed_for(key, speaker):
    slower = key in ('0e9ffc878ae63cdb','3ad941af00e7f983')
    return CAST[speaker][-1] * (.92 if slower else 1.)


def mem_mib():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1048576 if sys.platform == 'darwin' else 1024)


def encode(signal, sample_rate, dest):
    signal = np.array(signal, dtype=np.float32, copy=True).reshape(-1)
    if not np.isfinite(signal).all() or signal.std() < .001 or len(signal) < sample_rate*.2:
        raise ValueError('Bad speech output for '+str(dest))
    # Trim only overlong boundary pauses. Retain breathing room for consonants.
    active = np.flatnonzero(np.abs(signal) > .003)
    start = max(0, active[0]-round(.055*sample_rate))
    end = min(len(signal),active[-1]+round(.105*sample_rate))
    signal = signal[start:end]
    frames = signal[:len(signal)//480*480].reshape(-1,480)
    rms = np.sqrt(np.mean(frames**2,axis=1))
    voiced = float(np.sqrt(np.mean(rms[rms>rms.max()*.052]**2)))
    signal *= .108 / voiced
    signal[:80] *= np.linspace(0,1,80)
    signal[-180:] *= np.linspace(1,0,180)
    signal = np.pad(signal,(360,1000))
    args = ['ffmpeg','-hide_banner','-v','error','-nostdin','-filter_threads','1','-threads','1',
            '-f','f32le','-ar',str(sample_rate),'-ac','1','-i','-','-af',
            'highpass=f=64,acompressor=threshold=0.155:ratio=2.1:attack=12:release=135,alimiter=limit=0.81:attack=4:release=65:level=false:latency=true',
            '-ar','24000','-ac','1','-c:a','aac','-b:a','64k','-threads','1','-movflags','+faststart','-y',str(dest)]
    subprocess.run(args, input=signal.astype('<f4').tobytes(), check=True)
    duration = subprocess.check_output(['ffprobe','-loglevel','error','-show_entries','stream=duration',
                                       '-of','csv=p=0',str(dest)], text=True).strip()
    return round(float(duration),4)


def main():
    start = time.monotonic()
    manifest = json.loads(Path('manifest.json').read_text())
    root = Path('pilot')
    root.mkdir(exist_ok=True)
    speaker_styles()
    engine = session()
    loaded = time.monotonic()
    print(f'Loaded in {loaded-start:.2f}s. Peak RSS {mem_mib():.0f} MiB', flush=True)
    review, durations = [], {}
    for speaker, prefix in PILOT:
        matches = [(key,row) for key,row in manifest.items() if row['speaker']==speaker and row['text'].startswith(prefix)]
        if len(matches)!=1:
            raise ValueError(f'{speaker}: {prefix} matched {len(matches)}')
        key, row = matches[0]
        text = row['text']
        tick = time.monotonic()
        phones = pronunciation(engine.tokenizer, text)
        speed = speed_for(key, speaker)
        audio, sr = engine.create(phones, voice=speaker, speed=speed, is_phonemes=True, trim=False)
        inference = time.monotonic()-tick
        dest = root/(key+'.m4a')
        seconds = encode(audio, sr, dest)
        elapsed = time.monotonic()-tick
        durations[key] = seconds
        record = dict(id=key, speaker=speaker, text=text, seconds=seconds, phonemes=phones, speed=speed,
                      render=round(inference,3), elapsed=round(elapsed,3), rss=round(mem_mib(),1))
        review.append(record)
        print(f'{speaker:14} {key} {seconds:.2f}s in {elapsed:.2f}s, peak {mem_mib():.1f} MiB',flush=True)
        (root/'review.json').write_text(json.dumps(review,indent=2,ensure_ascii=False)+'\n')
        (root/'durations.json').write_text(json.dumps(durations,indent=2)+'\n')
        if mem_mib() > 1800:
            raise MemoryError('Approaching 2 GB voice-production cap')
    elapsed = time.monotonic()-loaded
    print(f'{len(review)} clips, {sum(durations.values()):.3f}s of audio, {elapsed:.2f}s wall, {elapsed/sum(durations.values()):.3f} RTF, peak {mem_mib():.1f} MiB',flush=True)


if __name__ == '__main__':
    main()

