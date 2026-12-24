// How someone stands: the weight on one leg and then on the other, a soft knee, shoulders against the hips, one
// foot a little ahead. Laid over the captured pose after the kit has posed them (the mixer rewrites every bone
// next frame, so nothing adds up); feet and busy hands are solved back to where they were, so nothing slides.
//   const weigh = stance(actor, seed)
//   weigh({t, hands:Set of 'left'|'right' that are on something, walking, sitting, lean, side, turn, still})
import * as T from 'three';

const UP = new T.Vector3(0, 1, 0);
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hash = n => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };

export function stance(actor, seed = 0) {
  // the pelvis is the one bone the mixer places every frame, so moving it does not add up
  const bones = actor.person.bones, bone = name => bones['Bip01 ' + name], root = bone('Pelvis');
  if (!root || !bone('Spine1')) return () => {};
  const legs = ['L', 'R'].map(s => ({thigh:bone(s + ' Thigh'), calf:bone(s + ' Calf'), foot:bone(s + ' Foot'),
    at:new T.Vector3(), to:new T.Vector3(), turn:new T.Quaternion()}));
  const arms = [['left', 'L'], ['right', 'R']].map(([side, s]) => ({side, upper:bone(s + ' UpperArm'), fore:bone(s + ' Forearm'),
    hand:bone(s + ' Hand'), at:new T.Vector3(), turn:new T.Quaternion()}));
  const h = new T.Vector3(), m = new T.Vector3(), e = new T.Vector3(), way = new T.Vector3(), bend = new T.Vector3(), knee = new T.Vector3();
  const from = new T.Vector3(), to = new T.Vector3(), f = new T.Vector3(), r = new T.Vector3(), shift = new T.Vector3();
  const q = new T.Quaternion(), world = new T.Quaternion(), parent = new T.Quaternion();

  /** turn `joint` by a world rotation, its children with it */
  function turn(joint, rotation) {
    joint.getWorldQuaternion(world).premultiply(rotation);
    joint.parent.getWorldQuaternion(parent);
    joint.quaternion.copy(parent.invert().multiply(world));
    joint.updateMatrixWorld(true);
  }
  const about = (joint, axis, angle) => turn(joint, q.setFromAxisAngle(axis, angle));
  /** swing `joint` so that `child` lands on `target` */
  function aim(joint, child, target) {
    joint.getWorldPosition(from);
    child.getWorldPosition(to).sub(from).normalize();
    turn(joint, q.setFromUnitVectors(to, way.copy(target).sub(from).normalize()));
  }
  /** two bones: the end joint back on `target`, bending the way it already bends */
  function solve(upper, mid, end, target, pole) {
    upper.getWorldPosition(h);
    mid.getWorldPosition(m);
    end.getWorldPosition(e);
    const a = h.distanceTo(m), b = m.distanceTo(e);
    way.subVectors(target, h);
    const reach = Math.min(Math.max(way.length(), Math.abs(a - b) + .01), (a + b) * .999);
    way.normalize();
    bend.subVectors(m, h).addScaledVector(way, -bend.dot(way));
    if (bend.lengthSq() < 1e-4) bend.copy(pole).addScaledVector(way, -pole.dot(way));
    bend.normalize();
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    knee.copy(h).addScaledVector(way, along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
    e.copy(h).addScaledVector(way, reach);
    aim(upper, mid, knee);
    aim(mid, end, e);
  }
  const keep = (joint, rotation) => {
    joint.parent.getWorldQuaternion(parent);
    joint.quaternion.copy(parent.invert().multiply(rotation));
    joint.updateMatrixWorld(true);
  };

  // nobody keeps the same time, leads with the same foot or starts on the same leg
  const period = 3.1 + hash(seed) * 1.1, offset = hash(seed + 1) * period, first = hash(seed + 2) < .5 ? -1 : 1;
  const lead = hash(seed + 3) < .5 ? 0 : 1, ahead = .06 + hash(seed + 4) * .09, out = .025 + hash(seed + 5) * .05;

  return ({t = 0, hands = null, walking = false, sitting = false, lean = 0, side = 0, turnBy = 0, still = false} = {}) => {
    if (walking) return;
    const yaw = actor.root.rotation.y;
    f.set(Math.sin(yaw), 0, Math.cos(yaw));
    r.set(-Math.cos(yaw), 0, Math.sin(yaw));
    actor.root.updateMatrixWorld(true);
    for (const arm of arms) if (hands?.has(arm.side)) { arm.hand.getWorldPosition(arm.at); arm.hand.getWorldQuaternion(arm.turn); }

    // which leg carries: it changes every few seconds, over most of a second; `still` (a listener struck) holds it
    const beat = (t + offset) / period, step = Math.floor(beat);
    const leg = n => (n % 2 ? -first : first) * (.65 + .35 * hash(seed + n * 7.3));
    const weight = leg(step - 1) + (leg(step) - leg(step - 1)) * smooth((beat - step) * period / .95);
    const sway = still ? 0 : Math.sin(t * .83 + seed) * .006 + Math.sin(t * .37 + seed * 2) * .005;

    if (!sitting) {
      for (const [i, leg_] of legs.entries()) {
        leg_.foot.getWorldPosition(leg_.at);
        leg_.foot.getWorldQuaternion(leg_.turn);
        leg_.to.copy(leg_.at);
        if (i === lead) {
          leg_.to.addScaledVector(f, ahead).addScaledVector(r, (i ? 1 : -1) * out);
          leg_.turn.premultiply(q.setFromAxisAngle(UP, (i ? -1 : 1) * .22));
        }
      }
      shift.copy(r).multiplyScalar(weight * .06 + sway).addScaledVector(f, lean * .05 + sway * .6);
      shift.y = -.022 - Math.abs(weight) * .006;
      root.getWorldPosition(from).add(shift);
      root.parent.worldToLocal(from);
      root.position.copy(from);
      root.updateMatrixWorld(true);
      // the loaded hip rides high (Spine carries both thighs), the shoulders go the other way
      about(bone('Spine'), f, weight * .045);
      about(bone('Spine1'), f, -weight * .075 + side);
      for (const leg_ of legs) {
        solve(leg_.thigh, leg_.calf, leg_.foot, leg_.to, f);
        keep(leg_.foot, leg_.turn);
      }
    } else { // seated or down: the back settles forward and up again, a little to the side
      about(bone('Spine1'), f, -weight * .06 + side);
      about(bone('Spine'), r, -(.5 + weight * .5) * .06);
    }
    if (lean) about(bone('Spine1'), r, -lean);
    if (turnBy) about(bone('Spine1'), UP, turnBy);
    about(bone('Spine2'), UP, weight * .05 + (hash(seed + 6) - .5) * .12);

    for (const arm of arms) if (hands?.has(arm.side)) {
      solve(arm.upper, arm.fore, arm.hand, arm.at, f);
      keep(arm.hand, arm.turn);
    }
  };
}
