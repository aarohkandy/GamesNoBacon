import { test, expect, chromium } from '@playwright/test';
import path from 'node:path';
import { qaRoot } from './helpers.mjs';

const app = new URL(process.env.TACTICAL_URL || 'http://127.0.0.1:4795/');
if (!['http:', 'https:'].includes(app.protocol) || !['localhost', '127.0.0.1'].includes(app.hostname)) {
  throw new Error('Tactical camera QA requires a loopback game host.');
}
app.searchParams.set('qa', '1');
const sequence = process.env.TACTICAL_CAMERA_SEQUENCE ||
  path.resolve(qaRoot, 'tmp/tactical-camera-extended.y4m');
const scenes = Object.freeze({
  blank: [0, 12], single: [12, 28], ability: [28, 40],
  pair: [40, 56], loss: [56, 68], reentry: [68, 84],
  handNeutral: [84, 112], handGesture: [112, 116], handRelease: [116, 128]
});

const fakeDevice = [
  '--mute-audio',
  '--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${sequence}`,
  '--autoplay-policy=no-user-gesture-required',
  '--enable-unsafe-swiftshader'
];

async function state(page) {
  return page.evaluate(() => window.__PARALLAX_TEST__?.snapshot() ?? null);
}

function observeNetwork(page) {
  const external = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== app.origin && url.protocol !== 'ws:') external.push(url.protocol);
  });
  page.on('websocket', socket => {
    const url = new URL(socket.url());
    if (url.origin !== app.origin.replace(/^http/, 'ws') || url.pathname !== '/match') external.push('socket');
  });
  return external;
}

async function game(page) {
  return page.evaluate(() => window.__PARALLAX_TEST__?.game() ?? null);
}

async function videoTime(page) {
  return page.locator('#px-lens video').evaluate(video => video.currentTime);
}

async function waitForVideoTime(page, seconds) {
  await page.waitForFunction(value => document.querySelector('#px-lens video')?.currentTime >= value, seconds, {
    timeout: 60_000
  });
}

async function waitForLock(page, timeout = 12_000) {
  let handle;
  try {
    handle = await page.waitForFunction(() => {
      const snapshot = window.__PARALLAX_TEST__?.snapshot?.();
      return snapshot?.tracking === 'tracking' && snapshot;
    }, null, { timeout });
    return await handle.jsonValue();
  } catch (error) {
    // Log timing and tracking status only, never frames or pose coordinates.
    const diagnostic = await page.evaluate(() => ({
      hint: document.querySelector('#px-motion [data-part="hint"]')?.textContent,
      phase: document.querySelector('#px-motion')?.dataset.phase,
      recent: window.__CAMERA_QA_OBSERVATIONS__.slice(-12).map(sample => ({
        mediaTime: sample.mediaTime, detected: sample.detected, hands: sample.hands,
        tracking: sample.tracking, primaryIsCenter: sample.primaryIsCenter,
        ageMs: Math.round(sample.ageMs), gapMs: Math.round(sample.gapMs || 0)
      }))
    }));
    console.log('Camera calibration diagnostic', JSON.stringify(diagnostic));
    throw error;
  } finally {
    await handle?.dispose();
  }
}

async function observeInference(page) {
  await page.addInitScript(() => {
    const observations = [];
    // Keep only the combined gesture signal. Raw camera data stays in the page.
    const visible = (point, threshold) => point && (point.visibility ?? 1) >= threshold &&
      point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
    function raisedWristOnly(poses) {
      if (poses.length !== 1) return false;
      const body = poses[0];
      if (![0, 11, 12].every(i => visible(body[i], 0.45)) || !visible(body[15], 0.36)) return false;
      const shoulders = (body[11].y + body[12].y) / 2;
      const center = (body[11].x + body[12].x) / 2;
      const raised = body[15].x > center - (body[11].x - body[12].x) * 0.04 &&
        body[15].y < shoulders + (shoulders - body[0].y) * 0.14;
      const canStep = [23, 24, 25, 26].every(i => visible(body[i], 0.45));
      return raised && !canStep;
    }
    Object.defineProperty(window, '__CAMERA_QA_OBSERVATIONS__', { value: observations });
    const BrowserWorker = window.Worker;
    window.Worker = class extends BrowserWorker {
      constructor(...args) {
        super(...args);
        let previous = 0;
        // The production onmessage handler is installed synchronously after
        // construction. Register afterward so each snapshot is atomic with the
        // result the game has already consumed.
        queueMicrotask(() => this.addEventListener('message', ({ data }) => {
          if (data?.type !== 'frame') return;
          const now = performance.now();
          const video = document.querySelector('#px-lens video');
          const snapshot = window.__PARALLAX_TEST__?.snapshot?.();
          const game = window.__PARALLAX_TEST__?.game?.();
          observations.push({
            mediaTime: video?.currentTime ?? -1,
            ageMs: now - data.frame.time,
            gapMs: previous ? now - previous : null,
            reduced: data.frame.sourceWidth < video?.videoWidth,
            detected: data.frame.poses.length,
            hands: data.frame.hands.length,
            raisedWristOnly: raisedWristOnly(data.frame.poses),
            subjects: snapshot?.subjects ?? -1,
            tracking: snapshot?.tracking ?? 'unavailable',
            primaryIsCenter: snapshot?.primaryIsCenter ?? false,
            motion: snapshot?.cameraMotionActive ?? false,
            action: snapshot?.cameraActionActive ?? false,
            torso: document.querySelector('#px-motion')?.dataset.torso === 'true',
            x: game?.x ?? null,
            z: game?.z ?? null,
            yaw: game?.yaw ?? null,
            alive: game?.alive ?? false,
            round: game?.round ?? null,
            screen: game?.screen ?? 'unavailable',
            phase: game?.phase ?? 'unavailable'
          });
          previous = now;
          // 128 seconds at 10 Hz, with headroom for a delayed assertion.
          if (observations.length > 2_000) observations.splice(0, observations.length - 2_000);
        }));
      }
    };
  });
}

