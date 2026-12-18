import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkToSil } from '../support/ferry-walk.mjs';

const qaRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactDir = path.join(qaRoot, 'artifacts');
const gameIds = ['crosswind', 'afterlight', 'parallax'];
const gameLabel = {
  crosswind: /crosswind/i,
  afterlight: /afterlight/i,
  parallax: /parallax/i,
};
const startLabel = {
  crosswind: /start|play|deploy|training|enter|match/i,
  afterlight: /begin|start|play|story|enter|continue/i,
  parallax: /calibrate|begin|start|play|enter|explore|camera/i,
};
const qaOwned = new Set();

test.describe.configure({ mode: 'serial' });

function monitorPage(page) {
  const diagnostic = { consoleErrors: [], pageErrors: [], failedRequests: [], abortedMedia: [], badResponses: [], externalRequests: [], responses: [] };
  const local = raw => {
    const url = new URL(raw);
    return ['data:', 'blob:'].includes(url.protocol) || ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  };
  page.on('console', message => {
    if (message.type() === 'error') diagnostic.consoleErrors.push(message.text());
  });
  page.on('pageerror', error => diagnostic.pageErrors.push(error.message));
  page.on('requestfailed', request => {
    const record = { url: request.url(), error: request.failure()?.errorText || 'unknown', type: request.resourceType() };
    const media = /\.(m4a|mp3|ogg|wav|aac|mp4|webm)(?:[?#]|$)/i.test(record.url) || record.type === 'media';
    if (media && record.error.includes('ERR_ABORTED')) diagnostic.abortedMedia.push(record);
    else diagnostic.failedRequests.push(record);
  });
  page.on('request', request => {
    if (!local(request.url())) diagnostic.externalRequests.push({ url: request.url(), type: request.resourceType() });
  });
  page.on('websocket', socket => {
    if (!local(socket.url())) diagnostic.externalRequests.push({ url: socket.url(), type: 'websocket' });
  });
  page.on('response', response => {
    const record = { url: response.url(), status: response.status(), type: response.request().resourceType() };
    diagnostic.responses.push(record);
    if (response.status() >= 400) diagnostic.badResponses.push(record);
  });
  return diagnostic;
}

async function status(request) {
  const response = await request.get('/api/status');
  expect(response.ok(), 'launcher status endpoint').toBeTruthy();
  const payload = await response.json();
  expect(Array.isArray(payload.games), 'status games array').toBeTruthy();
  return payload.games;
}

async function waitForState(request, id, wanted) {
  let latest;
  await expect.poll(async () => {
    latest = (await status(request)).find(game => game.id === id);
    return latest?.state;
  }, { timeout: Number(process.env.QA_START_TIMEOUT_MS || 60_000), intervals: [100, 250, 500, 1_000] }).toBe(wanted);
  return latest;
}

async function currentGame(request, id) {
  return (await status(request)).find(game => game.id === id);
}

async function ensureRunning(request, id, mode = 'solo') {
  const current = await currentGame(request, id);
  expect(current, `${id} is registered`).toBeTruthy();
  expect(current.available, `${id} project is available`).toBeTruthy();
  if (current.state === 'running') return current;
  if (current.state === 'starting') return waitForState(request, id, 'running');
  expect(current.state, `${id} can be started without disturbing another run`).toBe('stopped');
  const response = await request.post(`/api/${id}/start`, { data: { mode } });
  expect(response.ok(), `${id} ${mode} start accepted`).toBeTruthy();
  const accepted = await response.json();
  expect(['starting', 'running']).toContain(accepted.state);
  qaOwned.add(id);
  return waitForState(request, id, 'running');
}

async function stopOwned(request, id) {
  if (!qaOwned.has(id)) return;
  const response = await request.post(`/api/${id}/stop`, { data: {} });
  expect(response.ok(), `${id} QA-owned process stops`).toBeTruthy();
  await waitForState(request, id, 'stopped');
  qaOwned.delete(id);
}

async function cleanupOwned(request) {
  for (const id of [...qaOwned]) await stopOwned(request, id).catch(() => {});
}

async function heapMetrics(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  const result = await session.send('Performance.getMetrics');
  await session.detach();
  const values = Object.fromEntries(result.metrics.map(metric => [metric.name, metric.value]));
  return {
    jsHeapUsedBytes: values.JSHeapUsedSize ?? null,
    jsHeapTotalBytes: values.JSHeapTotalSize ?? null,
    domNodes: values.Nodes ?? null,
    documents: values.Documents ?? null,
  };
}

async function frameMetrics(page, frames = 120) {
  const intervals = await page.evaluate(frameCount => new Promise(resolve => {
    const samples = [];
    let previous;
    function frame(now) {
      if (previous !== undefined) samples.push(now - previous);
      previous = now;
      if (samples.length >= frameCount) resolve(samples);
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }), frames);
  const ordered = [...intervals].sort((a, b) => a - b);
  const percentile = value => ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * value))];
  const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
  return {
    sampleFrames: intervals.length,
    averageFrameMs: Number(average.toFixed(2)),
    p50FrameMs: Number(percentile(0.5).toFixed(2)),
    p95FrameMs: Number(percentile(0.95).toFixed(2)),
    estimatedFps: Number((1000 / average).toFixed(1)),
  };
}

