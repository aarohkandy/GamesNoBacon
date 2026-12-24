// Voss's desk (PLAN.md 4.8). Two women, a desk and a clock.
// Before "those are your dead": you are Mara across from her. Her hands are full, so you hold her telephone to
// her ear; then you may touch her things, and she watches which. Before "I signed them both": three claims.
// For each you put something down in front of her, or you say nothing and she has to fill it.
// First person all through: Mara is never in the picture, only her hand.
import * as T from 'three';
import * as things from './desk-things.js';
import { room } from './desk-room.js';

const {V, DESK} = things;
const PI = Math.PI;
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

// what stays on the desk between the two halves, and after (ctx.keep); its GPU side is freed on the next visit
/** @type {{bag:ReturnType<typeof things.bag>, frame?:T.Object3D} | null} */
let left = null;

// ---------------------------------------------------------------- the desk, looked at

const SHOTS = {
  open:{pos:[.62, 1.5, 1.9], look:[-.2, 1.06, -.6], fov:34},
  across:{pos:[.3, 1.47, 1.22], look:[-.1, .96, -.35], fov:34},
  ear:{pos:[.56, 1.36, .5], look:[.01, 1.14, -.66], fov:22},
  face:{pos:[.24, 1.3, .5], look:[-.04, 1.17, -.76], fov:19},
  window:{pos:[.45, 1.52, .5], look:[-1.3, .7, -8], fov:30},
  sofa:{pos:[-2.45, 1.5, 2.05], look:[-4.05, .55, .75], fov:34},
  poster:{pos:[-2.9, 1.55, -.7], look:[-3.96, 1.6, -2.7], fov:30},
};
const VIEWS = [
  SHOTS.across,
  {pos:[.3, 1.5, 1.2], look:[-1.4, .85, -6], fov:36},
  {pos:[-.9, 1.55, 1.9], look:[-3.9, 1.0, -.8], fov:42},
];

