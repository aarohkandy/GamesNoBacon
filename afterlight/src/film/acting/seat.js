// Sitting. The captured chair clips are made for one chair height, and the film's seats are a doorstep,
// a wheel step, a beam. So the whole person is lowered onto the seat (business.js) and only the legs are
// solved here, after the kit has posed them: thigh and shin bend until both feet rest on the floor.
//   seat(actor)({floor, height}) after person.update; height = pelvis bone above the floor
import * as T from 'three';

export function seat(actor) {
  const bone = name => actor.person.bones['Bip01 ' + name];
  const legs = ['L', 'R'].map((s, i) => ({thigh:bone(s + ' Thigh'), calf:bone(s + ' Calf'), foot:bone(s + ' Foot'), side:i ? 1 : -1}));
  const hip = new T.Vector3(), knee = new T.Vector3(), ankle = new T.Vector3(), goal = new T.Vector3(), mid = new T.Vector3();
  const f = new T.Vector3(), r = new T.Vector3(), way = new T.Vector3(), bend = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();
  const turn = new T.Quaternion(), world = new T.Quaternion(), parent = new T.Quaternion(), flat = [new T.Quaternion(), new T.Quaternion()];
  /** swing `joint` so that `child` lands on `target` */
  function aim(joint, child, target) {
    joint.getWorldPosition(from);
    child.getWorldPosition(to).sub(from).normalize();
    turn.setFromUnitVectors(to, way.copy(target).sub(from).normalize());
    joint.getWorldQuaternion(world).premultiply(turn);
    joint.parent.getWorldQuaternion(parent);
    joint.quaternion.copy(parent.invert().multiply(world));
    joint.updateMatrixWorld(true);
  }
  return spec => {
    if (!spec) return;
    const root = actor.root, yaw = root.rotation.y;
    f.set(Math.sin(yaw), 0, Math.cos(yaw));
    r.set(-Math.cos(yaw), 0, Math.sin(yaw));
    root.updateMatrixWorld(true);
    legs.forEach((leg, i) => {
      if (!leg.thigh || !leg.calf || !leg.foot) return;
      leg.foot.getWorldQuaternion(flat[i]);
      leg.thigh.getWorldPosition(hip);
      leg.calf.getWorldPosition(knee);
      leg.foot.getWorldPosition(ankle);
      const thigh = hip.distanceTo(knee), shin = knee.distanceTo(ankle);
      // the lower the seat, the further out the feet and the higher the knees
      const drop = hip.y - (spec.floor + .09);
      const out = spec.out ?? T.MathUtils.clamp(.4 + (.46 - drop) * .65, .34, .66);
      goal.copy(hip).addScaledVector(f, out).addScaledVector(r, leg.side * (spec.apart ?? .045)).setY(spec.floor + .09);
      way.subVectors(goal, hip);
      const reach = Math.min(way.length(), (thigh + shin) * .995);
      way.normalize();
      goal.copy(hip).addScaledVector(way, reach);
      bend.set(0, 1, 0).addScaledVector(f, .6);
      bend.addScaledVector(way, -bend.dot(way)).normalize();
      const along = (thigh * thigh - shin * shin + reach * reach) / (2 * reach);
      mid.copy(hip).addScaledVector(way, along).addScaledVector(bend, Math.sqrt(Math.max(0, thigh * thigh - along * along)));
      aim(leg.thigh, leg.calf, mid);
      aim(leg.calf, leg.foot, goal);
      leg.calf.getWorldQuaternion(parent);
      leg.foot.quaternion.copy(parent.invert().multiply(flat[i]));
      leg.foot.updateMatrixWorld(true);
    });
  };
}