async function engineMetrics(page, warmupMs = 2_000, sampleMs = 5_000) {
  const hook = await readGameHook(page);
  if (hook?.source !== 'parallax' || !Number.isFinite(hook.game?.fps)) return null;
  await page.keyboard.down('KeyW');
  try {
    return await page.evaluate(async ({ warmupMs, sampleMs }) => {
      const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
      await pause(warmupMs);
      const start = performance.now();
      const samples = [];
      const positions = [];
      while (performance.now() - start < sampleMs) {
        const game = window.__PARALLAX_TEST__?.game?.();
        if (Number.isFinite(game?.fps)) samples.push(game.fps);
        if (Number.isFinite(game?.x) && Number.isFinite(game?.z)) positions.push([game.x, game.z]);
        await pause(250);
      }
      const ordered = [...samples].sort((a, b) => a - b);
      const average = samples.reduce((sum, value) => sum + value, 0) / samples.length;
      const first = positions[0], last = positions.at(-1);
      return {
        warmupMs,
        sampleMs,
        sampleCount: samples.length,
        averageFps: Number(average.toFixed(1)),
        medianFps: ordered[Math.floor(ordered.length / 2)] ?? null,
        minimumFps: ordered[0] ?? null,
        maximumFps: ordered.at(-1) ?? null,
        movementDistance: first && last ? Number(Math.hypot(last[0] - first[0], last[1] - first[1]).toFixed(3)) : null,
        final: window.__PARALLAX_TEST__?.game?.() || null,
      };
    }, { warmupMs, sampleMs });
  } finally {
    await page.keyboard.up('KeyW');
  }
}

async function readGameHook(page) {
  return page.evaluate(() => {
    if (window.__PARALLAX_TEST__) {
      try {
        const camera = window.__PARALLAX_TEST__.snapshot?.() || null;
        const game = window.__PARALLAX_TEST__.game?.() || null;
        return { source: 'parallax', phase: game?.screen === 'play' ? 'gameplay' : 'menu', camera, game };
      } catch (error) {
        return { source: 'parallax', phase: 'booting', error: String(error) };
      }
    }
    if (window.__GAME_QA__) return { source: 'generic', ...window.__GAME_QA__ };
    return null;
  });
}

