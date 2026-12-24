// Sil's deck (PLAN.md 4.6): what did she keep? Before the little boats, on the Quince at her mooring.
// Mara pumps the bilge while Sil steers; a bunk with two pillows and Mara's own glove under one; two cups
// and a chart by the throttle. Nothing here says they were together. The things do.
// Data in the shape of PLAN.md 4.4 so it can move to place.js; the runner below is this place's own.
import * as T from 'three';
import { mountAct } from '../film/hold.js';
import { gloveGeometry } from '../film/sets/hand.js';
import { buildDeckThings, V } from './deck-things.js';

const PI = Math.PI;
const IDLE = 30; // left alone this long with nothing happening, she answers the radio

// Where the camera stands (from, to, fov).
const VIEWS = [
  {pos:[1.75, 1.72, 1.75], look:[-.55, .82, -.55], fov:38}, // aft: Sil's back, the pump, the rail
  {pos:[.15, 1.68, .05], look:[-1.75, .68, 1.55], fov:36},  // the bunk under its canvas
  {pos:[-.35, 1.6, .75], look:[1.25, .82, -.8], fov:36},    // Sil and what is beside her
];
const SHOT = {
  open:{pos:[.55, 1.45, -3.0], look:[.05, 1.15, .4], fov:34},
  pump:{pos:[-.62, 1.42, .62], look:[-1.6, .98, -1.12], fov:30},
  over:{pos:[.05, 1.62, .3], look:[.95, 1.38, -.75], fov:24},     // Sil from behind and beside
  bunk:{pos:[-.5, 1.52, .72], look:[-1.72, .66, 1.7], fov:28},
  under:{pos:[-1.12, 1.34, 1.05], look:[-1.74, .62, 1.76], fov:24},
  chart:{pos:[1.18, 1.55, .22], look:[1.62, .6, -.3], fov:30},
  cup:{pos:[1.2, 1.18, .28], look:[1.55, .72, -.22], fov:24},
  sils:{pos:[-.45, 1.55, -1.55], look:[.98, 1.42, -.68], fov:24}, // her profile, facing forward
  radio:{pos:[.35, 1.5, .5], look:[-.6, 1.18, 2.7], fov:30},
};

const CSS = `
.night .deck-ring{transition:opacity .25s}
.deck-ring[data-off]{opacity:0;pointer-events:none}
.deck-ring span{position:absolute;left:50%;top:56px;translate:-50% 0;white-space:nowrap;font:420 clamp(13px,1vw,17px)/1.3 var(--serif);color:#f0e7d2;text-shadow:0 1px 3px #000,0 0 12px #000}
.deck-ring[data-used]{opacity:.45}
.deck-asks{position:absolute;right:var(--pad);top:34%;display:flex;flex-direction:column;align-items:flex-end;gap:6px;animation:rise .4s both}
.deck-ask,.deck-out{min-height:44px;padding:8px 20px;font:420 calc(clamp(15px,1.15vw,21px) * var(--type-scale))/1.35 var(--serif);color:#f6efdf;text-align:right;
  background:linear-gradient(90deg,#03050700,#030507b0 45%,#030507b0);border-bottom:var(--hair);text-shadow:0 1px 3px #000}
.deck-ask:is(:hover,:focus-visible),.deck-out:is(:hover,:focus-visible){color:var(--gold);border-bottom-color:var(--gold)}
.deck-out{position:absolute;right:var(--pad);bottom:calc(var(--bar) + 2.4vh);letter-spacing:.1em;text-transform:uppercase;animation:fade-in .5s both}
.deck-turn{position:absolute;top:50%;min-width:48px;min-height:56px;font:400 38px/1 var(--serif);color:#f0e7d2;opacity:.75;text-shadow:0 1px 3px #000,0 0 14px #000}
.deck-turn:is(:hover,:focus-visible){color:var(--gold);opacity:1}
@media(max-height:590px){.deck-asks{top:22%;gap:2px}.deck-ask,.deck-out{min-height:36px;font-size:13px;padding:5px 12px}.deck-ring span{font-size:12px}}
`;

