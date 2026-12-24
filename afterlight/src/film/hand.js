// A hand in the picture: the right arm and sleeve cut from a shared person. The elbow is put below the
// frame, so the arm comes from somebody; a cuff closes the sleeve at the wrist; and the hand is placed by
// where its fingers meet, so that they close round the thing. Mara's, or her mother's with the red pencil
// when the lantern puts you inside her, or Sil's when the other hand is the one that matters.
import * as T from 'three';
import { grip as holdPencil, redPencil } from './sets/signs.js';

let ready = null;
const people = () => ready ??= import('../../../kit/people/people.js');
const KEEP = /^Bip01 R (UpperArm|Forearm|Hand|Finger)/;
const CUFF = {mara:0xb07a24, sil:0x27362f, oda:0x8d877a, teo:0x77281d, ines:0x1b2436};
// How far each joint closes: thumb, first finger, the other three; `cross` brings the thumb over the palm.
const STYLES = {
  fist:{thumb:[.15, .5, .6], index:[1.15, 1.35, .95], rest:[1.25, 1.45, 1], cross:.55},
  grip:{thumb:[.1, .3, .35], index:[.8, 1, .7], rest:[.9, 1.1, .75], cross:.35},
  pinch:{thumb:[.2, .3, .25], index:[.6, .7, .45], rest:[1.1, 1.25, .85], cross:.55},
  cup:{thumb:[.05, .15, .2], index:[.4, .5, .35], rest:[.5, .6, .4], cross:.3},
  point:{thumb:[.2, .45, .5], index:[.04, .04, .02], rest:[1.2, 1.4, 1], cross:.5},
  open:{thumb:[0, 0, 0], index:[.1, .08, .05], rest:[.14, .1, .05], cross:0},
};

