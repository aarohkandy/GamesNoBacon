// Who each one attends to on a line, and where the eyes are while they do it. The rules of a filmed talk:
// the listeners watch whoever is speaking; the speaker watches the one spoken to and breaks away once to think;
// somebody at work watches the work and lifts their eyes to the other; nobody stares at empty air.
import * as T from 'three';
import { castId } from '../../story/stage.js';
import { speakerId } from '../shots.js';

export const speakerOf = (node, line) => {
  const name = node?.lines?.[Math.min(line, node.lines.length - 1)]?.[0];
  return name ? speakerId(name) : '';
};

const seen = actor => actor?.root.visible;
const near = actor => actor.person?.lod !== 'far';

/** The person `who` attends to: the speaker; for the speaker, the one spoken to (who spoke last, or speaks
 *  next); failing both, whoever stands nearest. null when they are alone. */
export function partnerOf(actors, who, node, line, said = null, present = seen) {
  const self = actors[who];
  if (!self) return null;
  const others = Object.entries(actors).filter(([id, a]) => id !== who && present(a) && near(a));
  if (!others.length) return null;
  const by = id => others.find(([other]) => other === id)?.[1];
  // said: who is speaking on screen and who spoke before them; a night piece's lines are in no story node
  const speaker = said?.who || speakerOf(node, line);
  if (speaker && speaker !== who && by(speaker)) return by(speaker);
  const lines = node?.lines ?? [];
  if (speaker === who) {
    if (said?.before && by(said.before)) return by(said.before);
    for (let d = 1; d <= lines.length; d++) {
      const found = by(speakerOf(node, Math.max(0, line - d))) ?? (line + d < lines.length ? by(speakerOf(node, line + d)) : undefined);
      if (found) return found;
    }
  }
  const at = self.root.position;
  return others.reduce((best, [, a]) => a.root.position.distanceToSquared(at) < best.root.position.distanceToSquared(at) ? a : best, others[0][1]);
}

// a spot of the other's face: one eye, the other, now and then the mouth
const SPOTS = [[.031, 0], [-.031, 0], [.031, 0], [-.031, 0], [0, -.068]];
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function faceOf(other, clock, seed, out) {
  other.head(out);
  // jumps about once a second, never on a steady beat
  const t = clock * 1.15 + seed, i = Math.floor(t + .35 * Math.sin(t * 2.3));
  const [side, down] = SPOTS[Math.floor(hash(i + seed * 17) * SPOTS.length)];
  const yaw = other.root.rotation.y;
  out.x += Math.cos(yaw) * side;
  out.z -= Math.sin(yaw) * side;
  out.y += down;
  return out;
}

/**
 * The point the eyes are on.
 * partner: an actor or null. thing: a world point they are busy with or were told to look at, or null.
 * since/length: seconds into the line and how long it is. busy: their hands are on the thing.
 */
export function regard({partner, thing = null, speaking = false, busy = false, since = 9, length = 3, clock = 0, seed = 0}, out) {
  if (!partner) return thing ? out.copy(thing) : null;
  if (!thing) {
    // the speaker looks down once in a long line to find the words, at the other's hands, not at nothing
    const from = length * (.34 + .12 * hash(seed + length));
    if (speaking && length > 3.2 && since > from && since < from + .65) {
      partner.head(out);
      out.y -= .42;
      return out;
    }
    faceOf(partner, clock, seed, out);
    // the listener takes it in: one small nod as a long line comes home, not on every line
    const nod = length * (.62 + .2 * hash(seed + 3));
    if (!speaking && length > 2.5 && hash(seed + length * 7) < .6 && since > nod && since < nod + .4) out.y -= .13;
    return out;
  }
  const eyes = speaking
    // the thing first, then the person: the end of a line is said to somebody
    ? since > (busy ? Math.min(1.4, length * .35) : Math.min(1, length * .25))
    // the listener lifts their eyes from the work while the words arrive, then goes back to it
    : busy ? since > .5 && since < .5 + Math.min(2.4, Math.max(1.2, length * .6)) : since > .45;
  return eyes ? faceOf(partner, clock, seed, out) : out.copy(thing);
}

/** Bodies stand at an angle to each other: whoever has nothing in their hands turns most of the way toward the
 *  one they attend to, so the neck does not have to do it all. */
export function turnToward(actors, node, line, busy = /** @type {(who: string) => boolean} */ (() => false)) {
  const to = new T.Vector3();
  const turns = [];
  for (const [who, actor] of Object.entries(actors)) {
    if (!seen(actor) || !near(actor)) continue;
    const partner = partnerOf(actors, who, node, line);
    if (!partner) continue;
    to.subVectors(partner.root.position, actor.root.position);
    if (Math.hypot(to.x, to.z) > 3.5) continue;
    const want = Math.atan2(to.x, to.z), yaw = actor.root.rotation.y;
    const off = Math.atan2(Math.sin(yaw - want), Math.cos(yaw - want));
    // somebody at work is only turned when their back is to the other; work that must face its thing turns them again
    const working = busy(castId(who));
    if (Math.abs(off) > (working ? 1.75 : .62)) turns.push([actor, want + Math.sign(off) * (working ? .9 : .52)]);
  }
  for (const [actor, yaw] of turns) actor.root.rotation.y = yaw;
}

/** After the hands are placed: one who steers one-handed with the other behind them turns half round, the hand
 *  still on the wheel. Head and eyes reach about 95 degrees, so the body takes what is left. turnToward cannot do this:
 *  the wheel's own stance is put back over it. */
export function halfTurn(actors, node, line, atHelm = /** @type {(who: string) => boolean} */ (() => false)) {
  for (const [who, actor] of Object.entries(actors)) {
    const work = actor.staged?.business;
    if (!work || work.legs || work.walk || !seen(actor) || !near(actor) || !atHelm(castId(who))) continue;
    const partner = partnerOf(actors, who, node, line);
    if (!partner) continue;
    const dx = partner.root.position.x - actor.root.position.x, dz = partner.root.position.z - actor.root.position.z;
    if (Math.hypot(dx, dz) > 3.5) continue;
    const want = Math.atan2(dx, dz), off = Math.atan2(Math.sin(actor.root.rotation.y - want), Math.cos(actor.root.rotation.y - want));
    if (Math.abs(off) <= 1.9) continue;
    actor.root.rotation.y = want + Math.sign(off) * 1.3;
    if (work.stand) work.stand.yaw = actor.root.rotation.y;
    actor.root.updateMatrixWorld?.(true);
  }
}
