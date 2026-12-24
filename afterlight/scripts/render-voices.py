"""Generate optional, fully offline Afterlight recordings. See voice-sources.md."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import resource
import subprocess
import sys
import time
import zipfile

# Configure numerical libraries before importing them. One CPU session serves all lines.
for option in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[option] = "1"

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

# Synthetic style A, style B, weight of B, and natural speaking rate.
CAST = {
    'Mara': ('af_amber', 'af_mica', .16, .951),
    'Sil': ('af_mica', 'af_amber', .19, 1.006),
    'Ines': ('af_quartz', 'am_slate', .2, .94),
    'Oda': ('af_amber', 'af_quartz', .48, .904),
    'Teo': ('am_slate', 'am_ash', .39, 1.024),
    'Harbor master': ('am_granite', 'am_ash', .18, 1.023),
    'Watchman': ('am_granite', 'am_slate', .45, .983),
    'Mrs Pike': ('af_quartz', 'af_amber', .48, .917),
    'Porter': ('am_ash', 'am_slate', .21, .973),
    'Girl': ('af_quartz', 'af_mica', .28, 1.031),
    'Bride': ('af_mica', 'af_quartz', .45, .91),
    'Clerk': ('af_amber', 'af_quartz', .27, 1.026),
    'Nurse': ('af_amber', 'af_mica', .37, .971),
    'Pilot station': ('am_slate', 'am_granite', .18, 1.057),
    'Bram, market porter': ('am_ash', 'am_granite', .36, .978),
    'Gatekeeper': ('am_granite', 'am_slate', .27, 1.024),
    'Magistrate': ('am_granite', 'am_ash', .44, .941),
    'Hill keeper': ('af_mica', 'am_slate', .18, .949),
    'Attendant': ('am_slate', 'am_ash', .14, .931),
    'Old man': ('am_ash', 'am_granite', .23, .9),
    'Trader': ('af_mica', 'af_amber', .34, 1.058),
    'Courier': ('af_amber', 'af_quartz', .48, .904),
    'Keeper': ('am_granite', 'am_ash', .56, 1.013),
    'Hospital porter': ('am_slate', 'am_granite', .39, .978),
    'Bridge warden': ('am_ash', 'am_slate', .53, 1.038),
    'Aboard the Mercy': ('af_quartz', 'af_mica', .51, .964),
}
CAST['Night clerk'] = CAST['Clerk']
PRINCIPALS = {"Sil", "Teo", "Mara", "Ines", "Oda"}
CHECKSUMS = {
    "kokoro-v1.0.onnx": "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5",
    "af_amber.pt": "471daa9809de3f45de5076b245db331a7fc87a306fe3400cd3356a67fc5744b2",
    "af_mica.pt": "3f7ecf859dddcc64e3d04bb4c5d0d99751c991bcd864a3019abbeaf6ba68c6a3",
    "af_quartz.pt": "cf6c844943e5f6a91f44ea5b116b7c00a971c87bfc713a8bbdd1faedf819ea1c",
    "am_ash.pt": "7c4c6447d1fb456f91daf4cd9eb788cb1f65d8d38e524862be1ba9e13e4fff2f",
    "am_granite.pt": "9d564d9fda369753e96216fe306d132286b05eea342b4378fff6399443ef4544",
    "am_slate.pt": "c3a56146ae166f1754a67873734fe70df71a78803c9fea87e68c055ff6946ffd",
}


def verify_assets():
    for name, digest in CHECKSUMS.items():
        with open(name, "rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError(f"Unexpected model or style data in {name}")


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
    names = {key for row in CAST.values() for key in row[:2]}
    styles = {key: load_tensor(Path(key + ".pt")) for key in sorted(names)}
    blended = {name: (1-weight) * styles[first] + weight * styles[second]
               for name, (first, second, weight, _) in CAST.items()}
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
    if 'to the quay.' in normalized:
        phones = re.sub(r'kw?ˈeɪ\.', 'kˈiː.', phones)
    return phones


def speed_for(key, speaker):
    slower = key in ('0e9ffc878ae63cdb','3ad941af00e7f983')
    return CAST[speaker][-1] * (.92 if slower else 1.)


def mem_mib():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1048576 if sys.platform == 'darwin' else 1024)


def encode(signal, sample_rate, dest):
    signal = np.array(signal, dtype=np.float32, copy=True).reshape(-1)
    if len(signal) < sample_rate * .2 or not np.isfinite(signal).all() or signal.std() < .001:
        raise ValueError('Bad speech output for '+str(dest))
    # Trim only overlong boundary pauses. Retain breathing room for consonants.
    active = np.flatnonzero(np.abs(signal) > .003)
    if not active.size:
        raise ValueError(f"No audible speech for {dest}")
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


def atomic(path, value):
    tmp = path.with_suffix('.part')
    tmp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
    tmp.replace(path)


def decode(path, duration, text):
    # Inspect the compressed result, including the codec's reconstruction peaks.
    args = ['ffmpeg','-hide_banner','-nostats','-threads','1','-filter_threads','1','-i',str(path),'-af',
            'ebur128=peak=true','-ac','1','-ar','24000','-f','f32le','-']
    result = subprocess.run(args, check=True, capture_output=True)
    raw = np.frombuffer(result.stdout, dtype='<f4')
    summary = result.stderr.decode().split('Summary:')[-1]
    lufs = float(re.search(r'I:\s+([-\d.inf]+) LUFS', summary)[1])
    peak = float(re.search(r'Peak:\s+([-\d.inf]+) dBFS', summary)[1])
    clipped = int(np.count_nonzero(np.abs(raw) >= 1.0))
    if (abs(len(raw) / 24000 - duration) > .075 or not np.isfinite(raw).all()
            or raw.std() < .001 or clipped or not np.isfinite([lufs, peak]).all()):
        raise ValueError(f'Unusable audio {path} RMS {raw.std()} clipped samples {clipped}')
    words = len(re.findall(r"[\w]+(?:[’'][\w]+)*",text))
    wpm = round(60*words/duration,1)
    flags = []
    if wpm > 256 or (wpm < 85 and words >= 5):
        flags.append("pace")
    if duration > max(5, .87 * words) or duration < .48:
        flags.append("duration")
    if peak > -.6:
        flags.append("peak")
    if lufs < -27 or lufs > -17:
        flags.append("level")
    activity = np.abs(raw)>.009
    first = int(np.argmax(activity))/24000
    tail = int(np.argmax(activity[::-1]))/24000
    if max(first, tail) > .39:
        flags.append("padding")
    return dict(peak=peak,lufs=lufs,wpm=wpm,clipped=clipped,flags=flags)


def rank(item):
    _, line = item
    opening = any(not spot["scene"].startswith(("pump-", "spire-", "ferry-"))
                  for spot in line["uses"])
    return not opening, line["speaker"] not in PRINCIPALS


def render(engine, key, row, output):
    speaker, text = row["speaker"], row["text"]
    report = output / "reports" / (key + ".json")
    path = output / (key + ".m4a")
    speed = speed_for(key, speaker)
    phones = pronunciation(engine.tokenizer, text)
    if report.is_file() and path.is_file():
        saved = json.loads(report.read_text())
        if (saved["text"], saved["speaker"], saved["phonemes"], saved["speed"], saved["bytes"]) == (
                text, speaker, phones, speed, path.stat().st_size):
            return saved

    start = time.monotonic()
    signal, rate = engine.create(phones, voice=speaker, speed=speed, is_phonemes=True, trim=False)
    temporary = output / (key + ".working.m4a")
    seconds = encode(signal, rate, temporary)
    metrics = decode(temporary, seconds, text)
    temporary.replace(path)
    record = dict(id=key, speaker=speaker, text=text, phonemes=phones, speed=speed,
                  seconds=seconds, elapsed=round(time.monotonic() - start, 3), rss=round(mem_mib(), 1),
                  bytes=path.stat().st_size, **metrics)
    atomic(report, record)
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, nargs="+")
    parser.add_argument("--output", type=Path, default=Path("full"))
    parser.add_argument("--seconds", type=float, default=2700, help="Finish the current clip, then stop")
    args = parser.parse_args()

    if os.getpriority(os.PRIO_PROCESS, 0) < 15:
        os.setpriority(os.PRIO_PROCESS, 0, 15)
    start = time.monotonic()
    manifest = {}
    for path in args.manifest:
        for key, line in json.loads(path.read_text()).items():
            if key in manifest and manifest[key] != line:
                raise ValueError(f"Conflicting records for {key} in {path}")
            manifest[key] = line
    missing = set(line["speaker"] for line in manifest.values()) - CAST.keys()
    if missing:
        raise ValueError(f"Uncast roles: {sorted(missing)}")
    if any(not re.fullmatch("[0-9a-f]{16}", key) for key in manifest):
        raise ValueError("Invalid dialogue ID in manifest")
    verify_assets()
    speaker_styles()
    engine = session()
    (args.output / "reports").mkdir(parents=True, exist_ok=True)
    index = args.output / "durations.json"
    catalog = json.loads(index.read_text()) if index.exists() else {}
    catalog = {key: duration for key, duration in catalog.items()
               if key in manifest and (args.output / (key + ".m4a")).is_file()}
    for key, row in sorted(manifest.items(), key=rank):
        if time.monotonic() - start >= args.seconds:
            raise TimeoutError("Speech budget reached. Rerun with the same manifest and output to resume.")
        take = render(engine, key, row, args.output)
        catalog[key] = take["seconds"]
        atomic(index, catalog)
        print(f"{len(catalog):3}/{len(manifest)} {key} {take['seconds']:.2f}s {take['flags']}", flush=True)
        if mem_mib() > 1800:
            raise MemoryError("Approaching the audio production memory budget")


if __name__ == "__main__":
    main()
