// The talk switch (PLAN.md 4.2): one key for the lesson, both calls and On Air.
// Holding: you are talking, the other end is cut off and you cannot hear it. Let go: you hear them, and so can Teo.
//   const key = createTalk(ctx)           {el, down, set(on), show(on), on(fn), until(state, idle), ring(), speaker(who)}
//   const call = createCall(ctx, key, hand)   {voss(line), teo(line), mara(cards, opts), carrier(seconds)}
import { LINES } from './lines.js';
import { lineSeconds, speakerColour } from '../ui.js';

const CSS = `
.night-key.talk {min-width:min(440px,60vw);gap:3px;padding:9px 26px 10px;cursor:pointer;-webkit-touch-callout:none}
.night-key.talk .talk-word {display:block;white-space:nowrap}
.talk-wire {display:flex;align-items:center;gap:9px;width:100%;margin-bottom:5px;font:500 11px/1 var(--mono);letter-spacing:.17em;text-transform:uppercase}
.talk-wire b {font-weight:500;transition:color .15s,opacity .15s}
.talk-wire .voss {color:#cda79c}.talk-wire .teo {color:#a3bbd4}.talk-wire .you {color:#d8b47a}
.talk-wire .night-lamp {width:11px;height:11px;flex:none}
.talk-wire s {position:relative;flex:1;height:2px;text-decoration:none;background:#e7dcc438;transition:opacity .15s}
.talk-wire s::after {content:"";position:absolute;inset:-1px 0;opacity:0;background:repeating-linear-gradient(90deg,currentColor 0 7px,transparent 7px 14px)}
.talk[data-speaker=voss]:not([data-down]) .talk-wire .a::after {opacity:1;color:#ff6a48;animation:talk-right .34s linear infinite}
.talk[data-speaker=voss]:not([data-down]) .talk-wire .voss {color:#ff6a48}
.talk[data-speaker=teo]:not([data-down]) .talk-wire .b::after {opacity:1;color:#a3bbd4;animation:talk-right .34s linear infinite}
.talk[data-down] .talk-wire .b::after {opacity:1;color:var(--gold);animation:talk-left .34s linear infinite}
.talk[data-down] .talk-wire .a {background:linear-gradient(90deg,#e7dcc430 0 34%,transparent 34% 66%,#e7dcc430 66%)}
.talk[data-down] .talk-wire .a::before {content:"";position:absolute;left:50%;top:50%;width:2px;height:13px;margin:-7px 0 0 -1px;background:#cda79c;rotate:35deg}
.talk[data-down] .talk-wire .voss {opacity:.38}
@keyframes talk-right {to {translate:14px 0}}
@keyframes talk-left {to {translate:-14px 0}}
/* a hint stands in the lower dark bar, under the key: never by a face */
@media(min-height:591px) {
  .night:has(.talk) .night-tip {top:auto;bottom:0;height:var(--bar);width:min(92vw,62em);display:grid;align-content:center}
  .night:has(.talk) .night-tip:empty {display:none}
}
.night:has(.talk) .night-cards {bottom:calc(var(--bar) + 2vh + 124px)}
.night:has(.talk) .night-said {bottom:calc(var(--bar) + 2vh + 122px)}
.night:has(.talk):has(.night-cards) .night-said {bottom:calc(var(--bar) + 2vh + 212px)}
.night-cards.talk-cards .night-card {touch-action:none;-webkit-touch-callout:none;user-select:none}
.talk-hurt {position:absolute;inset:0;pointer-events:none!important;opacity:var(--hurt,0);box-shadow:inset 0 0 22vmin 3vmin #8c1208}
@media(max-height:590px) {
  .night-key.talk {min-width:300px;min-height:0;padding:5px 18px 6px;bottom:8px}
  .talk-wire {margin-bottom:1px;font-size:9px}
  .night:has(.talk) .night-cards {bottom:88px}
  .night:has(.talk) .night-said {bottom:92px}
  .night:has(.talk):has(.night-cards) .night-said {bottom:146px}
}
`;
function css() {
  if (document.getElementById('night-talk-css')) return;
  document.head.append(Object.assign(document.createElement('style'), {id:'night-talk-css', textContent:CSS}));
}
const buzz = pattern => { try { navigator.vibrate?.(pattern); } catch { /* no motor here */ } };