async function lookRound(ctx) {
  const at = await room(ctx);
  const {voss, add, cam, hand, say} = at;
  left?.bag.dispose();
  const keepBag = things.bag();
  left = {bag:keepBag};
  const marks = [];

  const phone = things.telephone(keepBag);
  phone.base.position.set(-.45, DESK, -.02);
  phone.base.rotation.y = .25;
  phone.rest();
  const frame = things.frame(keepBag, await things.gatePhoto(ctx.renderer));
  const frameRest = V(.36, DESK + .006, .3);
  frame.position.copy(frameRest);
  frame.rotation.y = .12;
  const pencil = things.pencil(keepBag);
  const pencilRest = V(-.14, DESK + .007, .34);
  pencil.position.copy(pencilRest);
  pencil.rotation.y = .5;
  const bread = things.halfSandwich(keepBag);
  bread.position.set(.22, DESK + .004, -.17);
  bread.rotation.y = -.5;
  const posters = await things.wallPoster(keepBag, ctx.renderer);
  posters.position.set(-3.96, 1.6, -2.695);
  // the sheet under her pen
  const order = things.sheet(keepBag, .16, .22, (g, w, h, k = 0) => {
    g.fillStyle = '#d8cfb4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2d2a22'; g.textAlign = 'center';
    g.font = `700 ${w * .09}px Georgia`; g.fillText('GATE CREWS', w / 2, h * .13);
    g.fillRect(w * .1, h * .17, w * .8, 3);
    for (let y = .26; y < .66; y += .07) g.fillRect(w * .12, h * y, w * (.6 + .15 * Math.sin(y * 40)), 2);
    g.fillRect(w * .34, h * .82, w * .56, 3);
    g.save(); g.beginPath(); g.rect(0, 0, w * (.34 + .58 * k), h); g.clip();
    g.font = `italic ${w * .15}px "Snell Roundhand", "Bradley Hand", cursive`; g.fillStyle = '#17233f'; g.textAlign = 'left';
    g.fillText('E. Voss', w * .36, h * .8);
    g.restore();
  }, {px:384});
  order.position.set(-.17, DESK + .006, -.25);
  order.rotation.y = .08;
  for (const o of [phone.base, phone.handset, phone.cord, frame, pencil, bread, posters, order]) add(o);

  // ---- she is on the line, and signing ----
  const head = voss.head();
  const ear = head.clone().add(V(.085, -.012, -.055));
  const listening = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    V(0, -.83, .56).normalize(), V(1, 0, 0), V(0, -.83, .56).normalize().cross(V(1, 0, 0))));
  const atEar = ear.clone().add(V(.02, -.062, .044));
  const cradle = phone.handset.position.clone(), flat = phone.handset.quaternion.clone();
  const grip = V();
  /** 0 in its cradle, 1 at her ear. */
  const lift = k => {
    const e = smooth(k);
    phone.handset.position.lerpVectors(cradle, atEar, e);
    phone.handset.position.y += Math.sin(PI * e) * .07;
    phone.handset.quaternion.slerpQuaternions(flat, listening, e);
    phone.wire();
  };
  const paperAt = order.position.clone().add(V(.01, .02, .04));
  let writing = true;
  ctx.frame((dt, t) => {
    if (writing) voss.hand('right', paperAt.clone().add(V(Math.sin(t * 5.3) * .012 + Math.sin(t * .9) * .02, .012, Math.cos(t * 7.1) * .004)), {curl:.75});
  });
  voss.hand('left', V(.12, DESK + .03, -.36), {curl:.4});
  voss.look(paperAt);
  voss.feel('tired', .5);
  cam(SHOTS.open);
  await ctx.wait(.3);
  cam(SHOTS.across, 2.6);
  ctx.cue('phone');
  await ctx.wait(1.6);
  voss.look(phone.handset.position);
  await ctx.wait(.6);
  voss.look(at.eye);
  ctx.tip('Her hands are full. She looks at the telephone, then at you.');
  await ctx.wait(1.4);

  const offer = at.button('Hold it to her ear');
  let near = false;
  await ctx.hold(offer, {seconds:4.5, onProgress:(p, down) => {
    const k = Math.min(1, p / .28);
    lift(k);
    if (p > 0) hand(grip.copy(phone.handset.position).add(V(.012, .006, 0)), {grip:'grip', curl:.8, from:[1.5, -1.7]});
    else hand(null);
    order.userData.redraw(Math.max(0, (p - .35) / .6));
    if (p > .14 && !near) { near = true; ctx.cue('radio'); cam(SHOTS.ear, 1.4); }
    if (!down && p === 0 && near) { near = false; cam(SHOTS.across, .8); }
    // her cheek in your hand: she signs, and once, halfway, looks up into your eyes
    voss.look(p > .48 && p < .74 ? at.eye : p > .1 ? paperAt : at.eye);
    voss.feel(p > .48 ? 'grief' : 'tired', p > .48 ? .55 : .5);
  }});
  offer.remove();
  lift(1);
  order.userData.redraw(1);
  ctx.tip('');
  writing = false;
  // she takes it from you
  voss.hand('left', atEar.clone().add(V(.005, -.02, -.005)), {curl:.85, palm:V(-1, 0, 0), along:V(0, .3, 1)});
  voss.hand('right', paperAt, {curl:.7});
  voss.look(at.eye);
  voss.feel('worry', .4);
  await ctx.wait(.5);
  hand(null);
  cam(SHOTS.across, 1.4);
  await ctx.wait(1.2);

  // ---- her things: she watches what you touch ----
  const ringAt = {
    frame:frameRest.clone().add(V(0, .03, 0)), pencil:pencilRest.clone().add(V(0, .01, 0)), bread:bread.position.clone().add(V(0, .04, 0)),
    window:V(-.62, .74, -2.78), sofa:V(-3.9, .7, 1.2), poster:posters.position.clone(),
  };
  const used = new Set();
  const atDesk = () => { voss.look(V(-.12, DESK, -.25)); voss.feel('tired', .45); };

  const acts = {
    async frame() {
      cam({pos:[.34, 1.34, .86], look:[.3, .83, .26], fov:30}, .9);
      voss.look(frameRest);
      await ctx.wait(.7);
      const btn = at.button('Turn it over');
      const from = frame.position.clone(), up = V(.12, 1.04, .1);
      const turn = k => {
        const e = smooth(k);
        frame.position.lerpVectors(from, up, e);
        frame.rotation.set(-PI / 2 * e, .12 * (1 - e), 0);
        if (k > 0) hand(grip.copy(frame.position).add(V(.105, -.03, .012)), {grip:'pinch', curl:1}); else hand(null);
      };
      await ctx.hold(btn, {seconds:1.3, onProgress:turn});
      btn.remove();
      turn(1);
      cam({pos:[.13, 1.075, .52], look:[.12, 1.035, .1], fov:30}, .9);
      voss.feel('grief', .75, 1.4);
      await ctx.wait(3);
      // she takes it out of your hand, and lays it on its face on her own side
      cam({pos:[.34, 1.36, .78], look:[-.02, 1.05, -.45], fov:28}, .8);
      hand(null);
      voss.look(frame.position);
      const held = frame.position.clone(), hers = V(.15, DESK + .006, -.3);
      let k = 0;
      const off = ctx.frame(dt => {
        k = Math.min(1, k + dt / 1.3);
        const e = smooth(k);
        frame.position.lerpVectors(held, hers, e);
        frame.position.y += Math.sin(PI * e) * .06;
        frame.rotation.set(-PI / 2 * (1 - e), -.2 * e, 0);
        voss.hand('left', frame.position.clone().add(V(.09, .02, -.02)), {curl:.6});
      });
      await ctx.wait(1.4);
      off();
      ctx.cue('close');
      voss.look(at.eye);
      await say('d2');
      voss.hand('left', atEar.clone().add(V(.005, -.02, -.005)), {curl:.85, palm:V(-1, 0, 0), along:V(0, .3, 1)});
      ringAt.frame.copy(hers);
      marks.push('photo');
    },
    async pencil() {
      cam({pos:[-.02, 1.2, .76], look:[-.12, .9, .24], fov:30}, .9);
      voss.look(pencilRest);
      await ctx.wait(.6);
      const btn = at.button('Lift it');
      const from = pencil.position.clone(), up = V(-.1, .97, .28);
      const raise = k => {
        const e = smooth(k);
        pencil.position.lerpVectors(from, up, e);
        pencil.rotation.set(e * 2.1, .5 * (1 - e), 0);
        if (k > 0) hand(grip.copy(pencil.position).add(V(.045, 0, 0)), {grip:'pinch', curl:1}); else hand(null);
      };
      await ctx.hold(btn, {seconds:1, onProgress:raise});
      btn.remove();
      raise(1);
      ctx.tip('Shaved flat on one side, so it will not roll off a pipe.');
      voss.look(pencil.position);
      voss.feel('fear', .45);
      await ctx.wait(2);
      ctx.tip('');
      cam(SHOTS.face, .7);
      voss.look(at.eye);
      await say('d3');
      voss.hand('left', V(.02, .9, -.3), {curl:.2, palm:V(0, 1, 0)});
      cam({pos:[.24, 1.3, .82], look:[-.08, .98, -.2], fov:30}, .7);
      await ctx.wait(.8);
      const held = pencil.position.clone(), hers = V(-.02, DESK + .007, -.32);
      let k = 0;
      const off = ctx.frame(dt => {
        k = Math.min(1, k + dt);
        pencil.position.lerpVectors(held, hers, smooth(k));
        pencil.rotation.set(2.1 * (1 - k), 1.2 * k, 0);
        hand(grip.copy(pencil.position).add(V(.045, 0, 0)), {grip:'pinch', curl:1});
      });
      await ctx.wait(1.1);
      off();
      hand(null);
      voss.look(pencil.position);
      voss.hand('left', atEar.clone().add(V(.005, -.02, -.005)), {curl:.85, palm:V(-1, 0, 0), along:V(0, .3, 1)});
      ringAt.pencil.copy(hers);
      await ctx.wait(.6);
    },
    async bread() {
      cam({pos:[.44, 1.2, .42], look:[.2, .84, -.2], fov:28}, 1);
      voss.look(bread.position);
      await ctx.wait(1.3);
      await say('e2');
      cam(SHOTS.face, .9);
      voss.look(bread.position);
      voss.feel('grief', .45);
      await ctx.wait(.9);
      voss.look(at.eye);
      await say('e3');
    },
    async window() {
      cam(SHOTS.window, 1.4);
      voss.look(V(-3, 1.1, -2));
      voss.feel('grief', .35);
      await ctx.wait(1.3);
      await say('e4');
    },
    async sofa() {
      cam(SHOTS.sofa, 1.6);
      voss.look(ringAt.sofa);
      await ctx.wait(1.4);
      await say('e1');
      await ctx.wait(.4);
    },
    async poster() {
      cam(SHOTS.poster, 1.6);
      voss.look(ringAt.poster);
      await ctx.wait(2.6);
    },
    async like() {
      cam(SHOTS.face, 1);
      voss.look(at.eye);
      await ctx.wait(.4);
      voss.look(V(-1.6, 1.1, .2));
      voss.feel('grief', .5);
      await ctx.wait(.7);
      await say('e5');
      voss.look(at.eye);
      await ctx.wait(.6);
    },
    async good() {
      cam(SHOTS.face, 1);
      voss.look(ringAt.frame);
      await ctx.wait(.9);
      voss.feel('warm', .25);
      await say('e6');
      voss.look(at.eye);
      await ctx.wait(.6);
    },
    async why() {
      cam(SHOTS.face, 1);
      voss.look(at.eye);
      await say('d4');
      voss.feel('tired', .7);
      voss.look(V(-2.6, 1.1, -1.4));
      await ctx.wait(.4);
      await say('d5');
      voss.look(at.eye);
      await ctx.wait(.6);
    },
  };

  const ui = at.place({
    things:[
      {id:'frame', label:'A frame, face down', at:ringAt.frame}, {id:'pencil', label:'Her pencil', at:ringAt.pencil},
      {id:'bread', label:'Half a sandwich', at:ringAt.bread}, {id:'window', label:'The window', at:ringAt.window},
      {id:'sofa', label:'The sofa', at:ringAt.sofa}, {id:'poster', label:'Her poster', at:ringAt.poster},
    ],
    asks:[
      {id:'like', label:'Did you like her?'},
      {id:'why', label:'Why’s your face on every wall?', after:'poster'},
      {id:'good', label:'Was she good at it?', after:'frame'},
    ],
    views:VIEWS, out:'Let her finish', question:'She watches what you touch.', used,
  });
  for (;;) {
    atDesk();
    const choice = await ui.pick();
    if (choice === 'out') break;
    used.add(choice);
    await acts[choice]();
    ui.back();
    if (used.size >= Object.keys(acts).length) break;
  }

  // she puts the telephone down herself
  cam(SHOTS.across, 1.2);
  voss.look(phone.base.position);
  let k = 0;
  const off = ctx.frame(dt => {
    k = Math.min(1, k + dt / 1.1);
    lift(1 - k);
    voss.hand('left', phone.handset.position.clone().add(V(.02, .02, 0)), {curl:.8});
  });
  await ctx.wait(1.2);
  off();
  ctx.cue('close');
  voss.hand('left', V(.1, DESK + .025, -.36));
  voss.look(at.eye);
  await ctx.wait(.9);

  for (const o of [phone.base, phone.handset, phone.cord, frame, pencil, bread, posters, order]) ctx.keep(o);
  left.frame = frame;
  return {marks};
}

