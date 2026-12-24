// The talk key is taught in the wheelhouse, on the story's own two lines (PLAN.md 4.2). Nothing new is said:
// holding it lets the game say line 5 (hers), letting go lets it say line 6 (his).
import { createTalk } from './talk.js';

// Space is still down from line 5 if the player never let go of it
let spaceDown = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', e => { if (e.code === 'Space') spaceDown = true; }, true);
  window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; }, true);
  window.addEventListener('blur', () => { spaceDown = false; });
}

/** Resolves once the key has been held for `seconds` on end. */
async function held(ctx, key, seconds) {
  for (;;) {
    await key.until(true, 14);
    let age = 0, off = () => {};
    const full = await new Promise(resolve => {
      const stop = key.on(down => { if (!down) { off(); stop(); resolve(false); } });
      off = ctx.frame(dt => { age += dt; if (age >= seconds) { off(); stop(); resolve(true); } });
    });
    if (full) return;
    ctx.tip('Hold it down.');
  }
}

/** @type {import('./play.js').Piece} */
export default {
  id:'lesson',
  at:[{node:'wick', line:5}, {node:'wick', line:6}],
  async run(ctx) {
    const key = createTalk(ctx, {voss:false});
    if (ctx.line === 5) {
      ctx.tip('Teo is on the radio. Hold the key and talk to him.');
      await held(ctx, key, .7);
      ctx.tip('');
      await ctx.wait(.25);
    } else {
      // he has something to say: the wire runs his way as soon as she is off it
      key.speaker('teo');
      ctx.cue('radio');
      if (spaceDown) key.set(true, 'space');
      if (key.down) {
        ctx.tip('Let go to listen.');
        await key.until(false, 14);
      } else {
        ctx.tip('Let go: you listen.');
        await ctx.wait(1.6);
        if (key.down) await key.until(false, 14);
      }
      ctx.tip('');
      await ctx.wait(.3);
    }
    return {marks:[]};
  },
};
