// Bare bulbs on sagging wire: one instanced draw for the glass, one for the wire, one of soft glow.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../lib.js';

/** Points hanging along a wire from a to b that sags `sag` in the middle. */
export function hang(a, b, count, sag = .2) {
  return Array.from({ length: count }, (_, i) => {
    const k = (i + .5) / count;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k];
  });
}

/** strings: [from, to, count, sag]; singles: [x, y, z, size] bulbs hung on their own. */
export function createBulbs(kit, group, { strings, singles = [], time }) {
  const spots = [], wires = [];
  for (const [a, b, count, sag = .2] of strings) {
    for (const p of hang(a, b, count, sag)) spots.push([p[0], p[1] - .06, p[2], 1]);
    const points = [new T.Vector3(...a), ...hang(a, b, 12, sag).map(p => new T.Vector3(...p)), new T.Vector3(...b)];
    wires.push(new T.TubeGeometry(new T.CatmullRomCurve3(points), 40, .007, 4));
  }
  spots.push(...singles);

  // the whole string swings a hand's width, each bulb on its own beat
  const swing = shader => {
    shader.uniforms.bulbTime = time;
    shader.vertexShader = 'uniform float bulbTime;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      #ifdef USE_INSTANCING
        vec3 hung = instanceMatrix[3].xyz;
      #else
        vec3 hung = position;
      #endif
      float beat = hung.x * 2.3 + hung.z * 3.1;
      transformed.x += sin(bulbTime * 1.3 + beat) * .012;
      transformed.z += sin(bulbTime * 1.7 + beat * 1.7) * .008;
      #include <project_vertex>`);
  };
  const glass = kit.own(new T.MeshBasicMaterial({ color: new T.Color(1, .6, .26).multiplyScalar(7) }));
  glass.onBeforeCompile = swing;
  glass.customProgramCacheKey = () => 'bulbglass';
  const bulbs = new T.InstancedMesh(kit.own(new T.SphereGeometry(.035, 10, 8).scale(1, 1.25, 1)), glass, spots.length);
  const cap = kit.own(new T.MeshBasicMaterial({ color: 0x0b0907 }));
  cap.onBeforeCompile = swing;
  cap.customProgramCacheKey = () => 'bulbcap';
  const caps = new T.InstancedMesh(kit.own(new T.CylinderGeometry(.016, .022, .05, 6).translate(0, .056, 0)), cap, spots.length);
  const m = new T.Matrix4();
  spots.forEach(([x, y, z, s = 1], i) => {
    m.makeScale(s, s, s).setPosition(x, y, z);
    bulbs.setMatrixAt(i, m);
    caps.setMatrixAt(i, m);
  });
  const wire = new T.Mesh(kit.own(mergeGeometries(wires)), cap);
  wires.forEach(g => g.dispose());

  const soft = kit.own(canvasTexture(64, 64, (g, w, h) => {
    const fall = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    fall.addColorStop(0, 'rgba(255,255,255,1)');
    fall.addColorStop(.12, 'rgba(255,255,255,.5)');
    fall.addColorStop(.4, 'rgba(255,255,255,.1)');
    fall.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fall;
    g.fillRect(0, 0, w, h);
  }));
  const haloGeometry = kit.own(new T.BufferGeometry());
  haloGeometry.setAttribute('position', new T.Float32BufferAttribute(spots.flatMap(p => p.slice(0, 3)), 3));
  const halo = new T.Points(haloGeometry, kit.own(new T.PointsMaterial({
    map: soft, color: new T.Color(1, .52, .2).multiplyScalar(.6), size: .34, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })));
  for (const o of [bulbs, caps, wire, halo]) {
    o.raycast = () => {};
    o.frustumCulled = false;
    group.add(o);
  }
  bulbs.name = 'bulbs';
  return spots;
}