/** The key. voss: her end of the wire is drawn (the calls); without it only Teo and you are on the line. */
export function createTalk(ctx, {voss = true} = {}) {
  css();
  const key = document.createElement('button');
  key.type = 'button';
  key.className = 'night-key talk';
  key.innerHTML = `<span class="talk-wire" aria-hidden="true">${voss ? '<i class="night-lamp"></i><b class="voss">Voss</b><s class="a"></s>' : ''}<b class="teo">Teo</b><s class="b"></s><b class="you">You</b></span><span class="talk-word">Hold to talk</span><small>Hold: you talk. Let go: you listen.</small>`;
  ctx.root.append(key);
  const lamp = key.querySelector('.night-lamp'), word = key.querySelector('.talk-word');
  const by = new Set(), changed = new Set(); // by: what holds it down (a finger, Space, a card being said)
  let down = false, pointer = null;
  const update = () => {
    const next = by.size > 0;
    if (next === down) return;
    down = next;
    key.toggleAttribute('data-down', down);
    key.setAttribute('aria-pressed', String(down));
    word.textContent = down ? 'Talking' : 'Hold to talk';
    ctx.cue(down ? 'advance' : 'hover');
    buzz(down ? 16 : 8);
    for (const fn of [...changed]) fn(down);
  };
  const press = source => {
    if (ctx.paused || key.hidden) return;
    // one press toggles for reduced motion, as every hold does
    if (ctx.reducedMotion && (source === 'pointer' || source === 'space')) {
      if (by.has('toggle')) by.delete('toggle'); else by.add('toggle');
    } else by.add(source);
    update();
  };
  const release = source => { by.delete(source); update(); };
  const letGo = () => { by.clear(); pointer = null; update(); };
  key.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    press('pointer');
  });
  // only the finger that is on the key lifts it: the other one may be taking a card
  for (const type of ['pointerup', 'pointercancel']) ctx.listen(window, type, e => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    release('pointer');
  });
  key.addEventListener('contextmenu', e => e.preventDefault());
  key.addEventListener('click', e => { // a screen reader's press, or Enter: it toggles
    e.preventDefault();
    if (e.detail !== 0 || ctx.paused) return;
    if (by.has('toggle')) release('toggle'); else { by.add('toggle'); update(); }
  });
  ctx.listen(window, 'keydown', e => {
    if (e.code !== 'Space' || key.hidden || e.metaKey || e.ctrlKey) return;
    // on a card (Tab, or a controller's cursor) it takes the card instead
    if (/** @type {Element} */ (e.target)?.closest?.('.talk-cards')) return;
    e.preventDefault(); // play.js sees this and does not skip the line being said
    if (!e.repeat) press('space');
  }, true);
  ctx.listen(window, 'keyup', e => {
    if (e.code !== 'Space' || key.hidden) return;
    e.preventDefault();
    release('space');
  }, true);
  ctx.listen(window, 'blur', letGo);
  ctx.onPause(paused => { if (paused) letGo(); });

  const talk = {
    el:key,
    get down() { return down; },
    /** the game holds it (while a card is being said, or when nobody has touched anything) */
    set(on, source = 'game') { if (on) { by.add(source); update(); } else if (source === 'game') letGo(); else release(source); },
    show(on) { key.hidden = !on; },
    on(fn) { changed.add(fn); return () => changed.delete(fn); },
    /** Resolves when the key is (or goes) `state`. After `idle` seconds it goes there by itself. */
    until(state, idle = 14) {
      return new Promise(resolve => {
        if (down === state) { resolve(); return; }
        let age = 0, off = () => {};
        const on = value => { if (value !== state) return; off(); changed.delete(on); resolve(); };
        changed.add(on);
        if (idle) off = ctx.frame(dt => { age += dt; if (age >= idle) talk.set(state); });
      });
    },
    /** who is coming down the wire: 'voss', 'teo' or null */
    speaker(who) { if (who) key.dataset.speaker = who; else delete key.dataset.speaker; },
    /** Her lamp blinks and the carrier clicks, 0.8 s before she speaks. It reads with the sound off. */
    async ring() {
      lamp?.classList.add('on');
      ctx.cue('radio');
      buzz([10, 60, 10]);
      await ctx.wait(.8);
    },
    quietLamp() { lamp?.classList.remove('on'); },
  };
  return talk;
}

/**
 * Cards over the key, keys 1 and 2. A finger on a card takes it even while another holds the key.
 * {picked} resolves with the index (after `idle` seconds `auto` is taken); close() puts them away untaken.
 */
