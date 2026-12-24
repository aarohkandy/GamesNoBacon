// Call Two (PLAN.md 4.7): the city telephone, in four short turns between the story's own lines, on the
// node's own pictures. The last is the pocket: keep him talking while Voss tries to get back in.
import { createTalk, createCall, talkCards } from './talk.js';
import { createTeoHand } from './teo-hand.js';

// where his hand was left, from one turn to the next
let left = null;

/** Her lamp: about a second to get on the key, with the words to say if you have not said them. */
async function answered(ctx, key, names, seconds) {
  const tray = names.length ? talkCards(ctx, names, {idle:0}) : null;
  let card = false;
  tray?.picked.then(() => { card = true; key.set(true, 'card'); });
  let age = 0, off = () => {};
  await new Promise(resolve => {
    if (key.down) { resolve(); return; }
    const stop = key.on(down => { if (down) { stop(); off(); resolve(); } });
    off = ctx.frame(dt => { age += dt; if (age >= seconds) { stop(); off(); resolve(); } });
  });
  tray?.close();
  return {held:key.down, card};
}

async function pocket(ctx, key, call, hand) {
  // his hand creeps while you listen: holding stops it, and then you cannot hear him
  const creep = ctx.frame(dt => { if (!key.down && ctx.timers) hand.add(dt * .02 / ctx.timers); });
  let hers = false, counted = false;
  await call.teo('q8');
  await ctx.wait(1.2);
  for (const turn of [1, 2]) {
    ctx.tip(turn === 1 ? 'Her lamp. Hold, and keep talking to him.' : '');
    await key.ring();
    const {held, card} = await answered(ctx, key, counted ? [] : ['q9'], 1.4);
    ctx.tip('');
    if (held) {
      if (!counted) {
        counted = true;
        key.set(true, 'card');
        key.speaker(null);
        await ctx.say('q9', {mood:'warm'});
        key.set(false, 'card');
        hand.add(-.22);
      } else {
        // nothing to say but the key held: she talks into it
        await new Promise(resolve => {
          let age = 0;
          const off = ctx.frame(dt => { age += dt; if (age >= 3.2 || !key.down) { off(); resolve(); } });
        });
      }
      if (card) key.set(false, 'card');
      key.quietLamp();
    } else if (!hers) {
      hers = true;
      await call.voss('q1', {ring:false});
    } else {
      hand.add(.2);
      await ctx.wait(1.4);
      key.quietLamp();
    }
    if (key.down) {
      ctx.tip('Let go. Hear him.');
      await key.until(false, 8);
      ctx.tip('');
    }
    if (turn === 1) {
      await call.teo('q10');
      await ctx.wait(1.6);
    }
  }
  creep();
  await ctx.wait(.6);
}

/** @type {import('./play.js').Piece} */
export default {
  id:'little',
  at:[0, 2, 3, 4].map(line => ({node:'little', line})),
  async run(ctx) {
    const {flags} = ctx.state;
    if (ctx.line === 0) {
      left = null;
      if (!flags.steady && !flags.hand) return {marks:[]};
    }
    const hand = createTeoHand(ctx, left ?? (flags.hand ? .55 : .2));
    try {
      hand.show(false);
      await hand.ready;
      await ctx.show();
      hand.show(true);
      const key = createTalk(ctx);
      const call = createCall(ctx, key, hand);
      await ctx.wait(.6);
      if (ctx.line === 0) await call.teo(flags.hand ? 'q5' : 'q4');
      else if (ctx.line === 2) {
        await call.mara(['q6'], {mood:'tension'});
        await call.teo('q7');
      } else if (ctx.line === 3) {
        await call.mara(['q2'], {mood:'resolve'});
        hand.add(-.45);
        await call.teo('q3', {mood:'warm'});
      } else await pocket(ctx, key, call, hand);
      await ctx.wait(.5);
      return {marks:[]};
    } finally {
      left = hand.value;
      hand.dispose();
    }
  },
};
