// Faces are lit by the lamp that is really in the room: from its side, with its colour and falloff, only softer,
// nothing from the lens, the other half left to a faint return off the lit wall or table.
// camera.js calls faceLight() on each cut, film.js calls holdLamps() each frame.
// By hand: set.data.rig.lamp or shot.lit = false (the old light), [x, y, z] or {p, color, cd}; rig.face = strength.
import * as T from 'three';

const DEG = Math.PI / 180;
const WARM = new T.Color(0xffb066), WHITE = new T.Color(1, 1, 1);
const SIDE = 55 * DEG; // the key never comes closer to the lens than this
const CLOSE = /^(cu|ots|tight|profile|choose|medium|pov)$/;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const reach = (lamp, head) => lamp.cd / Math.max(.6, lamp.p.distanceTo(head)) ** 2;

// The kit paints each eye a small catch of light from the top left of the lens. It has to be the lamp instead.
const PAINTED = new T.Vector3(-.34, .33, .88);
export const eyeCatch = {value:PAINTED.clone()};

/** Call once on a new actor, before its materials are built. */
export function litEyes(root) {
  root.traverse(o => {
    const m = /** @type {any} */ (o).material;
    if (!m || m.customProgramCacheKey?.() !== 'kit-head') return;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      before.call(m, shader, renderer);
      shader.uniforms.eyeCatch = eyeCatch;
      shader.fragmentShader = 'uniform vec3 eyeCatch;\n' + shader.fragmentShader.replace('vec3( -0.34, 0.33, 0.88 )', 'eyeCatch');
    };
    m.customProgramCacheKey = () => 'kit-head-lamp';
    m.needsUpdate = true;
  });
}

/** The lamps of the place as they are now, the lantern in the shot among them. */
function lampsOf(set, shot) {
  const found = [];
  let out = 0, wired = 0;
  for (const entry of set.data.practicals ?? []) {
    const light = entry.light;
    if (light) {
      wired++;
      const cd = light.userData.full ?? light.intensity;
      if (cd > .3) found.push({p:light.getWorldPosition(new T.Vector3()), color:light.color, cd, light});
      else out++;
    } else if (entry.p) found.push({p:new T.Vector3(...entry.p), color:new T.Color(entry.color ?? WARM), cd:(entry.power ?? 1) * 14, baked:true});
  }
  // by day the lamps are out, the unwired ones too
  const list = wired && out === wired ? [] : found;
  if (shot.lamp) list.push({p:shot.lamp.p.clone(), color:set.flame.color, cd:shot.lamp.power * 2});
  else if (set.props) list.push({p:set.props.mark('lamp', new T.Vector3()), color:set.flame.color, cd:1.1});
  if (list.length) return list;
  // no lamp burning: whatever really lights the place (a window, the sun)
  set.data.group.traverse(o => {
    const light = /** @type {any} */ (o);
    if (!light.isLight || light.isHemisphereLight || light.intensity <= .1 || !light.visible) return;
    const p = light.getWorldPosition(new T.Vector3());
    if (light.isDirectionalLight) p.sub(light.target.getWorldPosition(new T.Vector3())).setLength(3);
    list.push({p, color:light.color, cd:light.isDirectionalLight ? light.intensity * 9 : light.intensity, sun:light.isDirectionalLight});
  });
  return list;
}

/** An unwired lamp within arm's reach of the head. */
function nearby(set, list, head) {
  const wired = new Set(list.map(l => l.light));
  let found = null;
  set.data.group.traverse(o => {
    const light = /** @type {any} */ (o);
    if (found || !light.isPointLight || wired.has(light) || light.intensity <= .1) return;
    const p = light.getWorldPosition(new T.Vector3());
    if (p.distanceTo(head) < .75) found = {p, color:light.color, cd:light.intensity};
  });
  return found;
}

/** Undo what the last face changed on the spots. */
function rest(spots) {
  for (const l of spots) {
    l.userData.rest ??= {color:l.color.clone(), angle:l.angle};
    l.color.copy(l.userData.rest.color);
    l.angle = l.userData.rest.angle;
  }
}

// A set's own unwired lights in front of a face (a "warm spill" from behind the camera) are held down for the
// shot and given back at the next cut, unless the set has changed them itself by then.
function release(set) {
  for (const [light, was, held] of set.faceHeld ?? []) if (Math.abs(light.intensity - held) < 1e-3) light.intensity = was;
  set.faceHeld = [];
}
function holdFront(set, list, head, camAz) {
  const wired = new Set([...list.map(l => l.light), set.data.closeKey?.light]);
  set.data.group.traverse(o => {
    const light = /** @type {any} */ (o);
    if (!(light.isPointLight || light.isSpotLight) || wired.has(light) || light.intensity <= .5) return;
    const p = light.getWorldPosition(new T.Vector3());
    if (p.distanceTo(head) > 8 || Math.abs(wrap(Math.atan2(p.x - head.x, p.z - head.z) - camAz)) > 80 * DEG) return;
    set.faceHeld.push([light, light.intensity, light.intensity * .2]);
    light.intensity *= .2;
  });
}