async function enterGameplay(page, id) {
  const hookBefore = await readGameHook(page);
  const bodyTextBefore = await page.locator('body').innerText();
  const buttons = page.locator('button:visible, [role="button"]:visible');
  const count = await buttons.count();
  let action = 'keyboard-enter';
  if (id === 'parallax') {
    const keyboard = page.getByRole('button', { name: /(?:play|resume|join) with keyboard/i }).first();
    if (await keyboard.isVisible().catch(() => false)) {
      const text = (await keyboard.innerText()).trim();
      await keyboard.click();
      action = `clicked:${text.slice(0, 80)}`;
    }
  }
  if (action === 'keyboard-enter') {
    for (let index = 0; index < count; index++) {
      const button = buttons.nth(index);
      const text = (await button.innerText().catch(() => '')).trim();
      if (!startLabel[id].test(text)) continue;
      await button.click();
      action = `clicked:${text.slice(0, 80)}`;
      break;
    }
  }
  if (action === 'keyboard-enter') await page.keyboard.press('Enter');

  await page.waitForFunction(textBefore => {
    if (window.__GAME_QA__?.phase === 'gameplay') return true;
    if (window.__PARALLAX_TEST__?.game?.().screen === 'play') return true;
    if (document.body.dataset.phase === 'gameplay') return true;
    const canvas = document.querySelector('canvas');
    const menu = document.querySelector('#menu');
    if (canvas && canvas.getBoundingClientRect().width > 300 && (!menu || menu.hidden || getComputedStyle(menu).display === 'none')) return true;
    if (document.body.innerText !== textBefore) return true;
    return [...document.querySelectorAll('[data-gameplay], [data-scene], .gameplay, .scene')].some(node => {
      const box = node.getBoundingClientRect();
      return box.width > 500 && box.height > 300 && getComputedStyle(node).visibility !== 'hidden';
    });
  }, bodyTextBefore, { timeout: 5_000 }).catch(() => {});

  const hook = await readGameHook(page);
  const state = await page.evaluate(() => ({
    phase: document.body.dataset.phase || 'unknown',
    canvas: [...document.querySelectorAll('canvas')].some(canvas => {
      const box = canvas.getBoundingClientRect();
      return box.width > 300 && box.height > 150;
    }),
    menuVisible: (() => {
      const menu = document.querySelector('#menu');
      if (!menu) return false;
      const box = menu.getBoundingClientRect();
      return !menu.hidden && box.width > 0 && box.height > 0 && getComputedStyle(menu).display !== 'none';
    })(),
  }));
  state.hook = hook;
  if (hook?.phase) state.phase = hook.phase;
  const bodyTextAfter = await page.locator('body').innerText();
  state.activeEvidence = state.phase === 'gameplay'
    || (state.canvas && !state.menuVisible)
    || await page.locator('[data-gameplay]:visible, [data-scene]:visible, .gameplay:visible, .scene:visible').count() > 0
    || bodyTextAfter !== bodyTextBefore;
  expect(await page.locator('body').isVisible(), `${id} body remains visible after entry`).toBeTruthy();
  return { action, hookBefore, ...state };
}

async function exerciseControls(page, id) {
  let beforeHook = await readGameHook(page);
  if (id === 'parallax' && beforeHook?.game?.phase && beforeHook.game.phase !== 'live') {
    await expect.poll(async () => (await readGameHook(page))?.game?.phase, {
      timeout: 20_000, intervals: [100, 250, 500],
    }).toBe('live');
    beforeHook = await readGameHook(page);
  }
  const before = beforeHook?.inputCount ?? null;
  if (id === 'afterlight' && process.env.QA_STUB !== '1') {
    const walk = await walkToSil(page, artifactDir);
    return { positionVerified: true, walk };
  }
  if (id === 'afterlight') {
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    const choice = page.locator('button:visible').filter({ hasText: /answer|choose|continue|silent|accept|refuse/i }).first();
    if (await choice.count()) await choice.click();
  } else {
    if (id === 'parallax' && Number.isFinite(beforeHook?.game?.x) && Number.isFinite(beforeHook?.game?.z)) {
      await page.keyboard.down('KeyW');
      try {
        await expect.poll(async () => {
          const live = await readGameHook(page);
          return Math.hypot((live?.game?.x ?? beforeHook.game.x) - beforeHook.game.x, (live?.game?.z ?? beforeHook.game.z) - beforeHook.game.z);
        }, { timeout: 3_000, intervals: [50, 100, 200] }).toBeGreaterThan(0.001);
      } finally {
        await page.keyboard.up('KeyW');
      }
    }
    const keys = id === 'parallax' ? ['KeyW', 'KeyW', 'KeyD', 'Space'] : ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'];
    for (const key of keys) {
      await page.keyboard.down(key);
      await page.keyboard.up(key);
    }
    await page.mouse.move(400, 300);
    await page.mouse.move(700, 420, { steps: 4 });
    await page.mouse.click(700, 420);
  }
  const afterHook = await readGameHook(page);
  const after = afterHook?.inputCount ?? null;
  if (before !== null && after !== null) expect(after, `${id} QA hook observed controls`).toBeGreaterThan(before);
  let positionVerified = false;
  if (beforeHook?.source === 'parallax' && afterHook?.source === 'parallax') {
    const a = beforeHook.game, b = afterHook.game;
    if ([a?.x, a?.z, b?.x, b?.z].every(Number.isFinite)) {
      positionVerified = Math.hypot(b.x - a.x, b.z - a.z) > 0.001;
      expect(positionVerified, `${id} QA hook observed keyboard movement`).toBeTruthy();
    }
  }
  return { before, after, hookVerified: before !== null && after !== null, positionVerified };
}

