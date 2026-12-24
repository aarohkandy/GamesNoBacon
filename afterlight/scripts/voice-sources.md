# Afterlight dialogue recordings

The game plays local AAC files. The optional authoring tools run separately, and no speech model or machine learning package is installed by the game.

## Sources

Every voice is synthetic and invented. No real person was recorded, cloned or imitated.

| Model | Licence | Used for |
| --- | --- | --- |
| [Maya1](https://huggingface.co/maya-research/maya1) (Maya Research), with the [SNAC 24 kHz](https://huggingface.co/hubertsiuzdak/snac_24khz) decoder | Apache 2.0 (decoder: MIT) | Mara, Teo, Sil, the old man, Mum's last words on the tape, and the minor roles whose feelings show |
| [Qwen3-TTS 1.7B VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) | Apache 2.0 | Director Voss, Mum elsewhere, the loudspeaker, and the minor roles who hold it in |
| [Qwen3-TTS 1.7B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) | Apache 2.0 | extra Voss takes that copy her own designed voice, so she stays one woman; every line of the loudspeaker, the clerk, the watchman, the market porter and the hill keeper, each copied from one designed reference so the role stays one person (`recast.py`) |

Voices are described in words (age, accent, pitch, manner). The descriptions are in `scripts/voice/audition.py`, `cast_minor.py` and `maya_common.py`. Maya1 runs through [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT), quantised to 8 bits, on CPU.

## How a line is made

1. `node scripts/voice/build-full.mjs full.json` joins each 16-character line key with its direction (`direction.txt`, one row per line, written scene by scene).
2. `node scripts/voice/cast.mjs full.json` adds the model for each speaker, the render order, and the few sigh, breath, whisper or laugh tags (`maya-tags.txt`).
3. Several takes per line are rendered (`maya_llama.py`, `full.py`, `clone.py`, `recast.py`; `cast.sh` runs them side by side). These need a many-core Linux machine and about 30 GB of memory; `llama.sh` prepares llama.cpp.
4. `judge.py` checks each take: speech recognition against the script, clipping, cut endings, noise, dead air, speaker similarity ([Chatterbox voice encoder](https://huggingface.co/ResembleAI/chatterbox), MIT), [DistillMOS](https://github.com/microsoft/Distill-MOS) naturalness, pitch and pace variation.
5. `picker.py` keeps the best take, cuts silences longer than 0.35 s, sets loudness by how the line is spoken, adds telephone or tape colour where the scene has one (`radio.txt`), and writes word timings.
6. `verify.py` reads every finished file again: words, long silences and peaks. Its recogniser can drop a second sentence or run on past a count, so look at a flagged file before re-rendering it.
7. `node scripts/voice/install.mjs <finished takes>` copies them into `assets/voices`, and updates `src/voice-catalog.js` and `assets/voices/words.json`. With `--final` it also removes any recording without an acceptable new take, so that line shows as a subtitle only.

The speech models and renderer scripts expect to run from one working folder holding `full.json`, `out/` and the Python environment (qwen-tts, transformers 4.57, snac, faster-whisper, distillmos, librosa, ffmpeg).

## Limits

The checks are machine checks. They find wrong words, noise and drift, not whether a reading is good. Only listening does that.

The first recordings were made with Kokoro-82M (`render-voices.py`, `install-voices.mjs`). Those tools are kept for reference; none of their recordings should remain after the final install.
