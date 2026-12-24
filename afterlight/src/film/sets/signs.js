// The writing the story puts in the world: print, typed forms, enamel plates, hand-painted boards,
// chalk, grease pencil and stamped brass, each worn like the real thing. Every object is built with
// its set (nothing compiles mid-play) and hidden until set.write() names it.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './lib.js';

export const FONT = {
  serif: 'Georgia, "Times New Roman", serif',
  plate: '"Helvetica Neue", "Arial Narrow", Arial, sans-serif',
  hand: '"Marker Felt", "Bradley Hand", cursive',
  script: '"Snell Roundhand", "Bradley Hand", cursive',
  chalk: 'Chalkduster, "Bradley Hand", cursive',
  type: '"Courier New", Courier, monospace',
  child: '"Chalkboard SE", "Comic Sans MS", cursive',
};

/** Centred (or `align`) text that shrinks to fit `max` pixels. */
export function text(g, words, x, y, size, /** @type {{font?:string, weight?:string, max?:number, color?:any, align?:any}} */ { font = FONT.serif, weight = '', max = 1e4, color, align = 'center' } = {}) {
  let px = size;
  for (; ; px -= 2) {
    g.font = `${weight} ${px}px ${font}`;
    if (px <= 8 || g.measureText(words).width <= max) break;
  }
  if (color) g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(words, x, y);
}

