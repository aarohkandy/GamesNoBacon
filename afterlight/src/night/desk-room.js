// The office as the two desk pieces use it (desk.js, voss-side.js): Voss in her chair with a face and two hands
// that do what the words say, Mara's hand, the rings on things, and the tray of what you can put down.
import * as T from 'three';
import { seat } from '../film/acting/seat.js';
import { bag, chairBack, V, DESK } from './desk-things.js';

const IDLE = 14, LONG = 30; // a required thing does itself; a room left alone is left
const stopped = () => new DOMException('The piece was stopped', 'AbortError');

const CSS = `
.desk-tray {position:absolute;right:var(--pad);top:calc(var(--bar) + 4vh);display:flex;flex-direction:column;gap:clamp(5px,1.1vh,12px);width:clamp(176px,21vw,330px);animation:rise .4s both}
.desk-tray .night-card {flex:none;min-height:46px;padding:8px 14px;touch-action:none;cursor:grab;user-select:none;background:linear-gradient(90deg,#030507a8,#030507dc 30%,#030507dc)}
.desk-tray .night-card strong {font-size:calc(clamp(14px,1.05vw,20px) * min(var(--type-scale),1.16))}
.desk-tray .night-card small {font-size:clamp(12px,.82vw,15px)}
.desk-tray .desk-quiet {position:relative;cursor:pointer}
.desk-tray .desk-quiet::after {content:"";position:absolute;left:0;right:0;bottom:-1px;height:3px;background:var(--gold);transform-origin:left;scale:var(--v,0) 1}
.desk-tray.still .night-card:not(.desk-quiet) {display:none}
.desk-ring span {position:absolute;left:50%;top:56px;translate:-50% 0;white-space:nowrap;font:420 clamp(13px,.95vw,17px)/1.3 var(--serif);color:#f3ecdd;text-shadow:0 1px 3px #000,0 0 12px #000}
.night-ring[hidden] {display:none}
.desk-asks {position:absolute;left:var(--pad);top:calc(var(--bar) + 16vh);display:flex;flex-direction:column;align-items:flex-start;gap:8px;max-width:min(30vw,22em)}
.desk-asks button {min-height:44px;padding:6px 2px;text-align:left;font:italic 420 clamp(14px,1.1vw,20px)/1.35 var(--serif);color:#f3ecdd;border-bottom:var(--hair);text-shadow:0 1px 3px #000,0 0 12px #000}
.desk-asks button:is(:hover,:focus-visible),.desk-turn:is(:hover,:focus-visible) {color:var(--gold)}
.desk-turn {position:absolute;top:50%;translate:0 -50%;width:48px;height:88px;font:300 40px/1 var(--serif);color:#f3ecdd;opacity:.75;text-shadow:0 0 12px #000}
.desk-asks[hidden],.desk-turn[hidden] {display:none}
@media(max-height:590px) {
  .desk-tray {top:calc(var(--bar) + 3px);gap:3px}
  .desk-tray .night-card {min-height:40px;padding:4px 10px;gap:9px}
  .desk-tray .night-card small {display:none}
  .desk-ring span {top:44px;font-size:12px}
  .desk-asks {top:calc(var(--bar) + 44px)}
  .desk-asks button {min-height:38px;font-size:13px}
}
`;

const element = (ctx, tag, className, html = '', into = ctx.root) => {
  const el = document.createElement(tag);
  if (tag === 'button') /** @type {HTMLButtonElement} */ (el).type = 'button';
  el.className = className;
  el.innerHTML = html;
  into.append(el);
  return el;
};

/** A promise that dies with the piece. */
export function held(ctx, executor) {
  return new Promise((resolve, reject) => {
    if (ctx.signal.aborted) { reject(stopped()); return; }
    ctx.listen(ctx.signal, 'abort', () => reject(stopped()), {once:true});
    executor(resolve);
  });
}

