// The lines (PLAN.md 4.10), before the three ferry landings: three people in black water and one rope.
// Hold to haul; when the boat heels Sil shouts slack and you let go. The third one's hands give out.
import * as T from 'three';
import { createProps, createCameraRig, createRope, createHandLamp, createPole, createRing, createBlanket, bodyOf, sag, warm } from './ferry-props.js';
import { holdOn, until } from './ferry-ui.js';
import { createHand } from '../film/hand.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const WATER = -1.4;
const RAIL = V(-2.7, 1.07, .12);
const NEAR_X = -3.15, HAUL_Z = .12; // where someone is when they can be taken by the hands
const PEOPLE = [
  {who:'townsfolk_6', them:'her', they:'she', from:[-4.9, .2], stops:[.55], hail:'f9', coat:0x2d3b3a},
  {who:'townsfolk_1', them:'her', they:'she', from:[-4.8, -1.35], stops:[.34, .7], coat:0x3b2a24},
  {who:'striker_2', them:'him', they:'he', from:[-5.0, 1.45], stops:[.4], gives:.74, coat:0x2a2a30},
];
// down over the rail, your hands at the edge of it
const CLOSE = [[-2.62, 2.3, 1.12], [-3.9, -1.3, -.06], 36];
// from high over the rail: the three of them and the lamp, clear of whoever is already on the bench
const WIDE = [[-2.65, 2.95, 1.9], [-4.5, -1.35, -.2], 34];
// from the water: their heads, and the one warm light they shouted at
const FAR = [[-7.2, -.15, 1.9], [-3.6, -.85, -.35], 40];
const CLASP = [[-1.98, 1.62, .8], [-2.74, 1.0, .1], 27];

