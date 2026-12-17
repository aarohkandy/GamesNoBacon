import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const qaRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const fixture = name => path.join(qaRoot, 'tmp', name);

export function fakeCameraArgs(file) {
  return [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${file}`,
    '--autoplay-policy=no-user-gesture-required'
  ];
}

export async function waitForState(page, predicate, timeout = 20_000) {
  await page.waitForFunction(predicate, undefined, { timeout });
  return page.evaluate(() => structuredClone(window.__CAMERA_QA__));
}