function draw2d(kit, w, h, ppm, paint) {
  const c = document.createElement('canvas');
  c.width = Math.min(1024, Math.round(w * ppm));
  c.height = Math.min(1024, Math.round(h * ppm));
  const g = c.getContext('2d');
  paint(g, c.width, c.height, rng(Math.round(w * 977 + h * 7919 + paint.toString().length)));
  const t = kit.own(new T.CanvasTexture(c));
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// `glow` is the little a painted surface keeps of its own colour, so words are not lost in a corner.
function skin(kit, map, { rough = .85, metal = 0, clear = false, glow = .035 } = {}) {
  return kit.own(new T.MeshStandardMaterial({
    map, roughness: rough, metalness: metal, side: T.DoubleSide, transparent: clear, depthWrite: !clear,
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
}

function plane(kit, w, h, material, { curl = 0, wave = 0, seed = 1 } = {}) {
  const g = kit.own(new T.PlaneGeometry(w, h, curl || wave ? 8 : 1, curl || wave ? 10 : 1));
  if (curl || wave) {
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const u = at.getX(i) / w + .5, v = at.getY(i) / h + .5;
      at.setZ(i, wave * Math.sin(u * 11 + v * 7 + seed) + curl * Math.max(0, u + (1 - v) - 1.45) ** 1.5);
    }
    g.computeVertexNormals();
  }
  const mesh = new T.Mesh(g, material);
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}

export function mesh(kit, geometry, material, p = [0, 0, 0], r = [0, 0, 0]) {
  const m = new T.Mesh(kit.own(geometry), material);
  m.position.set(.../** @type {[number, number, number]} */ (p));
  m.rotation.set(.../** @type {[number, number, number]} */ (r));
  m.castShadow = m.receiveShadow = true;
  m.raycast = () => {};
  return m;
}

export const group = (...parts) => {
  const g = new T.Group();
  g.add(...parts);
  return g;
};

/** Move and turn an object; returns it. */
export function at(object, p, r = [0, 0, 0]) {
  object.position.set(...p);
  object.rotation.set(...r);
  return object;
}

function dirt(g, W, H, r, count, color, alpha, size = 4) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(${color},${r() * alpha})`;
    g.fillRect(r() * W, r() * H, 1 + r() * size, 1 + r() * size);
  }
}

/** A sheet of paper, w x h metres, facing +z: fibres, foxing, a damp edge, torn corner, a little curl. */
export function paper(kit, w, h, paint, { tint = '#d9d0b6', ppm = 1600, curl = .03, wave = .0015, age = 1, torn = true, glow = .05 } = {}) {
  const map = draw2d(kit, w, h, ppm, (g, W, H, r) => {
    g.fillStyle = tint;
    g.fillRect(0, 0, W, H);
    dirt(g, W, H, r, W * H / 90 * age, '90,66,30', .16, 3);
    g.save();
    paint(g, W, H, r);
    g.restore();
    // ink soaks and the sheet yellows from its edges in
    const edge = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .72);
    edge.addColorStop(0, 'rgba(100,70,25,0)');
    edge.addColorStop(1, `rgba(100,70,25,${.4 * age})`);
    g.fillStyle = edge;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3 * age; i++) {
      g.fillStyle = `rgba(110,80,35,${.06 + r() * .08})`;
      g.beginPath();
      g.arc(r() * W, r() * H, W * (.04 + r() * .14), 0, 7);
      g.fill();
    }
    g.strokeStyle = 'rgba(70,50,20,.18)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, H * .5 + 3);
    g.lineTo(W, H * .5 - 4);
    g.stroke();
    if (torn) {
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.beginPath();
      g.moveTo(W, 0);
      g.lineTo(W - W * .09, 0);
      g.lineTo(W - W * .05, H * .02);
      g.lineTo(W, H * .06);
      g.fill();
      for (let x = 0; x < W; x += 7) g.fillRect(x, H - r() * 4, 7, 6);
    }
  });
  const material = skin(kit, map, { rough: .9, glow });
  material.alphaTest = .5;
  return plane(kit, w, h, material, { curl, wave });
}

/** An enamelled iron plate with screws: chips down to black iron, rust weeping from them. */
export function enamel(kit, w, h, paint, { bg = '#dcd8c8', ink = '#14263c', ppm = 1100 } = {}) {
  const map = draw2d(kit, w, h, ppm, (g, W, H, r) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = ink;
    g.lineWidth = Math.max(4, H * .03);
    g.strokeRect(H * .07, H * .07, W - H * .14, H - H * .14);
    g.fillStyle = ink;
    paint(g, W, H, r);
    const chip = (x, y, s) => {
      g.fillStyle = 'rgba(120,62,24,.75)';
      g.beginPath();
      for (let k = 0; k < 9; k++) g.lineTo(x + Math.cos(k * .7) * s * (1 + r()), y + Math.sin(k * .7) * s * (.5 + r() * .7));
      g.fill();
      g.fillStyle = '#17120e';
      g.beginPath();
      g.arc(x, y, s * .6, 0, 7);
      g.fill();
      const run = g.createLinearGradient(0, y, 0, y + s * 9);
      run.addColorStop(0, 'rgba(130,66,22,.5)');
      run.addColorStop(1, 'rgba(130,66,22,0)');
      g.fillStyle = run;
      g.fillRect(x - s * .5, y, s, s * 9);
    };
    for (let i = 0; i < 9; i++) {
      const side = i % 2 === 0;
      chip(side ? r() * W : (r() < .5 ? 4 : W - 4), side ? (r() < .5 ? 4 : H - 6) : r() * H, 3 + r() * 9);
    }
    for (const x of [H * .09, W - H * .09]) chip(x, H / 2, 5);
    dirt(g, W, H, r, W * H / 200, '40,30,16', .2, 3);
  });
  const face = plane(kit, w, h, skin(kit, map, { rough: .28, metal: .15 }));
  face.position.z = .0062;
  const iron = kit.own(new T.MeshStandardMaterial({ color: 0x1c1915, roughness: .55, metalness: .7 }));
  const screw = kit.own(new T.MeshStandardMaterial({ color: 0x6a4a2a, roughness: .5, metalness: .8 }));
  const parts = [mesh(kit, new RoundedBoxGeometry(w + .012, h + .012, .012, 2, .005), iron), face];
  for (const s of [-1, 1]) parts.push(mesh(kit, new T.SphereGeometry(Math.min(.012, h * .05), 10, 6), screw, [s * (w / 2 - h * .09), 0, .007]));
  return group(...parts);
}

/** A hand-painted board: sawn planks, two coats gone thin, brush letters. */
export function board(kit, w, h, paint, { wood = '#5a4632', coat = '#c8bd9c', ink = '#221a12', ppm = 800, planks = 3 } = {}) {
  const map = draw2d(kit, w, h, ppm, (g, W, H, r) => {
    g.fillStyle = wood;
    g.fillRect(0, 0, W, H);
    if (coat) {
      g.globalAlpha = .93;
      g.fillStyle = coat;
      g.fillRect(H * .05, H * .05, W - H * .1, H * .9);
      g.globalAlpha = 1;
    }
    // grain and joints show through the paint
    for (let i = 0; i < 160; i++) {
      const y = r() * H;
      g.strokeStyle = `rgba(50,34,18,${.05 + r() * .16})`;
      g.lineWidth = 1 + r() * 2;
      g.beginPath();
      g.moveTo(r() * W * .4, y);
      g.bezierCurveTo(W * .3, y + r() * 8 - 4, W * .7, y + r() * 8 - 4, W * (.6 + r() * .4), y + r() * 6 - 3);
      g.stroke();
    }
    g.fillStyle = ink;
    g.strokeStyle = ink;
    paint(g, W, H, r);
    for (let i = 1; i < planks; i++) {
      g.fillStyle = 'rgba(20,12,6,.75)';
      g.fillRect(0, H * i / planks - 2, W, 4);
    }
    // weather takes the paint off in flecks
    g.globalAlpha = .7;
    g.fillStyle = wood;
    for (let i = 0; i < W * H / 420; i++) g.fillRect(r() * W, r() * r() * H * (r() < .5 ? 1 : .3), 1 + r() * 5, 1 + r() * 2);
    g.globalAlpha = 1;
    dirt(g, W, H, r, W * H / 160, '20,14,8', .28, 4);
  });
  const face = plane(kit, w, h, skin(kit, map, { rough: .7 }));
  face.position.z = .019;
  const timber = kit.own(new T.MeshStandardMaterial({ color: 0x2c2016, roughness: .8 }));
  return group(mesh(kit, new RoundedBoxGeometry(w + .02, h + .02, .035, 2, .008), timber), face);
}

/** Words laid straight on a surface already there: chalk, grease pencil, stencil paint. Faces +z. */
export function marks(kit, w, h, paint, { color = '#e6e4da', ppm = 700, grain = .5, glow = .06 } = {}) {
  const map = draw2d(kit, w, h, ppm, (g, W, H, r) => {
    g.fillStyle = g.strokeStyle = color;
    g.lineCap = g.lineJoin = 'round';
    paint(g, W, H, r);
    // the stick skips over the grain
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (let i = 0; i < W * H / 26 * grain; i++) {
      g.globalAlpha = r() * .8;
      g.fillRect(r() * W, r() * H, 1 + r() * 2.5, 1 + r() * 1.5);
    }
  });
  return plane(kit, w, h, skin(kit, map, { rough: .8, clear: true, glow }));
}

/** A stamped brass tag on its ring; lines are struck into the metal. */
export function brassTag(kit, w, h, lines, { ppm = 2400 } = {}) {
  const map = draw2d(kit, w, h, ppm, (g, W, H, r) => {
    const sheen = g.createLinearGradient(0, 0, W, H);
    sheen.addColorStop(0, '#c9a35c');
    sheen.addColorStop(.5, '#a9843f');
    sheen.addColorStop(1, '#7c5e28');
    g.fillStyle = sheen;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(50,34,10,.8)';
    g.lineWidth = 4;
    g.strokeRect(9, 9, W - 18, H - 18);
    g.beginPath();
    g.arc(W / 2, H * .1, H * .035, 0, 7);
    g.fillStyle = '#140e06';
    g.fill();
    lines.forEach((line, i) => {
      const y = H * (.22 + .66 * (i + .5) / lines.length), size = Math.min(H * .6 / lines.length, H * .22);
      text(g, line, W / 2 + 2, y + 2, size, { weight: '700', max: W * .84, color: 'rgba(255,228,160,.55)' });
      text(g, line, W / 2, y, size, { weight: '700', max: W * .84, color: '#1d1406' });
    });
    dirt(g, W, H, r, W * H / 60, '40,26,6', .3, 3);
  });
  const face = plane(kit, w, h, skin(kit, map, { rough: .42, metal: .6, glow: .08 }));
  face.position.z = .0032;
  const brass = kit.own(new T.MeshStandardMaterial({ color: 0x8a6a30, roughness: .4, metalness: .85 }));
  return group(mesh(kit, new RoundedBoxGeometry(w + .004, h + .004, .006, 2, .003), brass), face,
    mesh(kit, new T.TorusGeometry(Math.max(.008, h * .09), .0022, 8, 18), brass, [0, h / 2 + h * .03, 0]));
}

const nameOf = o => (o.userData.name ?? o.name).replaceAll('_', ' ');

/**
 * Something somebody wears (their name on a badge, the word across their coat). Call the returned
 * function every frame with the scene: once, with `who` standing in it, the sheet is pressed onto
 * their clothes by ray casts and hung from the chest bone, so it goes where the body goes.
 * front 1 is the chest, -1 the back; across is metres to their left; up is metres above the chest.
 */
export function worn(mesh, who, { front = 1, across = 0, up = 0 } = {}) {
  let on = null;
  const ray = new T.Raycaster(), p = new T.Vector3(), way = new T.Vector3(), aside = new T.Vector3(), mid = new T.Vector3();
  const flat = mesh.geometry.attributes.position.array.slice();
  return scene => {
    if (!scene || !mesh.userData.wanted) { mesh.visible = false; return; }
    mesh.visible = true;
    const root = scene.getObjectByName(who);
    if (!root || root === on) return;
    /** @type {any} */
    let bone = null;
    const skins = [];
    root.traverse(o => {
      if (o.isBone && nameOf(o) === 'Bip01 Spine2') bone = o;
      if (o.isSkinnedMesh) skins.push(o);
    });
    if (!bone) return;
    on = root;
    root.updateMatrixWorld(true);
    root.getWorldDirection(way).setY(0).normalize();
    aside.set(way.z, 0, -way.x); // their left
    bone.getWorldPosition(mid).addScaledVector(aside, across);
    mid.y += up;
    way.multiplyScalar(front);
    mesh.removeFromParent();
    mesh.position.copy(mid);
    mesh.rotation.set(0, Math.atan2(way.x, way.z), 0);
    mesh.updateMatrixWorld(true);
    const at = mesh.geometry.attributes.position, back = way.clone().negate();
    const deep = new Float32Array(at.count);
    const trunk = ({object, face}) => {
      const index = object.geometry.attributes.skinIndex, weight = object.geometry.attributes.skinWeight;
      let best = 0;
      for (let k = 1; k < 4; k++) if (weight.getComponent(face.a, k) > weight.getComponent(face.a, best)) best = k;
      return /Spine|Pelvis|Clavicle|Neck/.test(nameOf(object.skeleton.bones[index.getComponent(face.a, best)]));
    };
    for (let i = 0; i < at.count; i++) {
      p.set(flat[i * 3], flat[i * 3 + 1], 0).applyMatrix4(mesh.matrixWorld).addScaledVector(way, .5);
      ray.set(p, back);
      // the trunk only: an arm held across the chest must not drag the sheet out to the hand with it
      const hit = ray.intersectObjects(skins, false).find(trunk);
      deep[i] = hit && hit.distance < .62 ? .5 - hit.distance + .006 : NaN;
    }
    // and it is card: it bends a finger's width with the coat, never more
    const found = [...deep].filter(d => !Number.isNaN(d)).sort((a, b) => a - b);
    const middle = found.length ? found[found.length >> 1] : .13;
    for (let i = 0; i < at.count; i++) at.setZ(i, Number.isNaN(deep[i]) ? middle : Math.max(middle - .014, Math.min(middle + .014, deep[i])));
    at.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    mesh.frustumCulled = false;
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    bone.attach(mesh);
  };
}

/** A flat sheet fine enough to be pressed onto cloth, printed with `paint`. */
export function patch(kit, w, h, paint, { ppm = 2400, rough = .8, metal = 0 } = {}) {
  const map = draw2d(kit, w, h, ppm, paint);
  const material = skin(kit, map, { rough, metal, clear: true, glow: .08 });
  material.side = T.FrontSide;
  const mesh = new T.Mesh(kit.own(new T.PlaneGeometry(w, h, 10, 4)), material);
  mesh.name = 'worn';
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}

/** The courier's two names: the word across her shoulders and the card on her chest. */
export function courier(kit, parent) {
  const coat = patch(kit, .25, .068, (g, W, H, r) => {
    g.fillStyle = '#171309';
    text(g, 'RETURNS', W / 2, H / 2, H * .86, { font: FONT.plate, weight: '800', max: W * .94 });
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < W * H / 40; i++) { g.globalAlpha = r() * .7; g.fillRect(r() * W, r() * H, 1 + r() * 4, 1 + r() * 2); }
  });
  const badge = patch(kit, .11, .044, (g, W, H, r) => {
    g.fillStyle = '#d9d5c6';
    g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, H * .14); g.fill();
    g.strokeStyle = '#1b2a44'; g.lineWidth = H * .05; g.stroke();
    g.fillStyle = '#1b2a44';
    text(g, 'M. VENN', W / 2, H * .42, H * .5, { font: FONT.plate, weight: '800', max: W * .88 });
    text(g, 'RETURNS OFFICE', W / 2, H * .78, H * .19, { font: FONT.plate, weight: '600', max: W * .88 });
    dirt(g, W, H, r, W * H / 90, '60,45,25', .25, 3);
  }, { rough: .35, metal: .2 });
  parent.add(coat, badge);
  const sew = worn(coat, 'mara', { front: -1, up: .04 }), pin = worn(badge, 'mara', { across: .085, up: .015 });
  return {
    write(list) {
      coat.userData.wanted = list.some(l => l.startsWith('COAT:'));
      badge.userData.wanted = list.some(l => l.startsWith('BADGE:'));
    },
    update() {
      const scene = parent.parent;
      sew(scene);
      pin(scene);
    },
  };
}

/** Mum's red pencil, lying along +x: hexagonal lacquer, a knifed wooden point, red lead. */
export function redPencil(own = x => x) {
  const std = (color, roughness) => own(new T.MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: .06 }));
  const lacquer = std(0xb31d16, .32), wood = std(0xc79a68, .7), lead = std(0x8e1410, .5);
  const part = (geometry, material, x) => {
    const m = new T.Mesh(own(geometry.rotateZ(-Math.PI / 2)), material);
    m.position.x = x;
    m.raycast = () => {};
    return m;
  };
  return group(part(new T.CylinderGeometry(.0042, .0042, .13, 6), lacquer, -.008),
    part(new T.CylinderGeometry(.0013, .0042, .018, 12), wood, .066),
    part(new T.ConeGeometry(.0013, .0055, 10), lead, .0777));
}

/** Put `object` in somebody's right hand, between thumb and forefinger; call each frame with the scene. */
export function inHand(object, who, how = grip) {
  let on = null;
  return scene => {
    const root = scene?.getObjectByName(who);
    if (!root || root === on) return;
    const bones = {};
    root.traverse(o => { if (o.isBone) bones[nameOf(o).replace('Bip01 R ', '')] = o; });
    if (!bones.Hand || !bones.Finger1 || !bones.Finger4) return;
    on = root;
    how(object, bones);
  };
}

/** bones: a right hand by short name (Hand, Finger0.. Finger4). */
export function grip(object, bones) {
  const at = name => bones[name].getWorldPosition(new T.Vector3());
  bones.Hand.updateWorldMatrix(true, true);
  const forefinger = at('Finger1'), thumb = at(bones.Finger01 ? 'Finger01' : 'Finger0');
  const across = forefinger.clone().sub(at('Finger4')).normalize();
  object.removeFromParent();
  object.position.copy(forefinger).lerp(thumb, .5).addScaledVector(across, .02);
  object.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), across);
  object.updateMatrixWorld(true);
  bones.Hand.attach(object);
}

/**
 * set.write() for a set. add(match, ...objects) puts hidden objects in the scene; write(list)
 * shows those whose pattern matches one of the scene's writing strings and hides the rest.
 * `also(on)` runs when what an entry shows changes (to move or swap something that already exists).
 */
export function createWriting(parent) {
  const entries = [];
  let last = null;
  return {
    add(match, ...objects) {
      for (const object of objects) {
        object.visible = false;
        object.name ||= 'writing';
        parent.add(object);
      }
      entries.push({ match, objects, also: null });
    },
    on(match, also) { entries.push({ match, objects: [], also }); },
    write(list = []) {
      const key = list.join('\n');
      if (key === last) return;
      last = key;
      const shown = new Set();
      for (const { match, objects, also } of entries) {
        const hit = list.some(line => match.test(line));
        if (hit) objects.forEach(o => shown.add(o));
        also?.(hit);
      }
      for (const { objects } of entries) for (const o of objects) o.visible = shown.has(o);
    },
  };
}