export async function createHand(renderer, who = 'mara', {pencil = true} = {}) {
  const kit = await people();
  kit.setRenderer(renderer);
  await kit.preload([who], {lod:'near'});
  const person = kit.createPerson(who, {lod:'near'});
  const root = person.root, owned = [];
  root.name = 'hand';
  root.position.set(0, 0, 0);
  root.quaternion.identity();
  for (const mesh of [...person.meshes]) {
    const {geometry, skeleton} = mesh;
    const index = geometry.index, skin = geometry.attributes.skinIndex, weight = geometry.attributes.skinWeight;
    if (!index || !skin) { mesh.visible = false; continue; }
    const kept = skeleton.bones.map(b => KEEP.test(b.userData.name ?? b.name.replaceAll('_', ' ')));
    const mine = i => {
      let sum = 0;
      for (let k = 0; k < 4; k++) if (kept[skin.getComponent(i, k)]) sum += weight.getComponent(i, k);
      return sum > .5;
    };
    const faces = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (mine(a) && mine(b) && mine(c)) faces.push(a, b, c);
    }
    if (!faces.length) { mesh.removeFromParent(); continue; }
    const cut = geometry.clone();
    cut.setIndex(faces);
    cut.clearGroups();
    mesh.geometry = cut;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    // a little of its own colour, so it never goes black where the scene's lamps do not reach
    const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const material = source.clone();
    material.onBeforeCompile = source.onBeforeCompile;
    material.customProgramCacheKey = source.customProgramCacheKey;
    if (material.emissive) { material.emissive.set(0xffffff); material.emissiveMap = material.map; material.emissiveIntensity = .06; }
    mesh.material = material;
    owned.push(cut, material);
  }
  root.updateMatrixWorld(true);
  const bone = name => person.bones['Bip01 R ' + name];
  const at = name => bone(name).getWorldPosition(new T.Vector3());
  const elbow = at('Forearm'), wrist = at('Hand'), middle = at('Finger2');
  const arm = wrist.clone().sub(elbow).normalize();
  const forward = middle.clone().sub(wrist).normalize();
  const across = at('Finger1').sub(at('Finger4'));
  across.addScaledVector(forward, -across.dot(forward)).normalize();
  const back = new T.Vector3().crossVectors(forward, across);
  const flank = back.clone().addScaledVector(arm, -back.dot(arm)).normalize();
  const rest = new T.Matrix4().makeBasis(new T.Vector3().crossVectors(flank, arm), flank, arm).invert();

  // the cuff: a band just above the wrist and a rolled edge over the join
  const thick = (() => {
    const mesh = person.meshes.find(m => m.parent && m.visible && m.geometry.index);
    if (!mesh) return .033;
    const point = new T.Vector3(), seen = new Set(mesh.geometry.index.array);
    const centre = wrist.clone().addScaledVector(arm, -.035);
    const radii = [];
    for (const i of seen) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).sub(centre);
      const along = point.dot(arm);
      if (Math.abs(along) < .012) radii.push(point.addScaledVector(arm, -along).length());
    }
    radii.sort((a, b) => a - b);
    return radii.length > 6 ? T.MathUtils.clamp(radii[Math.floor(radii.length * .85)], .024, .055) : .033;
  })();
  const oilskin = new T.MeshStandardMaterial({color:CUFF[who] ?? CUFF.mara, roughness:.5, metalness:0,
    emissive:new T.Color(CUFF[who] ?? CUFF.mara).multiplyScalar(.05), side:T.DoubleSide});
  const horn = new T.MeshStandardMaterial({color:0x2a1f16, roughness:.35, metalness:.2});
  const band = new T.Mesh(new T.CylinderGeometry(thick * 1.13, thick * 1.24, .062, 28, 1, true), oilskin);
  const hem = new T.Mesh(new T.TorusGeometry(thick * 1.04, .0062, 10, 36), oilskin);
  const button = new T.Mesh(new T.SphereGeometry(.0075, 12, 10), horn);
  owned.push(oilskin, horn, band.geometry, hem.geometry, button.geometry);
  const cuff = new T.Group();
  cuff.add(band, hem, button);
  band.position.y = -.028;
  hem.rotation.x = Math.PI / 2;
  button.position.set(0, -.03, thick * 1.2);
  cuff.position.copy(wrist).addScaledVector(arm, -.004);
  // its axis along the forearm, its button on the back of the wrist
  cuff.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(arm, flank), arm, flank));
  root.add(cuff);
  bone('Forearm').attach(cuff);
  cuff.traverse(o => { o.frustumCulled = false; });

  const hand = bone('Hand'), handRest = hand.quaternion.clone();
  const fingers = [];
  const digits = /** @type {[string, string[]][]} */ ([['0', ['0', '01', '02']], ['1', ['1', '11', '12']], ['2', ['2', '21', '22']], ['3', ['3', '31', '32']], ['4', ['4', '41', '42']]]);
  for (const [digit, names] of digits) {
    names.forEach((name, joint) => {
      const b = bone('Finger' + name);
      if (!b) return;
      const inverse = b.getWorldQuaternion(new T.Quaternion()).invert();
      fingers.push({b, digit, joint, rest:b.quaternion.clone(), axis:across.clone().applyQuaternion(inverse).normalize(),
        over:forward.clone().applyQuaternion(inverse).normalize()});
    });
  }
  const end = (b, a) => { // past the last joint, where the pad of the finger is
    const last = at(b);
    return last.addScaledVector(last.clone().sub(at(a)), .7);
  };
  // Which way round the forward axis the thumb crosses the palm: whichever brings it to the first finger.
  const thumb = fingers.find(f => f.digit === '0' && f.joint === 0);
  let crossing = 1;
  if (thumb) {
    const gap = sign => {
      thumb.b.quaternion.copy(thumb.rest).multiply(new T.Quaternion().setFromAxisAngle(thumb.over, sign * .5));
      root.updateMatrixWorld(true);
      return end('Finger02', 'Finger01').distanceTo(end('Finger12', 'Finger11'));
    };
    crossing = gap(1) < gap(-1) ? 1 : -1;
    thumb.b.quaternion.copy(thumb.rest);
  }
  if (who === 'oda' && pencil) {
    const short = {};
    for (const [name, b] of Object.entries(person.bones)) if (name.startsWith('Bip01 R ')) short[name.slice(8)] = b;
    holdPencil(redPencil(o => (owned.push(o), o)), short);
  }

  const q = new T.Quaternion(), turn = new T.Quaternion(), bend = new T.Quaternion(), m = new T.Matrix4();
  const right = new T.Vector3(), up = new T.Vector3(), out = new T.Vector3(), elbowAt = new T.Vector3(), target = new T.Vector3();
  const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), meet = new T.Vector3(), v = new T.Vector3();
  function close(style, curl) {
    const s = STYLES[style] ?? STYLES.grip, k = T.MathUtils.clamp(curl, 0, 1);
    for (const f of fingers) {
      const full = f.digit === '0' ? s.thumb[f.joint] : f.digit === '1' ? s.index[f.joint] : s.rest[f.joint];
      const loose = f.digit === '0' ? .06 : .22;
      f.b.quaternion.copy(f.rest).multiply(q.setFromAxisAngle(f.axis, T.MathUtils.lerp(loose, full, k)));
      if (f.digit === '0' && f.joint === 0) f.b.quaternion.multiply(q.setFromAxisAngle(f.over, crossing * s.cross * k));
    }
  }
  /** Where the fingers meet, with the root at rest. */
  function meeting(style, into) {
    if (style === 'pinch') return into.copy(end('Finger02', 'Finger01')).lerp(end('Finger12', 'Finger11'), .5);
    if (style === 'point') return into.copy(end('Finger12', 'Finger11'));
    if (style === 'open') return into.copy(end('Finger22', 'Finger21')).lerp(at('Finger21'), .5);
    return into.copy(at('Finger2')).add(end('Finger22', 'Finger21')).add(end('Finger02', 'Finger01')).divideScalar(3);
  }
  root.visible = false;
  return {
    root,
    /**
     * Put the meeting of the fingers on `point` as `camera` sees it.
     * grip: a STYLES name; curl 0..1; twist rolls the arm; size scales it; from: the elbow, in screen units.
     */
    pose(camera, point, {grip = 'grip', curl = 1, twist = 0, size = 1, from = [1.3, -2]} = {}) {
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      out.setFromMatrixColumn(camera.matrixWorld, 2); // toward the eye
      const depth = Math.max(.2, -v.copy(point).applyMatrix4(camera.matrixWorldInverse).z);
      const tan = Math.tan(camera.fov * Math.PI / 360);
      elbowAt.copy(camera.position).addScaledVector(out, -depth * .9)
        .addScaledVector(right, from[0] * tan * camera.aspect * depth * .9).addScaledVector(up, from[1] * tan * depth * .9);
      A.copy(point).sub(elbowAt).normalize();
      B.copy(out).multiplyScalar(.8).addScaledVector(up, .45).addScaledVector(right, .25);
      B.addScaledVector(A, -B.dot(A)).normalize().applyAxisAngle(A, twist);
      C.crossVectors(B, A);
      turn.setFromRotationMatrix(m.makeBasis(C, B, A).multiply(rest));
      // pose the arm at rest, then carry it there
      root.position.set(0, 0, 0);
      root.quaternion.identity();
      root.scale.setScalar(1);
      hand.quaternion.copy(handRest);
      close(grip, curl);
      root.updateMatrixWorld(true);
      // the wrist bends up out of the line of the arm, a little
      target.copy(A).addScaledVector(up, .3).addScaledVector(out, -.2).normalize().applyQuaternion(q.copy(turn).invert());
      bend.setFromUnitVectors(v.copy(at('Finger2')).sub(at('Hand')).normalize(), target);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(bend.w)));
      if (angle > .6) bend.slerp(q.identity(), 1 - .6 / angle);
      hand.parent.getWorldQuaternion(q).invert();
      hand.getWorldQuaternion(hand.quaternion).premultiply(bend).premultiply(q);
      root.updateMatrixWorld(true);
      meeting(grip, meet);
      root.quaternion.copy(turn);
      root.scale.setScalar(size);
      root.position.copy(point).sub(v.copy(meet).multiplyScalar(size).applyQuaternion(turn));
      root.updateMatrixWorld(true);
    },
    dispose() { root.removeFromParent(); owned.forEach(o => o.dispose()); person.dispose(); },
  };
}
