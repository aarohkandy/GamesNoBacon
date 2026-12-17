import { expect } from '@playwright/test';
import path from 'node:path';

export async function walkToSil(page, artifactDir) {
  const deck = page.locator('[data-stop][data-position]').filter({ has: page.locator('.walk-world canvas') });
  const screen = page.locator('#screen');
  await expect(deck).toBeVisible();
  await expect(deck.locator('.walk-world.ready')).toHaveCSS('opacity', '1');
  await expect(screen).toHaveAttribute('data-scene', 'returns');
  await expect(screen).toHaveAttribute('data-line', '0');
  const position = async () => (await deck.getAttribute('data-position')).split(',').map(Number);
  const start = await position();
  const displacement = async () => {
    const [x,z] = await position();
    return Math.hypot(x - start[0], z - start[1]);
  };
  await page.screenshot({ path: path.join(artifactDir, 'afterlight-ferry.png') });
  await page.keyboard.down('KeyW');
  try {
    await expect.poll(displacement, { timeout: 5000, intervals: [50, 100] }).toBeGreaterThan(0.7);
  } finally {
    await page.keyboard.up('KeyW');
  }
  const walked = await displacement();
  await expect(screen).toHaveAttribute('data-line', '0');
  await page.keyboard.press('KeyE');
  await expect(deck).toHaveAttribute('data-phase', 'near');
  await expect(screen.locator('.speaker')).toHaveText('Sil');
  await expect(screen).toHaveAttribute('data-line', '1');
  return { start, arrival: await position(), walked, stop: await deck.getAttribute('data-stop') };
}