/**
 * Moves the lights that are there so the shot's face is lit by its lamp. Returns what holdLamps() needs, or null
 * when the old light stands. clear(set, from, to) is the camera's ray.
 */
export function faceLight(set, shot, clear) {
  if (!set.look) return null;
  release(set);
  const spots = /** @type {any[]} */ (set.look.group.children.filter(o => /** @type {any} */ (o).isSpotLight));
  rest(spots);
  eyeCatch.value.copy(PAINTED);
  // the foredeck swaps a close picture for one of its own (parts/silshots.js) and takes `look` with it
  const who = shot.on ?? '';
  let actor = set.actors?.[who];
  // through someone's eyes the face in the picture is the other one's
  if (shot.kind === 'pov' && !actor?.root.visible && shot.target) actor = Object.values(set.actors ?? {}).filter(a => a.root.visible)
    .sort((a, b) => a.head(new T.Vector3()).distanceTo(shot.target) - b.head(new T.Vector3()).distanceTo(shot.target))[0];
  const at = shot.look ?? shot.fill?.at ?? shot.person?.at ?? (actor?.root.visible ? actor.head(new T.Vector3()) : null);
  const from = shot.person?.from ?? shot.fill?.from ?? shot.pos;
  const by = shot.lit ?? set.data.rig?.lamp;
  // __flatFaces: the old light, for before pictures
  if (by === false || /** @type {any} */ (globalThis).__flatFaces || !at || !from || !(shot.kind || shot.person) || /^(insert|bag|title)$/.test(shot.kind)) return null;
  const head = at.clone();
  if (!set.faceMemo || set.faceMemo.scene !== shot.scene) set.faceMemo = {scene:shot.scene, lamp:null, az:{}};
  const memo = set.faceMemo;
  const list = lampsOf(set, shot);
  let lamp = by ? {p:new T.Vector3(...(by.p ?? by)), color:new T.Color(by.color ?? WARM), cd:by.cd ?? 6} : null;
  // a small lamp set down right by the face for this picture (the jar on the foredeck) is the one
  const jar = lamp ? null : nearby(set, list, head);
  lamp ??= jar;
  // one lamp for the whole scene, as long as it is still near
  lamp ??= memo.lamp && list.find(l => l.p.distanceTo(memo.lamp) < .05 && l.p.distanceTo(head) < 4.5);
  if (!lamp) {
    list.sort((a, b) => reach(b, head) - reach(a, head));
    lamp = list.find(l => l.sun || clear(set, head, l.p) >= head.distanceTo(l.p) - .5) ?? list[0];
  }
  if (!lamp) return null;
  if (lamp !== jar) memo.lamp = lamp.p.clone();

  const camAz = Math.atan2(from.x - head.x, from.z - head.z);
  const to = lamp.p.clone().sub(head);
  const own = wrap(Math.atan2(to.x, to.z) - camAz);
  let rel = own;
  if (Math.abs(rel) < SIDE) { // beside the lens: out to the side, on the lamp's side
    const was = memo.az[who] === undefined ? 0 : wrap(memo.az[who] - camAz);
    const turned = a => Math.sin(a) * (shot.front?.x ?? 0) + Math.cos(a) * (shot.front?.z ?? 0);
    const sign = Math.abs(rel) > 8 * DEG ? Math.sign(rel) : Math.sign(was) || (turned(camAz + SIDE) >= turned(camAz - SIDE) ? 1 : -1);
    rel = sign * SIDE;
  }
  const side = Math.sign(rel) || 1;
  memo.az[who] = camAz + rel;

  const close = !shot.kind || CLOSE.test(shot.kind);
  const exposure = set.data.exposure ?? 1;
  const strength = (shot.kind === 'choose' ? 1.1 : close ? 1 : shot.kind === 'wide' ? .55 : .95) * (set.data.rig?.face ?? 1) / exposure;
  const real = reach(lamp, head);
  const want = T.MathUtils.clamp(real, 1.9, 3.6) * strength;
  // the lamp itself stays up where it lights from where the key does; it never doubles the key or fills from the lens
  const held = Math.abs(own) < SIDE ? .25 : T.MathUtils.clamp(.4 * want / Math.max(real, .01), .3, 1);
  const already = lamp.light && Math.abs(own - rel) < .2 ? real * held * Math.max(0, 1 - lamp.p.distanceTo(head) / (lamp.light.distance || 99)) : 0;

  const put = (l, azimuth, elevation, distance, E) => {
    l.position.set(head.x + Math.sin(azimuth) * Math.cos(elevation) * distance, head.y + Math.sin(elevation) * distance,
      head.z + Math.cos(azimuth) * Math.cos(elevation) * distance);
    l.target.position.copy(head);
    l.target.position.y -= .08;
    l.intensity = E * distance * distance;
  };
  const [key, fill, hair] = spots;
  const elevation = T.MathUtils.clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -.42, .52);
  // never behind a wall, a shelf or the lamp's own cage: the key casts shadows
  const toKey = new T.Vector3(Math.sin(camAz + rel) * Math.cos(elevation), Math.sin(elevation), Math.cos(camAz + rel) * Math.cos(elevation));
  const free = clear(set, head, head.clone().addScaledVector(toKey, 1.3));
  put(key, camAz + rel, elevation, T.MathUtils.clamp(free - .05, .55, 1.2), Math.max(want * .6, want - already));
  key.color.copy(lamp.color).lerp(WHITE, .22);
  key.angle = close ? .6 : .75;
  // the return off the lit wall or table: from the dark side, low, never from the lens
  const back = Math.abs(rel) > 100 * DEG;
  put(fill, camAz - side * (back ? 62 : 78) * DEG, -.45, 1.2, want * (back ? .13 : .075));
  fill.color.copy(lamp.color).multiply(new T.Color(.85, .72, .62));
  fill.angle = key.angle;
  if (hair) hair.intensity = 0;
  // the catch in the eye is where the key is, as the lens sees it
  const lens = shot.move?.to.p ? new T.Vector3(...shot.move.to.p) : from;
  const aim = shot.move?.to.at ? new T.Vector3(...shot.move.to.at) : shot.target ?? head;
  const view = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(lens, aim, T.Object3D.DEFAULT_UP));
  eyeCatch.value.copy(key.position).sub(head).normalize().applyQuaternion(view.invert());
  key.shadow.autoUpdate = true;
  key.shadow.needsUpdate = true;
  set.look.group.updateMatrixWorld(true);

  // the edge: another lamp that stands behind them, else a breath of the cold night on the dark side
  set.key.intensity = 0;
  const second = list.filter(l => l !== lamp && !l.sun && l.p.distanceTo(head) < 5
    && Math.abs(wrap(Math.atan2(l.p.x - head.x, l.p.z - head.z) - camAz)) > 105 * DEG).sort((a, b) => reach(b, head) - reach(a, head))[0];
  set.rimColor ??= set.rim.color.clone();
  if (second) {
    put(set.rim, Math.atan2(second.p.x - head.x, second.p.z - head.z), .4, 1.1, T.MathUtils.clamp(reach(second, head), .5, 2) * strength);
    set.rim.color.copy(second.color);
  } else {
    put(set.rim, camAz - side * 148 * DEG, .5, 1.1, Math.abs(rel) > 100 * DEG ? 0 : .7 * strength);
    set.rim.color.copy(set.rimColor);
  }
  set.rim.updateMatrixWorld();
  set.rim.target.updateMatrixWorld();

  const two = shot.kind === 'two';
  if (close || two) holdFront(set, list, head, camAz);
  // every other lamp on the lens side is a front fill in disguise
  const keep = new Map();
  for (const l of list) {
    if (!l.light) continue;
    const behind = Math.abs(wrap(Math.atan2(l.p.x - head.x, l.p.z - head.z) - camAz)) > 90 * DEG;
    // a wide picture shows the room by its own lamps; close in, the others in front of the face go down
    keep.set(l.light, !(close || two) || behind && l !== lamp ? 1 : l === lamp ? held : two ? .5 : .25);
  }
  return {keep, info:[...lamp.p.toArray().map(n => n.toFixed(2)), 'cd', lamp.cd.toFixed(1), 'rel', Math.round(rel / DEG),
    'own', Math.round(own / DEG), 'E', want.toFixed(2)].join(' ')};
}

/** After the set has set its lamps for this frame: hold them as the face in the picture wants. */
export function holdLamps(set, lit) {
  if (!lit && set.faceHeld?.length) release(set); // on foot or in a piece of the night, the set has its own light back
  for (const {light} of set.data.practicals ?? []) {
    if (!light) continue;
    light.userData.full = light.intensity; // what it gives when nobody holds it down
    if (lit) light.intensity *= lit.keep.get(light) ?? 1;
  }
  const own = set.data.closeKey;
  if (own && lit) own.light.intensity = own.base * .1;
}
