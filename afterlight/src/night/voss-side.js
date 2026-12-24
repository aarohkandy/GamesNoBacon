// Voss's side of the wheel (PLAN.md 4.9), about fifty seconds before "at two the sea clears the wall".
// If the lantern was played you are her, behind the red wheel, looking at Oda through its spokes: you say the
// words, turn it from this side and write the name. If it stayed shut there is no gate room, only two hands
// and a form on black: nobody sees the recording tonight. Short, exact, no explaining.
import * as T from 'three';
import { mountAct } from '../film/hold.js';
import { createHand } from '../film/hand.js';
import * as things from './desk-things.js';
import { inRoom, held } from './desk-room.js';

const {V, DESK} = things;
const PI = Math.PI;
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

// the recording's own words (story 'recording'), so the takes already made are the ones heard. They are not new
// lines, so they stay out of LINES: say() takes the [speaker, text] pair itself.
const RECORDED = {
  vs0:['Voss', 'Open it, Oda.'],
  vs1:['Mum', 'My children are down there.'],
  vs2:['Voss', 'So are six hundred people. Up there are fourteen thousand.'],
  vs3:['Voss', 'Please.'],
  vs4:['Mum', 'Teo. Mara. Wake up.'],
};

/** A camera of the piece's, and a second one kept the same so a cut-off hand can be posed to it. */
function eyes(ctx) {
  const view = new T.PerspectiveCamera(30, 2.39, .05, 100);
  const at = V();
  return {
    view, at,
    cam(pos, look, fov, seconds = 0) {
      ctx.cam(pos, look, fov, ctx.reducedMotion ? 0 : seconds);
      at.fromArray(pos);
      view.position.copy(at);
      view.fov = fov;
      view.lookAt(look[0], look[1], look[2]);
      view.updateMatrixWorld(true);
    },
  };
}

async function hands(ctx, set, who) {
  const made = [];
  for (const name of who) {
    try {
      const h = await createHand(ctx.renderer, name);
      ctx.add(h.root, set.scene);
      ctx.listen(ctx.signal, 'abort', () => h.dispose());
      made.push(h);
    } catch (error) {
      console.warn('Afterlight night: no hand', name, error);
      made.push(null);
    }
  }
  return made;
}
const pose = (h, view, point, options) => {
  if (!h) return;
  h.root.visible = Boolean(point);
  if (point) h.pose(view, point, options);
};

/** A button you hold to do it; the words come out when it is full. */
async function holdTo(ctx, label, seconds, onProgress) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'night-btn';
  el.textContent = label;
  ctx.root.append(el);
  await ctx.hold(el, {seconds, onProgress});
  el.remove();
}

/**
 * The form, and the pen in her hand. She writes the other woman's name; the pen goes up to the line
 * that is hers, and stops.
 */
async function sign(ctx, {form, hand, view, nibPen, shake}) {
  const tip = V(), grip = V(), local = V();
  form.updateWorldMatrix(true, true);
  const sheet = form.children[0];
  const world = v => sheet.localToWorld(tip.copy(v));
  const penTo = at => {
    grip.copy(at).add(V(-.022, .05, -.03));
    nibPen.position.copy(at).add(grip).multiplyScalar(.5);
    nibPen.quaternion.setFromUnitVectors(V(1, 0, 0), local.copy(at).sub(grip).normalize());
    pose(hand, view, grip, {grip:'pinch', curl:1, from:[1.1, -1.9]});
  };
  const start = sheet.userData.nib(0);
  penTo(world(start));
  await holdTo(ctx, 'Write the name', 2.6, p => {
    sheet.userData.redraw(0, p);
    penTo(world(sheet.userData.nib(p)));
  });
  sheet.userData.redraw(0, 1);
  // up to the director's line
  const from = world(sheet.userData.nib(1)).clone(), to = world(V(-.03, .006, .002)).clone();
  let k = 0;
  const off = ctx.frame((dt, t) => {
    k = Math.min(1, k + dt / 1.4);
    const at = from.clone().lerp(to, smooth(k));
    at.y += Math.sin(PI * k) * .02;
    if (k >= 1) at.x += Math.sin(t * 34) * shake * .0022; // it shakes
    penTo(at);
  });
  await ctx.wait(3);
  off();
}

// ---------------------------------------------------------------- the gate room

const WHEEL = V(0, 1.12, -.9);
const BEHIND = [[.22, 1.8, -2.3], [-.03, 1.3, -.55], 32];

