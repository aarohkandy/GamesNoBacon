import assert from 'node:assert/strict';

// React to the game's own snapshots, never write to a server or game object.
export async function prepare(page) {
  const state = { player: null, game: null, shots: 0 };
  let id;
  page.on('websocket', ws => ws.on('framereceived', frame => {
    const msg = JSON.parse(frame.payload.toString());
    if (msg.type === 'welcome') id = msg.id;
    if (!msg.game) return;
    state.game = msg.game;
    state.player = msg.game.players.find(p => p.id === id);
    if (msg.game.events.some(e => e.id === id && e.type === 'shot')) state.shots++;
  }));
  state.until = async (predicate, ms = 6000) => {
    const deadline = performance.now() + ms;
    while (!predicate(state.player, state.game)) {
      if (performance.now() >= deadline) {
        const p = state.player;
        throw new Error('Unable to reach ' + predicate + ' at ' +
          JSON.stringify([state.game?.phase, p?.x, p?.z, p?.alive, p?.action]));
      }
      await page.waitForTimeout(25);
    }
  };
  await page.locator('#level-bars i').first().waitFor({ state: 'attached' });
  await page.locator('#loading').waitFor({ state: 'hidden' });
  await page.fill('#name', 'Piper');
  await page.click('[data-team=a]');
  await page.locator('#level').press('Home');
  await page.locator('#level').press('ArrowRight');
  await page.click('#play');
  await page.locator('#hud').waitFor({ state: 'visible' });
  await state.until(p => !!p);
  await page.keyboard.press('q');
  await state.until((p, g) => p.gun === 'vector' && g.phase === 'buy' && g.remaining < 1.2, 27000);
  return state;
}

export async function play(page, _, state) {
  const { until } = state;
  const k = page.keyboard;
  const pause = ms => page.waitForTimeout(ms);
  const burst = async ms => {
    await page.mouse.down();
    await pause(ms);
    await page.mouse.up();
  };
  await until((p, g) => g.phase === 'live');
  const start = state.player.z;
  await k.down('w');
  await until(p => p.z < 13.35);
  await k.down('a');
  await until(p => p.x <= -2.85 || p.action === 'Move tram east');
  await k.up('a');
  await until(p => p.action === 'Move tram east');
  await k.up('w');
  await k.down('e');
  await until((p, g) => g.tram.shift > 0);
  await k.up('e');
  await k.down('d');
  await until(p => p.x > -0.4);
  await k.up('d');
  await until((p, g) => g.tram.shift > 5);
  await burst(280);
  await pause(360);
  await burst(365);
  await k.down('w');
  await pause(550);
  await k.up('w');
  await k.press('r');
  await until(p => p.reload > 0);
  await until((p, g) => g.tram.shift === 12 && !p.reload);
  await pause(480);
  console.log('Live match', { distance: start - state.player.z, shots: state.shots, tram: state.game.tram.shift });
  assert.ok(start - state.player.z > 10 && state.shots > 0);
}
