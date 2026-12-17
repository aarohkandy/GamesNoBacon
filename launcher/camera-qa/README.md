# Parallax camera QA

This isolated harness checks that the shipped MediaPipe model can see a real full-body subject through Chromium's fake-camera path. It also defines the end-to-end contract for Parallax camera controls.

The fixture is Google's own MediaPipe test image, `male_full_height_hands.jpg`, fetched from `https://storage.googleapis.com/mediapipe-assets/male_full_height_hands.jpg`. The upstream MediaPipe tests identify that file as their full-body pose fixture. The downloaded image and generated Y4M streams live under `tmp/`, which is ignored by Git. They are test inputs and are never copied into the game.

Run the model and fake-camera checks with:

```sh
npm install
npm run test:fixture
```

Once Parallax is running on port 4783, run its end-to-end checks with:

```sh
npm run test:parallax
```

If the free-roam game is mounted below the tactical launcher, point the same tests at it explicitly:

```sh
PARALLAX_URL=http://127.0.0.1:4783/roam.html npm run test:parallax
```

The best neutral calibration fixture found so far is Google's checksum-pinned `walking_pair.jpg`. Crop the right half (`185:334:185:0`), scale it inside a 960 × 720 frame, and precede it with a long blank lead-in so model startup cannot consume the calibration segment. Parallax currently generates that sequence at `/Users/aaroh/Downloads/csgo/parallax/.cache/fixtures/camera-sequence.y4m` from `/Users/aaroh/Downloads/csgo/parallax/tests/fixture.browser.mjs`. The original `male_full_height_hands.jpg` is useful for proving model inference, but its detection flickers in the complete game and cannot reliably satisfy the one-second continuous calibration hold.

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

The tactical application uses the same private camera worker through its `Motion` adapter. Snapshot the current production files and start an isolated authoritative host with:

```sh
npm run serve:tactical
```

Then run the two serial Chrome checks with one explicitly closed context at a time:

```sh
npm run test:tactical
```

The test derives a private extended sequence from checksum-pinned Google MediaPipe and TensorFlow fixtures. Generate it with `npm run fixtures:tactical`. At 960 × 720 and 5 fps it holds blank warmup, neutral single player, a gradual 25% same-player torso approach, separated pair, loss, re-entry, and a second official subject whose natural arms-down frame is held for calibration and release around a slowed real arms-raised motion. Each scene lasts 12–16 seconds. It never ships with the game.

The tactical run records pose counts, result timing and atomic lock state inside the page after each real worker result. It covers permission rejection, keyboard fallback, actual local pose inference, center lock, real inferred movement, repeated two-person ambiguity, prolonged loss, refusal to silently acquire the returning person, explicit recalibration, command revocation, game and inference performance, and local-only requests. Tactical gesture-to-command behavior is also covered by the fast deterministic `tests/motion.test.ts` suite in the Parallax project.