// ---------------------------------------------------------------- three claims

/** What can be put down: when it is yours, which claim it breaks, how her face takes it. */
const THINGS = [
  {id:'bill', when:f => f.archive === 'rent', label:'Nell’s bill', hint:'Fish. Eight years.', say:'d8', breaks:0, face:['fear', .55]},
  {id:'tag', when:f => f.archive === 'living', label:'Teo’s tag', hint:'Off the hook.', say:'d9', breaks:0, face:['fear', .65]},
  {id:'receipt', when:f => f.archive === 'receipt', label:'Your receipt', hint:'Signed in your name.', say:'d10', breaks:2, face:['fear', .5]},
  {id:'order', when:f => Boolean(f.ledger), label:'The order', hint:'Two signatures.', say:'d11', breaks:1, face:['grief', .75]},
  {id:'saw', when:f => f.light === 'played', label:'What you saw', hint:'Set the lantern down.', say:'d12', breaks:1, face:['fear', .8]},
  {id:'photo', when:f => Boolean(f.photo), label:'The photograph', hint:'First shift.', say:'d13', breaks:2, face:['grief', .9]},
];
const CLAIMS = [{say:'d6a', quiet:'d14'}, {say:'d6', quiet:'d15', silenceBreaks:true}, {say:'d7', quiet:'d14'}];
const SPOTS = [V(-.1, DESK + .012, -.04), V(.13, DESK + .014, -.1), V(.0, DESK + .016, .02)];
const CLAIM = {pos:[.1, 1.47, 1.2], look:[-.01, .94, -.36], fov:30};
const FACE = {pos:[.3, 1.33, .52], look:[-.04, 1.16, -.76], fov:19};
const SILENCE = 8, MINUTES = 120;

