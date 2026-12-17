import { test, expect, chromium } from '@playwright/test';
import path from 'node:path';
import { qaRoot } from './helpers.mjs';

const app = new URL(process.env.TACTICAL_URL || 'http://127.0.0.1:4795/');
app.searchParams.set('qa', '1');
const sequence = process.env.TACTICAL_CAMERA_SEQUENCE ||
  path.resolve(qaRoot, 'tmp/tactical-camera-extended.y4m');
const scenes = Object.freeze({
  blank: [0, 12], single: [12, 28], ability: [28, 40],
  pair: [40, 56], loss: [56, 68], reentry: [68, 84],
  handNeutral: [84, 100], handGesture: [100, 116], handRelease: [116, 128]
});

const fakeDevice = [
  '--use-fake-device-for-media-stream',
  `--use-file-for-fake-video-capture=${sequence}`,
  '--autoplay-policy=no-user-gesture-required',
  '--enable-unsafe-swiftshader'
];

async function state(page) {
  return page.evaluate(() => window.__PARALLAX_TEST__?.snapshot() ?? null);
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
  const handle = await page.waitForFunction(() => {
    const snapshot = window.__PARALLAX_TEST__?.snapshot?.();
    return snapshot?.tracking === 'tracking' && snapshot;
  }, null, { timeout });
  try {
    return await handle.jsonValue();
  } finally {
    await handle.dispose();
  }
}

