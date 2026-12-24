// Where a verb may stand in the picture, and what is worth looking at when nothing else is going on.
// Two rules: the thing offered is one the scene is about, and no button ever covers a face.
import * as T from 'three';
import { stageFor } from '../story/stage.js';
import { MOMENTS } from './hold.js';

// anchors that are places for people to stand, not things (rail_mara, mara_door, sil_helm...)
const SPOT = /(^|_)(mara|sil|teo|ines|voss|oda|mum|old_man|oldman|woman|girl|boy|porter|clerk|nurse)(_|$)/;

/** The button as film.css draws it round (x, y): the ring, and the words under it. CSS px. */
const PARTS = [[-32, -32, 32, 32], [-82, 30, 82, 88]];
export const covers = (point, face) => {
  const r = face.r * 1.3; // face.r is half a head: the chin and hair reach further
  return PARTS.some(([x0, y0, x1, y1]) => {
    const dx = face.x - Math.min(point.x + x1, Math.max(point.x + x0, face.x));
    const dy = face.y - Math.min(point.y + y1, Math.max(point.y + y0, face.y));
    return dx * dx + dy * dy < r * r;
  });
};
const free = (point, faces) => !faces.some(face => covers(point, face));

/** `point`, or the nearest place beside it that covers nobody; with nowhere at all, out of the picture. */
export function clearOfFaces(point, faces, canvas) {
  if (free(point, faces)) return point;
  const left = canvas.offsetLeft, top = canvas.offsetTop, w = canvas.clientWidth, h = canvas.clientHeight;
  const inside = p => p.x > left + w * .08 && p.x < left + w * .92 && p.y > top + h * .12 && p.y < top + h * .84;
  for (let step = 40; step < w * .6; step += 40) {
    for (const p of [{x:point.x - step, y:point.y}, {x:point.x + step, y:point.y}, {x:point.x, y:point.y + step},
      {x:point.x - step, y:point.y + step}, {x:point.x + step, y:point.y + step}]) {
      if (inside(p) && free(p, faces)) return p;
    }
  }
  const corner = [[.12, .74], [.88, .74], [.12, .2], [.88, .2]].map(([x, y]) => ({x:left + w * x, y:top + h * y}))
    .find(p => free(p, faces));
  return corner ?? {x:-999, y:-999};
}

/** Names of things this scene is about on this line, the most telling first. */
export function subjects(node, line = 0) {
  const names = [];
  const beats = stageFor(node).filter(b => (b.when === 'open' ? -1 : b.when === 'choice' ? Infinity : b.when) <= line).reverse();
  for (const beat of beats) names.push(beat.on, ...beat.people.map(p => p.look));
  for (const entry of node.writing ?? []) names.push(String(entry).split(':')[0].trim().toLowerCase());
  names.push('lantern');
  for (const [key, list] of Object.entries(MOMENTS)) {
    if (key.startsWith(node.id + ':')) for (const act of list) names.push(act.target);
  }
  return [...new Set(names.filter(name => name && !SPOT.test(name)))];
}

const shown = object => {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
};

/**
 * The thing to offer a look at: on screen, not hidden behind the set, and clear of every face. null: offer nothing.
 * set: film.js's loaded set. faces: film.faces(). clear(set, from, to): how far the eye sees along that line.
 */
export function offerTarget({set, node, line, camera, canvas, faces, clear}) {
  if (!set || !node) return null;
  const point = new T.Vector3(), seen = new T.Vector3();
  for (const name of subjects(node, line)) {
    if (name === 'lantern' && set.data.lantern) {
      if (!shown(set.data.lantern)) continue;
      set.data.lantern.getWorldPosition(point).y += .17;
    } else if (name === 'lantern' && set.props) {
      if (!shown(set.props.group)) continue;
      set.props.mark('lamp', point);
    } else if (set.data.anchors[name]) point.copy(set.anchor(name).p);
    else continue;
    seen.copy(point).project(camera);
    const x = (seen.x + 1) / 2, y = (1 - seen.y) / 2 - .05;
    if (seen.z > 1 || x < .12 || x > .88 || y < .16 || y > .64) continue;
    if (!free({x:canvas.offsetLeft + x * canvas.clientWidth, y:canvas.offsetTop + y * canvas.clientHeight}, faces)) continue;
    if (clear && clear(set, camera.position, point) < camera.position.distanceTo(point) - .45) continue;
    return name;
  }
  return null;
}
