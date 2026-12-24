// Nobody stands inside anybody: once everyone has a place, no two chests are nearer than GAP, unless both
// are in a touch the line plays (actor.touching, set by acting/direct.js). One gives way to free floor on
// their own side and turns to the other. film.js calls keepApart after direct() and after every frame's
// acting, so a walk or a job that ends on somebody is put right too.
import * as T from 'three';
import { canStand } from './walk.js';

export const GAP = .6;
const TURNS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180].map(d => d * Math.PI / 180);

/** people: [{x, z (chest), yaw, stays (higher keeps the spot), touching}]. free(person, x, z, level): may
    they stand there? Level 0 asks everything, 1 lets the camera go, 2 trusts the walkable floor alone. Moves the ones that must, in place, and returns them with `by`, whom they gave way to.
 * @param {any[]} people
 * @param {(person:any, x:number, z:number, level:number) => boolean} [free] */
export function apart(people, free = () => true) {
  const done = [], moved = [];
  for (const p of [...people].sort((a, b) => b.stays - a.stays)) {
    const crowds = (o, x, z) => !(p.touching && o.touching) && Math.hypot(x - o.x, z - o.z) < GAP - .005;
    const q = done.find(o => crowds(o, p.x, p.z));
    if (q) {
      // their own side; one on top of the other steps out beside the way they face
      const from = Math.hypot(p.x - q.x, p.z - q.z) > .08 ? Math.atan2(p.x - q.x, p.z - q.z) : p.yaw + Math.PI / 2;
      find: for (const level of [0, 1, 2]) for (const far of [GAP + .04, .8, 1, 1.3]) for (const turn of TURNS) {
        const x = q.x + Math.sin(from + turn) * far, z = q.z + Math.cos(from + turn) * far;
        if (done.some(o => crowds(o, x, z)) || !free(p, x, z, level)) continue;
        Object.assign(p, {x, z, by:q});
        moved.push(p);
        break find;
      }
    }
    done.push(p);
  }
  return moved;
}

const chest = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3();

/** Is there floor at (x, z) for `p`, with no wall or rail on the way or round them, and (level 0) not between
    the camera and the person they gave way to? Somebody sat against a bench or on a bridge deck starts and
    ends among solid things: at level 2 the set's walk area is the whole answer, where it has one. */
function room(p, x, z, level, set, camera) {
  const root = p.actor.root.position, rx = x - p.off.x, rz = z - p.off.z, walk = set?.data?.walk;
  // the floor the set can be walked on; water and the drop beyond a rail are outside it
  if (walk?.polygon && canStand(walk, p.base.x, p.base.z, 0) && !canStand(walk, rx, rz, .15)) return false;
  if (!walk?.polygon && set?.data?.anchors) {
    const marks = Object.values(set.data.anchors).map(a => a.p);
    const out = (v, i) => v < Math.min(...marks.map(m => m[i])) - .3 || v > Math.max(...marks.map(m => m[i])) + .3;
    if (out(rx, 0) || out(rz, 2)) return false;
  }
  if (set?.solid && !(level === 2 && walk?.polygon)) for (const up of [.55, 1.15]) {
    from.set(p.x, root.y + up, p.z);
    to.set(x, root.y + up, z);
    if (set.solid.ray(from, to, .2) < from.distanceTo(to) || set.solid.near(to, .17)) return false;
  }
  if (level === 0 && camera && p.by0) {
    const cx = camera.position.x, cz = camera.position.z, dx = p.by0.x - cx, dz = p.by0.z - cz, length = dx * dx + dz * dz || 1e-6;
    const t = ((x - cx) * dx + (z - cz) * dz) / length;
    if (t > 0 && t < .9 && Math.hypot(x - cx - dx * t, z - cz - dz * t) < .35) return false;
  }
  return true;
}

/** The visible people of a set, kept apart. `camera` only once the shot is chosen. */
export function keepApart(actors, {set = null, camera = null} = {}) {
  const people = [];
  for (const [who, actor] of Object.entries(actors)) {
    if (!actor?.root?.visible) continue;
    const business = actor.staged?.business, walk = business?.walk;
    const root = actor.root.position;
    // somebody walking is where they are going
    const going = walk && Math.hypot(walk.to.x - root.x, walk.to.z - root.z) > .08;
    const base = going ? walk.to : root;
    if (actor.person?.joint) actor.person.joint('Spine2', chest); else chest.copy(root);
    const off = {x:chest.x - root.x, z:chest.z - root.z};
    if (Math.hypot(off.x, off.z) > .6) off.x = off.z = 0; // bones not posed yet
    // sat down or with hands on a thing, they keep the spot; then Mara; then the order of the cast
    const stays = (business?.legs ? 100 : 0) + (business?.hands?.size ? 10 : 0) + (who === 'mara' ? 5 : 0) - people.length * .1;
    people.push({actor, business, walk, going, base:{x:base.x, z:base.z}, off, x:base.x + off.x, z:base.z + off.z,
      yaw:actor.root.rotation.y, touching:Boolean(actor.touching), stays});
  }
  if (people.length < 2) return 0;
  const moved = apart(people, (p, x, z, level) => {
    p.by0 = people.filter(o => o !== p).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    return room(p, x, z, level, set, camera);
  });
  for (const p of moved) {
    const {actor, business, walk, going} = p, x = p.x - p.off.x, z = p.z - p.off.z;
    if (walk) {
      walk.to.x = x;
      walk.to.z = z;
      if (going && walk.started) actor.person.walkTo(walk.to, {speed:walk.speed});
      if (going) continue;
    }
    actor.root.position.x = x;
    actor.root.position.z = z;
    // turned to whom they made room for (a sitter keeps the seat's facing)
    if (!business?.legs) actor.root.rotation.y = Math.atan2(p.by.x - p.x, p.by.z - p.z);
    actor.root.updateMatrixWorld(true);
    if (business?.stand) {
      business.stand.p.copy(actor.root.position);
      business.stand.yaw = actor.root.rotation.y;
    }
  }
  return moved.length;
}