async function observeInference(page) {
  await page.addInitScript(() => {
    const observations = [];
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
            detected: data.frame.poses.length,
            hands: data.frame.hands.length,
            subjects: snapshot?.subjects ?? -1,
            tracking: snapshot?.tracking ?? 'unavailable',
            primaryIsCenter: snapshot?.primaryIsCenter ?? false,
            motion: snapshot?.cameraMotionActive ?? false,
            action: snapshot?.cameraActionActive ?? false,
            torso: document.querySelector('#px-motion')?.dataset.torso === 'true',
            x: game?.x ?? null,
            z: game?.z ?? null,
            alive: game?.alive ?? false,
            screen: game?.screen ?? 'unavailable',
            phase: game?.phase ?? 'unavailable'
          });
          previous = now;
          if (observations.length > 1_000) observations.splice(0, observations.length - 1_000);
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

test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

test('permission rejection explains the failure and preserves keyboard play', async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeDevice });
  const context = await browser.newContext({ permissions: [] });
  const page = await context.newPage();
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
  const external = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.origin !== app.origin && url.protocol !== 'ws:') external.push(request.url());
  });
  try {
    await page.goto(app.href);
    await page.waitForFunction(() => window.__PARALLAX_TEST__?.snapshot);
    await page.locator('#play-camera').click();
    await expect.poll(() => state(page), { timeout: 35_000 }).toMatchObject({ camera: 'active' });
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
    await expect.poll(() => game(page), { timeout: 15_000 }).toMatchObject({ screen: 'play', mode: 'solo' });
    await expect.poll(async () => (await game(page)).fps, { timeout: 10_000 }).toBeGreaterThanOrEqual(15);
    const lockedFps = (await game(page)).fps;

    // Let torso mode settle against the same neutral person before the same
    // image grows toward the lens. This must create real inferred movement.
    await waitForVideoTime(page, 18);
    await page.keyboard.press('KeyT');
    await expect(page.locator('#px-motion')).toHaveAttribute('data-torso', 'true');
    await waitForVideoTime(page, scenes.ability[0] - 0.5);
    await expect.poll(() => game(page)).toMatchObject({ screen: 'play', alive: true });
    const beforeAbility = await game(page);
    await waitForVideoTime(page, scenes.ability[1] - 0.5);
    const afterAbility = await game(page);
    const torsoEvidence = await observations(page, [scenes.ability[0] + 0.5, scenes.ability[1] - 0.5]);
    console.log(`Torso stage: ${torsoEvidence.filter(sample => sample.motion).length}/${torsoEvidence.length} motion, ${torsoEvidence.filter(sample => sample.tracking === 'tracking').length} locked, movement ${Math.max(maxMovement(torsoEvidence), Math.hypot(afterAbility.x - beforeAbility.x, afterAbility.z - beforeAbility.z)).toFixed(2)}`);
    await page.keyboard.press('Escape');
    await expect.poll(() => game(page)).toMatchObject({ screen: 'pause', alive: true });

    // Long scenes and in-page worker observations avoid remote polling races.
    await waitForVideoTime(page, scenes.pair[1] - 0.5);
    const pairState = await state(page);
    await waitForVideoTime(page, scenes.loss[1] - 0.5);
    const lossState = await state(page);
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

    // A different public subject must first revoke the old identity. Explicit
    // calibration uses the same subject with its wrists masked. Revealing the
    // original raised arms then exercises hand mode through real inference.
    await waitForVideoTime(page, 86);
    expect.soft(await state(page)).toMatchObject({
      calibrated: false, primaryIsCenter: false, tracking: 'lost',
      cameraMotionActive: false, cameraActionActive: false
    });
    if (await page.locator('#px-motion').getAttribute('data-torso') === 'true') {
      await page.keyboard.press('KeyT');
    }
    await expect(page.locator('#px-motion')).toHaveAttribute('data-torso', 'false');
    await page.keyboard.press('KeyL');
    let handLocked = true;
    try {
      expect(await waitForLock(page)).toMatchObject({
        calibrated: true, subjects: 1, primaryIsCenter: true, tracking: 'tracking'
      });
    } catch (error) {
      handLocked = false;
      const diagnostic = await page.evaluate(() => ({
        snapshot: window.__PARALLAX_TEST__.snapshot(),
        hint: document.querySelector('#px-motion [data-part="hint"]')?.textContent,
        phase: document.querySelector('#px-motion')?.dataset.phase,
        recent: window.__CAMERA_QA_OBSERVATIONS__.slice(-12).map(sample => ({
          mediaTime: sample.mediaTime, detected: sample.detected, hands: sample.hands,
          tracking: sample.tracking, primaryIsCenter: sample.primaryIsCenter,
          ageMs: Math.round(sample.ageMs), gapMs: Math.round(sample.gapMs || 0)
        }))
      }));
      console.log(`Hand calibration diagnostic: ${JSON.stringify(diagnostic)}`);
      expect.soft(diagnostic.snapshot.tracking).toBe('tracking');
    }
    await waitForVideoTime(page, scenes.handGesture[0] - 0.5);
    if (handLocked) {
      await page.locator('#resume').click();
      await expect.poll(() => game(page)).toMatchObject({ screen: 'play', alive: true });
    }
    const beforeHandGesture = await game(page);
    await waitForVideoTime(page, scenes.handGesture[1] - 0.5);
    const afterHandGesture = await game(page);
    await waitForVideoTime(page, 120);
    const afterHandReleaseSettled = await game(page);
    await waitForVideoTime(page, scenes.handRelease[1] - 0.5);
    const afterHandRelease = await game(page);

    const single = await observations(page, [scenes.single[0] + 0.5, scenes.single[1] - 0.5]);
    const ability = await observations(page, [scenes.ability[0] + 0.5, scenes.ability[1] - 0.5]);
    const pair = await observations(page, [scenes.pair[0] + 0.5, scenes.pair[1] - 0.5]);
    const loss = await observations(page, [scenes.loss[0] + 0.5, scenes.loss[1] - 0.5]);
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
    const moved = Math.max(maxMovement(ability), Math.hypot(afterAbility.x - beforeAbility.x, afterAbility.z - beforeAbility.z));
    const handMoved = Math.max(maxMovement(handGesture),
      Math.hypot(afterHandGesture.x - beforeHandGesture.x, afterHandGesture.z - beforeHandGesture.z));
    const releaseDrift = Math.hypot(afterHandRelease.x - afterHandReleaseSettled.x,
      afterHandRelease.z - afterHandReleaseSettled.z);

    expect.soft(single.filter(sample => sample.detected === 1).length).toBeGreaterThanOrEqual(8);
    expect.soft(single.some(sample => sample.tracking === 'tracking' && sample.primaryIsCenter)).toBe(true);
    expect.soft(abilityTorso.length).toBeGreaterThanOrEqual(3);
    expect.soft(abilityLocked.length).toBeGreaterThanOrEqual(8);
    expect.soft(abilityMotion.length).toBeGreaterThanOrEqual(3);
    expect.soft(ability.filter(sample => sample.screen === 'play' && sample.alive && sample.phase === 'live').length)
      .toBeGreaterThanOrEqual(3);
    expect.soft(moved).toBeGreaterThan(0.25);
    expect.soft(pair.length).toBeGreaterThanOrEqual(8);
    expect.soft(pairDetections.length).toBeGreaterThanOrEqual(7);
    expect.soft(pairSafe.length).toBe(pairDetections.length);
    expect.soft(pairState).toMatchObject({
      calibrated: false, primaryIsCenter: false, tracking: 'lost',
      cameraMotionActive: false, cameraActionActive: false
    });
    expect.soft(loss.filter(sample => sample.detected === 0).length).toBeGreaterThanOrEqual(6);
    expect.soft(lossState).toMatchObject({
      subjects: 0, tracking: 'lost', cameraMotionActive: false, cameraActionActive: false
    });
    expect.soft(returnBeforeCalibration.filter(sample => sample.detected === 1).length).toBeGreaterThanOrEqual(6);
    expect.soft(returnBeforeCalibration.some(sample => sample.tracking === 'tracking')).toBe(false);
    expect.soft(p90Age).toBeLessThanOrEqual(500);
    expect.soft(p90Gap).toBeLessThanOrEqual(500);
    expect.soft(handGesture.filter(sample => sample.tracking === 'tracking' && !sample.torso).length)
      .toBeGreaterThanOrEqual(8);
    expect.soft(handGesture.filter(sample => sample.screen === 'play' && sample.alive).length)
      .toBeGreaterThanOrEqual(8);
    expect.soft(handGesture.filter(sample => sample.motion).length).toBeGreaterThanOrEqual(3);
    expect.soft(handMoved).toBeGreaterThan(0.25);
    expect.soft(handRelease.filter(sample => sample.tracking === 'tracking' && !sample.motion && !sample.action).length)
      .toBeGreaterThanOrEqual(6);
    expect.soft(releaseDrift).toBeLessThan(0.25);
    expect(external).toEqual([]);
    console.log(`Tactical camera: game ${lockedFps} fps, inference p90 ${Math.round(p90Age)} ms age / ${Math.round(p90Gap)} ms gap, torso ${abilityMotion.length}/${ability.length} motion with ${abilityLocked.length} locked, movement ${moved.toFixed(2)}; hand ${handGesture.filter(sample => sample.motion).length}/${handGesture.length} motion and ${handGesture.filter(sample => sample.hands > 0).length} hand-model results, movement ${handMoved.toFixed(2)}, release drift ${releaseDrift.toFixed(2)}; pair ${pairDetections.length}/${pair.length} with ${pairSafe.length} safe losses`);
  } finally {
    await browser.close();
  }
});