async function room(ctx) {
  const set = await ctx.direct('office', ['mara', 'ines']);
  element(ctx, 'style', '', CSS);
  const own = bag();
  const add = object => ctx.add(object, set.scene);

  // her eyes are yours in this one: Mara is never in the picture
  if (set.actors.mara) set.actors.mara.root.visible = false;

  // ---- the camera, remembered so that your hand can be posed to it ----
  const view = new T.PerspectiveCamera(30, 2.39, .05, 100), eye = V(.3, 1.47, 1.22);
  function cam(shot, seconds = 0) {
    ctx.cam(shot.pos, shot.look, shot.fov, ctx.reducedMotion ? 0 : seconds);
    eye.fromArray(shot.pos);
    view.position.copy(eye);
    view.fov = shot.fov;
    view.lookAt(shot.look[0], shot.look[1], shot.look[2]);
    view.updateMatrixWorld(true);
  }
  function hand(point, options) {
    if (!set.hand) return;
    set.hand.root.visible = Boolean(point);
    if (point) set.hand.pose(view, point, options);
  }

  // ---- Voss, in her chair ----
  const actor = set.actors.ines, person = actor?.person;
  const base = V(-.04, 0, -.82);
  const state = {feel:['tired', .45], seconds:.8, look:eye, right:null, left:null, lean:0, leant:0};
  if (actor) {
    actor.root.position.copy(base);
    actor.root.rotation.y = 0;
    actor.play('sit');
    for (let i = 0; i < 30; i++) person.update(.05);
    base.y = .57 - (person.joint('Pelvis', V()).y - actor.root.position.y);
    actor.root.position.copy(base);
    const legs = seat(actor);
    actor.staged = {busy:false, after() {
      legs({floor:0, apart:.06});
      person.feel(state.feel[0], state.feel[1], state.seconds);
      for (const side of ['right', 'left']) person.reach(side, state[side], 1);
    }, clear() {}};
    const chair = chairBack(own);
    chair.position.set(base.x, 0, base.z - .03);
    add(chair);
    for (let i = 0; i < 30; i++) { actor.staged.after(); person.update(.05); }
    ctx.frame(dt => {
      set.looks.ines = state.look;
      state.leant += (state.lean - state.leant) * Math.min(1, dt * 1.6);
      actor.root.position.z = base.z + .09 * state.leant;
    });
    set.looks.ines = state.look;
  }
  const hands = {right:{position:V(), along:V(0, 0, 1), palm:V(0, -1, 0), curl:.3}, left:{position:V(), along:V(0, 0, 1), palm:V(0, -1, 0), curl:.3}};
  const voss = {
    actor,
    look:point => { state.look = point; },
    feel:(name, weight, seconds = .8) => { state.feel = [name, weight]; state.seconds = seconds; },
    /** null: her arm is her own again */
    hand(side, point, {curl = .3, palm = null, along = null} = {}) {
      if (!point) { state[side] = null; return; }
      const h = hands[side];
      h.position.copy(point);
      h.curl = curl;
      h.palm.set(0, -1, 0);
      h.along.set(side === 'right' ? .3 : -.3, -.05, 1).normalize();
      if (palm) h.palm.copy(palm);
      if (along) h.along.copy(along).normalize();
      state[side] = h;
    },
    lean:k => { state.lean = k; },
    head:() => actor ? actor.head(V()) : V(-.04, 1.22, -.76),
  };

  // ---- the green lamp: the one warm thing on her face ----
  const lamp = (p = V(-.52, 1.1, -.2), power = .75, distance = 2.6) => { set.lamp = {p, power, distance}; };
  lamp();

  const say = (key, options) => ctx.say(key, {mood:'hush', ...options});
  const button = (label, className = '') => element(ctx, 'button', 'night-btn ' + className, label);

  // ---- a place to look round ----
  function place({things, asks, views, out, question, used}) {
    let current = 0, resolvePick = null, idle = 0;
    const rings = things.map(thing => {
      const el = element(ctx, 'button', 'night-ring desk-ring', `<span>${thing.label}</span>`);
      el.dataset.thing = thing.id;
      el.setAttribute('aria-label', thing.label);
      el.hidden = true;
      return {el, ...thing};
    });
    const list = element(ctx, 'div', 'desk-asks');
    const asked = asks.map(a => {
      const el = element(ctx, 'button', '', '“' + a.label + '”', list);
      el.dataset.ask = a.id;
      return {el, ...a};
    });
    const leave = button(out, 'desk-out');
    const turners = /** @type {[string, number, string][]} */ ([['‹', -1, 'Look left'], ['›', 1, 'Look right']]).map(([sign, by, label]) => {
      const el = element(ctx, 'button', 'desk-turn', sign);
      el.setAttribute('aria-label', label);
      el.style[by < 0 ? 'left' : 'right'] = 'calc(var(--pad) - 8px)';
      el.addEventListener('click', () => turn(by));
      return el;
    });
    const hud = on => {
      leave.hidden = list.hidden = !on;
      for (const el of turners) el.hidden = !on;
      for (const a of asked) a.el.hidden = used.has(a.id) || Boolean(a.after && !used.has(a.after));
      if (!on) for (const r of rings) r.el.hidden = true;
      ctx.tip(on ? question : '');
    };
    const take = id => {
      const done = resolvePick;
      if (!done || ctx.paused) return;
      resolvePick = null;
      ctx.cue('select');
      hud(false);
      done(id);
    };
    for (const r of rings) r.el.addEventListener('click', () => take(r.id));
    for (const a of asked) a.el.addEventListener('click', () => take(a.id));
    leave.addEventListener('click', () => take('out'));
    function turn(by) {
      if (!resolvePick || ctx.paused) return;
      idle = 0;
      current = (current + by + views.length) % views.length;
      cam(views[current], 1.1);
    }
    let from = null;
    ctx.listen(window, 'pointerdown', e => { idle = 0; from = e.target.closest?.('button') ? null : e.clientX; });
    ctx.listen(window, 'pointerup', e => {
      if (from === null) return;
      const by = e.clientX - from;
      from = null;
      if (Math.abs(by) > 50) turn(by < 0 ? 1 : -1);
    });
    ctx.listen(window, 'keydown', e => {
      idle = 0;
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); }
      else if (e.key.toLowerCase() === 'e' && document.activeElement?.closest?.('.night .desk-ring')) { e.preventDefault(); /** @type {HTMLElement} */ (document.activeElement).click(); }
    });
    ctx.frame(dt => {
      if (!resolvePick) return;
      idle += dt;
      if (idle > LONG) { take('out'); return; }
      const box = ctx.root.getBoundingClientRect();
      for (const r of rings) {
        const p = ctx.screen(r.at);
        const show = p?.seen && p.x > 60 && p.x < box.width - 60 && p.y > 20 && p.y < box.height - 40 && !used.has(r.id);
        r.el.hidden = !show;
        if (show) r.el.style.translate = `${p.x}px ${p.y}px`;
      }
    });
    hud(false);
    cam(views[0], 1.2);
    return {
      pick:() => held(ctx, done => { idle = 0; resolvePick = done; hud(true); }),
      /** to the view you were looking round from */
      back:() => cam(views[current], 1.1),
    };
  }

  // ---- what you can put down in front of her ----
  /** Resolves {thing, from?}, or {thing:null} when the silence has run its length. */
  function tray({things, made, catcher, seconds, auto, fill, out, hand:pose}) {
    return held(ctx, done => {
      const box = element(ctx, 'div', 'desk-tray');
      const cards = things.map((t, i) => {
        const el = element(ctx, 'button', 'night-card', `<span class="number">${i + 1}</span><span><strong>${t.label}</strong><small>${t.hint}</small></span>`, box);
        el.dataset.thing = t.id;
        return {el, t};
      });
      const quiet = element(ctx, 'button', 'night-card desk-quiet', `<span class="number">${things.length + 1}</span><span><strong>Say nothing</strong><small>Keep still. Let her fill it.</small></span>`, box);
      let s = 0, idle = 0, still = false, drag = null, finished = false;
      const finish = value => {
        if (finished) return;
        finished = true;
        for (const stop of offs) stop();
        box.remove();
        done(value);
      };
      const choose = (t, from) => { ctx.cue('select'); finish({thing:t, from}); };
      const hush = () => {
        if (still || ctx.paused) return;
        still = true;
        box.classList.add('still');
        ctx.cue('select');
      };
      quiet.addEventListener('click', hush);
      for (const {el, t} of cards) {
        el.addEventListener('pointerdown', e => { if (!still && !ctx.paused && e.button === 0) drag = {t, el, x:e.clientX, y:e.clientY, on:false}; });
        el.addEventListener('click', e => { if (!still && !ctx.paused && (e.detail === 0 || !drag?.on)) { drag = null; choose(t); } });
      }
      const offs = [
        ctx.listen(window, 'pointermove', e => {
          if (!drag) return;
          idle = 0;
          if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 14) drag.on = true;
          if (!drag.on) return;
          const hit = ctx.pick(e, [catcher]);
          const o = made[drag.t.id];
          if (!hit) return;
          o.visible = true;
          o.position.set(T.MathUtils.clamp(hit.point.x, -.5, .5), DESK + .09, T.MathUtils.clamp(hit.point.z, -.25, .4));
          pose(o.position.clone().add(V(.05, .004, .06)), {grip:'pinch', curl:1});
        }),
        ctx.listen(window, 'pointerup', e => {
          const was = drag;
          if (!was?.on) return;
          const o = made[was.t.id];
          const hit = ctx.pick(e, [catcher]);
          const over = e.target instanceof Node && box.contains(document.elementFromPoint(e.clientX, e.clientY));
          if (hit && !over && hit.point.z < .3 && Math.abs(hit.point.x) < .65) choose(was.t, o.position.clone());
          else { o.visible = false; pose(null); }
          // the click that follows a drag chooses nothing
          ctx.wait(.05).then(() => { drag = null; }, () => {});
        }),
        ctx.listen(window, 'keydown', e => {
          idle = 0;
          if (e.repeat || still || ctx.paused) return;
          const i = Number(e.key) - 1;
          if (i >= 0 && i < cards.length) { e.preventDefault(); choose(cards[i].t); }
          else if (i === cards.length) { e.preventDefault(); hush(); }
        }),
        ctx.frame((dt, time) => {
          idle += dt;
          if (drag?.on) return;
          if (!auto && !still && idle > IDLE) hush();
          // keeping still fills it; saying so only stops you reaching for something after all
          const rate = still ? Math.max(1 / seconds, 1 / 6) : auto ? 1 / seconds : 0;
          s = Math.min(1, s + dt * rate);
          quiet.style.setProperty('--v', String(s));
          fill(s, time);
          if (s >= 1 || out()) { pose(null); finish({thing:null}); }
        }),
      ];
    });
  }

  // ---- giving the room back ----
  const endings = [];
  /** Run by inRoom() however the piece ends: finished, skipped or stopped. */
  const end = () => {
    for (const fn of endings) fn();
    if (set.actors.mara) set.actors.mara.root.visible = true;
    if (actor) {
      actor.staged = null;
      for (const side of ['right', 'left']) person.reach(side, null);
    }
    hand(null);
  };

  return {set, own, add, cam, eye, hand, voss, lamp, say, button, place, tray, end, onEnd:fn => endings.push(fn)};
}

/** A piece that happens in her office: the room is put back whatever happens. */
export const inRoom = body => async ctx => {
  const at = await room(ctx);
  try { return await body(ctx, at); } finally { at.end(); }
};