async function run(ctx) {
  const uniform = (ctx.history ?? []).some(h => h.choice === 'job');
  const [set, glove] = await Promise.all([
    ctx.direct('deck', ['mara', 'sil']),
    gloveGeometry(ctx.renderer).catch(error => (console.warn('Afterlight glove missing', error), null)),
  ]);
  set.data.write?.(['EIGHT TREES'], ctx.node); // the orchard she is carrying
  const style = document.createElement('style');
  style.textContent = CSS;
  ctx.root.append(style);

  const things = buildDeckThings(ctx, set, glove, {uniform});
  const bag = set.props?.bag, hadBag = bag?.visible;
  if (bag) bag.visible = false; // Sil has been sleeping where the night bag lies
  try {
    return await play(ctx, set, things, uniform);
  } finally {
    if (bag) bag.visible = hadBag;
    things.dispose();
  }
}

async function play(ctx, set, things, uniform) {
  const {mara, sil} = set.actors;
  const cam = (name, seconds = 0) => { const s = SHOT[name]; ctx.cam(s.pos, s.look, s.fov, seconds); };
  const lamp = (where, power = 1.5, distance = 4) => { set.lamp = {p:where.clone(), power, distance}; };
  const hand = (actor, side, point, weight = 1) => actor?.person.reach(side, point, weight);
  const look = (who, point) => { if (point) set.looks[who] = point.clone?.() ?? V(...point); else delete set.looks[who]; };
  const ahead = V(.4, 1.4, -14);

  function stand(actor, x, z, yaw, clip = 'idle') {
    if (!actor) return;
    actor.root.position.set(x, 0, z);
    actor.root.rotation.y = yaw;
    hand(actor, 'left', null);
    hand(actor, 'right', null);
    actor.play(clip);
  }
  // Sil at the throttle, her back to the boat, one hand on it. She stays there all through.
  function atHelm() {
    stand(sil, .98, -.52, PI);
    hand(sil, 'right', V(1.19, 1.09, -.93), .95);
    look('sil', ahead);
  }
  atHelm();

  const head = actor => actor ? actor.head(V()) : V(0, 1.5, 0);
  const say = (key, options) => ctx.say(key, {mood:'warm', ...options});
  /** A verb in the picture, drawn as the game draws them, with its progress given here. */
  function verb(kind, label, at, onProgress = () => {}) {
    return new Promise((resolve, reject) => {
      const stop = () => { ui.dispose(); off(); reject(new DOMException('The piece was stopped', 'AbortError')); };
      const ui = mountAct(ctx.root, {kind, verb:label, reducedMotion:ctx.reducedMotion, at:() => ctx.screen(at),
        onProgress:p => onProgress(p),
        onDone:() => { ctx.signal.removeEventListener('abort', stop); ctx.cue(kind === 'turn' ? 'rotate' : 'select'); onProgress(1); off(); ui.dispose(); resolve(); }});
      const off = ctx.onPause(value => ui.setPaused(value));
      ctx.signal.addEventListener('abort', stop, {once:true});
    });
  }

  // ---------- 1. the boat takes water ----------
  stand(mara, -1.22, -1.12, -PI / 2);
  look('mara', things.pump.hub);
  look('sil', ahead);
  cam('open');
  lamp(things.lanternAt, .9);
  ctx.cue('water');
  ctx.tip('She’s taking water.');
  // the hull rolls: the whole picture leans with it until the pump has her
  let heel = 1;
  ctx.frame((dt, t) => things.tick(dt, t, heel));
  await ctx.wait(1.6);
  cam('pump', ctx.reducedMotion ? 0 : 1.8);
  const grip = V();
  let turned = 0, stroke = 0;
  const work = () => { // her hands on the wheel, wherever it has got to
    things.pump.grip(grip);
    hand(mara, 'left', grip, 1);
    hand(mara, 'right', things.pump.brace, .9);
  };
  mara?.play('work_mid');
  work();
  await ctx.wait(.9);
  ctx.tip('Turn the pump.');
  let called = false, k1 = null;
  await verb('turn', 'Pump', things.pump.hub, p => {
    turned = p;
    stroke = p * PI * 2 * 3.5;
    things.pump.turn(stroke, p);
    heel = 1 - p * .9;
    work();
    if (mara) mara.root.position.x = -1.22 - Math.max(0, Math.sin(stroke)) * .06; // her back in it
    if (p > .12 && !called) {
      called = true;
      cam('over', ctx.reducedMotion ? 0 : .9);
      look('sil', head(mara));
      k1 = say('k1').then(() => look('sil', ahead), () => {});
    }
    if (p > .55 && turned) cam('pump', ctx.reducedMotion ? 0 : .7);
  });
  things.pump.turn(stroke, 1);
  things.pump.dry();
  heel = .1;
  ctx.tip('');
  await k1;
  hand(mara, 'left', null);
  hand(mara, 'right', null);
  await ctx.wait(.6);

  // ---------- 2. what did she keep? ----------
  stand(mara, -.55, .15, -PI * .2);
  look('mara', V(-1.7, .7, 1.6));
  look('sil', ahead);
  let view = -1;
  function turnTo(i, seconds = 1.1) {
    view = (i + VIEWS.length) % VIEWS.length;
    const v = VIEWS[view];
    ctx.cam(v.pos, v.look, v.fov, ctx.reducedMotion ? 0 : seconds);
    // Mara stands out of the way of what is being looked at
    if (view === 0) stand(mara, -.75, -.5, PI * .85);
    else if (view === 1) stand(mara, -.95, -1.1, -PI * .15);
    else stand(mara, -.55, -1.15, PI * .3);
    look('mara', view === 2 ? head(sil) : view === 1 ? things.bunk.at : ahead);
    lamp(view === 2 ? things.tableLampAt : things.lanternAt, view === 0 ? .9 : 1.5, 4.5);
  }

  const used = new Set(), marks = [];
  let free = false, resolvePick = null, quietFor = 0, asked = 0;
  const pick = name => { const done = resolvePick; if (!free || !done || ctx.paused) return; resolvePick = null; done(name); };

  const rings = [];
  function ring(id, label, at) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'night-ring deck-ring';
    el.dataset.thing = id;
    el.dataset.off = '';
    el.setAttribute('aria-label', label);
    el.innerHTML = `<span>${label}</span>`;
    el.addEventListener('click', () => { ctx.cue('select'); pick(id); });
    ctx.root.append(el);
    rings.push({el, id, at});
  }
  ring('bunk', 'The bunk', things.bunk.at);
  ring('chart', 'The chart', things.chart.at);
  ring('cups', 'Two cups', things.cups.at);
  if (uniform) ring('slip', 'The slip', things.slip.at);

  const asks = document.createElement('div');
  asks.className = 'deck-asks';
  ctx.root.append(asks);
  const ASKS = [
    {id:'trees', label:'“Where are the trees going?”', say:'k6', not:uniform},
    {id:'sundays', label:'“What’s on Sundays?”', say:'k7', after:'chart', not:uniform},
    {id:'teo', label:'“Does Teo ring you?”', say:'k8'},
  ].filter(a => !a.not);
  for (const a of ASKS) {
    a.el = document.createElement('button');
    a.el.type = 'button';
    a.el.className = 'deck-ask';
    a.el.dataset.ask = a.id;
    a.el.textContent = a.label;
    a.el.addEventListener('click', () => { ctx.cue('select'); pick('ask:' + a.id); });
    asks.append(a.el);
  }
  const out = document.createElement('button');
  out.type = 'button';
  out.className = 'deck-out';
  out.textContent = 'Answer the radio';
  out.addEventListener('click', () => { ctx.cue('select'); pick('out'); });
  ctx.root.append(out);

  function hud(on) {
    free = on;
    out.hidden = !on;
    asks.hidden = !on;
    for (const a of ASKS) a.el.hidden = used.has('ask:' + a.id) || Boolean(a.after && !used.has(a.after));
    if (!on) for (const r of rings) r.el.dataset.off = '';
    ctx.tip(on ? 'What did she keep?' : '');
  }
  ctx.frame(dt => {
    if (!free) return;
    quietFor += dt;
    if (quietFor > IDLE) pick('out');
    const box = ctx.root.getBoundingClientRect();
    for (const r of rings) {
      const p = ctx.screen(r.at);
      const show = p?.seen && p.x > 34 && p.x < box.width - 34 && !used.has(r.id);
      if (!show) { r.el.dataset.off = ''; r.el.tabIndex = -1; continue; }
      delete r.el.dataset.off;
      r.el.tabIndex = 0;
      r.el.style.translate = `${p.x}px ${p.y}px`;
    }
  });
  // look around: drag, or the arrows
  let dragFrom = null;
  ctx.listen(window, 'pointerdown', e => { quietFor = 0; dragFrom = e.target.closest?.('button') ? null : e.clientX; });
  ctx.listen(window, 'pointerup', e => {
    if (!free || dragFrom === null) return;
    const by = e.clientX - dragFrom;
    dragFrom = null;
    if (Math.abs(by) > 50) turnTo(view + (by < 0 ? 1 : -1));
  });
  ctx.listen(window, 'keydown', e => {
    quietFor = 0;
    if (!free || e.repeat) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turnTo(view + (e.key === 'ArrowRight' ? 1 : -1)); }
    else if (e.key.toLowerCase() === 'e' && document.activeElement?.closest?.('.night .deck-ring')) { e.preventDefault(); /** @type {HTMLElement} */ (document.activeElement).click(); }
  });
  const turners = [['‹', -1, 'Look left'], ['›', 1, 'Look right']].map(([sign, by, label]) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'deck-turn';
    el.setAttribute('aria-label', label);
    el.textContent = sign;
    el.style[by < 0 ? 'left' : 'right'] = 'calc(var(--pad) + 8px)';
    el.addEventListener('click', () => { if (free) turnTo(view + by); });
    ctx.root.append(el);
    return el;
  });
  const showTurners = on => { for (const el of turners) el.hidden = !on; };

  const acts = {
    async bunk() {
      // she kneels in beside the bed
      stand(mara, -1.14, 1.3, -PI * .42, 'crouch');
      look('mara', things.bunk.pillows);
      lamp(things.lanternAt, 1.7);
      cam('bunk');
      await ctx.wait(1.4);
      await say('k2');
      cam('sils');
      lamp(things.tableLampAt, 1.3);
      await say('k3'); // she does not turn round
      cam('bunk');
      lamp(things.lanternAt, 1.7);
      await say('k4');
      await ctx.wait(1); // and nothing comes back
      cam('under', ctx.reducedMotion ? 0 : 1.2);
      const edge = V();
      const follow = p => {
        things.bunk.lift(p);
        hand(mara, 'left', things.bunk.edge(edge), Math.min(1, .35 + p * 2));
      };
      follow(0);
      ctx.tip('Lift the pillow.');
      await verb('hold', 'Lift', things.bunk.pillows, follow);
      follow(1);
      ctx.tip('');
      look('mara', things.bunk.glove);
      await ctx.wait(2.2); // the red birds
      await say('k5', {gap:.8});
      const keeps = await choose();
      if (keeps) {
        const from = things.bunk.glove.clone(), to = V(), at = V();
        let k = 0;
        cam('bunk', ctx.reducedMotion ? 0 : .8);
        const off = ctx.frame(dt => {
          k = Math.min(1, k + dt / 1.6);
          mara?.head(to).add(V(0, -.34, 0));
          const e = k * k * (3 - 2 * k);
          things.bunk.takeGlove(at.lerpVectors(from, to, e), e);
          hand(mara, 'right', at, Math.min(1, k * 4));
        });
        await ctx.wait(1.8);
        off();
        things.bunk.gone();
        marks.push('glove');
      }
      things.bunk.lift(0);
      hand(mara, 'left', null);
      hand(mara, 'right', null);
      // Sil saw, or did not: one look over her shoulder, and then the water
      cam('sils');
      lamp(things.tableLampAt, 1.3);
      look('sil', keeps ? head(mara) : V(-.4, 1.2, 2));
      await ctx.wait(2.2);
      look('sil', V(-9, .2, -4));
      await ctx.wait(1.8);
      atHelm();
    },
    async chart() {
      cam('chart');
      lamp(things.tableLampAt, 1.8);
      stand(mara, 1.02, .3, PI * .82);
      look('mara', things.chart.at);
      await ctx.wait(.5);
      const card = ctx.writing('SUNDAYS', 'grease pencil, ringed twice');
      await readOn(card, 3.4);
      look('sil', head(mara));
      await ctx.wait(.6);
      look('sil', ahead);
    },
    async cups() {
      cam('cup');
      lamp(things.tableLampAt, 1.8);
      stand(mara, 1.3, .42, PI * .9);
      look('mara', things.cups.at);
      const held = V();
      const follow = p => {
        things.cups.tip(p, held);
        hand(mara, 'right', held, Math.min(1, .3 + p * 3));
      };
      await ctx.wait(.6);
      ctx.tip('One is chipped. Turn it over.');
      await verb('turn', 'Turn', things.cups.at, follow);
      follow(1);
      ctx.tip('');
      const card = ctx.writing('M', 'scratched underneath with a nail');
      await readOn(card, 3.2);
      things.cups.tip(0, held);
      hand(mara, 'right', null);
    },
    async slip() {
      cam('chart');
      lamp(things.tableLampAt, 1.8);
      const card = ctx.writing('CITY REQUISITION\nTHE QUINCE\nSigned: M. VENN', 'nailed by the throttle');
      await readOn(card, 3.6);
    },
  };
  /** Writing stays until it is read: a click, Enter, or a few seconds. */
  function readOn(card, seconds) {
    return new Promise((resolve, reject) => {
      let left = seconds;
      const finish = () => { off(); offKey(); offClick(); card.remove(); resolve(); };
      const off = ctx.frame(dt => { left -= dt; if (left <= 0) finish(); });
      const offKey = ctx.listen(window, 'keydown', e => { if (['Enter', ' ', 'e'].includes(e.key) && !e.repeat && left < seconds - .5) finish(); });
      const offClick = ctx.listen(window, 'click', () => { if (left < seconds - .5) finish(); });
      ctx.signal.addEventListener('abort', () => reject(new DOMException('The piece was stopped', 'AbortError')), {once:true});
    });
  }
  /** Keep it, or leave it where she keeps it. Left alone, it stays. */
  async function choose() {
    const keep = document.createElement('button'), leave = document.createElement('button');
    for (const [el, label, x] of [[keep, 'Keep it', -130], [leave, 'Leave it there', 130]]) {
      el.type = 'button';
      el.className = 'night-btn';
      el.textContent = label;
      el.style.marginLeft = x + 'px';
      el.style.whiteSpace = 'nowrap';
      ctx.root.append(el);
    }
    keep.dataset.keep = '';
    ctx.tip('Your glove. Hold to keep it.');
    keep.focus();
    const held = ctx.hold(keep, {seconds:1.1, idle:0});
    const left = new Promise(resolve => {
      let age = 0;
      const off = ctx.frame((dt) => { if (!keep.matches(':active')) age += dt; if (age > 14) { off(); resolve(false); } });
      leave.addEventListener('click', () => { off(); resolve(false); });
    });
    const answer = await Promise.race([held.then(() => true), left]);
    held.catch(() => {});
    keep.remove();
    leave.remove();
    ctx.tip('');
    return answer;
  }

  turnTo(0, 1.6);
  for (;;) {
    hud(true);
    showTurners(true);
    quietFor = 0;
    const choice = await new Promise((resolve, reject) => {
      resolvePick = resolve;
      ctx.signal.addEventListener('abort', () => reject(new DOMException('The piece was stopped', 'AbortError')), {once:true});
    });
    hud(false);
    showTurners(false);
    if (choice === 'out') break;
    used.add(choice);
    if (choice.startsWith('ask:')) {
      const a = ASKS.find(x => 'ask:' + x.id === choice);
      // she answers to the water: her cheek and the lamp
      cam('sils', ctx.reducedMotion ? 0 : .8);
      lamp(things.tableLampAt, 1.3);
      stand(mara, .1, .25, PI * .72);
      look('mara', head(sil));
      look('sil', asked++ % 2 ? ahead : V(-.2, 1.45, .6));
      await ctx.wait(.5);
      await say(a.say);
      look('sil', ahead);
      await ctx.wait(.8);
    } else await acts[choice]();
    turnTo(choice === 'bunk' ? 1 : choice.startsWith('ask:') ? view : 2, 0);
    // all seen: there is nothing to stay for
    if (rings.every(r => used.has(r.id)) && ASKS.every(a => used.has('ask:' + a.id))) break;
  }

  // ---------- the radio ----------
  stand(mara, -.55, 1.85, -PI * .06);
  look('mara', V(-.68, 1.2, 2.8));
  hand(mara, 'right', V(-.62, 1.16, 2.66), .9);
  cam('radio');
  ctx.cue('radio');
  await ctx.wait(1.3);
  return {marks};
}

/** @type {import('./play.js').Piece} */
export default {
  id:'deck',
  at:[{node:'call', line:0}],
  run,
};