async function gateRoom(ctx) {
  const set = await ctx.direct('memory', ['oda', 'ines']);
  const {view, cam, at} = eyes(ctx);
  const oda = set.actors.oda, own = things.bag();
  // the memory is the story's too: hand it back as it was, however this ends
  const leave = () => {
    if (oda) oda.staged = null;
    if (set.actors.ines) set.actors.ines.root.visible = true;
    set.data.hold?.(null);
    set.data.home?.(0);
    set.data.water?.(0);
    set.lamp = null;
    own.dispose();
  };
  ctx.listen(ctx.signal, 'abort', leave);
  if (set.actors.ines) set.actors.ines.root.visible = false; // you are her
  const [voss] = await hands(ctx, set, ['ines']);

  const face = {name:'worry', weight:.6, right:null, left:null};
  if (oda) {
    oda.root.position.set(0, 0, -.4);
    oda.root.rotation.y = PI;
    oda.play('idle');
    oda.staged = {busy:false, after() {
      oda.person.feel(face.name, face.weight, .9);
      for (const side of ['right', 'left']) oda.person.reach(side, face[side], 1);
    }, clear() {}};
  }
  const look = point => { set.looks.oda = point; };
  const window_ = V(2.9, 2.3, -4.7);
  let angle = 0;
  const rim = a => V(Math.cos(a) * .55, WHEEL.y + Math.sin(a) * .55, WHEEL.z);
  // her hands on it from her side (+z), yours from this one
  const grips = () => {
    face.left = rim(.55 + angle).add(V(0, 0, .05));
    face.right = rim(2.5 + angle).add(V(0, 0, .05));
  };
  set.data.hold?.(0);
  grips();
  look(at);
  cam([.9, 1.7, -2.45], [-.05, 1.22, -.6], 34);
  ctx.cue('splash');
  await ctx.wait(.4);
  cam(...BEHIND, 2.4);
  ctx.tip('Nine years ago. You are Voss.');
  await ctx.wait(2);
  ctx.tip('');

  await holdTo(ctx, 'Tell her to open it', .8);
  face.name = 'fear'; face.weight = .5;
  await ctx.say(RECORDED.vs0, {mood:'grief'});
  look(window_); // past you: the street window
  face.name = 'grief'; face.weight = .75;
  await ctx.wait(.5);
  await ctx.say(RECORDED.vs1, {mood:'grief'});
  look(at);
  set.data.water?.(.12);
  await holdTo(ctx, 'Give her the numbers', 1);
  await ctx.say(RECORDED.vs2, {mood:'hush'});
  face.name = 'anger'; face.weight = .5;
  await ctx.wait(.6);
  set.data.water?.(.24);
  await holdTo(ctx, 'Say please', 1.8);
  face.name = 'grief'; face.weight = .9;
  await ctx.say(RECORDED.vs3, {mood:'grief'});
  await ctx.wait(1.2);

  // the bell
  face.left = null;
  face.right = V(-.55, 1.62, -.85);
  look(V(-1.42, 1.7, -1.28));
  set.data.pull?.(1);
  ctx.cue('bell');
  await ctx.wait(1.1);
  set.data.home?.(1);
  cam([.6, 2.1, -2.6], [5.2, .2, -11], 30, 1.8);
  await ctx.wait(1.4);
  set.data.pull?.(0);
  await ctx.say(RECORDED.vs4, {mood:'grief'});
  await ctx.wait(.4);

  // ---- turn it, from this side ----
  cam([.34, 1.86, -2.35], [-.06, 1.24, -.6], 32, 1.2);
  look(rim(1.9));
  grips();
  await ctx.wait(1);
  look(at);
  face.name = 'grief'; face.weight = .8;
  const yours = () => rim(2.2 + angle).add(V(0, .01, -.07));
  let gone = false;
  ctx.frame(() => { if (!gone) pose(voss, view, yours(), {grip:'grip', curl:1, from:[1.25, -1.9]}); });
  await held(ctx, done => {
    const ui = mountAct(ctx.root, {kind:'turn', verb:'Turn it with her', reducedMotion:ctx.reducedMotion,
      onProgress:p => { angle = -.95 * p; set.data.hold?.(angle); grips(); },
      onDone:() => { ui.dispose(); off(); done(); }});
    const off = ctx.onPause(value => ui.setPaused(value));
    ctx.listen(ctx.signal, 'abort', () => ui.dispose());
  });
  angle = -.95;
  set.data.hold?.(angle);
  grips();
  ctx.cue('rotate');
  set.data.water?.(.38);
  look(rim(2.2 + angle));
  await ctx.wait(1.6);
  gone = true;
  pose(voss, view, null);

  // ---- the form ----
  const form = new T.Group();
  const sheet = things.gateForm(own);
  sheet.userData.redraw(0, 0);
  sheet.rotation.y = PI;
  const board = things.mesh(own, new T.BoxGeometry(.27, .008, .34), things.std(own, 0x2a1d12, .6), [0, -.008, 0]);
  form.add(sheet, board);
  form.position.set(.06, 1.54, -1.98);
  form.rotation.x = -.62;
  ctx.add(form, set.scene);
  const pen = things.pencil(own);
  pen.scale.setScalar(.9);
  ctx.add(pen, set.scene);
  set.lamp = {p:V(-.35, 2.0, -2.2), power:.55, distance:2};
  look(at);
  cam([.06, 2.02, -2.34], [.04, 1.52, -1.94], 36, 1.2);
  await ctx.wait(1.2);
  await sign(ctx, {form, hand:voss, view, nibPen:pen, shake:1});
  leave();
}