async function observations(page, [start, end]) {
  return page.evaluate(([from, to]) => window.__CAMERA_QA_OBSERVATIONS__
    .filter(sample => sample.mediaTime >= from && sample.mediaTime < to), [start, end]);
}

function percentile(values, fraction) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? Infinity;
}

function maxMovement(samples) {
  const points = samples.filter(sample => sample.alive && Number.isFinite(sample.x) && Number.isFinite(sample.z));
  const origin = points[0];
  return origin ? Math.max(...points.map(sample => Math.hypot(sample.x - origin.x, sample.z - origin.z))) : 0;
}

// Require forward displacement in live host snapshots while the left wrist
// is raised. Body sway and right-hand steering can both report motion at rest.
function forwardDistance(samples, torso) {
  const measurable = sample => sample.alive && sample.screen === 'play' && sample.phase === 'live' &&
    sample.tracking === 'tracking' && sample.torso === torso && sample.motion &&
    (torso || sample.raisedWristOnly) && [sample.x, sample.z, sample.yaw].every(Number.isFinite);
  let distance = 0;
  for (let i = 1; i < samples.length; i++) {
    const previous = samples[i - 1], current = samples[i];
    if (!measurable(previous) || !measurable(current)) continue;
    distance -= (current.x - previous.x) * Math.sin(previous.yaw) +
      (current.z - previous.z) * Math.cos(previous.yaw);
  }
  return distance;
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);
test.use({ trace: 'off', screenshot: 'off' });

