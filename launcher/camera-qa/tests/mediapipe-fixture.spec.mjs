import { test as base, expect, chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { fixture, fakeCameraArgs, qaRoot, waitForState } from './helpers.mjs';

let server;

base.beforeAll(async () => {
  server = spawn(process.execPath, ['fixture-server.mjs'], { cwd: qaRoot, stdio: 'inherit' });
  await expect.poll(async () => fetch('http://127.0.0.1:4793').then(response => response.status).catch(() => 0)).toBe(200);
});

base.afterAll(() => server?.kill('SIGTERM'));

async function withFixture(file, run) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: fakeCameraArgs(fixture(file)) });
  const context = await browser.newContext({ permissions: ['camera'], baseURL: 'http://127.0.0.1:4793' });
  const page = await context.newPage();
  try {
    await page.goto('/');
    await run(page);
  } finally {
    await browser.close();
  }
}

base('official MediaPipe person fixture produces a real pose', async () => {
  await withFixture('single-person.y4m', async page => {
    const state = await waitForState(page, () => window.__CAMERA_QA__?.found && window.__CAMERA_QA__.samples >= 3);
    expect(state.error).toBeNull();
    expect(state.maxPoses).toBeGreaterThanOrEqual(1);
    expect(state.primary.area).toBeGreaterThan(0.05);
    expect(state.primary.centerDistance).toBeLessThan(0.15);
  });
});

base('two visible people are detected while the large centered person remains primary', async () => {
  await withFixture('center-with-bystander.y4m', async page => {
    const state = await waitForState(page, () => window.__CAMERA_QA__?.maxPoses >= 2);
    expect(state.primary.index).toBeGreaterThanOrEqual(0);
    expect(state.primary.area).toBeGreaterThan(0.05);
    expect(state.primary.centerDistance).toBeLessThan(0.15);
  });
});

base('tracking loss is observable after a previously detected person disappears', async () => {
  await withFixture('person-then-loss.y4m', async page => {
    const state = await waitForState(page, () => window.__CAMERA_QA__?.lostAfterFound, 30_000);
    expect(state.found).toBe(true);
    expect(state.lostAfterFound).toBe(true);
  });
});

