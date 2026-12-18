import { test, expect } from '@playwright/test';
import { join } from 'node:path';

// The stub has its own menu. Exercise the real library against its fake API.
async function serveLibrary(page, baseURL) {
  const root = join(import.meta.dirname, '../../public');
  await page.route(new URL('/**', baseURL).href, route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith('/api/') || pathname.startsWith('/previews/')) return route.continue();
    return route.fulfill({ path: join(root, pathname === '/' ? 'index.html' : pathname) });
  });
}

test('library sounds require explicit opt-in on every visit', async ({ page, baseURL }) => {
  if (process.env.QA_STUB === '1') await serveLibrary(page, baseURL);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Exercise the actual sound graph without connecting it to a speaker.
    window.contexts = 0;
    window.chimes = 0;
    window.AudioContext = class extends OfflineAudioContext {
      constructor() { super(1, 24000, 24000); window.contexts++; }
      createOscillator() { window.chimes++; return super.createOscillator(); }
      async close() {}
    };
  });
  const audio = page.getByRole('button', { name: 'Library sounds' });
  const muted = async () => {
    await expect(audio).toHaveAttribute('aria-pressed', 'false');
    await expect(audio.locator('use')).toHaveAttribute('href', '#mute');
  };
  const counts = () => page.evaluate(() => [window.contexts, window.chimes]);
  await page.goto('/');
  await muted();
  await page.evaluate(() => document.querySelector('#audio').click());
  await muted();
  await page.locator('#next-game').click();
  expect(await counts()).toEqual([0, 0]);

  await page.evaluate(() => localStorage.setItem('arcade.sound', 'on'));
  await page.reload();
  await muted();
  await page.keyboard.press('ArrowRight');
  await page.locator('.tile').first().click();
  await page.locator('#learn').click();
  await page.keyboard.press('Escape');
  // A Play click must stay silent. Keep test traffic out of live game servers.
  await page.route('**/api/*/start', route => route.fulfill({
    status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'QA launch intercepted' }),
  }));
  await page.locator('#launch').click();
  await expect(page.locator('#report')).toHaveText('QA launch intercepted');
  await page.locator('#next-game').click();
  await muted();
  expect(await counts()).toEqual([0, 0]);
  await page.screenshot({ path: join(import.meta.dirname, '../artifacts/library-muted.png'), animations: 'disabled' });

  await audio.click();
  await expect(audio).toHaveAttribute('aria-pressed', 'true');
  expect(await counts()).toEqual([1, 1]);
  await audio.click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('#report')).toHaveText('QA launch intercepted');
  await page.locator('#previous').click();
  await muted();
  expect(await counts()).toEqual([1, 1]);

  await audio.click();
  // Simulate a back-forward cache restoration that keeps the page's JS heap.
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await muted();
  await page.keyboard.press('ArrowLeft');
  expect((await counts())[1]).toBe(2);
  await audio.click();
  await page.reload();
  await page.locator('#next-game').click();
  await muted();
  expect(await counts()).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test('arrow selection followed by Enter launches the chosen game after closing the guide', async ({ page, baseURL }) => {
  if (process.env.QA_STUB === '1') await serveLibrary(page, baseURL);
  const launches = [];
  await page.route('**/api/*/start', route => {
    launches.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 409, json: { error: 'Launch captured' } });
  });
  await page.goto('/');
  await page.locator('#learn').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('body')).toHaveAttribute('data-game', 'parallax');
  await page.keyboard.press('Escape');
  for (const game of ['crosswind', 'afterlight', 'parallax']) {
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('body')).toHaveAttribute('data-game', game);
    await expect(page.locator('.tile[aria-pressed="true"]')).toBeFocused({ timeout: 2000 });
    await page.keyboard.press('Enter');
    await expect(page.locator('#report')).toHaveText('Launch captured');
  }
  expect(launches).toEqual(['/api/crosswind/start', '/api/afterlight/start', '/api/parallax/start']);
});

test('camera setup opens solo Aphelion without asking for access in the library', async ({ page, baseURL }) => {
  if (process.env.QA_STUB === '1') await serveLibrary(page, baseURL);
  const target = 'http://localhost:4973/';
  await page.route('**/api/parallax/start', route => route.fulfill({
    json: { id: 'parallax', port: 4973, state: 'running', url: target, mode: 'solo', available: true }
  }));
  await page.route(target + '**', route => route.fulfill({ contentType: 'text/html', body: 'Parallax' }));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => { throw new Error('Camera requested in the library'); };
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  const setup = page.locator('#camera-setup');
  await expect(setup).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(setup).toBeHidden();
  await page.keyboard.press('ArrowLeft');
  await setup.click();
  await expect(page).toHaveURL(target + '?arena=cape&mode=solo&setup=1');
  expect(errors).toEqual([]);
});
