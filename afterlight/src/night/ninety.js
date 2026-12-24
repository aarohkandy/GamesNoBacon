// Ninety (PLAN.md 4.11): the last decision has been made; now it is done with your hands. About six seconds, no marks,
// no way to fail. Pumps: tap the count. Tower: hold the microphone open, let go. Ferries: take the wheel and haul.
import * as T from 'three';
import { createHand } from '../film/sets/hand.js';
import { LINES } from './lines.js';

export const LAST = ['pump-pilot', 'pump-lottery', 'pump-lift', 'pump-cage', 'pump-terraces', 'pump-tow', 'pump-breath', 'pump-arrows', 'pump-pull',
  'spire-stay', 'spire-brother', 'spire-claims', 'spire-bells', 'spire-shutters', 'spire-bridge', 'spire-seal', 'spire-reserve', 'spire-office',
  'ferry-lift', 'ferry-roof', 'ferry-ward', 'ferry-gap', 'ferry-customs', 'ferry-arcade', 'ferry-account', 'ferry-order', 'ferry-hatch'];

// route: the place the thing is in, its anchor (or spot) there, where the eye stands from it, and what is said while she chooses
export const WAY = {
  pump:{set:'sump', on:'wheel', view:[.5, .34, 1.45], grip:[-.16, .22, .08], fov:30, whisper:'p7'},
  // the tower's microphone has no anchor of its own: it stands at this spot on the desk (sets/tower.js)
  spire:{set:'tower', at:[-.1, 1.02, -.71], view:[.34, .16, .86], grip:[0, -.02, .05], fov:30, whisper:'v1'},
  ferry:{set:'wheelhouse', on:'wheel', view:[.55, .3, 1.5], grip:[-.2, .2, .08], fov:30, whisper:'g1'},
};
export const wayOf = node => LAST.includes(node) ? WAY[node.split('-')[0]] : null;

/** The one quiet line while the choice stands open: [speaker, text], or null. */
export const whisper = node => LINES[wayOf(node)?.whisper] ?? null;

const COUNT = ['One', 'Two', 'Three', 'Kick'];
const STYLE = `.ninety-count {position:absolute;left:50%;top:38%;translate:-50% -50%;margin:0;pointer-events:none;letter-spacing:.06em;
  font:italic 380 calc(clamp(34px,4.6vw,86px))/1.1 var(--serif);color:#f6efdf;text-shadow:0 1px 4px #000,0 0 26px #000;animation:rise .25s both}`;

/** @type {import('./play.js').Piece} */
export default {
  id:'ninety',
  at:LAST.map(node => ({node, line:'commit'})),
  async run(ctx) {
    const way = wayOf(ctx.node.id);
    const element = (tag, className, text = '') => {
      const el = document.createElement(tag);
      el.className = className;
      el.textContent = text;
      ctx.root.append(el);
      return el;
    };
    element('style', '', STYLE);
    const made = createHand(ctx.renderer, 'mara').catch(error => { console.warn('Ninety: no hand', error); return null; });
    const set = await ctx.direct(way.set, []);
    const hand = await made;
    const thing = (way.at ? new T.Vector3(...way.at) : set.anchor(way.on).p.clone()).add(new T.Vector3(...way.grip));
    const eye = thing.clone().add(new T.Vector3(...way.view));
    ctx.cam(eye.clone().add(new T.Vector3(...way.view).multiplyScalar(.18)), thing, way.fov);
    ctx.cam(eye, thing, way.fov, 2.5);

    // the hand on the thing: push is a tap going in (springs back), pull is how far it has been drawn
    let push = 0, pull = 0;
    const update = set.data.update, at = new T.Vector3();
    if (hand) set.scene.add(hand.root);
    set.data.update = (t, dt, camera) => {
      update?.(t, dt, camera);
      if (!hand) return;
      push = Math.max(0, push - dt * 3.2);
      at.copy(thing);
      at.y -= push * .07 + pull * .1;
      at.z += pull * .12 - push * .02;
      camera.updateMatrixWorld();
      hand.root.visible = true;
      hand.pose(camera, at, .8 + .2 * Math.min(1, push + pull), push * .3);
    };
    const restore = () => { set.data.update = update; hand?.dispose(); };
    ctx.signal.addEventListener('abort', restore, {once:true});

    if (way === WAY.pump) {
      ctx.tip('Tap the count.');
      if (ctx.state.flags.count) ctx.say('p8').catch(() => {});
      for (const word of COUNT) {
        // the first waits for her; after that the count carries itself if she lets it
        await ctx.button('Tap', {idle:word === COUNT[0] ? 6 : 1.6});
        push = word === 'Kick' ? 1.6 : 1;
        ctx.cue(word === 'Kick' ? 'brass' : 'rotate');
        ctx.root.querySelector('.ninety-count')?.remove();
        element('p', 'ninety-count', word + (word === 'Kick' ? '.' : ''));
      }
      ctx.tip('');
      await ctx.wait(1.1);
    } else if (way === WAY.spire) {
      ctx.tip('Hold the microphone open. Let go when you have said it.');
      const key = element('button', 'night-btn', 'Hold, then let go');
      key.type = 'button';
      let said = null;
      const breathe = () => { said ??= ctx.say('v2').catch(() => {}); };
      await ctx.hold(key, {mode:'let', seconds:2.6, idle:8, onProgress:(p, down) => {
        pull = down ? Math.min(.5, p) : 0;
        if (down && !said) { ctx.cue('radio'); breathe(); }
      }});
      key.remove();
      ctx.tip('');
      ctx.cue('radio');
      pull = 0;
      breathe(); // one press, or left to itself: Voss still says it
      await said;
    } else {
      const key = element('button', 'night-btn', 'Hold: haul');
      key.type = 'button';
      await ctx.hold(key, {seconds:1.6, idle:8, onProgress:(p, down) => {
        if (down && !pull) ctx.cue('rotate');
        pull = p;
      }});
      key.remove();
      pull = 1;
      ctx.cue('rotate');
      await ctx.say('g2');
    }
    restore();
    return {marks:[]};
  },
};