async function claims(ctx) {
  const at = await room(ctx);
  const {set, voss, add, cam, hand, say} = at;
  const own = things.bag();
  ctx.listen(ctx.signal, 'abort', () => own.dispose());
  // the frame she laid on its face is the same one you may turn up in front of her
  const flags = ctx.state.flags;
  const list = THINGS.filter(t => t.when(flags));

  const clock = things.deskClock(own);
  clock.position.set(.43, DESK + .004, -.16);
  clock.rotation.y = -.25;
  clock.userData.set(1);
  add(clock);

  const made = {};
  for (const t of list) {
    let o;
    if (t.id === 'bill') o = things.fishBill(own);
    else if (t.id === 'tag') o = things.dutyTag(own);
    else if (t.id === 'receipt') o = things.receipt(own);
    else if (t.id === 'order') o = await things.order(own, ctx.renderer);
    else if (t.id === 'saw') o = things.lantern(own);
    else o = things.frame(own, await things.gatePhoto(ctx.renderer));
    o.visible = false;
    add(o);
    made[t.id] = o;
  }
  const catcher = new T.Mesh(own(new T.PlaneGeometry(3, 2).rotateX(-PI / 2)), own(new T.MeshBasicMaterial()));
  catcher.position.y = DESK + .08;
  catcher.visible = false;
  add(catcher);
  // her street, behind her: a block of it goes out for each claim that breaks
  const city = /** @type {any} */ (set.scene.getObjectByName('city'))?.material?.uniforms;
  const wasDying = city?.dying;
  const dark = {value:0};
  if (wasDying) city.dying = dark;
  const flames = [];
  ctx.frame((dt, t) => { for (const f of flames) f(t); });

  const rest = {right:V(-.21, DESK + .025, -.36), left:V(.13, DESK + .025, -.36)};
  voss.hand('right', rest.right);
  voss.hand('left', rest.left);
  voss.look(V(-.2, DESK, -.3));
  voss.feel('tired', .4);
  cam({pos:[.6, 1.5, 1.7], look:[-.12, 1.02, -.6], fov:32});
  await ctx.wait(.2);
  cam(CLAIM, 2.2);
  await ctx.wait(1.2);
  // she turns the clock to face you
  voss.hand('left', clock.position.clone().add(V(-.04, .14, -.02)), {curl:.5});
  voss.look(clock.position);
  await ctx.wait(.9);
  ctx.cue('rotate');
  voss.hand('left', rest.left);
  voss.look(at.eye);
  await say('d1');

  const total = MINUTES * (ctx.timers || 1);
  let spent = 0, running = ctx.timers > 0;
  ctx.frame(dt => {
    if (!running) return;
    spent = Math.min(total, spent + dt);
    clock.userData.set(1 - spent / total);
  });
  const out = () => ctx.timers > 0 && spent >= total;

  let breaks = 0;
  const used = new Set();

  /** The paper (or the lantern, or the photograph) comes down in her light, out of your hand. */
  async function putDown(t, spot, from) {
    const o = made[t.id];
    const start = from ?? V(.22, 1.08, .38);
    if (t.id === 'photo' && left?.frame) left.frame.visible = false;
    const yaw = (t.id === 'photo' ? 0 : 1) * (SPOTS.indexOf(spot) - 1) * .13 + .05;
    const reach = t.id === 'saw' ? V(.04, .2, .02) : t.id === 'photo' ? V(.11, .004, .05) : V(.05, .004, .06);
    const grip = V();
    let k = 0;
    o.visible = true;
    const off = ctx.frame(dt => {
      k = Math.min(1, k + dt / (ctx.reducedMotion ? .05 : .75));
      const e = smooth(k);
      o.position.lerpVectors(start, spot, e);
      o.position.y += Math.sin(PI * e) * .07;
      // the frame lands print up, its top away from you (the print is on its under side)
      if (t.id === 'photo') { o.rotation.set(PI - (1 - e) * .35, .06, 0); o.position.y += .016; }
      else o.rotation.set((1 - e) * (t.id === 'saw' ? 0 : .5), yaw * e, (1 - e) * .1);
      hand(grip.copy(o.position).add(reach), {grip:t.id === 'saw' ? 'grip' : 'pinch', curl:1});
    });
    await ctx.wait(ctx.reducedMotion ? .1 : .8);
    off();
    ctx.cue(t.id === 'saw' || t.id === 'photo' ? 'close' : 'ink');
    if (t.id === 'saw') {
      // what is left of it lights her from underneath
      at.lamp(spot.clone().add(V(0, .2, .06)), .75, 1.8);
      flames.push(time => o.userData.update?.(time));
    }
    // the hand draws back
    const lingered = grip.clone();
    let back = 0;
    const away = ctx.frame(dt => {
      back = Math.min(1, back + dt / .55);
      hand(back < 1 ? grip.copy(lingered).add(V(.16 * back, -.04 * back, .34 * back)) : null, {grip:'open', curl:.2});
    });
    ctx.wait(.6).then(() => { away(); hand(null); }, () => {});
  }

  async function answered(t, claim, index) {
    const spot = SPOTS[index], o = made[t.id];
    used.add(t.id);
    // her eyes first, then her face, then the words
    await ctx.wait(.25);
    voss.look(spot);
    await ctx.wait(.55);
    const hit = t.breaks === index;
    cam(FACE, 1.1);
    await ctx.wait(.45);
    voss.feel(hit ? t.face[0] : 'tired', hit ? t.face[1] : .5, hit ? .7 : 1.4);
    if (hit) { voss.hand('right', rest.right.clone().add(V(.06, .01, .02)), {curl:.75}); voss.hand('left', rest.left.clone().add(V(-.05, .01, .02)), {curl:.75}); }
    await ctx.wait(.7);
    let said = false;
    const spoken = say(t.say);
    // she stays on the paper until the words are half said
    ctx.wait(1.5).then(() => { if (!said) voss.look(at.eye); }, () => {});
    await spoken;
    said = true;
    if (hit) {
      breaks++;
      voss.look(V(-2.4, 1.0, -1.2));
      await ctx.wait(.5);
      cam(CLAIM, 1.6);
      dark.value += 41;
      ctx.cue('phone'); // the crews. She does not pick it up
      await ctx.wait(1.6);
      voss.hand('right', rest.right);
      voss.hand('left', rest.left);
    } else {
      // two fingers, and it is pushed back to you
      cam(CLAIM, .9);
      voss.look(spot);
      voss.hand('right', spot.clone().add(V(-.05, .015, -.07)), {curl:.15});
      await ctx.wait(.7);
      const from = o.position.clone(), to = from.clone().add(V(-.03, 0, .12));
      let k = 0;
      const off = ctx.frame(dt => {
        k = Math.min(1, k + dt / .7);
        o.position.lerpVectors(from, to, smooth(k));
        voss.hand('right', o.position.clone().add(V(-.05, .015, -.06)), {curl:.15});
      });
      await ctx.wait(.8);
      off();
      voss.hand('right', rest.right);
      voss.look(at.eye);
      voss.feel('neutral', 1);
      await ctx.wait(.8);
    }
  }

  /** How she fills a silence, by how far along it is (0 to 1). */
  function fill(s, time) {
    if (s < .2) { voss.look(at.eye); voss.hand('right', rest.right); }
    else if (s < .44) {
      voss.look(V(-.18, DESK, -.34));
      voss.feel('tired', .6);
      voss.hand('right', rest.right.clone().add(V(.02, Math.max(0, Math.sin(time * 11)) * .022, .02)), {curl:.25});
    } else if (s < .7) {
      voss.look(V(-2.6, 1.05, -1.1));
      voss.feel('worry', .55, 1.4);
      voss.hand('right', rest.right);
    } else {
      voss.look(at.eye);
      voss.feel('worry', .8, 1);
      voss.lean(Math.min(1, (s - .7) / .25));
    }
  }

  async function silence(claim) {
    voss.feel('grief', claim.silenceBreaks ? .8 : .35, 1);
    cam(FACE, 1.2);
    if (claim.silenceBreaks) {
      // your mother said nothing either
      voss.look(V(-.1, DESK, -.34));
      await ctx.wait(1.1);
    } else await ctx.wait(.5);
    voss.look(at.eye);
    await say(claim.quiet);
    if (claim.silenceBreaks) {
      breaks++;
      voss.look(V(-.1, DESK, -.34));
      await ctx.wait(.7);
      cam(CLAIM, 1.4);
      dark.value += 41;
      await ctx.wait(1.4);
    } else await ctx.wait(.5);
    voss.lean(0);
  }

  for (let i = 0; i < CLAIMS.length; i++) {
    const claim = CLAIMS[i];
    if (out()) { if (claim.silenceBreaks) breaks++; continue; }
    cam(CLAIM, i ? 1 : .8);
    voss.look(at.eye);
    voss.lean(0);
    voss.feel(i === 1 ? 'neutral' : 'tired', i === 1 ? 1 : .45);
    await say(claim.say);
    ctx.tip('Put something in front of her. Or say nothing.');
    const answer = await at.tray({
      things:list.filter(t => !used.has(t.id)), made, catcher,
      seconds:SILENCE * (ctx.timers || 1), auto:ctx.timers > 0, fill, out, hand,
    });
    ctx.tip('');
    if (answer.thing) {
      await putDown(answer.thing, SPOTS[i], answer.from);
      await answered(answer.thing, claim, i);
    } else await silence(claim);
  }
  running = false;

  const marks = [];
  if (breaks >= 2) {
    marks.push('cracked');
    voss.hand('right', V(-.15, DESK + .02, -.34), {curl:.05});
    voss.hand('left', V(.07, DESK + .02, -.34), {curl:.05});
    voss.look(V(-.04, DESK, -.34));
    voss.feel('grief', 1, 2);
    voss.lean(0);
    cam({pos:[.34, 1.36, .9], look:[-.04, 1.08, -.66], fov:24}, .8);
    await ctx.wait(1.4);
    cam(FACE, 6);
    await ctx.wait(.8);
    await say('d16', {gap:.9});
    voss.look(at.eye);
    await ctx.wait(1.6);
  } else {
    cam(CLAIM, 1);
    voss.lean(0);
    voss.feel('tired', .6);
    voss.look(V(-.2, DESK, -.3));
    voss.hand('right', rest.right);
    await ctx.wait(1.3);
  }
  if (wasDying) city.dying = wasDying;
  return {marks};
}

/** @type {import('./play.js').Piece[]} */
export default [
  {id:'desk', at:[{node:'rent', line:0}], run:lookRound},
  {id:'claims', at:[{node:'rent', line:1}], run:claims},
];
