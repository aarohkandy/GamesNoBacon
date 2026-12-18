import { GEAR } from '../../parallax/tactical/shared/gear.js';
import assert from 'node:assert/strict';

// Only observe the same loopback diagnostics as the game's browser tests.
// The page receives all player actions through its normal keyboard and UI.
const state = page => page.evaluate(() => window.__PARALLAX_TEST__.game());
const ready = page => page.waitForFunction(
  () => window.__PARALLAX_TEST__?.game().screen === 'title', null, { timeout: 45000 }
);

async function holdUntil(page, key, condition, argument, timeout = 3000) {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(condition, argument, { timeout });
  } finally {
    await page.keyboard.up(key);
  }
}

async function loadout(page, arena) {
  assert.ok(['cape', 'ridge'].includes(arena), 'Use cape or ridge');
  await ready(page);
  if ((await state(page)).arena !== arena) {
    await Promise.all([
      page.waitForURL(url => url.searchParams.get('arena') === arena),
      page.locator('#map-next').click()
    ]);
    await ready(page);
  }
  await page.locator('#mode-solo').click();
  await page.locator('[data-team="a"]').click();
  // Keep enough time to show both approaches while the bots contest mid.
  await page.locator('#level').press('Home');
  await page.locator('#level').press('ArrowRight');
  await page.locator('#play').click();
  await page.waitForFunction(() => window.__PARALLAX_TEST__.game().phase === 'buy');
  await page.keyboard.press('b');
  await page.locator('[data-buy="vector"]').click();
  await page.locator('[data-buy="armor"]').click();
  await page.waitForFunction(() => window.__PARALLAX_TEST__.game().armor === 100);
  await page.keyboard.press('b');
  await page.waitForFunction(() => window.__PARALLAX_TEST__.game().screen === 'play');
}

// Track Swift 07 across the Transfer apron during the real buy countdown.
export async function prepareFlypast(page, arena) {
  await loadout(page, arena);
  await holdUntil(page, 'ArrowUp', () => window.__PARALLAX_TEST__.game().pitch >= .30);
  await holdUntil(page, 'ArrowLeft', () => window.__PARALLAX_TEST__.game().yaw >= .56);
  await page.waitForFunction(() => window.__PARALLAX_TEST__.game().remaining < 12.2);
  const g = await state(page);
  assert.ok(g.phase === 'buy' && g.remaining > 11.4, 'Missed the incoming flypast');
}

export async function playFlypast(page) {
  const waitForClock = n => page.waitForFunction(stop => window.__PARALLAX_TEST__.game().remaining < stop, n);
  await waitForClock(9.8);
  await holdUntil(page, 'ArrowRight', () => window.__PARALLAX_TEST__.game().yaw < -.03);
  await waitForClock(8.6);
  await holdUntil(page, 'ArrowRight', () => window.__PARALLAX_TEST__.game().yaw < -.93);
  await waitForClock(5.95);
  const g = await state(page);
  assert.equal(g.phase, 'buy');
  console.log('Flypast', { yaw: g.yaw, pitch: g.pitch, remaining: g.remaining, fps: g.fps });
}

export async function prepare(page, arena) {
  await loadout(page, arena);
  // Look above Transfer at the orbital fleet, or up at the rail junction.
  await holdUntil(page, 'ArrowUp', pitch => window.__PARALLAX_TEST__.game().pitch >= pitch,
    arena === 'cape' ? .43 : .18);
  await page.waitForFunction(() => window.__PARALLAX_TEST__.game().phase === 'live',
    null, { timeout: 35000 });
  const g = await state(page);
  assert.deepEqual([g.arena, g.mode, g.team, g.item, g.roster, g.alive, g.level],
    [arena, 'solo', 'a', 'vector', 10, true, 2]);
}

export async function play(page, arena) {
  const orbital = arena === 'cape';
  const held = new Set();
  const move = async (keys, ms) => {
    for (const key of held) if (!keys.includes(key)) {
      await page.keyboard.up(key);
      held.delete(key);
    }
    for (const key of keys) if (!held.has(key)) {
      await page.keyboard.down(key);
      held.add(key);
    }
    if (ms) await page.waitForTimeout(ms);
  };

  try {
    // Step back to reveal the squad, then run through the first opening.
    await move(['s'], 640);
    await move(['w']);
    await holdUntil(page, 'ArrowDown', () => window.__PARALLAX_TEST__.game().pitch <= .055);
    await page.waitForFunction(() => window.__PARALLAX_TEST__.game().z < 15.9, null,
      { timeout: 5200 });

    // The deck's protected lane runs right of the wall. The city entrance
    // is on the left, tucked between the low curb and the arch pillar.
    if (orbital) {
      await holdUntil(page, 'd', () => window.__PARALLAX_TEST__.game().x >= 2.55);
    } else {
      await holdUntil(page, 'a', () => window.__PARALLAX_TEST__.game().x <= -3.9);
    }
    await move(['w', 'f'], 440);
    await move(['w'], 580);
    await move(['w', 'f'], 490);
    await move([], 90);
    const contact = await state(page);
    assert.ok(contact.z < 10 && contact.energy < GEAR.vector.mag, 'No advance or volley in the central lane');

    // Reload in cover, glance across the lane and step out for another burst.
    const back = orbital ? 'a' : 'd';
    const out = orbital ? 'd' : 'a';
    const scan = orbital ? 'ArrowLeft' : 'ArrowRight';
    const returnView = orbital ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.press('r');
    await move(['s'], 1120);
    await move([back, scan], 290);
    await move([back], 330);
    await move([out, returnView], 290);
    await move([out], orbital ? 430 : 290);
    await move(['w', 'f'], 510);
    await move(['w'], 380);
    await move(['w', scan], 160);
    await move(['f'], 380);
    await move([out, returnView], 190);
    await move(['w', 'f'], 580);
    await move(['w'], 360);
    const finish = await state(page);
    console.log('Parallax', { arena, contactZ: contact.z, energy: contact.energy,
      endZ: finish.z, alive: finish.alive, fps: finish.fps });
  } finally {
    await move([]);
  }
}
