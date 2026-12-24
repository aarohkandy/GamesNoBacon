// Sil on the foredeck is never a lit face to camera. Any picture that would show hers from the front,
// near enough to read skin and hair, is replaced by one the plan allows: her eyes over a jar lamp,
// her profile against a lamp, or both their backs with the city past them. Called by camera.js on every cut on this set.
import * as T from 'three';
import { inFrame } from '../../framing.js';

const UP = new T.Vector3(0, 1, 0);
const v = () => new T.Vector3();

export function keepSil(set, next) {
  const screen = set.data.screen;
  if (!screen) return;
  screen(null);
  const sil = set.actors.sil, mara = set.actors.mara;
  if (!sil?.root.visible || next.kind === 'ending' || next.kind === 'bag') return;
  const head = sil.head(v()), yaw = sil.root.rotation.y;
  const ahead = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const seen = inFrame(next, head);
  const toCamera = next.pos.clone().sub(head);
  const far = toCamera.length();
  const size = .25 / (2 * far * Math.tan(next.fov * Math.PI / 360));
  toCamera.y = 0;
  if (Math.abs(seen.x) > 1.05 || Math.abs(seen.y) > 1.1 || seen.z <= 0 || size < .1 || toCamera.normalize().dot(ahead) < .2) return;

  // a picture of Mara keeps Mara: Sil steps out of it rather than taking it over. While Mara speaks it is always hers,
  // and while Sil speaks she is never taken out (camera.js sets next.speaker)
  if (next.speaker === 'mara' && mara?.root.visible) { sil.root.visible = false; return; }
  if (next.on === 'mara' && next.speaker !== 'sil' && next.second !== 'sil' && !/two|wide/.test(next.kind)) { sil.root.visible = false; return; }

  const turn = (now, to) => now.clone().applyAxisAngle(UP, to);
  const hers = next.on === 'sil';
  set.silTurn = (set.silTurn ?? 0) + 1;
  let pos, target, fov;
  if (hers && set.silTurn % 2) {
    // her eyes over the jar
    const side = turn(ahead, .5).z < turn(ahead, -.5).z ? .5 : -.5; // from the bow side, clear of Mara
    const out = turn(ahead, side);
    pos = head.clone().addScaledVector(out, 1.9).addScaledVector(UP, .03);
    target = head.clone().addScaledVector(UP, .015);
    fov = 10;
    screen({
      // 50 degrees off the lens on the side she looks to: beside her face, never across her mouth
      jar: head.clone().addScaledVector(turn(out, -Math.sign(side) * .87), .36).addScaledVector(UP, -.135)
    });
    if (mara) mara.root.visible = false;
  } else if (hers || next.speaker || !mara?.root.visible || /cu|tight|choose|ots|insert|low/.test(next.kind)) { // a line is never said by two backs
    // profile, nearly a silhouette, the lamp past her face
    const across = turn(ahead, Math.PI / 2);
    if (across.z > 0) across.negate();
    pos = head.clone().addScaledVector(across, 2.1).addScaledVector(UP, .02);
    target = head.clone().addScaledVector(ahead, .06);
    fov = 13;
    screen({ jar: head.clone().addScaledVector(across, -.55).addScaledVector(ahead, .2).addScaledVector(UP, -.04) });
    if (mara) mara.root.visible = false;
  } else {
    // two backs at the bow, the drowned city past them
    const mid = head.clone().add(mara.head(v())).multiplyScalar(.5);
    for (const who of [sil, mara]) who.root.rotation.y = Math.PI;
    pos = new T.Vector3(mid.x + .3, mid.y - .06, mid.z + 2.7);
    target = new T.Vector3(mid.x, mid.y - .08, mid.z - 1);
    fov = 24;
  }
  Object.assign(next, { pos, target, fov, aperture: .45, focus: pos.distanceTo(head), move: undefined, track: undefined, subject: head.clone(), fill: undefined, look: undefined });
}
