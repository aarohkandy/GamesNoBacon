import { test, expect, chromium } from '@playwright/test';
import { fixture, fakeCameraArgs } from './helpers.mjs';

const appUrl = process.env.PARALLAX_URL || 'http://127.0.0.1:4783';
const qaUrl = new URL(appUrl);
qaUrl.searchParams.set('qa', '1');

async function cameraApi(page) {
  return page.evaluate(() => {
    const api = window.__PARALLAX_TEST__;
    if (!api || typeof api.snapshot !== 'function') return null;
    return api.snapshot();
  });
}

test.describe('Parallax camera controls', () => {
  test('camera denial preserves a playable keyboard and mouse path', async () => {
    const browser = await chromium.launch({
      channel: 'chrome', headless: true,
      args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${fixture('single-person.y4m')}`]
    });
    const context = await browser.newContext({ permissions: [] });
    const page = await context.newPage();
    try {
      await page.goto(qaUrl.href);
      const start = page.getByRole('button', { name: /camera|body control|motion/i }).first();
      await expect(start, 'Parallax must expose an explicit camera start action').toBeVisible();
      await start.click();
      await expect(page.getByText(/denied|permission|keyboard|mouse/i).first()).toBeVisible();
      const api = await cameraApi(page);
      expect(api).toMatchObject({ camera: 'denied', fallbackPlayable: true });
      await page.getByRole('button', { name: /keyboard/i }).first().click();
      await expect.poll(() => cameraApi(page)).toMatchObject({ camera: 'inactive', fallbackPlayable: true });
    } finally {
      await browser.close();
    }
  });

  test('inferred camera movement changes the player position at an interactive frame rate', async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeCameraArgs(fixture('person-shifts.y4m')) });
    const context = await browser.newContext({ permissions: ['camera'] });
    const page = await context.newPage();
    try {
      await page.goto(qaUrl.href);
      const start = page.getByRole('button', { name: /camera|body control|motion/i }).first();
      await expect(start).toBeVisible();
      await start.click();
      await expect.poll(() => cameraApi(page), { timeout: 25_000 }).toMatchObject({ camera: 'active', calibrated: true, subjects: 1 });
      const initial = await page.evaluate(() => window.__PARALLAX_TEST__.game());
      await expect.poll(async () => {
        const state = await cameraApi(page);
        return state?.cameraMotionActive;
      }, { timeout: 15_000 }).toBe(true);
      await expect.poll(async () => {
        const game = await page.evaluate(() => window.__PARALLAX_TEST__.game());
        return Math.hypot(game.x - initial.x, game.z - initial.z);
      }, { timeout: 15_000 }).toBeGreaterThan(0.25);
      await expect.poll(async () => {
        const game = await page.evaluate(() => window.__PARALLAX_TEST__.game());
        return game.fps;
      }, { timeout: 10_000 }).toBeGreaterThanOrEqual(20);
    } finally {
      await browser.close();
    }
  });

  test('a remaining bystander does not replace the calibrated player after the player leaves', async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeCameraArgs(fixture('primary-leaves-bystander.y4m')) });
    const context = await browser.newContext({ permissions: ['camera'] });
    const page = await context.newPage();
    try {
      await page.goto(qaUrl.href);
      await page.getByRole('button', { name: /camera|body control|motion/i }).first().click();
      await expect.poll(() => cameraApi(page), { timeout: 25_000 }).toMatchObject({ camera: 'active', calibrated: true });
      await expect.poll(() => cameraApi(page), { timeout: 20_000 }).toMatchObject({
        subjects: 1,
        calibrated: false,
        primaryIsCenter: false,
        tracking: 'lost',
        cameraMotionActive: false,
        cameraActionActive: false
      });
    } finally {
      await browser.close();
    }
  });

  test('loss of the tracked person stops camera-driven movement and actions', async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeCameraArgs(fixture('person-then-loss.y4m')) });
    const context = await browser.newContext({ permissions: ['camera'] });
    const page = await context.newPage();
    try {
      await page.goto(qaUrl.href);
      await page.getByRole('button', { name: /camera|body control|motion/i }).first().click();
      await expect.poll(() => cameraApi(page), { timeout: 25_000 }).toMatchObject({ tracking: 'lost', cameraMotionActive: false, cameraActionActive: false });
    } finally {
      await browser.close();
    }
  });
});