export function talkCards(ctx, names, {auto = 0, idle = 14} = {}) {
  let close = () => {};
  const picked = new Promise(resolve => {
    const tray = document.createElement('div');
    tray.className = 'night-cards talk-cards';
    ctx.root.append(tray);
    const off = [];
    let age = 0, done = false;
    close = () => {
      done = true;
      for (const stop of off) stop();
      tray.remove();
    };
    const take = i => {
      if (done || ctx.paused) return;
      close();
      ctx.cue('select');
      resolve(i);
    };
    names.forEach((name, i) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'night-card';
      card.innerHTML = `<span class="number">${i + 1}</span><span><strong>${LINES[name][1]}</strong></span>`;
      card.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); e.stopPropagation(); take(i); } });
      card.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0) take(i); });
      tray.append(card);
    });
    off.push(ctx.listen(window, 'keydown', e => {
      const i = Number(e.key) - 1;
      if (!e.repeat && i >= 0 && i < names.length) { e.preventDefault(); take(i); }
    }, true));
    if (idle) off.push(ctx.frame(dt => { age += dt; if (age >= idle) take(auto); }));
  });
  return {picked, close:() => close()};
}

const STEP = .42; // what one of her lines, heard whole, moves his hand

/**
 * A call: who is on the wire, and what gets through to Teo. hand: createTeoHand (teo-hand.js).
 * on(who, down): somebody starts or stops, or the key moves. For faces and the camera.
 */
export function createCall(ctx, talk, hand, {on = /** @type {(who:string|null, down:boolean) => void} */ (() => {})} = {}) {
  let who = null, silent = 0, said = false;
  const hurt = document.createElement('div');
  hurt.className = 'talk-hurt';
  ctx.root.append(hurt);
  let pain = 0;
  const speaker = next => {
    who = next;
    talk.speaker(next === 'mara' ? null : next);
    on(who, talk.down);
  };
  talk.on(down => on(who, down));
  ctx.frame(dt => {
    pain = Math.max(0, pain - dt * .7);
    hurt.style.setProperty('--hurt', String(Math.min(.55, pain)));
    if (who) { silent = 0; return; }
    silent += dt;
    // nobody talking: after five seconds his hand starts to drift
    if (silent > 5 && ctx.timers) hand.add(dt * .03 / ctx.timers);
  });

  /** Dashes: somebody is there, and the key is down over them. */
  function dashes(name) {
    const el = document.createElement('div');
    el.className = 'night-said subtitle blocked';
    el.innerHTML = `<span class="speaker" style="color:${speakerColour(name)}">${name}</span><span class="spoken">…</span>`;
    ctx.root.append(el);
    return el;
  }

  /** Say the other end's line; the key down blocks it. Returns the share that was heard, 0 to 1. */
  async function listen(name, from, mood, gain) {
    const length = lineSeconds(LINES[name][1]);
    let heard = 0, blocked = 0, given = 0;
    speaker(from);
    ctx.block(talk.down);
    const unsub = talk.on(down => ctx.block(down));
    const off = ctx.frame(dt => {
      if (talk.down) { blocked += dt; return; }
      heard += dt;
      if (gain && heard < length) {
        const more = gain * dt / length;
        given += more;
        hand.add(more);
        pain = .25 + .3 * hand.value;
      }
    });
    await ctx.say(name, {mood});
    off();
    unsub();
    ctx.block(false);
    speaker(null);
    const share = blocked ? heard / (heard + blocked) : 1;
    // read past with a click, or cut short: what was not talked over still got through
    if (gain) hand.add(Math.max(0, gain * share - given));
    return share;
  }

  return {
    get hurt() { return pain; },
    /** Voss keys (lamp, click), then speaks. ring:false when the lamp has already been blinked. */
    async voss(name, {ring = true} = {}) {
      if (ring) await talk.ring();
      const share = await listen(name, 'voss', 'tension', STEP);
      talk.quietLamp();
      return share;
    },
    /** Teo. He is not spoken over twice: with the key down he waits, and says it again if you did. */
    async teo(name, {mood = 'hush'} = {}) {
      for (let tries = 0; tries < 2; tries++) {
        if (talk.down) {
          const line = dashes('Teo');
          speaker('teo');
          ctx.tip('Let go. Teo is talking.');
          const creep = ctx.frame(dt => { if (talk.down) hand.add(dt * .04); });
          await talk.until(false, 9);
          creep();
          line.remove();
          ctx.tip('');
        }
        if (await listen(name, 'teo', mood, 0) > .5) return;
      }
    },
    /** Mara's turn: cards. Taking one keys the radio for as long as she speaks. Returns the index. */
    async mara(names, {auto = 0, idle = 14, mood = 'resolve'} = {}) {
      if (!said) { said = true; ctx.tip('Tap a card to say it. Saying it holds the key.'); }
      // timers off: the card waits for the player; long: twice as long
      const i = await talkCards(ctx, names, {auto, idle:idle * ctx.timers}).picked;
      ctx.tip('');
      talk.set(true, 'card');
      speaker('mara');
      await ctx.say(names[i], {mood});
      speaker(null);
      talk.set(false, 'card');
      return i;
    },
  };
}
