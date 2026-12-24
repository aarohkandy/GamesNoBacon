// Mara on foot: she sets off and pulls up with a step, leans into the rain, stands on one leg,
// and her lantern hangs from her closed hand and swings a little behind her.
import * as T from 'three';

const HANG = .355; // from the lantern's feet to the top of its wire handle
const ARM = .42; // from the shoulder down to the palm: she holds it up and out, to see by
const WIRE = .25; // from the hand to the weight that swings
const clamp = T.MathUtils.clamp, damp = T.MathUtils.damp, Y = new T.Vector3(0, 1, 0);

export function createStride(actor, lantern) {
  const {person, root} = actor;
  const flame = /** @type {any} */ (lantern.children.find(o => /** @type {any} */ (o).isPointLight));
  const lit = flame && [flame.intensity, flame.distance, flame.decay];
  // a lit lantern's panes glow (the model's own are black); only the colour changes, nothing compiles
  const panes = [];
  lantern.traverse(o => {
    const m = /** @type {any} */ (o).material;
    if (m?.emissive && /glass/i.test(m.name) && !panes.some(p => p[0] === m)) panes.push([m, m.emissive.clone(), m.emissiveIntensity]);
  });
  for (const [m] of panes) m.emissive.set(0xff9a3d);
  // where the hand is asked to be: straight down, palm to her own thigh
  const hand = {position:new T.Vector3(), along:new T.Vector3(0, -1, 0), palm:new T.Vector3()};
  const palm = new T.Object3D(), left = new T.Vector3(), right = new T.Vector3();
  const bob = new T.Vector3(), was = new T.Vector3(), held = new T.Vector3(), carried = new T.Vector3();
  const move = new T.Vector3(), up = new T.Vector3(), swing = new T.Quaternion();
  let speed = 0, gait = 'still', since = 0, facing = 0, frame = 1 / 60, hung = false, lean = .02, burn = 0;

  const clip = (name, fade, more) => person.play(name, {root:false, fade, ...more});

  // the kit puts `palm` into her hand once the arm is posed; the lantern hangs from that point
  palm.updateMatrixWorld = () => {
    const at = palm.position;
    if (!hung || held.distanceToSquared(at) > 1) {
      held.copy(at);
      bob.copy(at).y -= WIRE;
      was.copy(bob);
      hung = true;
    }
    const steps = Math.max(1, Math.round(frame * 60)), h = frame / steps;
    carried.subVectors(at, held).divideScalar(steps);
    held.copy(at);
    up.copy(Y);
    for (let i = 0; i < steps; i++) {
      // damped against the hand, not the world, or walking would trail it like a flag
      move.subVectors(bob, was).sub(carried).multiplyScalar(.95).add(carried);
      was.copy(bob);
      bob.add(move).y -= 9.81 * h * h;
      up.subVectors(at, bob).normalize();
      if (up.y < .95) {
        up.y = 0;
        up.setLength(.312).y = .95;
      }
      bob.copy(at).addScaledVector(up, -WIRE);
    }
    swing.setFromUnitVectors(Y, up);
    lantern.quaternion.setFromAxisAngle(Y, facing + Math.PI).premultiply(swing); // the photograph to whoever follows
    lantern.position.copy(at).addScaledVector(up, -HANG);
    lantern.parent?.worldToLocal(lantern.position);
    lantern.updateMatrixWorld(true);
  };

  actor.play('walk'); // the actor keeps to this name until she is put down, so no gesture takes her arms
  clip('idle_weight', 0, {loop:false});
  person.hold(palm, 'right', {pos:[.07, .025, 0], curl:.78});
  person.reach('right', hand);

  return {
    /** How fast she covers ground this frame, given how fast the keys ask. */
    pace(want, dt) {
      since += dt;
      if (want) {
        const run = want > 2;
        if (gait === 'still' || gait === 'stop') { gait = run ? 'run' : 'start'; since = 0; clip(run ? 'run' : 'walk_start', .18); }
        else if (gait === 'start' ? since > .6 || run : (gait === 'run') !== run) { gait = run ? 'run' : 'walk'; clip(gait, .28); }
        speed = speed < want ? Math.min(want, speed + dt * want / .6) : Math.max(want, speed - dt * 4);
      } else {
        if (gait !== 'still' && gait !== 'stop') { clip(gait === 'run' ? 'run_stop' : 'walk_stop', .22, {speed:1.2}); gait = 'stop'; since = 0; }
        speed = Math.max(0, speed - dt * (speed > 1.4 ? 4.5 : 2.4));
        if (gait === 'stop' && since > 1.1) { gait = 'still'; clip('idle_weight', .6, {loop:false}); }
      }
      return speed;
    },
    /** After she has been placed: her posture, and where the carrying hand belongs. */
    update(dt, position, heading) {
      frame = dt;
      facing = heading;
      const sin = Math.sin(heading), cos = Math.cos(heading);
      // forward into the rain, and the shoulder that has the weight a little lower
      lean = damp(lean, gait === 'run' ? .1 : speed > .2 ? .05 : .022, 4, dt);
      root.rotation.order = 'YXZ';
      root.rotation.x = lean;
      root.rotation.z = .024;
      person.joint('R UpperArm', right);
      const height = clamp(right.y - position.y - ARM, .9, 1.12);
      // a carrying arm hardly swings: a few centimetres against the other leg
      person.joint('L Foot', left);
      person.joint('R Foot', right);
      const ahead = .22 + clamp((left.x - right.x) * sin + (left.z - right.z) * cos, -.7, .7) * .07;
      hand.position.set(position.x - cos * .35 + sin * ahead, position.y + height, position.z + sin * .35 + cos * ahead);
      hand.palm.set(cos, 0, -sin);
      if (flame) {
        burn += dt;
        const flicker = 1 + .05 * Math.sin(burn * 11) + .03 * Math.sin(burn * 27);
        // a soft fall, so it reaches her face from below without burning the coat a hand's width away
        flame.decay = .8;
        flame.distance = 3;
        flame.intensity = 1.15 * flicker * (lit[0] / 1.6); // an unlit lantern stays unlit
        for (const [m] of panes) m.emissiveIntensity = .7 * flicker;
      }
    },
    /** Put the lantern back where it stood and give her the arm again. */
    dispose() {
      person.hold(null, 'right');
      person.reach('right', null);
      root.rotation.x = root.rotation.z = 0;
      if (lantern.userData.rest) lantern.position.copy(lantern.userData.rest);
      lantern.quaternion.identity();
      if (flame) [flame.intensity, flame.distance, flame.decay] = lit;
      for (const [m, colour, strength] of panes) { m.emissive.copy(colour); m.emissiveIntensity = strength; }
      actor.play('idle');
    },
  };
}
