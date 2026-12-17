# Afterlight handoff

**Target 9:30 pm Pacific, December 16, 2026.** Keep Mara’s flooded-port drama original and grounded. Show the cost of each rescue in the people, places and field notes the player revisits. Preserve all 81 reachable endings, 27 each for the pump, tower and ferry. The [crossing recording](../Gameplay/Afterlight%20-%20The%20Crossing.mp4) shows the intended look. Character close-ups are film stills. Seven interactive 3D sets let the player inspect, steer, sign and operate rescue equipment.

## What survived

Root snapshot `1ee9ccd` contains the source and unfinished assets. [Earlier QA](../afterlight/STATUS.md) recorded 125 passing tests, lint, types and build at 7:15 pm, with 171 scenes, 198 choices and 380,165 reachable scene/state combinations. Earlier Chrome runs covered six sets, replay, saves, two endings and graphics fallback. Those results predate the integrated signing desk, latest stills and save-merge checks. The old 9 pm target, worker timers and absolute screenshot path are stale. Regenerate captures in `afterlight/test-results/screens/`.

## Priorities for the next Mac

1. **By 8:15 pm**, establish a playable baseline. From the clone root, use Node 24, Python 3 and installed Google Chrome. Stay in `afterlight/` for subsequent commands. Every Chrome job shares the suite queue.

   ```sh
   cd afterlight
   npm ci
   npm run lint && npm run typecheck && npm test && npm run build
   python3 ../launcher/one-browser.py node tests/frames.mjs authority
   python3 ../launcher/one-browser.py node tests/failures.mjs
   WIDTH=1280 HEIGHT=720 PREFIX=laptop- CAPTURE=1 python3 ../launcher/one-browser.py node tests/browser.mjs
   CAPTURE=1 python3 ../launcher/one-browser.py node tests/browser.mjs
   ```

2. **By 8:50 pm**, check pen drag, Space, pause mid-stroke, put-back/refusal and taking the key. Verify keyboard focus after closing chart and notes. The failure script simulates a second save. Also try two real tabs on the same origin and ensure advancing one preserves the other’s discoveries. Follow the [extra scene checks](../afterlight/README.md#development-and-verification) for steering, grounding, radio and searchlight.
3. **By 9:10 pm**, inspect the 11 newest epilogue stills against the final lines. Five pump shots are wired in `src/story/pump-frames.js`. Six files under `assets/film/` remain unmapped, `ep-ferry-{beds,count,empty,tea}.jpg` and `ep-spire-{correction,dismissed}.jpg`. If they fit, update the matching `*-frames.js` maps and cover them in `tests/story.test.mjs`. The current maps use 41 distinct images for 81 outcomes. Preserve meaningful branches, accessible controls and playable fallback before adding art.
4. **Reserve the last 20 minutes** for repeat checks on the final source, `npm start` on port 4782 and a launch from the arcade. Record the root commit, verified routes, audio status and remaining gaps.

## Optional voices, in parallel

The saved `test-results/voice-work/full/` contains 320 AAC files, 320 reports and `durations.json`. **84 of 404 main lines plus all nine calls remain.** The old `qa.json` covers only 279. The preview played in Chrome, with no listening sign-off. The source catalog is empty. Keep captions, score and effects playable throughout.

Use a private copy because the renderer can replace a take if pronunciation or speed differs. Skip the old `batch.py`, `after-batch.sh` and PID watcher. The previous Mac’s suspended worker and 7:39 pm cutoff do not transfer. Start once from `afterlight/` in another shell.

```sh
game=$PWD
work="$game/test-results/voice-resume"
mkdir "$work" && cp -R test-results/voice-work/{full,manifest.json,extra.json,audit.py,bounded.py} "$work/"
cd "$work"
uv venv --python 3.12 .venv
uv pip install --python .venv/bin/python kokoro-onnx==0.6.1 onnxruntime==1.32.0 numpy==2.5.5
```

The clone excludes `.venv`, weights and caches. Keep them out of Git. Install FFmpeg and ffprobe. Put the FP32 ONNX model and six style files from [voice sources](../afterlight/scripts/voice-sources.md) in `$work`. The renderer checks hashes. Run one low-priority worker under normal memory pressure. Resume from the same directory with **both** manifests, since the renderer filters its index to the IDs supplied.

```sh
AUDIO_MAX_SECONDS=1200 .venv/bin/python -B bounded.py ../../scripts/render-voices.py manifest.json extra.json --output full --seconds 1180
.venv/bin/python audit.py
```

Require 404 story takes, nine calls, an empty missing list and zero clipping. Audition flagged takes, names and transitions. Only after review, install from the copy using the installer’s exported function. Its CLI reads the original partial directory.

```sh
cd ../..
node --input-type=module <<'JS'
import { installVoices } from './scripts/install-voices.mjs'
import { voiceManifest } from './scripts/voices.mjs'
import { transmissions } from './scripts/transmissions.mjs'
console.log(await installVoices('test-results/voice-resume/full', '.', {...voiceManifest(), ...transmissions()}))
JS
npm run build
EXPECT_VOICES=1 python3 ../launcher/one-browser.py node tests/failures.mjs
```

If speech is unfinished, leave the source catalog empty and deliver the playable subtitled build via `npm start`. The current Mac packager rejects an empty bank. Flag packaging as pending and keep partial previews out of the release.
