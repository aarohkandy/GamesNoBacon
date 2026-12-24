// The loaded wheelhouse (PLAN.md 4.6), before ferry-promise: people asleep where Sil lives, a blanket each
// out of your arms, and on the chart table her wet biscuit tin of letters nobody opened.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createProps, createCameraRig, createBlanket, createTin, bodyOf, warm } from './ferry-props.js';
import { holdOn, choose, until } from './ferry-ui.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const Y = V(0, 1, 0);
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const CAST = ['mara', 'sil', 'townsfolk_1', 'townsfolk_2', 'townsfolk_3'];
const BUNK = .42; // Sil's bunk, along the starboard wall
// from outside the front windows: Sil and the sitter face us through the rain (sets/wheelhouse.js lights them)
const THROUGH_GLASS = [[-.9, 1.5, -3.4], [-.5, 1.32, -.6], 19];
const SEAT = .44; // the sea chests

export async function loadedWheelhouse(ctx) {
  const load = ctx.state.flags.ferryLoad;
  const set = await ctx.direct('wheelhouse', CAST);
  const props = createProps(ctx, set), rig = createCameraRig(ctx);
  const marks = [];
  const actors = set.actors, mara = actors.mara, sil = actors.sil;
  const hand = set.hand;
  const moved = [];
  try {
    mara.root.visible = false; // you are her
    sil?.place(set.anchor('sil_helm').p, Math.PI);

    // ---- who is where ----
    const put = (who, p, turn, clip, scale = 1) => {
      const a = actors[who];
      if (!a) return null;
      moved.push({a, scale:a.root.scale.x});
      a.root.visible = true;
      a.root.position.copy(p);
      if (typeof turn === 'number') a.root.rotation.set(0, turn, 0);
      else a.root.quaternion.copy(turn);
      a.root.scale.setScalar(scale);
      a.play(clip);
      return a;
    };
    // on her back on the bunk, head to the back wall, boots toward the bow
    const lying = new T.Quaternion().setFromAxisAngle(Y, Math.PI).multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2));
    const child = put('townsfolk_1', V(1.29, BUNK + .14, .5), lying, 'idle', .72);
    const woman = put('townsfolk_2', V(-1.14, 0, 1.38), Math.PI - .12, 'sit_2');
    const man = put('townsfolk_3', V(-1.24, 0, -.7), Math.PI / 2 - .3, 'sit_1');

    // ---- her bunk ----
    const wood = props.std({color:0x2a180e, roughness:.42});
    const ticking = props.std({color:0x8d8674, roughness:.9});
    const iron = props.std({color:0x15120f, roughness:.5, metalness:.6});
    const bunk = new T.Group();
    const part = (g, m, x, y, z) => { const o = props.mesh(g, m); o.position.set(x, y, z); bunk.add(o); return o; };
    part(new RoundedBoxGeometry(.58, .3, 1.22, 2, .012), wood, 1.3, .15, 1.08);
    part(new RoundedBoxGeometry(.54, .13, 1.18, 3, .05), ticking, 1.3, BUNK - .03, 1.08);
    part(new RoundedBoxGeometry(.05, .2, 1.22, 2, .01), wood, 1.02, BUNK - .04, 1.08);
    const pillow = part(new RoundedBoxGeometry(.4, .09, .26, 4, .045), props.std({color:0xb7b0a0, roughness:.95}), 1.3, BUNK + .065, 1.52);
    pillow.rotation.y = .06;
    props.add(bunk);

    if (load === 'seats') { // the last fruit, on the sill
      const quince = props.mesh(new T.SphereGeometry(.05, 20, 14).scale(1, 1.12, .95), props.std({color:0xc99a22, roughness:.55}));
      quince.position.set(.36, 1.0, -1.5);
      props.add(quince);
    }

    if (man) set.looks.townsfolk_3 = V(0, 1.5, -.55); // on Sil, not on the deckhead
    // into their sitting and lying before anything is measured off them
    for (const actor of Object.values(actors)) for (let i = 0; i < 16; i++) actor.update(.05);
    set.scene.updateMatrixWorld(true);
    // Two sea chests. The sitting poses put the hips well behind where the figure stands, so each is moved until
    // the hips are on the lid: placed by their feet they sat in the wall.
    for (const [a, x, z] of [[woman, -1.16, 1.4], [man, -1.24, -.68]]) {
      if (!a) continue;
      const hips = a.person.bones['Bip01 Pelvis'].getWorldPosition(V());
      a.root.position.add(V(x, SEAT + .1, z).sub(hips));
      hips.set(x, SEAT + .1, z);
      const chest = new T.Group(), yaw = a.root.rotation.y;
      const box = (g, m, y) => { const o = props.mesh(g, m); o.position.y = y; chest.add(o); };
      box(new RoundedBoxGeometry(.58, SEAT - .05, .36, 2, .012), wood, (SEAT - .05) / 2);
      box(new RoundedBoxGeometry(.6, .05, .38, 2, .016), wood, SEAT - .025);
      for (const y of [.07, SEAT - .09]) box(new T.BoxGeometry(.586, .022, .366), iron, y);
      chest.position.set(x - Math.sin(yaw) * .03, 0, z - Math.cos(yaw) * .03);
      chest.rotation.y = yaw;
      props.add(chest);
    }

    // the chart, and what she writes on it every week
    const grease = canvasText(props, 'SUNDAYS', '#8c2416');
    const sundays = props.mesh(new T.PlaneGeometry(.2, .09).rotateX(-Math.PI / 2), props.std({map:grease, transparent:true, roughness:.4}), false);
    sundays.position.set(-1.1, .8675, .36);
    sundays.rotation.y = Math.PI / 2 + .12;
    props.add(sundays);

    const tin = createTin(props);
    tin.position.set(-1.13, .863, .74);
    tin.rotation.y = Math.PI / 2 - .18; // its front to the room
    props.add(tin);

    // ---- the blankets in your arms ----
    const sleepers = [
      {a:child, id:'child', label:'Hold: a blanket over her', cam:[[.3, 1.46, .12], [1.3, .55, 1.02], 40]},
      {a:woman, id:'woman', label:'Hold: a blanket for her knees', cam:[[-.06, 1.55, .08], [-1.13, .94, 1.16], 44]},
      {a:man, id:'man', label:'Hold: the last one for him', cam:[[0, 1.58, .24], [-1.18, .94, -.66], 44]},
    ].filter(s => s.a);
    set.scene.updateMatrixWorld(true);
    const blankets = sleepers.map((s, i) => {
      let area, capsules = bodyOf(s.a, {arms:s.id !== 'man'});
      if (s.id === 'child') area = {x:1.29, z:1.08, w:.66, d:.86, floor:BUNK + .045, slope:2.2};
      else {
        const hips = s.a.person.bones['Bip01 Pelvis'].getWorldPosition(V()), yaw = s.a.root.rotation.y;
        const ahead = V(Math.sin(yaw), 0, Math.cos(yaw));
        area = {x:hips.x + ahead.x * .34, z:hips.z + ahead.z * .34, w:.82, d:.98, yaw, floor:0};
        // the cloth comes up to the chest and no higher, and hides what goes through the boards
        const spine = s.a.person.bones['Bip01 Spine1'].getWorldPosition(V());
        capsules = capsules.filter(([a, b]) => Math.max(a.y, b.y) < spine.y + .04);
      }
      const blanket = createBlanket(props, i, area, capsules);
      blanket.name = 'blanket';
      return props.add(blanket);
    });
    for (const a of [woman, man]) if (a) a.person.feel('tired', .8, .05);
    child?.person.feel('tired', 1, .05);

    // the stack follows your arms until each one leaves it
    const armsFrom = i => {
      const yaw = Math.atan2(-rig.camera.matrixWorld.elements[8], -rig.camera.matrixWorld.elements[10]) + Math.PI;
      const q = new T.Quaternion().setFromAxisAngle(Y, yaw);
      const p = rig.at(.04, -.74, .66);
      p.y += i * .048;
      return {p, quaternion:q};
    };
    let held = sleepers.length, handing = null;
    const right = V();
    const arms = ctx.frame(() => {
      // the first to go is on top
      for (let i = 0; i < blankets.length; i++) {
        if (handing?.i === i) { blankets[i].userData.set(handing.k, handing.from); continue; }
        if (i >= blankets.length - held) blankets[i].userData.set(0, armsFrom(blankets.length - 1 - i));
      }
      if (hand) {
        hand.root.visible = held > 0 || Boolean(handing);
        if (hand.root.visible) {
          let point;
          if (handing && handing.k > .02) point = handing.tip(handing.k);
          else point = rig.at(.27, -.66, .62, right);
          hand.pose(rig.camera, point, {grip:'grip', curl:.62, from:[1.15, -2.1]});
        }
      }
    });

    rig.cam(...sleepers[0].cam);
    await warm(ctx, set, rig.camera);
    ctx.tip('They are soaked through. Hand out the blankets.');
    for (let i = 0; i < sleepers.length; i++) {
      const s = sleepers[i];
      if (i) rig.cam(...s.cam, .9);
      if (i === 1) ctx.tip('');
      const from = armsFrom(sleepers.length - 1 - i);
      const end = V().copy(s.a.person.bones['Bip01 ' + (s.id === 'child' ? 'Spine2' : 'Spine1')].getWorldPosition(V()));
      end.y += .12;
      // the hand carries the near edge across, and draws back when it has settled
      const tip = k => {
        const a = smooth(k / .85), back = smooth((k - .85) / .15);
        const p = V().lerpVectors(from.p, end, a * (1 - back * .5));
        p.y += Math.sin(Math.PI * a) * .2 + .02;
        return p;
      };
      handing = {i, k:0, from, tip};
      held -= 1;
      await holdOn(ctx, s.label, {seconds:1.3, onProgress:p => { if (handing?.i === i) handing.k = p; }});
      handing.k = 1;
      blankets[i].userData.set(1);
      ctx.cue('lantern');
      await ctx.wait(.35);
      handing = null;
      if (i === 0) {
        if (hand) hand.root.visible = false;
        rig.cam([.55, 1.2, -.02], [1.3, .52, .72], 34, 2.4); // their boots, on her bed
        await ctx.say('h1');
      }
    }
    arms();
    if (hand) hand.root.visible = false;
    ctx.tip('');

    // ---- look round ----
    const chartSpot = V(-1.1, .875, .36), tinSpot = V(-1.11, .925, .74);
    const room = () => rig.cam([.42, 1.62, 1.12], [-.72, 1.0, .02], 40, 1.1);
    const done = new Set();
    const askTrees = load === 'raft' || load === 'adrift';
    for (;;) {
      room();
      await ctx.wait(.6);
      const rings = [];
      if (!done.has('tin')) rings.push({id:'tin', label:'Her biscuit tin', point:tinSpot});
      if (!done.has('chart')) rings.push({id:'chart', label:'The chart', point:chartSpot});
      const buttons = [];
      if (askTrees && !done.has('trees')) buttons.push({id:'trees', label:'Ask about the trees'});
      buttons.push({id:'out', label:'Stand by Sil'});
      if (rings.length === 0 && buttons.length === 1) break; // all done: nothing to wait for
      ctx.tip(done.has('tin') ? '' : 'Her tin is wet through.');
      const pick = await choose(ctx, {rings, buttons, idle:30, fallback:'out'});
      ctx.tip('');
      if (pick === 'out') break;
      done.add(pick);
      if (pick === 'trees') {
        rig.cam(...THROUGH_GLASS);
        await ctx.wait(.7);
        set.looks.sil = rig.camera.position.clone();
        await ctx.say(load === 'raft' ? 'h2' : 'h3');
        delete set.looks.sil;
      } else if (pick === 'chart') {
        rig.cam([-.46, 1.5, .16], [-1.14, .87, .38], 27, 1.1);
        await ctx.wait(1);
        const card = ctx.writing('SUNDAYS', 'Grease pencil, rubbed out and written again');
        await ctx.wait(3);
        card.remove();
      } else await openTin();
    }
    ctx.tip('');
    rig.cam([.52, 1.64, .98], [-.12, 1.4, -.9], 36, 1.2);
    await ctx.wait(.9);
    return {marks};

    async function openTin() {
      const close = [[-.58, 1.4, .86], [-1.12, .935, .74], 27];
      rig.cam(...close, 1.2);
      await ctx.wait(1.1);
      await holdOn(ctx, 'Hold: open the tin', {seconds:1.2, onProgress:p => tin.userData.lid(p)});
      tin.userData.lid(1);
      ctx.cue('brass');
      await ctx.wait(1.6); // the letters, and nothing said
      rig.cam([-.66, 1.36, .84], [-1.13, .945, .74], 27, 2.6);
      await ctx.say('f1');
      set.looks.sil = rig.camera.position.clone(); // one look
      await ctx.say('f2');
      delete set.looks.sil;

      const letters = [...tin.userData.letters];
      const viewQ = () => rig.camera.quaternion.clone();
      let grip = null, gripQ = null;
      const fingers = ctx.frame(() => {
        if (!hand) return;
        hand.root.visible = Boolean(grip);
        if (grip) {
          const p = V(.062, .02, .006).applyQuaternion(gripQ).add(grip.position);
          hand.pose(rig.camera, p, {grip:'pinch', curl:1, size:.82, from:[1.25, -1.9]});
        }
      });
      /** Carry an envelope from where it is to a place, over `secs`. */
      const carry = (e, p, q, secs, lift = .03) => {
        const p0 = e.position.clone(), q0 = e.quaternion.clone();
        let t = 0;
        return until(ctx, dt => {
          t += dt;
          const k = ctx.reducedMotion ? 1 : smooth(t / secs);
          e.position.lerpVectors(p0, p, k);
          e.position.y += Math.sin(Math.PI * k) * lift;
          e.quaternion.slerpQuaternions(q0, q, k);
          return t >= secs || ctx.reducedMotion;
        });
      };
      /** Out of the tin and up to your eyes, its middle at the centre of the view. */
      const lift = async e => {
        set.scene.attach(e);
        rig.cam(...close);
        const q = viewQ(), p = rig.at(.02, -.02, .43).sub(V(0, .056, 0).applyQuaternion(q));
        grip = e;
        gripQ = q;
        ctx.cue('lantern');
        await carry(e, p, q, .8, .08);
        return {p, q};
      };
      for (let n = 0; n < 2; n++) {
        await choose(ctx, {buttons:[{id:'next', label:n ? 'The one behind it' : 'Take one out'}], idle:14, fallback:'next'});
        const e = letters[n];
        const {p, q} = await lift(e);
        await ctx.wait(1.9);
        // turned over: stuck down, never opened
        const centre = p.clone().add(V(0, .056, 0).applyQuaternion(q));
        const turned = q.clone().multiply(new T.Quaternion().setFromAxisAngle(Y, Math.PI));
        await carry(e, centre.clone().sub(V(0, .056, 0).applyQuaternion(turned)), turned, .7, 0);
        await ctx.wait(1.2);
        // laid on the chart, face up
        const flat = new T.Quaternion().setFromAxisAngle(Y, Math.PI / 2 + .3 - n * .5).multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2));
        await carry(e, V(-1.0 - n * .01, .872 + n * .004, .93 + n * .05), flat, .7, .05);
        grip = null;
      }
      await ctx.say('f3');
      set.looks.sil = V(-.4, .9, -1.6); // not at you
      await ctx.say('f4');
      await ctx.wait(1.6);
      const keep = await choose(ctx, {
        buttons:[{id:'keep', label:'Hold: one into your coat', hold:1.3}, {id:'close', label:'Close the lid'}],
        idle:14, fallback:'close',
      });
      if (keep === 'keep') {
        marks.push('letters');
        const e = letters[2];
        const {q} = await lift(e);
        await ctx.wait(.8);
        await carry(e, rig.at(-.05, -1.75, .42), q, 1, 0);
        e.visible = false;
        grip = null;
      }
      fingers();
      if (hand) hand.root.visible = false;
      let shut = 0;
      await until(ctx, dt => { shut += dt; tin.userData.lid(1 - shut / .6); return shut >= .6; });
      ctx.cue('door');
      delete set.looks.sil;
      rig.cam(...THROUGH_GLASS);
      await ctx.wait(.6);
      await ctx.say('f5');
      await ctx.wait(1);
    }
  } finally {
    // the same people and place serve later scenes
    for (const {a, scale} of moved) {
      a.root.quaternion.identity();
      a.root.scale.setScalar(scale);
      a.root.position.set(0, 0, 0);
      a.root.visible = false;
      a.play('idle');
    }
    if (hand) hand.root.visible = false;
    props.dispose();
  }
}

function canvasText(props, word, ink) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 230;
  const g = canvas.getContext('2d');
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.font = 'italic 700 96px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(word, 256, 118);
  g.beginPath();
  g.ellipse(256, 115, 236, 92, -.04, .3, Math.PI * 2.15);
  g.stroke();
  const map = props.own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