export async function theLines(ctx) {
  const set = await ctx.direct('deck', ['mara', 'sil', ...PEOPLE.map(p => p.who)]);
  const props = createProps(ctx, set), rig = createCameraRig(ctx);
  const {mara, sil} = set.actors;
  const moved = [], theirs = [];
  const hand = set.hand;
  let saved = 0, time = 0;
  try {
    // ---- the people ----
    const stand = (actor, p, yaw, clip) => {
      if (!moved.some(m => m.actor === actor)) moved.push({actor});
      actor.root.visible = true;
      actor.root.position.copy(p);
      actor.root.rotation.set(0, yaw, 0);
      actor.play(clip);
      return actor;
    };
    stand(mara, V(-2.24, 0, .14), -Math.PI / 2, 'crouch');
    if (sil) stand(sil, V(-2.22, 0, -1.05), -Math.PI / 2 + .35, 'idle');
    mara.person.feel('fear', .6, .1);

    const swimmers = PEOPLE.filter(p => set.actors[p.who]).map((p, i) => {
      const actor = stand(set.actors[p.who], V(p.from[0], 0, p.from[1]), Math.PI / 2, 'idle');
      actor.update(.001, {still:true});
      actor.root.updateMatrixWorld(true);
      const neck = actor.person.bones['Bip01 Neck'].getWorldPosition(V()).y - actor.root.position.y;
      actor.person.feel('fear', .85, .05);
      const ring = props.add(createRing(props, 11 + i));
      return {...p, i, actor, ring, x:p.from[0], z:p.from[1], base:WATER - neck - .02, dip:0, rope:0, hands:true, out:false,
        right:{position:V(), along:V(1, 0, 0), palm:V(0, -1, 0), curl:.85}, left:{position:V(), along:V(1, 0, 0), palm:V(0, -1, 0), curl:.85}};
    });

    // a door off somebody's house, that the last two cling to
    const door = createDoor(props);
    door.position.set(-5.05, WATER - .004, .05);
    door.rotation.set(.015, .12, .02);

    // ---- the lamp Sil holds out, the only warm thing on the water ----
    const lamp = props.add(createHandLamp(props)), pole = props.add(createPole(props));
    const tip = V(-3.42, 1.42, -.52), butt = V(-2.28, 1.02, -1.12);
    const flame = V();
    set.lamp = {p:flame, power:7, distance:9};

    // ---- the rope ----
    const rope = props.add(createRope(props, {radius:.022}));
    const coil = props.add(props.mesh(new T.TorusGeometry(.2, .022, 8, 36).rotateX(Math.PI / 2), rope.material));
    coil.position.set(-1.92, .025, .42);
    const coil2 = props.add(props.mesh(new T.TorusGeometry(.16, .022, 8, 32).rotateX(Math.PI / 2 + .06), rope.material));
    coil2.position.set(-1.9, .062, .45);

    let active = null, strain = 0, thrown = 0, pull = 0, heel = 0, lost = false, jerk = 0;
    const end = V(), handR = V(), handL = V(), maraR = {position:V(), along:V(-1, -.1, 0), palm:V(0, -1, .2), curl:.9};
    const maraL = {position:V(), along:V(-1, -.1, -.1), palm:V(0, -1, -.2), curl:.9};
    let holding = 1; // Mara's hands on the rope

    ctx.frame(dt => {
      time += dt;
      heel = Math.max(0, heel - dt * .7);
      jerk = Math.max(0, jerk - dt * 2.5);
      // Mara, hand over hand
      const cycle = Math.sin(pull) * .13;
      if (holding > 0) {
        maraR.position.set(-2.55 + cycle, 1.0 + Math.abs(cycle) * .2, -.02);
        maraL.position.set(-2.4 - cycle, .92 + Math.abs(cycle) * .2, .24);
        mara.person.reach('right', maraR, holding);
        mara.person.reach('left', maraL, holding);
      } else {
        mara.person.reach('right', null);
        mara.person.reach('left', null);
      }
      set.looks.mara = active ? active.actor.head(V()) : V(-4.2, -1.2, 0);
      // Sil and the lamp on its hook
      const swing = Math.sin(time * 2.3) * .03 + Math.sin(time * 5.1) * heel * .5;
      const reach = tip.clone().add(V(swing * .5, -heel * .25, swing));
      pole.userData.set(butt, reach);
      lamp.position.copy(reach);
      lamp.rotation.set(swing * 1.6, 0, swing * 2.4);
      flame.copy(reach).add(V(0, -.24, 0).applyEuler(lamp.rotation));
      if (sil) {
        sil.person.reach('right', {position:butt.clone().lerp(reach, .22), curl:.9}, 1);
        sil.person.reach('left', {position:butt.clone().lerp(reach, .02), curl:.9}, 1);
        set.looks.sil = active ? active.actor.head(V()) : flame;
      }
      // the people in the water
      for (const s of swimmers) {
        if (s.out) { s.ring.visible = false; continue; }
        const bob = Math.sin(time * 1.5 + s.i * 2.1) * .035 + Math.sin(time * 2.7 + s.i) * .014 + Math.sin(time * 3.4 + s.i * 4) * heel * .09;
        s.dip = Math.max(0, s.dip - dt * .34);
        const under = Math.sin(Math.min(1, s.dip) * Math.PI) * .34;
        s.actor.root.position.set(s.x, s.base + bob - under, s.z);
        s.actor.root.rotation.set(.04, Math.atan2(RAIL.x - s.x, RAIL.z - s.z), Math.sin(time * 1.2 + s.i) * .03);
        s.ring.position.set(s.x, WATER + .006 + s.i * .001, s.z);
        s.ring.rotation.y = time * .12 * (s.i % 2 ? 1 : -1);
        s.ring.scale.setScalar(1 + Math.sin(time * 1.7 + s.i) * .09 + heel * .4);
        set.looks[s.who] = flame;
        const onRope = s === active && s.rope > 0;
        const onDoor = s !== active && !lost && s.i > 0 && s.x < -4.4;
        for (const side of ['right', 'left']) {
          const sign = side === 'right' ? 1 : -1;
          const goal = s[side];
          if (onRope) goal.position.set(s.x + .34 + sign * .05, WATER + .11 - under * .6, s.z + sign * .04);
          else if (onDoor) goal.position.set(-5.05 + (s.i === 1 ? -.05 : .1) + sign * .14, WATER + .07, s.z > 0 ? .86 : -.8);
          else if (side === 'right' && s.hands && !lost) goal.position.set(s.x + .36, WATER + .24 + Math.sin(time * 2.2 + s.i * 3) * .14, s.z + .12);
          else { s.actor.person.reach(side, null); continue; }
          s.actor.person.reach(side, goal, 1);
        }
      }
      // the rope itself
      mara.person.bones['Bip01 R Hand'].getWorldPosition(handR);
      mara.person.bones['Bip01 L Hand'].getWorldPosition(handL);
      const slackness = 1 - strain;
      const points = [];
      if (active && (active.rope > 0 || thrown > 0)) {
        const at = V(active.x + .38, WATER + .1, active.z);
        if (active.rope > 0) end.copy(at);
        else { // on its way through the air
          end.lerpVectors(RAIL, at, thrown);
          end.y += Math.sin(Math.PI * thrown) * 1.25;
        }
        const shiver = V(0, Math.sin(time * 34) * .006 * strain + jerk * Math.sin(time * 26) * .09, 0);
        const run = sag(end, RAIL.clone().add(shiver), .03 + slackness * .85, 16, WATER - .01);
        points.push(...run);
      } else if (lost) points.push(end.set(Math.max(-5.6, end.x - dt * .5), Math.max(WATER, end.y - dt * 1.4), end.z), ...sag(end, RAIL, .2, 8, WATER).slice(1));
      else points.push(V(-3.0, .52, .04), V(-2.82, .9, .08), RAIL);
      const grip = lost ? [] : [handR.clone().add(V(-.02, -.02, 0)), handL.clone().add(V(-.02, -.02, 0))];
      points.push(...grip, ...sag(lost ? RAIL : grip.at(-1) ?? RAIL, V(-1.93, .07, .42), .16, 6, .03).slice(1));
      rope.userData.run(points);
    });

    // ---- the hands at the rail ----
    for (const s of swimmers) {
      const other = await createHand(ctx.renderer, s.who).catch(error => (console.warn('Afterlight hand', error), null));
      if (!other) continue;
      other.root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.material.color?.getHex() === 0xb07a24) o.material.color.setHex(s.coat); });
      props.add(other.root);
      theirs[s.i] = other;
      ctx.signal.addEventListener('abort', () => other.dispose(), {once:true});
    }
    let clasp = null; // {k, lift, s}
    ctx.frame(() => {
      if (!clasp) return;
      const {k, lift, s} = clasp;
      const other = theirs[s.i];
      const meet = V(-2.77 + lift * .2, 1.1 + lift * .16, HAUL_Z);
      const right = V().setFromMatrixColumn(rig.camera.matrixWorld, 0), up = V().setFromMatrixColumn(rig.camera.matrixWorld, 1);
      const close = smooth(k * 1.5);
      if (other) {
        other.root.visible = true;
        other.pose(rig.camera, meet.clone().addScaledVector(right, -.022 - .03 * (1 - close)).addScaledVector(up, -.012 - (1 - close) * .14),
          {grip:'cup', curl:.3 + .7 * close, twist:-.55, from:[-1.25, -2.1]});
      }
      if (hand) {
        hand.root.visible = true;
        hand.pose(rig.camera, meet.clone().addScaledVector(right, .022 + .2 * (1 - close)).addScaledVector(up, .012 + (1 - close) * .06),
          {grip:'cup', curl:.3 + .7 * close, from:[1.5, -.9]});
      }
    });
    const unclasp = () => {
      clasp = null;
      if (hand) hand.root.visible = false;
      for (const other of theirs) if (other) other.root.visible = false;
    };

    // ---- the one button ----
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'night-btn';
    button.style.touchAction = 'none';
    button.style.userSelect = 'none';
    ctx.root.append(button);
    button.hidden = true;
    let down = false, auto = false, idle = 0, tapped = false;
    // once you have left it to do itself it goes on by itself, until you take it again (reduced motion: a press each stretch)
    // a tap shorter than a frame still counts once
    const press = () => { if (!ctx.paused && !button.hidden) { down = true; tapped = true; auto = ctx.reducedMotion; } };
    const release = () => { down = false; };
    ctx.listen(button, 'pointerdown', e => { if (e.button === 0) press(); });
    ctx.listen(window, 'pointerup', release);
    ctx.listen(window, 'pointercancel', release);
    ctx.listen(window, 'blur', release);
    ctx.listen(button, 'contextmenu', e => e.preventDefault());
    ctx.listen(button, 'click', e => { e.preventDefault(); if (e.detail === 0 && !button.hidden) auto = true; }); // screen readers
    const keys = e => e.key === ' ' || e.key === 'Enter' || e.key.toLowerCase() === 'e';
    ctx.listen(window, 'keydown', e => { if (keys(e) && !button.hidden && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) press(); } });
    ctx.listen(window, 'keyup', e => { if (keys(e)) { if (!button.hidden) e.preventDefault(); release(); } });
    const offer = label => {
      button.textContent = label;
      if (button.hidden) { button.hidden = false; button.focus({preventScroll:true}); }
    };
    const put = () => { button.hidden = true; down = false; tapped = false; if (ctx.reducedMotion) auto = false; idle = 0; };
    const slackSoon = () => ctx.prefs.timers === 'off' ? Infinity : ctx.prefs.timers === 'long' ? 2.4 : 1.2;

    /** One stretch of the haul, up to `stop` (0..1). The hold does itself after 14 idle seconds. */
    function haul(s, stop, label) {
      let throwing = s.rope ? 0 : .55, was = false;
      offer(label);
      return until(ctx, dt => {
        // only hauling counts as doing something: tapping at it still lets it do itself
        if (down) idle = 0;
        else if (!auto && (idle += dt) >= 14) auto = true;
        const on = down || auto || tapped;
        tapped = false;
        if (on && !was) { ctx.say('f7'); if (!s.rope) ctx.cue('lantern'); }
        was = on;
        button.toggleAttribute('data-down', on);
        if (throwing > 0 && (on || thrown > 0)) { // the throw first; once it has left your hand it lands
          throwing -= dt;
          thrown = smooth(1 - throwing / .55);
          if (throwing <= 0) { s.rope = 1; thrown = 0; ctx.cue('splash'); }
          return false;
        }
        if (!on) {
          strain = Math.max(.25, strain - dt * 1.6);
          return false;
        }
        strain = Math.min(1, strain + dt * 3);
        pull += dt * 6.5;
        s.progress = Math.min(stop, (s.progress ?? 0) + dt / 5.2);
        s.x = T.MathUtils.lerp(s.from[0], NEAR_X, s.progress);
        s.z = T.MathUtils.lerp(s.from[1], HAUL_Z, smooth(s.progress * 1.6));
        button.style.setProperty('--held', String(s.progress));
        if (s.progress >= stop) return true;
      });
    }

    /** The boat heels and the line must run. Resolves true if it was let go in time. */
    function slack(first) {
      const byItself = auto || ctx.reducedMotion;
      const limit = slackSoon() * (first ? 1.6 : 1);
      let age = 0, after = -1, good = false;
      heel = 1;
      rig.sway(.06, .035);
      ctx.cue('buoy');
      ctx.say('f8');
      offer('Let go');
      button.style.color = '#ff8b64';
      return until(ctx, dt => {
        age += dt;
        if (after < 0) {
          strain = Math.min(1.15, strain + dt);
          const free = byItself ? age > .5 : !down;
          if (free) { good = true; after = 0; if (ctx.reducedMotion) auto = false; }
          else if (age > limit) { after = 0; jerk = 1; ctx.cue('splash'); }
          return false;
        }
        after += dt;
        if (good) strain = Math.max(0, strain - dt * 4);
        return after > 1 && (good || !down);
      }).then(() => { button.style.color = ''; return good; });
    }

    async function take(s) {
      active = s;
      strain = 0;
      holding = 1;
      let misses = 0;
      rig.cam(...CLOSE, 1.2);
      if (s.i === 1) rig.cam(...WIDE, 1.3);
      const stops = [...s.stops, s.gives ?? 1];
      for (let n = 0; n < stops.length; n++) {
        await haul(s, stops[n], s.rope ? 'Hold: haul' : 'Hold: throw and haul');
        if (s.i === 0 && n === 0) ctx.tip('');
        if (n === stops.length - 1) break;
        if (!await slack(s.i === 0 && n === 0)) {
          misses++;
          s.dip = 1;
          s.progress = Math.max(0, (s.progress ?? 0) - .12);
          if (misses >= 2) return false;
          ctx.tip('Let go when she shouts slack.');
          n--; // the same stretch again
        } else if (s.i === 0) ctx.tip('');
        rig.cam(...(n % 2 ? WIDE : CLOSE), 1.6);
      }
      put();
      if (s.gives) { // his hands
        rig.cam([-2.95, 1.85, .95], [-3.55, -1.2, .05], 30, 1.4);
        await ctx.wait(.4);
        await ctx.say('f10');
        s.rope = 0;
        s.hands = false;
        holding = 0;
        lost = true;
        end.set(s.x + .38, WATER + .1, s.z);
        s.dip = .8;
        ctx.cue('splash');
        await ctx.wait(1.4);
        offer('Take his hands');
        tapped = false;
        await until(ctx, dt => down || auto || tapped || (idle += dt) >= 14);
        put();
        ctx.say('f11');
        clasp = {k:0, lift:0, s};
        s.x = NEAR_X;
        s.z = HAUL_Z;
        lost = false;
        s.hands = true;
      }
      // hand to hand at the rail
      rig.cam(...CLASP);
      clasp ??= {k:0, lift:0, s};
      active = s;
      holding = 0;
      s.x = NEAR_X;
      s.z = HAUL_Z;
      let closing = 0;
      await until(ctx, dt => { closing += dt; clasp.k = closing / .9; return closing >= .9; });
      await holdOn(ctx, s.gives ? 'Hold on. Pull him over.' : `Hold: pull ${s.them} over`, {seconds:1.5, onProgress:p => { if (clasp) clasp.lift = p; }});
      ctx.cue('brass');
      await ctx.wait(.45);
      return true;
    }

    /** Over the side and onto the bench, under a blanket. */
    const seats = [[-1.92, .7], [-1.9, 1.22], [-1.9, 1.72]];
    function aboard(s) {
      unclasp();
      s.out = true;
      s.rope = 0;
      s.ring.visible = false;
      active = null;
      strain = 0;
      for (const side of ['right', 'left']) s.actor.person.reach(side, null);
      const [x, z] = seats[saved];
      s.actor.root.position.set(x, 0, z);
      s.actor.root.rotation.set(0, Math.PI / 2, 0);
      s.actor.play('sit_2');
      s.actor.person.feel('tired', .9, .1);
      set.looks[s.who] = V(x + 1.4, .3, z - .4);
      for (let i = 0; i < 16; i++) s.actor.update(.05);
      s.actor.root.updateMatrixWorld(true);
      // the sitting pose puts the hips well behind where the figure stands: it is the hips that go on the bench
      const hips = s.actor.person.bones['Bip01 Pelvis'].getWorldPosition(V());
      s.actor.root.position.add(V(x, .56, z).sub(hips));
      s.actor.root.updateMatrixWorld(true);
      hips.set(x, .56, z);
      const blanket = createBlanket(props, saved, {x:hips.x + .3, z:hips.z, w:.66, d:.92, yaw:Math.PI / 2, floor:0, slope:3},
        bodyOf(s.actor).filter(([a, b]) => Math.max(a.y, b.y) < hips.y + .34));
      props.add(blanket);
      saved++;
      holding = 1;
    }

    // ---- play ----
    rig.cam(...FAR);
    await warm(ctx, set, rig.camera);
    await ctx.wait(.9);
    await ctx.say(swimmers[0]?.hail ?? 'f9');
    rig.cam(...CLOSE, 1.6);
    await ctx.say('f6');
    ctx.tip('Hold to haul. When Sil shouts slack, let go.');
    for (const s of swimmers) {
      if (!await take(s)) {
        // the line runs out through your hands, and they go back into the dark
        put();
        ctx.tip('');
        lost = true;
        holding = 0;
        s.rope = 0;
        active = null;
        end.set(s.x + .38, WATER + .1, s.z);
        rig.cam(...CLOSE, 1.2);
        const drift = ctx.frame(dt => { for (const other of swimmers) if (!other.out) other.x = Math.max(-7.2, other.x - dt * .42); });
        await ctx.wait(1.1);
        await ctx.say('f12');
        rig.cam([-2.65, 2.6, 1.7], [-6.2, -1.2, .1], 36, 4);
        await ctx.wait(3);
        drift();
        return {marks:[]};
      }
      aboard(s);
      if (s.i < swimmers.length - 1) {
        rig.cam([-.45, 1.66, -.4], [-1.9, .92, 1.16], 38);
        await ctx.wait(1.5);
      }
    }
    holding = 0;
    ctx.tip('');
    rig.cam([-.12, 1.46, -.4], [-1.9, .94, 1.2], 36);
    rig.cam([-.45, 1.36, -.06], [-1.9, .97, 1.22], 33, 4);
    await ctx.wait(3.2); // three of them, breathing
    return {marks:saved === PEOPLE.length ? ['three'] : []};
  } finally {
    for (const {actor} of moved) {
      for (const side of ['right', 'left']) actor.person?.reach(side, null);
      actor.root.rotation.set(0, 0, 0);
      actor.root.position.set(0, 0, 0);
      actor.root.visible = false;
      actor.play('idle');
    }
    if (hand) hand.root.visible = false;
    for (const other of theirs) other?.dispose();
    props.dispose();
  }
}

/** A house door lying in the water: stiles, rails, four sunk panels and its knob. */
function createDoor(props) {
  const door = new T.Group();
  const paint = props.std({color:0x1d2a24, roughness:.62, envMapIntensity:.3});
  const sunk = props.std({color:0x131b18, roughness:.7, envMapIntensity:.3});
  const brass = props.std({color:0x7a5c22, roughness:.35, metalness:.8});
  const part = (w, h, d, m, x, y, z) => { const o = props.mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); door.add(o); };
  part(.76, .03, 1.68, sunk, 0, 0, 0);
  for (const x of [-.335, 0, .335]) part(x ? .11 : .08, .052, 1.68, paint, x, 0, 0);
  for (const z of [-.79, -.09, .79]) part(.76, .05, z === -.09 ? .14 : .11, paint, 0, 0, z);
  const knob = props.mesh(new T.SphereGeometry(.032, 16, 10), brass);
  knob.position.set(.33, .048, -.09);
  door.add(knob);
  return props.add(door);
}