test.beforeAll(async () => {
  await fs.mkdir(artifactDir, { recursive: true });
});

test.afterAll(async ({ request }) => {
  await cleanupOwned(request);
});

test('launcher has three playable entries and clean assets at both target viewports', async ({ page, request }) => {
  const diagnostic = monitorPage(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toBeVisible();
  const text = await page.locator('body').innerText();
  for (const id of gameIds) expect(text, `launcher names ${id}`).toMatch(gameLabel[id]);

  await page.screenshot({ path: path.join(artifactDir, 'launcher-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: path.join(artifactDir, 'launcher-laptop.png'), fullPage: true });

  for (const id of gameIds) {
    const preview = await request.get(`/previews/${id}.jpg`);
    expect(preview.ok(), `${id} preview loads`).toBeTruthy();
    expect(preview.headers()['content-type'] || '', `${id} preview is an image`).toMatch(/^image\//);
  }
  expect(diagnostic.responses.length, 'launcher made document and asset requests').toBeGreaterThan(3);
  expect(diagnostic.failedRequests, 'launcher request failures').toEqual([]);
  expect(diagnostic.badResponses, 'launcher HTTP errors').toEqual([]);
  expect(diagnostic.externalRequests, 'launcher remains local').toEqual([]);
  expect(diagnostic.pageErrors, 'launcher page errors').toEqual([]);
  expect(diagnostic.consoleErrors, 'launcher console errors').toEqual([]);
});

test('launcher API validates schema and rejects bad requests without mutating running games', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.ok(), 'launcher health endpoint').toBeTruthy();
  expect(await health.json()).toEqual({ launcher: 'local-game-suite' });
  const games = await status(request);
  expect(games.map(game => game.id).sort()).toEqual([...gameIds].sort());
  for (const game of games) {
    expect(game).toMatchObject({
      id: expect.any(String),
      port: expect.any(Number),
      state: expect.stringMatching(/^(stopped|starting|running|stopping|error)$/),
      mode: expect.stringMatching(/^(solo|lan)$/),
      lanUrls: expect.any(Array),
      managed: expect.any(Boolean),
      available: expect.any(Boolean),
    });
  }

  expect((await request.post('/api/not-a-game/start', { data: { mode: 'solo' } })).ok(), 'unknown game rejected').toBeFalsy();
  expect((await request.post('/api/afterlight/start', { data: { mode: 'lan' } })).ok(), 'unsupported LAN rejected').toBeFalsy();
  expect((await request.post('/api/crosswind/start', { data: { mode: 'invalid' } })).ok(), 'invalid mode rejected').toBeFalsy();
});

test('Crosswind and Parallax LAN modes advertise private addresses and leave no listener behind', async ({ request }, testInfo) => {
  test.skip(process.env.QA_SKIP_LAN === '1', 'LAN mutation disabled for this run');
  for (const id of ['crosswind', 'parallax']) {
    const before = await currentGame(request, id);
    if (before.state !== 'stopped') {
      testInfo.annotations.push({ type: 'preserved-process', description: `${id} was ${before.state}; LAN mutation skipped` });
      continue;
    }
    const running = await ensureRunning(request, id, 'lan');
    expect(running.mode, `${id} entered LAN mode`).toBe('lan');
    expect(running.url).toMatch(/^https?:\/\//);
    expect(running.lanUrls.length, `${id} advertises at least one LAN URL`).toBeGreaterThan(0);
    await stopOwned(request, id);
    expect((await currentGame(request, id)).state, `${id} LAN listener closed`).toBe('stopped');
  }
});

for (const id of gameIds) {
  test(`${id} reaches active play with clean networking, input, screenshots, frame timing, and heap evidence`, async ({ page, request }) => {
    const game = await ensureRunning(request, id, 'solo');
    expect(game.url, `${id} running URL`).toMatch(/^https?:\/\//);

    const diagnostic = monitorPage(page);
    const playUrl = new URL(game.url);
    if (id === 'parallax') playUrl.searchParams.set('qa', '1');
    await page.goto(playUrl.href, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toBeVisible();
    const menuHeap = await heapMetrics(page);
    const entry = await enterGameplay(page, id);
    expect(entry.activeEvidence, `${id} left its menu before active-game measurements`).toBeTruthy();
    if (entry.hook) expect(entry.phase, `${id} QA hook reports active gameplay`).toBe('gameplay');
    const controls = await exerciseControls(page, id);
    const gameplayHeap = await heapMetrics(page);
    const engine = await engineMetrics(page);
    const frames = await frameMetrics(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: path.join(artifactDir, `${id}-gameplay-desktop.png`), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: path.join(artifactDir, `${id}-gameplay-laptop.png`), fullPage: true });

    const evidence = {
      id,
      runningUrl: game.url,
      entry,
      controls,
      menu: { heap: menuHeap },
      activeGameplay: {
        heap: gameplayHeap,
        heapDeltaBytes: gameplayHeap.jsHeapUsedBytes !== null && menuHeap.jsHeapUsedBytes !== null
          ? gameplayHeap.jsHeapUsedBytes - menuHeap.jsHeapUsedBytes
          : null,
        engine,
        presentation: frames,
        frames,
      },
      network: diagnostic,
      measuredAt: new Date().toISOString(),
    };
    await fs.writeFile(path.join(artifactDir, `${id}-evidence.json`), `${JSON.stringify(evidence, null, 2)}\n`);

    expect(frames.sampleFrames).toBe(120);
    expect(frames.estimatedFps, `${id} active gameplay browser presentation rate`).toBeGreaterThan(20);
    if (engine) expect(engine.sampleCount, `${id} sustained in-game FPS samples`).toBeGreaterThan(10);
    expect(diagnostic.responses.length, `${id} loaded document or assets`).toBeGreaterThan(0);
    expect(diagnostic.failedRequests, `${id} request failures`).toEqual([]);
    expect(diagnostic.badResponses, `${id} HTTP errors`).toEqual([]);
    expect(diagnostic.externalRequests, `${id} remains local`).toEqual([]);
    expect(diagnostic.pageErrors, `${id} page errors`).toEqual([]);
    expect(diagnostic.consoleErrors, `${id} console errors`).toEqual([]);

    await stopOwned(request, id);
  });
}

test('Parallax free roam reaches Port Meridian play independently of Tactical 5v5', async ({ page, request }) => {
  const game = await ensureRunning(request, 'parallax', 'solo');
  const roamUrl = new URL('roam.html?qa=1', game.url);
  const diagnostic = monitorPage(page);
  await page.goto(roamUrl.href, { waitUntil: 'networkidle' });
  await expect(page).toHaveTitle(/Parallax.*Port Meridian/i);
  const menuHeap = await heapMetrics(page);
  const entry = await enterGameplay(page, 'parallax');
  expect(entry.activeEvidence, 'free roam left its title before active measurements').toBeTruthy();
  if (entry.hook) expect(entry.phase, 'free roam QA hook reports play').toBe('gameplay');
  const controls = await exerciseControls(page, 'parallax');
  const gameplayHeap = await heapMetrics(page);
  const engine = await engineMetrics(page);
  const frames = await frameMetrics(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: path.join(artifactDir, 'parallax-roam-gameplay-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: path.join(artifactDir, 'parallax-roam-gameplay-laptop.png'), fullPage: true });
  const evidence = {
    id: 'parallax-roam', runningUrl: roamUrl.href, entry, controls,
    menu: { heap: menuHeap },
    activeGameplay: {
      heap: gameplayHeap,
      heapDeltaBytes: gameplayHeap.jsHeapUsedBytes !== null && menuHeap.jsHeapUsedBytes !== null
        ? gameplayHeap.jsHeapUsedBytes - menuHeap.jsHeapUsedBytes : null,
      engine,
      presentation: frames,
      frames,
    },
    network: diagnostic, measuredAt: new Date().toISOString(),
  };
  await fs.writeFile(path.join(artifactDir, 'parallax-roam-evidence.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  expect(frames.estimatedFps, 'free-roam active presentation rate').toBeGreaterThan(20);
  expect(engine?.sampleCount, 'free-roam sustained in-game FPS samples').toBeGreaterThan(10);
  expect(diagnostic.failedRequests, 'free-roam request failures').toEqual([]);
  expect(diagnostic.badResponses, 'free-roam HTTP errors').toEqual([]);
  expect(diagnostic.externalRequests, 'free roam remains local').toEqual([]);
  expect(diagnostic.pageErrors, 'free-roam page errors').toEqual([]);
  expect(diagnostic.consoleErrors, 'free-roam console errors').toEqual([]);
  await stopOwned(request, 'parallax');
});