// ---------------------------------------------------------------- two hands and a form

async function onBlack(ctx) {
  const set = await ctx.direct('office', []);
  const {view, cam} = eyes(ctx);
  const own = things.bag();
  ctx.listen(ctx.signal, 'abort', () => own.dispose());
  const [voss, oda] = await hands(ctx, set, ['ines', 'oda']);
  const centre = V(40, 1.4, 0);
  const night = new T.Mesh(own(new T.SphereGeometry(2.4, 24, 16)), own(new T.MeshBasicMaterial({color:0x010203, side:T.BackSide, fog:false, toneMapped:false})));
  night.position.copy(centre);
  ctx.add(night, set.scene);
  const form = new T.Group();
  const sheet = things.gateForm(own);
  sheet.userData.redraw(0, 0);
  form.add(sheet, things.mesh(own, new T.BoxGeometry(.27, .008, .34), things.std(own, 0x2a1d12, .6), [0, -.008, 0]));
  form.position.copy(centre);
  ctx.add(form, set.scene);
  const pen = things.pencil(own);
  pen.scale.setScalar(.9);
  ctx.add(pen, set.scene);
  set.lamp = {p:centre.clone().add(V(-.3, .5, -.12)), power:.8, distance:2.4};
  cam([40.02, 2.02, .42], [40, 1.4, -.01], 34);
  // the other hand on the far corner, the red pencil still in it
  pose(oda, view, centre.clone().add(V(-.11, .02, -.12)), {grip:'open', curl:.15, from:[-1.4, 1.5]});
  ctx.tip('Nine years ago. Two names go on this.');
  await ctx.wait(2);
  ctx.tip('');
  await sign(ctx, {form, hand:voss, view, nibPen:pen, shake:1});
  pose(voss, view, null);
  pose(oda, view, null);
  pen.visible = form.visible = false;
  await ctx.wait(.8);
  own.dispose();
}

// ---------------------------------------------------------------- back across the desk

const backAtTheDesk = inRoom(async (ctx, at) => {
  const {voss, add, cam, say} = at;
  const own = things.bag();
  at.onEnd(() => own.dispose());
  const flags = ctx.state.flags;
  let photo = null;
  if (flags.photo) {
    photo = things.frame(own, await things.gatePhoto(ctx.renderer));
    photo.position.set(.14, DESK + .02, -.24);
    photo.rotation.set(PI, .2, 0);
    add(photo);
  }
  voss.hand('right', V(-.19, DESK + .025, -.36));
  voss.hand('left', V(.13, DESK + .025, -.36));
  voss.look(V(-.1, DESK, -.3));
  voss.feel('grief', .5);
  cam({pos:[.34, 1.38, .96], look:[-.06, 1.04, -.64], fov:24});
  await ctx.wait(.3);
  cam({pos:[.3, 1.33, .56], look:[-.05, 1.15, -.76], fov:19}, 5);
  await ctx.wait(.9);
  await say('x1');
  voss.look(at.eye);
  if (flags.cracked && flags.light === 'played') {
    await ctx.cards([{label:'Your hand shook.'}]);
    voss.feel('fear', .45);
    await say('x2');
    voss.look(V(-.19, DESK, -.34));
    voss.hand('right', V(-.12, DESK + .06, -.34), {curl:.6});
    await ctx.wait(1.1);
    voss.feel('grief', .9, 1.6);
    voss.look(at.eye);
    await say('x3');
    voss.hand('right', V(-.19, DESK + .025, -.36));
  }
  if (photo) {
    voss.look(photo.position);
    voss.hand('left', photo.position.clone().add(V(.08, .035, -.02)), {curl:.4});
    cam({pos:[.36, 1.42, .9], look:[.0, .99, -.5], fov:26}, 1.2);
    await ctx.wait(1.1);
    voss.feel('grief', .7);
    await say('x4');
    voss.look(at.eye);
  }
  await ctx.wait(1.2);
});

async function run(ctx) {
  if (ctx.state.flags.light === 'played') await gateRoom(ctx);
  else await onBlack(ctx);
  await backAtTheDesk(ctx);
  return {marks:[]};
}

/** @type {import('./play.js').Piece} */
export default {id:'voss-side', at:[{node:'authority', line:0}], run};
