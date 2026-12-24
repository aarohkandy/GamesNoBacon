// Sil's deck (PLAN.md 4.6): what did she keep? Before the little boats, on the Quince at her mooring.
// The boat takes water and you pump it while Sil steers; then a bed with two pillows and your own glove
// under one, and by the throttle a chart and two cups. Nothing here says they were together. The things do.
import * as T from 'three';
import { mountAct } from '../film/hold.js';
import { gloveGeometry } from '../film/sets/hand.js';
import { runPlace, ease } from './place.js';
import { buildDeckThings, V } from './deck-things.js';

const PI = Math.PI;
const HELM = [.98, -.52], THROTTLE = [1.19, 1.09, -.93];
const SIL = [.98, 1.5, -.55]; // where her head is, for the things said to it
const SILS = {pos:[-.45, 1.56, -1.5], look:[.98, 1.36, -.66], fov:28}; // her face side on, against the dark water
const warm = key => ({key, mood:'warm'});

/** The place as data. `things` are made in enter(), so their spots are read from there. */
function place(ctx, state) {
  const uniform = (ctx.history ?? []).some(h => h.choice === 'job');
  const at = name => () => state.things[name].at;

  function helm(room) { // she stays at the throttle all through, her back to the boat
    room.stand('sil', HELM, [HELM[0], 0, -12]);
    room.set.actors.sil?.person.reach('right', V(...THROTTLE), .95);
    room.look(room.set.actors.sil, [.4, 1.4, -14]);
  }
  const glance = (room, to) => room.look(room.set.actors.sil, to ?? [.4, 1.4, -14]);

  /** A verb drawn as the game draws them, with its progress given here. */
  function verb(kind, label, onProgress) {
    return new Promise((resolve, reject) => {
      const stop = () => { ui.dispose(); off(); reject(new DOMException('The piece was stopped', 'AbortError')); };
      const ui = mountAct(ctx.root, {kind, verb:label, reducedMotion:ctx.reducedMotion, onProgress:p => onProgress(p),
        onDone:() => { ctx.signal.removeEventListener('abort', stop); ctx.cue('rotate'); onProgress(1); off(); ui.dispose(); resolve(undefined); }});
      const off = ctx.onPause(value => ui.setPaused(value));
      ctx.signal.addEventListener('abort', stop, {once:true});
    });
  }

  // ---------- the boat takes water ----------
  async function pumpIt(room) {
    const {pump} = state.things;
    // the verb stands under the wheel, not on the words
    const style = document.createElement('style');
    style.textContent = '.night[data-piece=deck] .act{left:50%;top:64%}';
    ctx.root.append(style);
    await room.walk({pos:[-.3, 1.62, .9], look:[-.45, .8, -1.5], fov:42}, 0);
    ctx.cue('water');
    ctx.tip('She’s taking water.');
    await ctx.wait(1.4);
    await room.walk({pos:[-.92, 1.5, .08], look:[-.2, 1.02, -1.12], fov:40}, 1.5);
    room.lamp(pump.hub, .8);
    const grip = new T.Vector3();
    room.reach(() => pump.grip(grip), {grip:'grip', curl:.92, from:[1.2, -1.8]});
    await ctx.wait(.7);
    ctx.tip('Turn the pump.');
    let k1 = null;
    await verb('turn', 'Pump', p => {
      state.heel = 1 - p * .9;
      pump.turn(p * PI * 7, p);
      if (p > .15 && !k1) {
        glance(room, 'me'); // over her shoulder
        k1 = room.say('k1', {mood:'warm'}).then(() => glance(room), () => {});
      }
    });
    pump.turn(PI * 7, 1);
    pump.dry();
    ctx.tip('');
    room.rest();
    await k1;
    await ctx.wait(.4);
  }

  // ---------- under her pillow ----------
  async function bunk(room) {
    const {bunk:bed} = state.things;
    await room.walk({pos:[-.62, 1.46, .98], look:[-1.74, .66, .28], fov:32});
    room.lamp(bed.pillows, 1.2);
    await ctx.wait(.6);
    await room.say('k2', {mood:'warm'});
    glance(room);
    await room.say('k3', {mood:'warm'}); // from behind you: she does not turn round
    await room.say('k4', {mood:'warm'});
    await ctx.wait(1.1); // and nothing comes back
    await room.walk({pos:[-.92, 1.38, .98], look:[-1.66, .66, .3], fov:30}, 1.1);
    const edge = new T.Vector3();
    const follow = p => bed.lift(p);
    room.reach(() => bed.edge(edge), {grip:'grip', curl:.55});
    ctx.tip('Lift the pillow.');
    await room.hold('Lift', {seconds:1.4, onProgress:follow});
    follow(1);
    ctx.tip('');
    await ctx.wait(.3);
    room.rest();
    room.lamp(bed.glove, .9);
    await room.walk({pos:[-1.14, 1.2, .8], look:[-1.5, .62, .27], fov:30}, 1.6);
    await ctx.wait(1); // the red birds
    await room.say('k5', {mood:'warm'});
    if (await choose(room)) {
      const from = bed.glove.clone(), to = new T.Vector3(), now = from.clone();
      room.reach(now, {grip:'pinch', curl:.85, from:[1.15, -1.7]});
      await ctx.wait(.6);
      let k = 0;
      await room.until(dt => {
        k = Math.min(1, k + dt / (ctx.reducedMotion ? .05 : 1.7));
        const e = ease(k);
        // up to where you can see it, then down inside your coat
        to.set(.05, -.5, -.32).applyMatrix4(room.eye.matrixWorld);
        now.lerpVectors(from, to, e).y += Math.sin(e * PI) * .2;
        bed.takeGlove(now, e);
        return k === 1;
      });
      bed.gone();
      room.rest();
      room.mark('glove');
    }
    bed.lift(0);
    // one look over her shoulder, and then the water
    await room.walk(SILS, 0);
    room.lamp(SIL, .7);
    await ctx.wait(.7);
    glance(room, 'me');
    await ctx.wait(1.9);
    glance(room, [-9, .2, -5]);
    await ctx.wait(1.7);
    glance(room);
  }

  /** Keep it, or leave it where she keeps it. Left alone, it stays. */
  function choose(room) {
    const make = (label, x) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'night-btn';
      el.textContent = label;
      el.style.marginLeft = x + 'px';
      el.style.whiteSpace = 'nowrap';
      ctx.root.append(el);
      return el;
    };
    const keep = make('Keep it', -130), leave = make('Leave it there', 130);
    keep.dataset.keep = '';
    keep.focus({preventScroll:true});
    ctx.tip('Your glove. Hold to keep it, or leave it.');
    let answer = null, age = 0, down = false;
    ctx.hold(keep, {seconds:1.1, idle:0, onProgress:(p, held) => { down = held; }}).then(() => { answer = true; }, () => {});
    leave.addEventListener('click', () => { answer = false; });
    return room.until(dt => {
      if (!down) age += dt;
      if (age > 14) answer ??= false;
      return answer !== null;
    }).then(() => answer).finally(() => { keep.remove(); leave.remove(); ctx.tip(''); });
  }

  const things = [
    {id:'bunk', label:'The bed', at:at('bunk'), run:bunk},
    {id:'chart', label:'The chart', at:at('chart'), verb:'look', shot:{pos:[1.1, 1.5, .24], look:[1.62, .52, -.32], fov:32},
      write:{text:'SUNDAYS', by:'grease pencil, ringed twice', seconds:4}},
    {id:'cups', label:'Two cups', at:at('cups'), verb:'turn', shot:{pos:[.95, 1.3, .42], look:[1.5, .6, -.2], fov:28},
      get mesh() { return state.things.cups.mesh; }, near:.4, radius:.047,
      back:{text:'M', by:'scratched underneath with a nail', seconds:3.2}},
    ...uniform ? [{id:'slip', label:'The slip', at:at('slip'), verb:'look', shot:{pos:[.5, .95, .1], look:[1.34, .34, -.3], fov:30},
      write:{text:'CITY REQUISITION\nTHE QUINCE\nSigned: M. VENN', by:'nailed up by the throttle'}}] : [],
  ];
  const ask = (id, label, key, more = {}) => ({id, label, at:SIL, say:[warm(key)], shot:SILS, ...more});

  return {
    set:'deck',
    cast:['sil'],
    question:'What did she keep?',
    views:[ // one spot on the boards, turning your head
      {pos:[-.45, 1.55, .95], look:[-1.68, .66, -.05], fov:40}, // the bed under its canvas
      {pos:[-.35, 1.6, .85], look:[.05, 1.0, -1.5], fov:42},    // forward: the pump, Sil
      {pos:[-.3, 1.55, .55], look:[1.5, .82, -.55], fov:40},    // Sil and what is beside her
    ],
    start:1,
    lamps:[[-1.97, .72, .73], [1.79, .8, -.4], [-1.45, 2.36, -2.3]], // her lantern, Sil's hurricane lamp, the rail lamp
    async enter(room) {
      const glove = await gloveGeometry(ctx.renderer).catch(error => (console.warn('Afterlight glove missing', error), null));
      room.set.data.write?.(['EIGHT TREES'], ctx.node); // the orchard she is carrying
      state.things = buildDeckThings(ctx, room.set, glove, {uniform});
      // the set leaves pillows and a mug on the bench for this night; her bed here has its own
      const spare = [], box = new T.Box3();
      room.set.scene.getObjectByName('orchard')?.children.forEach(o => {
        if (!o.isMesh || !o.visible) return;
        box.setFromObject(o);
        if (box.min.x > -2.35 && box.max.x < -1.55 && box.max.y < .8 && box.min.z > .2 && box.max.z < 1.85) { o.visible = false; spare.push(o); }
      });
      room.onEnd(() => {
        for (const o of spare) o.visible = true;
        state.things.dispose();
        room.set.actors.sil?.person.reach('right', null);
      });
      ctx.frame((dt, t) => state.things.tick(dt, t, state.heel));
      helm(room);
      await pumpIt(room);
    },
    things,
    asks:[
      ...uniform ? [] : [ask('trees', '“Where are the trees going?”', 'k6'), ask('sundays', '“What’s on Sundays?”', 'k7', {after:'chart'})],
      ask('teo', '“Does Teo ring you?”', 'k8'),
    ],
    out:{label:'Answer the radio', async run(room) {
      await room.walk({pos:[-.3, 1.5, 1.45], look:[-.7, 1.14, 2.75], fov:36}, 1.2);
      room.lamp([-.68, 1.14, 2.72], .7);
      room.reach([-.6, 1.14, 2.6], {grip:'grip', curl:.7});
      ctx.cue('radio');
      await ctx.wait(1.2);
    }},
  };
}

/** @type {import('./play.js').Piece} */
export default {
  id:'deck',
  at:[{node:'call', line:0}],
  run:ctx => {
    const state = {things:null, heel:1};
    return runPlace(ctx, place(ctx, state));
  },
};
