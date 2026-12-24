// The lantern vault: an aisle 3.6 m wide between two walls of lights, eight shelves high, filed to the dark.
// One street is burned out of the left wall. One flame near the front goes out while you watch.
// Plain three.js, so the film set (office.js 'vault') and the walk (vault/visit.js) stand in the same place.
// Every flame flickers in the vertex shader on its own phase; only the caller's lamps are real lights.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const WALL = 1.8, PITCH = .385, LEVELS = 8, RISE = .44, FOOT = .12;
// the burned street: seven wide, three high, left wall
const GAP = { z0: -10.3, z1: -7.6, lo: 2, hi: 4 };
export const AISLE_FOG = 0x120c08;

const lathe = (points, seg) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), seg);
function join(parts) {
  const flat = parts.map(g => g.index ? g.toNonIndexed() : g);
  const merged = mergeGeometries(flat);
  for (const g of new Set([...parts, ...flat])) g.dispose();
  return merged;
}

// the same breathing for a flame, its cage, its halo and its reflection
const FLICKER = `
  uniform float flameTime;
  uniform float snuffAt;
  uniform vec3 doomed;
  float breathing(vec3 w) {
    float p = w.x * 41. + w.y * 17. + w.z * 29.;
    float t = flameTime;
    float b = .86 + .09 * sin(t * 5.7 + p) + .06 * sin(t * 13.3 + p * 1.7) + .04 * sin(t * 23. + p * .6);
    b *= 1. - .3 * smoothstep(.93, 1., sin(t * .7 + p * 3.1));
    if (distance(w, doomed) < .06) {
      float q = mod(t, 30.);
      float cycle = 1. - smoothstep(9., 10.2, q) + smoothstep(23., 23.6, q);
      cycle *= 1. - .45 * step(6.5, q) * step(q, 9.) * step(0., sin(q * 31.));
      float told = 1. - smoothstep(0., 1.2, t - snuffAt);
      b *= snuffAt < 0. ? cycle : told;
    }
    return b;
  }`;

/**
 * @param {object} o x: aisle centre; z0: near end; z1: far end; time: {value}; own: dispose register;
 * niches: [{side, z}] shelf recesses left open for exhibits; near: hang paper tags from here down.
 */
