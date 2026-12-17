# Afterlight dialogue recordings

The game plays local AAC files. The optional authoring tools run separately, and no speech model or machine learning package is installed by the game.

## Sources

The original dialogue is performed by synthetic voices. Each role mixes two of the [six synthetic styles published by n33kos](https://github.com/n33kos/kokoro-voices#provenance) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The publisher describes these as original constructions without an identifiable speaker. The production used no reference recordings or cloning.

[Hexgrad Kokoro-82M v1.0](https://huggingface.co/hexgrad/Kokoro-82M) uses [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Its training data includes both human and synthetic audio. The renderer uses the [FP32 ONNX export](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0), the [MIT-licensed Kokoro ONNX wrapper](https://github.com/thewh1teagle/kokoro-onnx), and [eSpeak NG](https://github.com/espeak-ng/espeak-ng) for pronunciation. These authoring tools and weights stay outside the playable build.

## Regenerating dialogue

With Node dependencies installed, run the following from the repository root. The authoring environment uses Python 3.12, uv, FFmpeg, and ffprobe on Apple Silicon. The manifest explores reachable story states and records one example state for each conditional reading. Each 16-character key encodes the exact speaker and on-screen wording.

```sh
mkdir -p test-results/voice-work
node scripts/voices.mjs > test-results/voice-work/manifest.json
cd test-results/voice-work
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python kokoro-onnx==0.6.1 onnxruntime==1.32.0 numpy==2.5.5
```

Place the FP32 release file `kokoro-v1.0.onnx` and the [voice files](https://github.com/n33kos/kokoro-voices/tree/main/voices) `af_amber.pt`, `af_mica.pt`, `af_quartz.pt`, `am_ash.pt`, `am_granite.pt`, and `am_slate.pt` in this working directory. The renderer verifies their SHA-256 digests and reads raw tensor storage without executing pickle data. It works offline from this point.

```sh
.venv/bin/python ../../scripts/render-voices.py manifest.json --output full
```

An additional manifest of radio or instrument lines may follow the first manifest argument. It uses the same keyed records. The renderer uses one low-priority CPU worker and a default time budget of 2,700 seconds checked between takes. Rerun with the same output directory to resume. Use a new output directory after changing voice blends.

The output directory contains mono 24 kHz AAC clips, an ID-to-seconds dictionary in `durations.json`, and a per-take report in `reports/`. Each clip is decoded before acceptance. Inspect the flagged readings and audition the results before adding the selected clips to the game. The runtime catalog should include only files shipped with the build.
