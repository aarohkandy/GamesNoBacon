# Parallax camera QA

This isolated harness checks that the shipped MediaPipe model can see a real full-body subject through Chromium's fake-camera path. It also defines the end-to-end contract for Parallax camera controls.

The fixture is Google's own MediaPipe test image, `male_full_height_hands.jpg`, fetched from `https://storage.googleapis.com/mediapipe-assets/male_full_height_hands.jpg`. The upstream MediaPipe tests identify that file as their full-body pose fixture. The downloaded image and generated Y4M streams live under `tmp/`, which is ignored by Git. They are test inputs and are never copied into the game.

Run these commands from `launcher/camera-qa/`. Keep the server in a separate terminal and run each browser check through the shared lock.

```sh
npm ci
python3 ../one-browser.py npm run test:fixture
```

For the standalone free-roam camera checks on port 4783, run

```sh
python3 ../one-browser.py npm run test:parallax
```

If the free-roam game is mounted below the tactical launcher, point the same tests at it explicitly:

```sh
PARALLAX_URL=http://127.0.0.1:4783/roam.html python3 ../one-browser.py npm run test:parallax
```

The neutral calibration fixture uses Google's checksum-pinned `walking_pair.jpg`. Crop the right half (`185:334:185:0`), scale it inside a 960 × 720 frame, and precede it with a blank lead-in so model startup cannot consume the calibration segment. The short [game test](../../parallax/tests/fixture.browser.mjs) generates that sequence in `parallax/.cache/fixtures/`. The original `male_full_height_hands.jpg` is useful for proving model inference, but its detection flickers in the complete game and cannot reliably satisfy the one-second continuous calibration hold.

Parallax should expose `window.__PARALLAX_TEST__.snapshot()` only on a loopback host when `?qa=1` is present. The snapshot contract is:

```js
{
  camera: 'inactive' | 'active' | 'denied' | 'error',
  calibrated: boolean,
  subjects: number,
  primaryIsCenter: boolean,
  tracking: 'idle' | 'tracking' | 'lost',
  cameraMotionActive: boolean,
  cameraActionActive: boolean,
  fallbackPlayable: boolean
}
```

The game must start the camera only after an explicit player action. A denied permission must leave keyboard and mouse play available. After tracking loss, camera-driven movement and actions must both stop.

## Tactical root

The tactical application uses the same private camera worker through its `Motion` adapter. Build Parallax, snapshot the production files and start an isolated authoritative host. Restart this snapshot after each game rebuild.

```sh
npm --prefix ../../parallax run build
npm run serve:tactical
```

Run the two serial Chrome checks in a separate terminal. FFmpeg and Chrome are required. The first run fetches two public samples and creates a local 1.24 GiB Y4M file.

```sh
python3 ../one-browser.py npm run test:tactical
```

The 128-second sequence uses checksum-pinned Google MediaPipe and TensorFlow fixtures. The fake camera plays 960 × 720 frames at 10 Hz. After the blank lead-in and neutral lock, an 11% zoom into a still image simulates a torso approach during live play. A separated pair, blank interval and returning subject exercise loss and explicit relock.

The test uses solo play on Aphelion, Tide defender spawn and level 1 bots. The spawn wall provides cover while the player moves. The match uses a fresh host seed with nine bots. The test pauses through the loss and calibration scenes, resumes for the recorded gesture and checks the player survives release. The harness rejects remote game URLs and checks both tests for requests outside the local host.

For hand mode, a 720 × 620 crop follows the subject vertically by 125 pixels. TensorFlow's `pose_squats.mp4` contains a wrist lift at frames 52 through 57, counted from zero. The fixture plays those six original exposures at their recorded speed, then in reverse for release. It holds frame 52 for calibration and rest. The harness requires timed forward packets with zero strafe and measures travel along the player's facing direction while the wrist is raised and a leg step cannot be detected. It checks maximum drift during settled release. This verifies the local model and match over prerecorded input. Live webcam accuracy and latency still need a physical test.

The tactical run records pose counts, result timing and atomic lock state inside the page after each real worker result. It covers permission rejection, keyboard fallback, actual local pose inference, center lock, real inferred movement, repeated two-person ambiguity, prolonged loss, refusal to silently acquire the returning person, explicit recalibration, command revocation, game and inference performance, and local-only requests. Tactical gesture-to-command behavior is also covered by the fast deterministic `tests/motion.test.ts` suite in the Parallax project.