export function createAisle({ x = 0, z0 = -3, z1 = -23, time = { value: 0 }, own = v => v, niches = [], lamp = true, walls = [] } = {}) {
  const group = new T.Group();
  group.name = 'lantern aisle';
  let seed = 8117;
  const r = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const columns = Math.floor((z0 - z1) / PITCH);
  const zOf = col => z0 - (col + .5) * PITCH;
  const yOf = level => FOOT + level * RISE;
  const inGap = (side, z, level) => side < 0 && z > GAP.z0 && z < GAP.z1 && level >= GAP.lo && level <= GAP.hi;
  const inNiche = (side, z, level) => level >= 1 && level <= 4 && niches.some(n => n.side === side && Math.abs(n.z - z) < .66);
  // the one that goes out: left wall, eye height, a few metres down
  const doomed = new T.Vector3(x - WALL - .16, yOf(3) + .15, zOf(Math.round((z0 + 4.5) / PITCH)));
  const snuffAt = { value: -1 };
  const uniforms = { flameTime: time, snuffAt, doomed: { value: doomed } };

  // ---------- where every light sits ----------
  const front = [], back = [];
  for (const side of [-1, 1]) {
    for (let col = 0; col < columns; col++) {
      const z = zOf(col);
      for (let level = 0; level < LEVELS; level++) {
        if (inGap(side, z, level) || inNiche(side, z, level)) continue;
        const dead = r() < .02;
        const at = new T.Vector3(x + side * (WALL + .16) + (r() - .5) * .03, yOf(level) + .017, z + (r() - .5) * .04);
        const gone = Math.abs(at.z - doomed.z) < .1 && level === 3 && side < 0;
        if (gone) at.set(doomed.x, yOf(level) + .017, doomed.z);
        if (r() < .012 && !gone) continue; // claimed, and not put back
        front.push({ at, face: [-side, 0], halo: !gone, burn: gone ? 2.1 : dead ? 0 : .5 + r() ** 2 * 1.5, turn: r() * PI * 2, size: .93 + r() * .14 });
      }
      // a second file behind, seen between the first, and three more shelves climbing into the dark
      for (let level = 0; level < LEVELS + 3; level++) {
        if (inGap(side, z - PITCH / 2, level) || (inNiche(side, z, level)) || r() < .12) continue;
        const high = level >= LEVELS;
        back.push({
          at: new T.Vector3(x + side * (WALL + (high ? .2 : .58)), yOf(level) + .017, z - PITCH / 2),
          burn: (.25 + r() ** 2 * .8) * (high ? 1 - (level - LEVELS) * .28 : 1), turn: r() * PI * 2, size: .9,
        });
      }
    }
  }

  // ---------- the same files along other walls, so no way of looking lacks them ----------
  // wall: axis it runs along, its plane, n = which way it faces, from..to, levels
  const cols = w => {
    const base = w.axis === 'z' ? z0 : 0, list = [];
    for (let k = Math.floor((base - w.to) / PITCH) - 40; k < 200; k++) {
      const q = w.axis === 'z' ? z0 - (k + .5) * PITCH : (k + .5) * PITCH;
      if (w.axis === 'z' ? q < w.from : q > w.to) break;
      if (q >= w.from && q <= w.to) list.push(q);
    }
    if (w.axis === 'x') for (let k = -1; (k + .5) * PITCH >= w.from; k--) if ((k + .5) * PITCH <= w.to) list.push((k + .5) * PITCH);
    return list;
  };
  const point = (w, q, out, y) => w.axis === 'z' ? new T.Vector3(w.at + w.n * out, y, q) : new T.Vector3(q, y, w.at + w.n * out);
  for (const w of walls) {
    for (const q of cols(w)) for (let level = 0; level < (w.levels ?? LEVELS); level++) {
      if (r() < .03) continue;
      front.push({ at: point(w, q, .12, yOf(level) + .017), face: w.axis === 'z' ? [w.n, 0] : [0, w.n], halo: true, burn: r() < .02 ? 0 : .4 + r() ** 2 * 1.2, turn: r() * PI * 2, size: .82 });
    }
  }

  // ---------- one lantern: foot, cap, four brass bars, a ring, a bail ----------
  const bar = a => new T.CylinderGeometry(.0055, .0055, .19, 4, 1, true).translate(Math.cos(a) * .083, .133, Math.sin(a) * .083);
  const cage = own(join([
    lathe([[0, 0], [.098, 0], [.104, .016], [.082, .028], [.088, .044], [.052, .056]], 10),
    lathe([[.05, .214], [.098, .224], [.092, .24], [.052, .268], [.028, .282], [.038, .3], [0, .308]], 10),
    ...[0, 1, 2, 3].map(i => bar(i * PI / 2 + PI / 4)),
    new T.TorusGeometry(.084, .004, 3, 10).rotateX(PI / 2).translate(0, .132, 0),
    new T.TorusGeometry(.055, .004, 3, 8, PI).translate(0, .292, 0),
  ]));
  const plain = own(join([lathe([[.098, 0], [.08, .05]], 6), lathe([[.095, .22], [.03, .3]], 6)]));
  const chimney = own(lathe([[.042, .054], [.07, .095], [.068, .15], [.042, .216]], 10));
  const small = own(lathe([[.045, .054], [.07, .12], [.042, .216]], 6));

  const flameMap = own(canvas(96, 128, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#1c0a03'); base.addColorStop(.55, '#6e2e08'); base.addColorStop(1, '#3a1704');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h * .62); g.scale(.55, 1);
    const glow = g.createRadialGradient(0, 0, 2, 0, -6, h * .42);
    glow.addColorStop(0, '#fffbe8'); glow.addColorStop(.22, '#ffd27a'); glow.addColorStop(.45, '#e07d1e'); glow.addColorStop(1, 'rgba(90,30,4,0)');
    g.fillStyle = glow; g.fillRect(-w, -h, w * 2, h * 2);
    g.fillStyle = '#fff6d8';
    g.beginPath(); g.moveTo(0, -44); g.bezierCurveTo(22, -8, 20, 16, 0, 18); g.bezierCurveTo(-20, 16, -22, -8, 0, -44); g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgba(12,5,1,.55)'; g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, w, 8);
  }));
  flameMap.wrapS = T.RepeatWrapping;
  flameMap.repeat.set(3, 1);

  const patch = (material, vertex, fragment) => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'attribute float aBurn;\nvarying float lit;\nvarying float up;\n' + FLICKER + '\n' + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n' + vertex);
      shader.fragmentShader = 'varying float lit;\nvarying float up;\n' + shader.fragmentShader.replace(fragment[0], fragment[0] + '\n' + fragment[1]);
    };
    material.customProgramCacheKey = () => 'vault' + vertex + fragment[1];
    return own(material);
  };
  const OWN = 'vec3 w = instanceMatrix[3].xyz;\n lit = aBurn * breathing(w);\n up = position.y;';
  const glass = patch(new T.MeshBasicMaterial({ map: flameMap, side: T.DoubleSide }), OWN,
    ['#include <map_fragment>', 'diffuseColor.rgb *= vec3(.05, .035, .025) + lit * vec3(1.35, 1.08, .8);']);
  const below = patch(new T.MeshBasicMaterial({ map: flameMap, side: T.DoubleSide }), OWN,
    ['#include <map_fragment>', 'diffuseColor.rgb *= lit * vec3(.85, .62, .42);']);
  // each cage is lit by its own flame, hardest just under the cap and on the foot
  const brass = patch(new T.MeshStandardMaterial({ color: 0x9c7236, roughness: .36, metalness: .85 }), OWN,
    ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1., .46, .12) * lit * (.02 + .3 * exp(-abs(up - .05) * 55.) + .36 * exp(-abs(up - .222) * 60.) + .05 * exp(-abs(up - .135) * 14.));']);

  const m = new T.Matrix4(), q = new T.Quaternion(), axis = new T.Vector3(0, 1, 0), s = new T.Vector3();
  // One mesh per wall and stretch of aisle, so that what is behind the camera or out of frame is not drawn: a
  // shot into the room used to push every lantern down the whole aisle through the card (2.4 million triangles).
  const stretches = list => [...list.reduce((map, l) => {
    const key = Math.sign(l.at.x - x) + ':' + Math.max(-1, Math.floor((z0 - l.at.z) / 4));
    return map.set(key, [...map.get(key) ?? [], l]);
  }, new Map()).values()];
  const file = (all, geometry, material, name, flip = false) => stretches(all).forEach(list => {
    const g = own(geometry.clone());
    g.setAttribute('aBurn', new T.InstancedBufferAttribute(Float32Array.from(list, l => l.burn), 1));
    const mesh = own(new T.InstancedMesh(g, material, list.length));
    list.forEach((l, i) => {
      m.compose(l.at, q.setFromAxisAngle(axis, l.turn), s.setScalar(l.size * 1.04));
      if (flip) m.premultiply(new T.Matrix4().makeScale(1, -1, 1));
      mesh.setMatrixAt(i, m);
    });
    mesh.name = name;
    mesh.raycast = () => {};
    mesh.computeBoundingSphere();
    group.add(mesh);
  });
  file(front, cage, brass, 'lantern cages');
  file(front, chimney, glass, 'lantern flames');
  file(back, plain, brass, 'far lantern cages');
  file(back, small, glass, 'far lantern flames');
  // the polished floor gives them back
  file(front, chimney, below, 'flames in the floor', true);
  file(front, plain, brass, 'cages in the floor', true);

  // soft bloom in the dusty air round the front file
  const halo = own(canvas(64, 64, (g, w) => {
    const f = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    f.addColorStop(0, 'rgba(255,200,120,1)'); f.addColorStop(.25, 'rgba(255,150,60,.35)'); f.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = f; g.fillRect(0, 0, w, w);
  }));
  const haloGeo = own(new T.BufferGeometry());
  haloGeo.setAttribute('position', new T.Float32BufferAttribute(front.flatMap(l => [l.at.x + l.face[0] * .1, l.at.y + .13, l.at.z + l.face[1] * .1]), 3));
  haloGeo.setAttribute('aBurn', new T.Float32BufferAttribute(front.map(l => l.halo ? l.burn : 0), 1));
  const bloom = patch(new T.PointsMaterial({ map: halo, size: .5, transparent: true, opacity: .13, blending: T.AdditiveBlending, depthWrite: false }),
    'lit = aBurn * breathing(position);\n up = 0.;',
    ['#include <color_fragment>', 'diffuseColor.rgb *= lit;']);
  const points = new T.Points(haloGeo, bloom);
  points.raycast = () => {};
  group.add(points);

  // ---------- timber shelves and iron posts, each shelf warmed by the flames on and under it ----------
  const wood = own(new T.MeshStandardMaterial({ color: 0x3a2618, roughness: .62 }));
  const iron = own(new T.MeshStandardMaterial({ color: 0x17130f, roughness: .42, metalness: .6 }));
  const woodX = own(wood.clone()), ironX = own(iron.clone());
  for (const [material, strength, along] of [[wood, .34, 'z'], [iron, .1, 'z'], [woodX, .34, 'x'], [ironX, .1, 'x']]) {
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 at;\nvarying vec3 facing;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        at = wp.xyz; facing = objectNormal;`);
      shader.fragmentShader = 'varying vec3 at;\nvarying vec3 facing;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float c = fract(${along === 'x' ? 'at.x' : `(${z0.toFixed(3)} - at.z)`} / ${PITCH}) - .5;
        float pool = exp(-c * c * 11.);
        float grain = .75 + .25 * sin(at.${along} * 71. + sin(at.x * 23. + at.y * 190.) * 3.);
        float burned = step(at.x, ${x.toFixed(3)}) * smoothstep(${(GAP.z0 - .15).toFixed(3)}, ${(GAP.z0 + .1).toFixed(3)}, at.z) * smoothstep(${(GAP.z1 + .15).toFixed(3)}, ${(GAP.z1 - .1).toFixed(3)}, at.z) * step(${(yOf(GAP.lo) - .1).toFixed(3)}, at.y) * step(at.y, ${(yOf(GAP.hi + 1) + .02).toFixed(3)});
        totalEmissiveRadiance += vec3(1., .42, .09) * ${strength} * pool * grain * (1. - burned) * (.45 + .55 * abs(facing.y));
        diffuseColor.rgb *= 1. - .85 * burned;`);
    };
    material.customProgramCacheKey = () => 'vaultShelf' + strength + along + z0;
  }
  const planks = [], lips = [], posts = [];
  for (const side of [-1, 1]) {
    for (let col = 0; col < columns; col++) {
      for (let level = 0; level <= LEVELS; level++) {
        if (niches.some(n => n.side === side && level >= 2 && level <= 4 && Math.abs(n.z - zOf(col)) < .66)) continue;
        planks.push([x + side * (WALL + .32), yOf(level) - .008, zOf(col)]);
        lips.push([x + side * (WALL + .012), yOf(level) - .008, zOf(col)]);
      }
      if (col % 4 === 0 && !niches.some(n => n.side === side && Math.abs(n.z - zOf(col)) < .85)) posts.push([x + side * (WALL + .02), (yOf(LEVELS) + .1) / 2, zOf(col) + PITCH / 2]);
    }
  }
  const stack = (geometry, material, list, name) => {
    const mesh = own(new T.InstancedMesh(own(geometry), material, list.length));
    list.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
    mesh.name = name;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  stack(new T.BoxGeometry(.64, .026, PITCH + .002), wood, planks, 'shelves');
  stack(new T.BoxGeometry(.02, .042, PITCH + .002), iron, lips, 'shelf lips');
  stack(new T.BoxGeometry(.045, yOf(LEVELS) + .1, .045), iron, posts, 'posts');

  for (const w of walls) {
    const list = cols(w), levels = w.levels ?? LEVELS, deep = [], edge = [], up = [];
    list.forEach((q, i) => {
      for (let level = 0; level <= levels; level++) {
        deep.push(point(w, q, .12, yOf(level) - .008).toArray());
        edge.push(point(w, q, .235, yOf(level) - .008).toArray());
      }
      if (i % 4 === 0) up.push(point(w, q - PITCH / 2, .22, (yOf(levels) + .05) / 2).toArray());
    });
    const [timber, metal] = w.axis === 'x' ? [woodX, ironX] : [wood, iron];
    const size = (out, h) => w.axis === 'x' ? new T.BoxGeometry(PITCH + .002, h, out) : new T.BoxGeometry(out, h, PITCH + .002);
    stack(size(.23, .024), timber, deep, 'wall shelves');
    stack(size(.018, .038), metal, edge, 'wall shelf lips');
    stack(new T.BoxGeometry(.04, yOf(levels) + .05, .04), metal, up, 'wall posts');
  }

  // ---------- paper tags on strings, a few stamped red ----------
  const atlas = own(canvas(512, 160, (g, w, h) => {
    for (let i = 0; i < 4; i++) {
      const left = i * 128;
      g.fillStyle = ['#cbb07a', '#b99c6c', '#d8c49a', '#cdb486'][i];
      g.beginPath(); g.moveTo(left + 8, 30); g.lineTo(left + 36, 4); g.lineTo(left + 92, 4); g.lineTo(left + 120, 30); g.lineTo(left + 120, h - 4); g.lineTo(left + 8, h - 4); g.fill();
      g.fillStyle = '#2a1a0e'; g.textAlign = 'center';
      g.beginPath(); g.arc(left + 64, 24, 7, 0, PI * 2); g.fill();
      g.font = 'bold 30px monospace'; g.fillText(['0318', '1107', '0462', '0951'][i], left + 64, 68);
      for (let k = 0; k < 3; k++) g.fillRect(left + 24, 84 + k * 18, 56 + r() * 26, 3);
      if (i === 1) {
        g.save(); g.translate(left + 64, 112); g.rotate(-.24);
        g.strokeStyle = g.fillStyle = '#a3170d'; g.lineWidth = 4; g.strokeRect(-52, -17, 104, 34);
        g.font = 'bold 22px Impact, Georgia, serif'; g.fillText('OVERDUE', 0, 8);
        g.restore();
      }
    }
  }));
  const paper = own(new T.MeshStandardMaterial({ map: atlas, alphaTest: .5, side: T.DoubleSide, roughness: .9, emissive: 0x4a3018, emissiveMap: atlas }));
  const tags = [], strings = [];
  const tag = (side, at, cell, size = 1) => {
    const g = new T.PlaneGeometry(.075 * size, .1 * size);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + cell) / 4);
    const tx = at.x - side * .128, tz = at.z + (r() - .5) * .06;
    g.rotateZ((r() - .5) * .3).rotateY(-side * PI / 2 + (r() - .5) * .5).translate(tx, at.y - .05 * size + .012, tz);
    tags.push(g);
    strings.push(new T.CylinderGeometry(.0015, .0015, .05, 3, 1, true).translate(tx, at.y + .04, tz));
  };
  // one big one to read, on the right wall near the front
  const overdue = new T.Vector3(x + WALL + .16, yOf(3) + .017, zOf(Math.round((z0 + 3.9) / PITCH)));
  tag(1, overdue, 1, 1.45);
  for (const l of front) {
    if (l.at.y > .5 && l.at.y < 2.4 && l.at.z > z0 - 9 && r() < .16 && l.at.distanceTo(overdue) > .5) tag(Math.sign(l.at.x - x), l.at, r() * 4 | 0);
  }
  const tagMesh = new T.Mesh(own(join(tags)), paper);
  tagMesh.name = 'name tags';
  group.add(tagMesh, new T.Mesh(own(join(strings)), iron));

  // ---------- the burned street ----------
  const chalkMap = own(canvas(1024, 160, (g, w, h) => {
    g.fillStyle = 'rgba(232,226,208,.95)'; g.font = '600 96px "Bradley Hand", "Segoe Print", cursive';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LOW BELL STREET', w / 2, h / 2);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
  }));
  const chalk = own(new T.MeshBasicMaterial({ map: chalkMap, color: 0x8a847a, transparent: true, depthWrite: false }));
  const soot = own(new T.MeshBasicMaterial({ color: 0x030201 }));
  const gw = GAP.z1 - GAP.z0, gz = (GAP.z0 + GAP.z1) / 2, gy = (yOf(GAP.lo) + yOf(GAP.hi + 1)) / 2;
  const hole = new T.Mesh(own(new T.PlaneGeometry(gw + .1, yOf(GAP.hi + 1) - yOf(GAP.lo)).rotateY(PI / 2)), soot);
  hole.position.set(x - WALL - .5, gy, gz);
  const boardMat = own(new T.MeshStandardMaterial({ color: 0x0d0a08, roughness: .9 }));
  const board = new T.Mesh(own(new T.BoxGeometry(.012, .2, gw * .86)), boardMat);
  board.position.set(x - WALL + .002, yOf(GAP.lo) - .12, gz);
  const name = new T.Mesh(own(new T.PlaneGeometry(gw * .82, .17).rotateY(PI / 2)), chalk);
  name.position.set(x - WALL + .011, yOf(GAP.lo) - .12, gz);
  group.add(hole, board, name);
  // two cold cages left lying where the fire was
  for (const [dz, lean] of [[.7, 1.5], [-.55, -.25]]) {
    const husk = new T.Mesh(cage, iron);
    husk.position.set(x - WALL - .2, yOf(GAP.lo) + (lean > 1 ? .1 : .01), gz + dz);
    husk.rotation.x = lean;
    group.add(husk);
  }

  // ---------- floor ----------
  const floor = new T.Mesh(own(new T.PlaneGeometry(6, z0 - z1 + 3).rotateX(-PI / 2)),
    own(new T.MeshStandardMaterial({ color: 0x080503, roughness: .16, metalness: .25, transparent: true, opacity: .74 })));
  floor.position.set(x, .002, z0 - (z0 - z1 + 3) / 2);
  floor.receiveShadow = true;
  floor.renderOrder = 1;
  group.add(floor);

  // ---------- the clerk's one white lamp at the far end ----------
  if (lamp) {
    const white = own(new T.MeshBasicMaterial({ color: new T.Color(3.4, 3.6, 3.9), fog: false }));
    const desk = new T.Mesh(own(join([
      new T.BoxGeometry(1.1, .05, .55).translate(0, .76, 0),
      new T.BoxGeometry(.3, .74, .5).translate(-.38, .37, 0), new T.BoxGeometry(.3, .74, .5).translate(.38, .37, 0),
      new T.CylinderGeometry(.012, .012, .34, 6).translate(.16, .95, 0), new T.CylinderGeometry(.08, .09, .02, 12).translate(.16, .795, 0),
    ])), iron);
    const shade = new T.Mesh(own(new T.CylinderGeometry(.07, .15, .13, 18, 1, true)), white);
    shade.position.set(.16, 1.15, 0);
    const pool = new T.Mesh(own(new T.PlaneGeometry(1, .5).rotateX(-PI / 2)), own(new T.MeshBasicMaterial({ map: halo, color: 0xc8d8ff, transparent: true, blending: T.AdditiveBlending, depthWrite: false })));
    pool.position.set(.1, .79, 0);
    const shine = new T.Sprite(own(new T.SpriteMaterial({ map: halo, color: 0xdfe8ff, transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
    shine.position.set(.16, 1.1, .05);
    shine.scale.setScalar(1.1);
    const end = new T.Group();
    end.add(desk, shade, pool, shine);
    end.position.set(x, 0, z1 + .3);
    group.add(end);
  }

  // ---------- dust ----------
  const motes = [];
  for (let i = 0; i < 700; i++) motes.push(x + (r() - .5) * 3.4, r() * 3.6, z0 - r() ** 1.5 * (z0 - z1));
  const dustGeo = own(new T.BufferGeometry());
  dustGeo.setAttribute('position', new T.Float32BufferAttribute(motes, 3));
  dustGeo.setAttribute('aBurn', new T.Float32BufferAttribute(motes.filter((_, i) => i % 3 === 0).map(() => .4 + r()), 1));
  const dust = new T.Points(dustGeo, patch(new T.PointsMaterial({ map: halo, size: .022, color: 0xffd9a0, transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false }),
    `transformed += vec3(sin(flameTime * .21 + position.z * 7.), sin(flameTime * .17 + position.x * 9.), cos(flameTime * .13 + position.y * 5.)) * .14;
     lit = aBurn; up = 0.;`, ['#include <color_fragment>', 'diffuseColor.rgb *= lit;']));
  dust.raycast = () => {};
  group.add(dust);

  return {
    group, doomed, overdue,
    gap: new T.Vector3(x - WALL, gy, gz),
    /** The one flame near the front goes out now and stays out; snuff(false) gives it back to its own cycle. */
    snuff(on = true) { snuffAt.value = on ? time.value : -1; },
  };
}

function canvas(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d'), w, h);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** A small white-shaded lamp for the desk the aisle stands behind. No shadow. */
export function clerkLamp(at, own = v => v) {
  const group = new T.Group();
  // an old opal-globe oil lamp, not a modern shade
  const foot = new T.Mesh(own(join([
    lathe([[0, 0], [.07, 0], [.066, .014], [.026, .03], [.014, .07], [.03, .11], [.052, .15], [.04, .185], [.022, .2], [.028, .212], [0, .214]], 20),
    new T.CylinderGeometry(.019, .022, .07, 12, 1, true).translate(0, .355, 0),
  ])), own(new T.MeshStandardMaterial({ color: 0x8a6a32, roughness: .35, metalness: .85, side: T.DoubleSide })));
  const shade = new T.Mesh(own(new T.SphereGeometry(.062, 20, 14)), own(new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.42, 1.12) })));
  shade.position.y = .27;
  const light = new T.PointLight(0xffd9b0, 1.3, 2.6, 2);
  light.position.set(at[0] - .06, at[1] + .34, at[2] + .02);
  foot.position.fromArray(at);
  shade.position.add(foot.position);
  group.add(foot, shade, light);
  return { group, light, p: light.position.toArray() };
}
