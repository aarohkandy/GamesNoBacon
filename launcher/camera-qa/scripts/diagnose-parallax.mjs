import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixture = path.join(root, 'tmp', process.argv[2] || 'single-person.y4m');
const app = new URL(process.env.PARALLAX_URL || 'http://127.0.0.1:4783');
app.searchParams.set('qa', '1');
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${fixture}`,
    '--autoplay-policy=no-user-gesture-required'
  ]
});
const context = await browser.newContext({ permissions: ['camera'] });
const page = await context.newPage();
const errors = [];
page.on('console', message => message.type() === 'error' && errors.push(message.text()));
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(app.href);
  await page.getByRole('button', { name: /camera|body control|motion/i }).first().click();
  const samples = [];
  for (let second = 0; second < 18; second += 1) {
    await page.waitForTimeout(1000);
    samples.push(await page.evaluate(() => ({
      second: Math.round(performance.now() / 1000),
      state: window.__PARALLAX_TEST__?.snapshot(),
      game: window.__PARALLAX_TEST__?.game(),
      hint: document.querySelector('#px-setup-hint')?.textContent ||
        document.querySelector('#px-track-hint')?.textContent ||
        document.querySelector('#px-error')?.textContent || ''
    })));
  }
  console.log(JSON.stringify({ fixture: path.basename(fixture), errors, samples }, null, 2));
} finally {
  await browser.close();
}