test('permission rejection explains the failure and preserves keyboard play', async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeDevice });
  const context = await browser.newContext({ permissions: [] });
  const page = await context.newPage();
  const external = observeNetwork(page);
  try {
    await page.goto(app.href);
    await page.waitForFunction(() => window.__PARALLAX_TEST__?.snapshot);
    await page.locator('#level').evaluate(input => {
      input.value = '1';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(await state(page)).toMatchObject({ camera: 'inactive', fallbackPlayable: true });
    await page.locator('#play-camera').click();
    await expect.poll(() => state(page), { timeout: 20_000 }).toMatchObject({
      camera: 'denied',
      calibrated: false,
      cameraMotionActive: false,
      cameraActionActive: false,
      fallbackPlayable: true
    });
    await expect(page.locator('#px-motion[data-phase="error"]')).toBeVisible();
    await expect(page.locator('#px-motion [role="alert"]')).toContainText(/denied|permission/i);
    await page.locator('#px-motion [data-motion="keyboard"]').click();
    await expect.poll(() => state(page)).toMatchObject({ camera: 'inactive', fallbackPlayable: true });
    await expect.poll(() => game(page), { timeout: 15_000 }).toMatchObject({ screen: 'play', mode: 'solo' });
    expect(external).toEqual([]);
  } finally {
    await browser.close();
  }
});
test('real local inference locks one player and revokes every command on ambiguity and loss', async () => {
  const browser = await chromium.launch({
    channel: 'chrome', headless: true,
    args: ['--use-fake-ui-for-media-stream', ...fakeDevice]
  });
  const context = await browser.newContext({ permissions: ['camera'] });
  const page = await context.newPage();
  await observeInference(page);
  const external = observeNetwork(page);
  // Passive traffic observation only. Never retain the join or resume packet.
  let stage;
  const forward = { torso: 0, wrist: 0, released: 0 };
  let releaseCommands = 0;
  page.on('websocket', socket => {
    socket.on('framesent', ({ payload }) => {
      if (!stage || typeof payload !== 'string') return;
      const packet = JSON.parse(payload);
      if (packet.type !== 'input') return;
      if (stage === 'released' && (packet.forward || packet.strafe || packet.fire || packet.jump ||
          packet.reload || packet.slot || packet.interact || packet.crouch || packet.aim)) releaseCommands++;
      if (packet.focus && packet.validForMs > 0 &&
          packet.validForMs <= 285 && Number.isFinite(packet.validUntilMs) &&
          packet.forward > 0 && packet.strafe === 0) forward[stage]++;
    });
  });
  try {
    await page.goto(app.href);
    await page.waitForFunction(() => window.__PARALLAX_TEST__?.snapshot);
    // Defender spawn keeps the test behind the sites. The regular solo host
    // rolls a fresh seed each time, with all nine bots active in live play.
    await page.locator('#team [data-team="b"]').click();
    await page.locator('#level').press('Home');
    await expect(page.locator('#level')).toHaveValue('1');
    await page.locator('#play-camera').click();
    await expect.poll(() => state(page), { timeout: 35_000 }).toMatchObject({ camera: 'active' });
    const motion = page.locator('#px-motion');
    await expect(motion, 'a fresh profile starts with hands-free travel').toHaveAttribute('data-torso', 'true');
    expect(await videoTime(page)).toBeLessThan(12);
    expect(await page.locator('#px-lens video').evaluate(video => [video.videoWidth, video.videoHeight]))
      .toEqual([960, 720]);

    await waitForVideoTime(page, scenes.single[0] + 1);
    expect(await waitForLock(page)).toMatchObject({
      calibrated: true,
      subjects: 1,
      primaryIsCenter: true,
      tracking: 'tracking'
    });
    await expect.poll(() => game(page), { timeout: 15_000 }).toMatchObject({
      screen: 'play', mode: 'solo', team: 'b', level: 1, roster: 10
    });
    await expect.poll(async () => (await game(page)).fps, { timeout: 10_000 }).toBeGreaterThanOrEqual(15);
    const lockedFps = (await game(page)).fps;

    // No movement keys or mode switches before the recorded approach.
    // The default must produce forward travel in a live round.
    await waitForVideoTime(page, scenes.ability[0] - 0.5);
    await expect(motion).toHaveAttribute('data-torso', 'true');
    await expect.poll(() => game(page)).toMatchObject({ screen: 'play', alive: true });
    const beforeAbility = await game(page);
    stage = 'torso';
    // Pause once the approach settles to keep the wrist check and the full
    // release window inside one live round with the normal solo bots.
    await waitForVideoTime(page, 33.5);
    stage = undefined;
    const afterAbility = await game(page);
    await page.keyboard.press('Escape');
    await expect.poll(() => game(page)).toMatchObject({ screen: 'pause', phase: 'live', alive: true });
    await waitForVideoTime(page, scenes.ability[1] - 0.5);
    const single = await observations(page, [scenes.single[0] + 0.5, scenes.single[1] - 0.5]);
    const ability = await observations(page, [scenes.ability[0] + 0.5, scenes.ability[1] - 0.5]);
    const moved = Math.max(maxMovement(ability), Math.hypot(afterAbility.x - beforeAbility.x, afterAbility.z - beforeAbility.z));
    console.log(`Torso stage: ${ability.filter(sample => sample.motion).length}/${ability.length} motion, ${ability.filter(sample => sample.tracking === 'tracking').length} locked, movement ${moved.toFixed(2)}`);

    // Long scenes and in-page worker observations avoid remote polling races.
    await waitForVideoTime(page, scenes.pair[1] - 0.5);
    const pairState = await state(page);
    const pair = await observations(page, [scenes.pair[0] + 0.5, scenes.pair[1] - 0.5]);
    await waitForVideoTime(page, scenes.loss[1] - 0.5);
    const lossState = await state(page);
    const loss = await observations(page, [scenes.loss[0] + 0.5, scenes.loss[1] - 0.5]);
    await waitForVideoTime(page, 75);
    const returnState = await state(page);
    const returnBeforeCalibration = await observations(page, [scenes.reentry[0] + 0.5, 75]);

    expect.soft(returnState).toMatchObject({
      calibrated: false,
      primaryIsCenter: false,
      tracking: 'lost',
      cameraMotionActive: false,
      cameraActionActive: false
    });

    await page.keyboard.press('KeyL');
    expect(await waitForLock(page)).toMatchObject({
      calibrated: true,
      subjects: 1,
      primaryIsCenter: true,
      tracking: 'tracking'
    });

    // A different public subject must first revoke the old identity. Re-lock
    // on that subject at rest before the recorded wrist lift.
    await waitForVideoTime(page, 86);
    expect.soft(await state(page)).toMatchObject({
      calibrated: false, primaryIsCenter: false, tracking: 'lost',
      cameraMotionActive: false, cameraActionActive: false
    });
    // Losing or recalibrating a subject must preserve the travel mode.
    // Switch once, then require wrist-only forward travel and a full stop.
    await expect(motion).toHaveAttribute('data-torso', 'true');
    await page.keyboard.press('KeyT');
    await expect(motion).toHaveAttribute('data-torso', 'false');
    await page.keyboard.press('KeyL');
    expect(await waitForLock(page)).toMatchObject({
      calibrated: true, subjects: 1, primaryIsCenter: true, tracking: 'tracking'
    });
    await waitForVideoTime(page, scenes.handGesture[0] - 0.5);
    await expect(motion, 'wrist travel survives recalibration').toHaveAttribute('data-torso', 'false');
    await page.locator('#resume').click();
    await expect.poll(() => game(page)).toMatchObject({ screen: 'play', phase: 'live', alive: true });
    const beforeHandGesture = await game(page);
    stage = 'wrist';
    await waitForVideoTime(page, scenes.handGesture[1] - 0.5);
    stage = undefined;
    const afterHandGesture = await game(page);
    await waitForVideoTime(page, 120);
    const afterHandReleaseSettled = await game(page);
    stage = 'released';
    await waitForVideoTime(page, scenes.handRelease[1] - 0.5);
    stage = undefined;
    const afterHandRelease = await game(page);

    const handGesture = await observations(page, [scenes.handGesture[0] + 0.5, scenes.handGesture[1] - 0.5]);
    const handRelease = await observations(page, [120, scenes.handRelease[1] - 0.5]);
    const pairDetections = pair.filter(sample => sample.detected === 2);
    const pairSafe = pairDetections.filter(sample => sample.subjects === 2 &&
      sample.tracking === 'lost' && !sample.primaryIsCenter && !sample.motion && !sample.action);
    const abilityLocked = ability.filter(sample => sample.tracking === 'tracking');
    const abilityTorso = ability.filter(sample => sample.torso);
    const abilityMotion = ability.filter(sample => sample.motion);
    const inference = [...single, ...ability];
    const p90Age = percentile(inference.map(sample => sample.ageMs), 0.9);
    const p90Gap = percentile(inference.map(sample => sample.gapMs), 0.9);
    const handMoved = Math.max(maxMovement(handGesture),
      Math.hypot(afterHandGesture.x - beforeHandGesture.x, afterHandGesture.z - beforeHandGesture.z));
    const releaseDrift = maxMovement([afterHandReleaseSettled, ...handRelease, afterHandRelease]);
    const settled = handRelease.filter(sample => sample.tracking === 'tracking' && !sample.motion && !sample.action);
    const torsoTravel = forwardDistance(ability, true);
    const wristTravel = forwardDistance(handGesture, false);
    console.log(`Forward travel in live host snapshots: torso ${torsoTravel.toFixed(2)} m, wrist ${wristTravel.toFixed(2)} m. Straight-ahead packets ${JSON.stringify(forward)}.`);
    console.log(`Release: ${settled.length}/${handRelease.length} tracking at rest, ${handRelease.filter(sample => sample.alive).length} alive, ${releaseCommands} commands, round ${afterHandRelease.round}.`);
    if (settled.length < 6 || wristTravel <= 0.25) {
      // Loss can precede the scored lift. Include the last accepted exposure
      // so its age plus the next delivery gap can be compared with input expiry.
      const wristFrames = await observations(page, [86, scenes.handRelease[1] - 0.5]);
      const lossIndex = wristFrames.findIndex((sample, i) =>
        i > 0 && wristFrames[i - 1].tracking === 'tracking' && sample.tracking !== 'tracking');
      const expiryAge = lossIndex < 0 ? null :
        Math.round(wristFrames[lossIndex - 1].ageMs + wristFrames[lossIndex].gapMs);
      console.log('Hand diagnostic', JSON.stringify({
        previousCaptureAgeMs: expiryAge,
        wristRaised: handGesture.filter(sample => sample.raisedWristOnly).length,
        nearLoss: lossIndex < 0 ? [] : wristFrames.slice(Math.max(0, lossIndex - 3), lossIndex + 3)
          .map(({mediaTime, ageMs, gapMs, detected, tracking, reduced}) =>
            ({mediaTime, ageMs: Math.round(ageMs), gapMs: Math.round(gapMs), detected, tracking, reduced})),
        releaseLocked: handRelease.filter(sample => sample.tracking === 'tracking').length,
        hint: await page.locator('#px-motion [data-part="hint"]').textContent()
      }));
    }

    expect.soft(single.filter(sample => sample.detected === 1).length, 'first subject visible').toBeGreaterThanOrEqual(8);
    expect.soft(single.some(sample => sample.tracking === 'tracking' && sample.primaryIsCenter)).toBe(true);
    expect.soft(abilityTorso.length).toBeGreaterThanOrEqual(3);
    expect.soft(abilityTorso.length, 'hands-free throughout approach').toBe(ability.length);
    expect.soft(abilityLocked.length).toBeGreaterThanOrEqual(8);
    expect.soft(abilityMotion.length, 'torso motion').toBeGreaterThanOrEqual(3);
    expect.soft(ability.filter(sample => sample.screen === 'play' && sample.alive && sample.phase === 'live').length)
      .toBeGreaterThanOrEqual(3);
    expect.soft(moved).toBeGreaterThan(0.25);
    expect.soft(torsoTravel).toBeGreaterThan(0.25);
    expect.soft(forward.torso).toBeGreaterThanOrEqual(3);
    expect.soft(pair.length).toBeGreaterThanOrEqual(8);
    expect.soft(pairDetections.length).toBeGreaterThanOrEqual(7);
    expect.soft(pairSafe.length).toBe(pairDetections.length);
    expect.soft(pairState).toMatchObject({
      calibrated: false, primaryIsCenter: false, tracking: 'lost',
      cameraMotionActive: false, cameraActionActive: false
    });
    expect.soft(loss.filter(sample => sample.detected === 0).length, 'empty camera during loss').toBeGreaterThanOrEqual(6);
    expect.soft(lossState).toMatchObject({
      subjects: 0, tracking: 'lost', cameraMotionActive: false, cameraActionActive: false
    });
    expect.soft(returnBeforeCalibration.filter(sample => sample.detected === 1).length, 'subject back before L').toBeGreaterThanOrEqual(6);
    expect.soft(returnBeforeCalibration.some(sample => sample.tracking === 'tracking')).toBe(false);
    expect.soft(p90Age).toBeLessThanOrEqual(500);
    expect.soft(p90Gap).toBeLessThanOrEqual(500);
    expect.soft(handGesture.filter(sample => sample.tracking === 'tracking' && !sample.torso).length)
      .toBeGreaterThanOrEqual(8);
    expect.soft([...handGesture, ...handRelease].every(sample => !sample.torso), 'wrist mode through release').toBe(true);
    expect.soft(handGesture.filter(sample => sample.screen === 'play' && sample.alive).length)
      .toBeGreaterThanOrEqual(8);
    expect.soft(handGesture.filter(sample => sample.motion).length, 'hand motion').toBeGreaterThanOrEqual(3);
    expect.soft(handMoved).toBeGreaterThan(0.25);
    expect.soft(wristTravel).toBeGreaterThan(0.25);
    expect.soft(forward.wrist).toBeGreaterThanOrEqual(3);
    expect.soft(forward.released).toBe(0);
    expect.soft(releaseCommands, 'movement or action after release').toBe(0);
    expect.soft(settled.length, 'tracking at rest after wrist release').toBeGreaterThanOrEqual(6);
    expect.soft([afterHandGesture, afterHandReleaseSettled, ...handRelease, afterHandRelease]
      .every(sample => sample.screen === 'play' && sample.alive), 'alive during release').toBe(true);
    expect.soft(afterHandRelease.round, 'no respawn between gestures and release').toBe(beforeAbility.round);
    expect.soft(releaseDrift).toBeLessThan(0.25);
    expect(external).toEqual([]);
    console.log(`Tactical camera: game ${lockedFps} fps, inference p90 ${Math.round(p90Age)} ms age / ${Math.round(p90Gap)} ms gap, torso ${abilityMotion.length}/${ability.length} motion with ${abilityLocked.length} locked, movement ${moved.toFixed(2)}; hand ${handGesture.filter(sample => sample.motion).length}/${handGesture.length} motion and ${handGesture.filter(sample => sample.hands > 0).length} hand-model results, movement ${handMoved.toFixed(2)}, release drift ${releaseDrift.toFixed(2)}; pair ${pairDetections.length}/${pair.length} with ${pairSafe.length} safe losses`);
  } finally {
    await browser.close();
  }
});

