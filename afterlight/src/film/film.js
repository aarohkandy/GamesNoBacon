// The persistent 3D film behind the story: one WebGL context, the sets, the two
// people, the camera director and the walk. Without WebGL every call is a no-op
// and the story plays over black.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLens } from './kit/lens.js';
import { createActor } from './cast.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { setFor, castFor, shotFor, daylight, tide } from './shots.js';
import { places, canStand, slide, walkUI } from './walk.js';
import { createLantern } from '../lantern-model.js';
import { loadTrack } from './kit/lips.js';
import { applyBake } from './baked.js';
import { createLookLight } from './kit/skin.js';
import { moveFor } from './moves.js';
import { inFrame } from './state.js';
import { endings, framing } from './endings.js';
import { makeProp } from './props.js';
import { createHand } from './sets/hand.js';
import { makePaper } from './sets/paper.js';

const UP = T.Object3D.DEFAULT_UP;
// The sea gate is one place seen from a few fixed marks: [camera, target, fov].
const gate = {
  'insert:wheel':[[.95, 1.42, .75], [-.15, 1.1, -.9], 30],
  'insert:water':[[1.5, 1.35, 1.5], [.1, .15, -.7], 34],
  'profile:oda':[[-2.3, 1.45, -.15], [.15, 1.3, -.7], 30],
  'ots:oda':[[1.25, 1.55, 1.9], [0, 1.15, -.9], 32],
  'ots:ines':[[-.85, 1.68, .55], [1.45, 1.35, -2.4], 30],
  'wide:oda':[[.7, 1.6, 3], [.4, 1.15, -1.6], 36],
};
const damp = T.MathUtils.damp;
const vec = p => new T.Vector3(...p);
const flat = v => v.setY(0).normalize();
// A set still being built, or one that failed, borrows its neighbour.
const borrow = {lane:'quay', kitchen:'wheelhouse', stairs:'market', quay:'deck', wheelhouse:'deck', memory:'deck', vault:'office', ward:'office', office:'wheelhouse', tower:'wheelhouse', sump:'deck', heights:'deck', market:'quay'};
// Where each person stands in the sets that already have marks. Elsewhere an anchor
// named after them is used, or a clear spot beside the first person.
const spots = {
  deck:{mara:'mara', sil:'sil', teo:'rail_mara', ines:'bow', oda:'rail_sil'},
  wheelhouse:{mara:'mara_door', sil:'sil_helm', teo:'mara_radio', ines:'mara_radio'},
  quay:{mara:'gangway', sil:'sil'},
  memory:{oda:'oda', ines:'ines', mara:'oda'},
  lane:{mara:'mara', old_man:'old_man'},
  kitchen:{old_man:'old_man', oda:'oda', mara:'mara'},
  stairs:{mara:'mara', sil:'sil'},
};
// The lane, line by line: over her shoulder at the lit door, closer, the lantern on the step, her bag.
const hand = (from, to, at, fov) => ({from:{p:from, at}, to:{p:to, at}, fov, secs:9});
const LANE = [
  hand([.95, 1.66, -7.7], [.8, 1.63, -8.1], [-.12, 1.3, -10.9], 34),
  hand([1.25, 1.55, -9.0], [1.1, 1.53, -9.15], [-.1, 1.28, -10.5], 36),
  hand([-.5, .95, -9.3], [-.3, .9, -9.55], [.3, .55, -10.6], 32),
  hand([-.3, 1.5, -8.6], [-.45, 1.4, -8.9], [-1.05, .72, -10.0], 32),
];
// The crane up to what is left of the night, and his wife's memory of the kitchen by day.
const HAND = {
  'lane:returns':LANE,
  'quay:wick':[hand([-1, 1.55, -8], [-.75, 2.3, -9], [5, 3.7, -28], 32)],
  'kitchen:returns':[null, null, {...hand([.1, 1.55, .72], [0, 1.5, .3], [-.3, 1.1, -1.2], 46), lantern:true}],
};
// The opening's own places, by scene (and by line where it moves on).
const openingPlace = (node, line) => node.id === 'returns' && line === 2 ? 'kitchen' : ['returns', 'notebook', 'postage'].includes(node.id) ? 'lane' : node.id === 'wick' && line < 2 ? 'quay' : null;

// Loudness of a voice take, sixty values a second, for the mouth.
async function envelope(url) {
  const bytes = await (await fetch(url)).arrayBuffer();
  const audio = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes);
  const data = audio.getChannelData(0), step = Math.round(audio.sampleRate / 60), out = [];
  for (let i = 0; i < data.length; i += step) {
    let sum = 0;
    const end = Math.min(data.length, i + step);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    out.push(Math.sqrt(sum / (end - i)));
  }
  const loud = [...out].sort((a, b) => a - b)[Math.floor(out.length * .95)] || 1;
  return out.map(v => Math.min(1, v / loud));
}

// Small boat lamps on the water for a fleet that came: [x, z] and the water level per set.
// how soft the background goes: at full strength the far windows turned into big dots
const SOFT = .4;
// One establishing angle per set that no other set has: [camera, target, fov]. Used where nobody is speaking.
const SIGNATURE = {
  office:[[-1.15, 1.4, -1.05], [-.27, 1.3, .85], 32], // from behind the desk lamp
  ward:[[-3.4, 1.15, -.75], [0, 1.05, -.2], 36], // low along the beds
  heights:[[0, 1.85, 4.3], [.35, 1.25, -1], 32], // wide from behind them, the lit city beyond
  tower:[[.5, 1.75, -4.1], [.3, 1.25, .2], 36], // through the window from outside
};
// The tight close-up, kept for the strongest lines only. false puts them back on the normal close-up.
const TIGHT = true;
const STRONG = ['wake:3', 'home:1', 'wick:2', 'little:4', 'advance-tag:0', 'spire-needle:0', 'spire-pledge:1'];
// Sil's hair turns ash under the wheelhouse's pale light, so it is pulled back to the brown the deck shows.
function wardrobe(actor, set, who) {
  actor.root.traverse((/** @type {any} */ mesh) => {
    const material = mesh.material;
    if (!material?.color || material.userData.worn) return;
    const name = material.name + ' ' + mesh.name;
    if (who === 'sil' && set === 'wheelhouse' && /hair/i.test(name)) material.color.multiplyScalar(.6);
    else return;
    material.userData.worn = true;
  });
}
// a portrait light on close-ups (soft warm key from the side, cool fill, set lamps held down). false = off.
const LOOK_LIGHT = true;
const DIM = .45;
const fleets = {
  deck:{y:-1.05, at:[[-7,-5],[-10,-12],[-14,-2],[-9,-19],[-17,-9],[-12,3]]},
  quay:{y:-.95, at:[[7,-9],[10,-17],[8,-26],[15,-12],[13,-31],[19,-22]]},
  heights:{y:-1.7, at:[[-6,-9],[-2,-14],[4,-12],[8,-17],[-10,-15],[2,-22]]},
  market:{y:-1.05, at:[[7,-2],[9,-7],[11,1],[8,-11],[13,-5],[10,4]]},
};
// Where people still waiting to be taken off stand.
const waiting = {quay:[[-2.6,0,-22],[-1.9,0,-21.4],[2,0,-19]], heights:[[-2.4,0,.9],[2.3,0,-.9]]};

// What is held up to be looked at in each place (hold.js MOMENTS).
const PAPERS = {lane:['order', 'tag'], wheelhouse:['photo', 'order']};
const HANDS = ['lane', 'quay', 'wheelhouse', 'memory'];
// Where the camera goes to work on a thing, from the thing.
/** @type {Record<string, [number, number, number]>} */
const VIEWS = {lantern:[.55, .42, .8], poster:[.55, -.05, 1.35], engine:[.3, .42, .85], wheel:[.55, .3, 1.55], rope:[.75, .2, 1.25]};

// The night bag and what is in it, and the lantern on its own.
const tmpBox = new T.Vector3();
let scanned = null;
const nightBag = () => scanned ??= new GLTFLoader().loadAsync(new URL('../../assets/models/sets/vintage_suitcase/vintage_suitcase.gltf', import.meta.url).href)
  .then(g => g.scene).catch(() => null);
function delivery(quality, scan) {
  const group = new T.Group();
  const made = [];
  const mat = (color, roughness, metalness = 0) => {
    const m = new T.MeshStandardMaterial({color, roughness, metalness});
    made.push(m);
    return m;
  };
  const add = (geometry, material, x, y, z, into = group) => {
    made.push(geometry);
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  };
  const wood = mat(0x2a1a10, .75), brass = mat(0xb58a45, .38, .9);
  const paper = mat(0xbdb198, .9), red = mat(0x7d1f17, .5);
  add(new RoundedBoxGeometry(.9, .07, .55, 2, .012), wood, 0, -.035, 0);
  const bag = new T.Group();
  group.add(bag);
  // the night bag: a scanned leather case lying open-side up
  if (scan) {
    const size = new T.Box3().setFromObject(scan).getSize(new T.Vector3());
    const flip = size.y > size.z; // some scans stand on edge
    const laid = new T.Group();
    laid.add(scan);
    if (flip) laid.rotation.x = -Math.PI / 2;
    laid.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(laid), span = box.getSize(new T.Vector3());
    const fit = new T.Vector3(.48 / span.x, .1 / span.y, .34 / span.z);
    const holder = new T.Group();
    holder.add(laid);
    laid.position.sub(box.getCenter(tmpBox));
    holder.scale.copy(fit);
    holder.position.set(-.06, .05, -.02);
    bag.add(holder);
  }
  const pencil = add(new T.CylinderGeometry(.009, .009, .19, 6), red, -.2, .112, .05, bag);
  pencil.rotation.set(0, .5, Math.PI / 2);
  const keyRing = add(new T.TorusGeometry(.022, .006, 8, 20), brass, -.02, .108, .03, bag);
  keyRing.rotation.x = -Math.PI / 2;
  add(new T.BoxGeometry(.075, .01, .012), brass, .035, .108, .03, bag);
  add(new T.BoxGeometry(.012, .01, .03), brass, .068, .108, .045, bag);
  for (let i = 0; i < 4; i++) {
    add(new T.BoxGeometry(.17, .004, .11), paper, .1 + i * .012, .104 + i * .005, .1 - i * .006, bag).rotation.y = -.25 + i * .11;
  }
  const lantern = createLantern({quality});
  const box = new T.Box3().setFromObject(lantern.group), size = box.getSize(new T.Vector3());
  const scale = .34 / size.y;
  lantern.group.scale.setScalar(scale);
  lantern.group.position.set(.27, -box.min.y * scale, -.04);
  group.add(lantern.group);
  const marks = {
    pencil:[-.2, .12, .05], key:[0, .12, .03], lamp:[.27, .2, -.04], letters:[.13, .13, .1], lantern:[.27, .17, -.04],
  };
  return {
    group, bag,
    mark(name, target) { return group.localToWorld(target.set(...marks[name])); },
    dispose() { made.forEach(o => o.dispose()); lantern.dispose?.(); },
  };
}

export function createFilm(host, {quality = 'high'} = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'film';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  let renderer, lens;
  try {
    renderer = new T.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance'});
    renderer.autoClear = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    lens = createLens(renderer, {tonemap:'agx', grade:{saturation:1.05, gamma:.94}, ao:{intensity:1, radius:.5},
      bloom:{strength:.035, threshold:1.6}, grain:.035, vignette:.34});
    lens.setQuality(quality === 'high' ? 'high' : 'medium');
  } catch (error) {
    console.warn('Afterlight film unavailable', error);
    canvas.remove();
    return {ok:false, motion:false, show:() => false, black() {}, listen() {}, speak() {}, setActive() {}, setPaused() {},
      walk:() => null, pins() {}, consider() {}, preload() {}, prepare() {}, pressure() {}, flare() {}, faces:() => []};
  }

  const camera = new T.PerspectiveCamera(30, 2.39, .08, 600);
  const ray = new T.Raycaster();
  const sets = new Map();
  const events = new AbortController();
  let current = null, shot = null, token = 0, walking = null, pinned = null, face = null, shown = [];
  let active = true, paused = false, dead = false, tick = 0, previous = 0, time = 0, shotTime = 0;
  let line = {who:'', mood:'rain', length:0, at:0}, voice = null, voiceFor = null;
  let carried = inFrame(), squeeze = null, flare = null, ending = null;
  const tmp = new T.Vector3(), tmp2 = new T.Vector3(), lookAt = new T.Vector3();
  const warmer = new T.PerspectiveCamera(75, 2.39, .08, 600);

  const factory = () => import('./sets/index.js');

  function loadSet(name) {
    if (sets.has(name)) return sets.get(name);
    let made = (async () => {
      const data = await (await factory()).createSet(name, {renderer, quality});
      if (/^(wheelhouse|quay|deck)$/.test(name)) await applyBake(data, new URL('../../assets/bake/' + name + '/', import.meta.url).href, renderer); // only these have maps
      const scene = new T.Scene();
      scene.background = data.background ?? new T.Color(0x04090c);
      scene.fog = data.fog ?? null;
      scene.environment = data.environment ?? null;
      scene.environmentIntensity = data.envIntensity ?? .2;
      scene.add(data.group);
      const spot = (color, shadow) => {
        const light = new T.SpotLight(color, 0, 12, .75, .8, 2);
        light.castShadow = shadow;
        if (shadow) {
          light.shadow.mapSize.set(1024, 1024);
          light.shadow.bias = -.0004;
          light.shadow.normalBias = .02;
          light.shadow.camera.near = .2;
        }
        scene.add(light, light.target);
        return light;
      };
      const key = spot(0xffbd82, true), rim = spot(0x8db6dd, false);
      const flame = new T.PointLight(0xffbc7c, 0, 4, 2);
      scene.add(flame);
      const floor = data.walk?.floorY ?? 0;
      const anchor = id => {
        const a = data.anchors[id] ?? Object.values(data.anchors)[0];
        return {p:vec(a.p), yaw:a.yaw ?? 0};
      };
      let props = null;
      if (name === 'deck' || name === 'wheelhouse' || name === 'lane') {
        const scan = (await nightBag())?.clone(true);
        scan?.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
        props = delivery(quality, scan);
        const rest = anchor(name === 'deck' ? 'bench' : name === 'lane' ? 'bag' : 'table');
        props.group.position.copy(rest.p);
        if (rest.p.y < floor + .25) props.group.position.y = floor + .62;
        props.group.rotation.y = rest.yaw;
        props.bag.visible = name !== 'wheelhouse';
        scene.add(props.group);
      }
      const set = {name, data, scene, key, rim, flame, actors:{}, loading:{}, props, anchor, floor};
      if (LOOK_LIGHT) set.look = createLookLight(scene, {intensity:0, lite:true, color:0xf2ddc2});
      if (data.lean) key.castShadow = false; // the set's own lamp is the one caster
      set.papers = {};
      for (const kind of PAPERS[name] ?? []) {
        const sheet = set.papers[kind] = await makePaper({renderer, own:x => x}, kind);
        sheet.visible = false;
        scene.add(sheet);
        sheet.material.emissiveIntensity = .1;
      }
      if (name === 'wheelhouse') { // and where she keeps them: the photograph by the radio, the order on the chart table
        const photo = set.papers.photo.clone(), order = set.papers.order.clone();
        photo.position.copy(anchor('radio').p).add(tmp.set(-.1, .06, .2));
        photo.rotation.set(0, -Math.PI / 2 + .2, .04);
        order.position.copy(anchor('table').p).add(tmp.set(.04, .006, -.16));
        order.rotation.set(-Math.PI / 2, 0, .35);
        photo.visible = order.visible = true;
        scene.add(photo, order);
      }
      if (HANDS.includes(name)) {
        set.hand = await createHand(renderer).catch(error => (console.warn('Afterlight hand missing', error), null));
        if (set.hand) scene.add(set.hand.root);
      }
      if (name === 'quay' || name === 'wheelhouse') {
        const stuff = set.tackle = new T.Group();
        stuff.visible = false;
        if (name === 'quay') { // the mooring line
          const hemp = new T.MeshStandardMaterial({color:0xb59a6c, roughness:1, emissive:0x2a2014});
          // built with a real tube, so the shader it compiles is the one it is drawn with
          stuff.add(new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(), new T.Vector3(0, 1, 0)), 1, .016, 7), hemp));
          stuff.children[0].frustumCulled = false;
        } else { // the lantern going into its socket on the engine casing
          const lantern = createLantern({quality});
          const box = new T.Box3().setFromObject(lantern.group), size = box.getSize(new T.Vector3());
          lantern.group.scale.setScalar(.3 / size.y);
          lantern.group.position.y = -box.min.y * .3 / size.y;
          const iron = new T.MeshStandardMaterial({color:0x2b2a27, roughness:.55, metalness:.8});
          const casing = new T.Mesh(new RoundedBoxGeometry(.42, .16, .3, 3, .025), iron);
          casing.position.y = -.09;
          const collar = new T.Mesh(new T.TorusGeometry(.085, .016, 10, 40).rotateX(Math.PI / 2), new T.MeshStandardMaterial({color:0xa98445, roughness:.38, metalness:.9}));
          stuff.add(casing, collar, lantern.group);
          stuff.userData.lantern = lantern.group;
        }
        scene.add(stuff);
      }
      await compile(set);
      return set;
    })();
    if (borrow[name]) made = made.catch(error => {
      console.warn('Afterlight set unavailable', name, error);
      return loadSet(borrow[name]);
    });
    made.catch(error => {
      console.warn('Afterlight set failed', name, error);
      sets.delete(name);
    });
    sets.set(name, made);
    return made;
  }

  function person(set, who) {
    return set.loading[who] ??= (async () => {
      let actor;
      try { actor = await createActor(who); }
      catch (error) {
        console.warn('Afterlight person missing', who, error);
        actor = await createActor(who === 'oda' ? 'mara' : 'sil', {silhouette:true}).catch(() => null);
        if (!actor) return null;
      }
      actor.name = who;
      wardrobe(actor, set.name, who);
      actor.root.visible = false;
      set.actors[who] = actor;
      set.scene.add(actor.root);
      return actor;
    })();
  }

  // the set and people a scene opens on
  let upcoming = [], swept = null;
  function opening(node) {
    const row = endings[node.id], art = typeof node.art === 'string' ? node.art : '';
    const name = row ? row.set : openingPlace(node, 0) ?? setFor(node, art);
    return [name, row ? row.who.slice(0, 3) : castFor(name, art, node.lines.map(l => l[0]))];
  }

  /** At a new scene, free everyone neither it nor a scene that can follow it needs (65 MB each). */
  function sweep(current, cast) {
    const keep = new Set(cast.map(who => current.name + ' ' + who));
    for (const [name, people] of upcoming.map(opening)) for (const who of people) keep.add(name + ' ' + who);
    for (const made of sets.values()) made.then(set => {
      for (const [who, actor] of Object.entries(set.actors)) {
        if (keep.has(set.name + ' ' + who)) continue;
        actor.dispose();
        delete set.actors[who];
        delete set.loading[who];
      }
    }).catch(() => {});
  }

  // A light at zero still costs every pixel its whole shading, so the dark ones are dropped.
  // Both shader variants are built here (into a render target, as the lens draws), so a cut never compiles.
  const offscreen = new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType});
  // The two go on and off together: two variants to build, not four.
  function lamps(set, on = set.look?.key.intensity > 0 || set.flame.intensity > 0) {
    if (set.look) set.look.group.visible = on;
    set.flame.visible = on;
  }
  function compile(set) {
    if (!set.data.lean) return renderer.compileAsync(set.scene, camera);
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(offscreen);
    const done = [false, true].map(on => { lamps(set, on); return renderer.compileAsync(set.scene, camera); });
    renderer.setRenderTarget(target);
    lamps(set);
    return Promise.all(done);
  }

  /** One draw of everything a set can show, so the graphics card builds it now and not mid-scene:
      compiled programs still wait for their first draw, and that froze the page for up to 10 s. It runs
      only inside stage(), which is only awaited behind the title or a loading picture. */
  // AbortSignal's timer also runs under a test clock, which freezes frames and setTimeout alike
  const nextFrame = () => new Promise(done => { requestAnimationFrame(done); AbortSignal.timeout(100).addEventListener('abort', done); });
  // a software renderer (test servers) has no pipelines to build ahead, and takes minutes to draw them
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  const warmed = new WeakSet(); // someone new in a place already drawn warms only themselves
  async function warmDraw(set) {
    if (software) return;
    const drawn = [];
    set.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !warmed.has(o)) { warmed.add(o); drawn.push(o); } });
    const size = Math.max(1, Math.ceil(drawn.length / 24));
    for (let g = 0; g < drawn.length && !dead; g += size) {
      // everything below happens in one task, so no frame ever sees the set half hidden
      const first = set.anchor(Object.keys(set.data.anchors)[0]).p;
      warmer.position.copy(first).add(tmp.set(.5, 2.2, 3.5));
      warmer.lookAt(first);
      set.data.update?.(time, 0, warmer);
      const group = new Set(drawn.slice(g, g + size)), was = new Map();
      const show = (o, on) => { if (!was.has(o)) was.set(o, [o.visible, o.frustumCulled]); o.visible = on; };
      for (const o of drawn) show(o, false);
      for (const o of group) {
        show(o, true);
        o.frustumCulled = false;
        for (let up = o.parent; up && up !== set.scene; up = up.parent) if (up !== set.look?.group) show(up, true);
      }
      for (const on of set.data.lean ? [true, false] : [false]) {
        if (set.data.lean) lamps(set, on);
        lens.render(set.scene, warmer, null, null, 0);
      }
      for (const [o, [visible, culled]] of was) { o.visible = visible; o.frustumCulled = culled; }
      if (set.data.lean) lamps(set);
      // drawn over in the same task, so only the current set is ever seen (behind a cover nobody looks)
      if (current && !host.querySelector(':scope > .world-loading.cover:not(.held)')) lens.render(current.scene, camera, null, null, 0);
      await nextFrame();
    }
  }

  /** The set, with everyone in `cast` loaded and their shaders compiled. */
  // one at a time: two builds of the same place would let one of them finish, and draw, after it is on screen
  let building = Promise.resolve();
  const builtPlaces = new Set();
  function stage(name, cast) {
    const run = building.then(() => build(name, cast));
    building = run.catch(() => {});
    return run;
  }
  async function build(name, cast) {
    const set = await loadSet(name);
    const fresh = cast.some(who => !set.actors[who]);
    await Promise.all(cast.map(who => person(set, who)));
    if (fresh) await compile(set);
    if (fresh || !set.warmed) { await warmDraw(set); set.warmed = true; }
    builtPlaces.add(name);
    return set;
  }

  function place(set, cast, art) {
    for (const [who, actor] of Object.entries(set.actors)) actor.root.visible = cast.includes(who);
    const marks = new Map(), taken = [];
    const {anchors, walk} = set.data;
    for (const who of cast) {
      let id = spots[set.name]?.[who] ?? (anchors[who] ? who : null);
      if (set.name === 'wheelhouse' && who === 'mara' && /^radio|teo|^spire/.test(art)) id = 'mara_radio';
      if (set.name === 'wheelhouse' && who === 'ines' && marks.get('mara') === 'mara_radio') id = 'mara_door';
      let spot = id && anchors[id] ? set.anchor(id) : null;
      if (!spot) {
        const base = taken[0] ?? set.anchor(anchors.mara ? 'mara' : Object.keys(anchors)[0]);
        const f = tmp.set(Math.sin(base.yaw), 0, Math.cos(base.yaw));
        const beside = [[1.2, .1], [1, .8], [1, -.8], [0, 1], [0, -1], [-1, .5]].map(([ahead, right]) =>
          base.p.clone().add(new T.Vector3(f.x * ahead + f.z * right, 0, f.z * ahead - f.x * right)));
        const p = taken.length ? beside.find(q => (!walk?.polygon || canStand(walk, q.x, q.z)) &&
          taken.every(t => t.p.distanceTo(q) > .7)) ?? beside[0] : base.p.clone();
        spot = {p, yaw:base.yaw};
      }
      marks.set(who, id);
      taken.push({...spot, who});
    }
    // two or three people face one another; one keeps the anchor's facing
    for (const {who, p, yaw} of taken) {
      const others = taken.filter(o => o.who !== who);
      let turn = yaw;
      if (others.length) {
        const c = others.reduce((sum, o) => sum.add(o.p), new T.Vector3()).divideScalar(others.length);
        if (Math.hypot(c.x - p.x, c.z - p.z) > .2) turn = Math.atan2(c.x - p.x, c.z - p.z);
      }
      set.actors[who]?.place(p, turn);
    }
  }

  // What you carried stays in frame (state.js): distance, the ledger, the fleet, the ones left behind.
  function carry(set, water) {
    const mara = set.actors.mara;
    for (const [who, dist, turn] of [['sil', carried.silDist, carried.silTurn], ['teo', carried.teoDist, carried.teoDist > 0 ? .7 : 0],
      ['ines', carried.inesDist, carried.inesDist > 0 ? .7 : 0]]) {
      const actor = set.actors[who];
      if (!actor?.root.visible || !mara?.root.visible) continue;
      actor.root.position.addScaledVector(flat(tmp.subVectors(actor.root.position, mara.root.position)), dist);
      actor.root.rotation.y += turn;
    }
    set.data.ledger?.(carried.ledger);
    if (mara) {
      set.book ??= (() => {
        const book = new T.Mesh(new RoundedBoxGeometry(.035, .17, .12, 2, .008),
          new T.MeshStandardMaterial({color:0x7d1f17, roughness:.6}));
        book.position.set(.19, .95, .03);
        mara.root.add(book);
        return book;
      })();
      mara.root.add(set.book); // she may have been freed and loaded again
      set.book.visible = carried.ledger;
    }
    const fleet = fleets[set.name];
    if (fleet && carried.boats && !set.fleet) {
      set.fleet = new T.Group();
      const glass = new T.MeshBasicMaterial({color:new T.Color(0xffb266).multiplyScalar(3)});
      const hull = new T.MeshStandardMaterial({color:0x15100c, roughness:.8});
      const bulb = new T.SphereGeometry(.07, 10, 8), shell = new RoundedBoxGeometry(1.5, .28, .55, 2, .12);
      for (const [x, z] of fleet.at.slice(0, carried.boats)) {
        const lamp = new T.Mesh(bulb, glass), boat = new T.Mesh(shell, hull);
        lamp.position.set(x, fleet.y + .35, z);
        boat.position.set(x + .3, fleet.y - .05, z);
        set.fleet.add(lamp, boat);
      }
      set.scene.add(set.fleet);
    }
    if (set.fleet) { set.fleet.visible = Boolean(carried.boats); set.fleet.position.y = set.name === 'deck' ? 0 : water; } // the deck stays put; the shore sinks
    if (waiting[set.name] && carried.waiting && !set.waiting) {
      set.waiting = new T.Group();
      set.scene.add(set.waiting);
      for (const [i, p] of waiting[set.name].entries()) {
        createActor(['spare', 'sil', 'ines'][i], {silhouette:true}).then(actor => {
          actor.place(vec(p), i * 2.3);
          actor.update(.001, {still:true});
          set.waiting.add(actor.root);
        }).catch(error => console.warn('Afterlight waiting figure', error));
      }
    }
    if (set.waiting) set.waiting.visible = carried.waiting;
  }

  function dropEnding() {
    ending?.forEach(prop => { prop.removeFromParent(); prop.userData.dispose(); });
    ending = null;
  }

  /** The last picture of an ending: one object, one light on it, one move (endings.js). */
  function stageEnding(set, row, cast) {
    const prop = makeProp(row.prop.kind, row.prop.color, row.prop.count);
    const big = prop.userData.radius > .4;
    const {anchors} = set.data;
    const person = set.actors[cast[0]]?.root;
    const P = !big && (anchors.table || anchors.bench) ? set.anchor(anchors.table ? 'table' : 'bench').p
      : set.name === 'quay' ? set.anchor('gangway').p.clone().add(tmp.set(-.9, 0, 1.4))
        : person.position.clone().add(tmp.set(Math.sin(person.rotation.y) * .9, 0, Math.cos(person.rotation.y) * .9));
    prop.position.copy(P);
    set.scene.add(prop);
    ending = [prop];
    const f = framing(row.framing, P, prop.userData.radius);
    if (f.door) {
      const door = makeProp('doorway', 0x3a2c20);
      door.position.fromArray(f.door.p);
      door.scale.setScalar(f.door.s);
      set.scene.add(door);
      ending.push(door);
    }
    // indoors there is no port to crane out over: rise a little and stay on the object
    if (row.framing === 'crane' && !['quay', 'deck', 'heights', 'market'].includes(set.name)) {
      f.to = {p:[f.from.p[0], f.from.p[1] + .7, f.from.p[2]], at:f.from.at};
    }
    // keep the camera this side of the walls (measured from the object, not from a far view)
    const on = vec(f.from.at);
    for (const end of [f.from, f.to]) {
      const from = vec(end.p), distance = on.distanceTo(from);
      const free = clear(set, on, from);
      if (free < distance) end.p = from.sub(on).setLength(Math.max(.5, free)).add(on).toArray();
    }
    // the object is the subject: anyone standing between it and the lens steps out of the picture
    for (const who of cast) {
      const root = set.actors[who]?.root;
      if (!root) continue;
      const blocks = [f.from, f.to].some(end => {
        const x = end.p[0] - P.x, z = end.p[2] - P.z, length = x * x + z * z || 1;
        const t = ((root.position.x - P.x) * x + (root.position.z - P.z) * z) / length;
        return t > .1 && t < 1.3 && Math.hypot(root.position.x - P.x - x * t, root.position.z - P.z - z * t) < .42;
      });
      if (blocks || row.alone || !shows(set, f, who)) root.visible = false;
    }
    if (row.noCrowd) set.data.group.traverse(o => { if (o.name === 'crowd') o.visible = false; });
    // where asked, the crane starts far enough along that every head is in from the first frame
    const kept = !row.whole ? [] : cast.filter(who => set.actors[who]?.root.visible);
    for (let i = 0; i < 4 && !kept.every(who => shows(set, {...f, to:f.from}, who)); i++)
      f.from = {...f.from, p:f.from.p.map((n, k) => n + (f.to.p[k] - n) / (4 - i))};
    light(set, tmp2.copy(P).setY(P.y + prop.userData.height / 2).clone(), new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), .55);
    return {move:f, fov:f.fov, aperture:.7, lamp:{p:P.clone().add(tmp.set(.45, prop.userData.height + .4, .35)), power:.9}, fill:{at:P.clone(), from:vec(f.from.p)}};
  }

  /** Does the camera a move ends on still see the person speaking? */
  function shows(set, m, who) {
    const actor = set.actors[who];
    if (!actor?.root.visible || m.hide?.includes(who)) return true;
    const head = actor.head(new T.Vector3()), from = vec(m.to.p);
    camera.position.copy(from);
    camera.fov = m.fov;
    camera.lookAt(vec(m.to.at));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const at = head.clone().project(camera);
    return Math.abs(at.x) < .9 && Math.abs(at.y) < .9 && at.z < 1 && clear(set, head, from) >= head.distanceTo(from) - .2;
  }

  /** A hand-set camera (moves.js) for one line. */
  function stageMove(set, m) {
    for (const who of m.hide ?? []) if (set.actors[who]) set.actors[who].root.visible = false;
    for (const [who, yaw] of Object.entries(m.turn ?? {})) if (set.actors[who]) set.actors[who].root.rotation.y = yaw;
    set.data.hold?.(m.wheel ?? null);
    const at = vec(m.to.at);
    const face = flat(vec(m.to.p).sub(at));
    const side = new T.Vector3().crossVectors(UP, face).normalize();
    if (m.lantern) set.key.intensity = set.rim.intensity = 0;
    else if (set.name === 'memory') { // gate light behind, a low soft fill so skin and cloth read
      set.key.position.copy(vec(m.to.p)).add(tmp.set(-.8, .5, 0));
      set.key.target.position.copy(at);
      set.key.intensity = 4;
      set.rim.position.copy(at).addScaledVector(face, -1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(at);
      set.rim.intensity = 18;
    } else light(set, at, face, side, .9);
    return {move:m, fov:m.fov, aperture:.7};
  }

  /** Mara's own eyes on the person she was choosing about (kept.js). */
  function stageEyes(set, on) {
    const mara = set.actors.mara;
    const pos = mara ? mara.head(new T.Vector3()) : vec([0, 1.55, 1.4]);
    const who = set.actors[on];
    let target;
    if (who?.root.visible) target = who.head(new T.Vector3());
    else {
      target = set.props ? set.props.mark('lamp', new T.Vector3()) : set.anchor('table').p.clone();
      pos.copy(target).add(tmp.set(.25, .35, .8));
    }
    if (mara) mara.root.visible = false;
    light(set, target, flat(pos.clone().sub(target)), new T.Vector3(1, 0, 0), .8);
    return {pos, target, fov:52, aperture:.6, focus:pos.distanceTo(target)};
  }

  // How far the camera can stand before something in the set is in the way.
  function clear(set, from, to) {
    const distance = from.distanceTo(to);
    ray.set(from, tmp2.subVectors(to, from).normalize());
    ray.far = distance;
    ray.camera = camera;
    const hit = ray.intersectObject(set.data.group, true)
      .find(h => {
        const mesh = /** @type {any} */ (h.object);
        return mesh.isMesh && h.distance > .12 && !mesh.material?.transparent && mesh.visible;
      });
    return hit ? hit.distance - .1 : distance;
  }

  function light(set, subject, face, side, strength = 1) {
    const {key, rim} = set;
    key.position.copy(subject).addScaledVector(face, .9).addScaledVector(side, -1.05).addScaledVector(UP, .55);
    key.target.position.copy(subject).addScaledVector(UP, -.15);
    // soft key, strong rim: the edge of the head carries the shape, not the skin
    key.intensity = 5 * strength;
    rim.position.copy(subject).addScaledVector(face, -1).addScaledVector(side, -.55).addScaledVector(UP, .65);
    rim.target.position.copy(subject).addScaledVector(UP, -.2);
    rim.intensity = 13 * strength;
  }

  // One setup from the shot list, as camera position, target and lens.
  function frame(set, want, cast) {
    const mark = set.name === 'memory' && gate[want.key];
    if (mark) { // nine years ago: real people, the gate light behind them
      const [from, to, fov] = mark;
      const pos = vec(from), target = vec(to);
      set.key.position.copy(pos).add(tmp.set(-.8, .5, 0)); // a low soft fill so skin and cloth read
      set.key.target.position.copy(target);
      set.key.intensity = 4;
      set.rim.position.copy(target).addScaledVector(flat(target.clone().sub(pos)), 1.6).add(tmp.set(.6, 1.8, 0));
      set.rim.target.position.copy(target);
      set.rim.intensity = 18;
      return {pos, target, fov, aperture:.5, focus:pos.distanceTo(target)};
    }
    // no lantern on a table here: a close-up of whoever carries it, not their coat
    if (want.kind === 'insert' && want.on === 'lantern' && !set.props && !set.data.anchors.lantern) {
      want = {kind:'cu', on:cast.includes('mara') ? 'mara' : cast[0]};
    }
    // a hand on its own reads as a coat with no head: show the person
    if (want.kind === 'insert' && want.on === 'hands') want = {kind:'cu', on:cast.includes('sil') ? 'sil' : cast[0]};
    if (want.on === 'radio') for (const name of cast) if (set.actors[name]) set.actors[name].root.visible = false;
    const who = set.actors[want.on] ?? set.actors[cast[0]];
    const otherName = cast.find(n => n !== who.name);
    const other = otherName ? set.actors[otherName] : null;
    const A = who.head(new T.Vector3());
    const B = other ? other.head(new T.Vector3())
      : A.clone().add(tmp.set(Math.sin(who.root.rotation.y), 0, Math.cos(who.root.rotation.y)).multiplyScalar(1.6));
    const face = flat(B.clone().sub(A));
    // one side of the line for every angle, so eyelines never cross
    const first = set.actors[cast[0]], second = set.actors[cast[1]];
    const axis = first && second ? flat(second.root.position.clone().sub(first.root.position)) : face;
    const side = new T.Vector3().crossVectors(UP, axis).normalize();
    const pos = new T.Vector3(), target = new T.Vector3();
    let fov, aperture = 0, subject = A, subjectFace = face, strength = 1;
    const at = (from, ...parts) => {
      pos.copy(from);
      for (const [v, k] of parts) pos.addScaledVector(v, k);
    };
    // the other rooms turn her to the other side from one scene to the next
    if (set.flip) side.negate();
    if (want.kind === 'signature') {
      const [from, to, angle] = SIGNATURE[set.name];
      pos.copy(vec(from)); target.copy(vec(to));
      light(set, A, flat(pos.clone().sub(A)), side, 1);
      return {pos, target, fov:angle, aperture:.25, focus:pos.distanceTo(A), fill:{at:A.clone(), from:pos.clone()}};
    }
    if (want.kind === 'cu' || want.kind === 'profile') {
      // three quarters or profile: never a face straight down the lens
      // medium close, never tighter: head and shoulders with the port behind
      const angle = want.kind === 'profile' ? 1.4 : 1.08;
      at(A, [face, Math.cos(angle) * 2.35], [side, Math.sin(angle) * 2.35], [UP, .04]);
      target.copy(A).addScaledVector(face, .45).addScaledVector(UP, -.13); // her on a third, looking into the frame
      fov = 24; aperture = .8;
    } else if (want.kind === 'ots') {
      // behind the listener's shoulder, on the speaker
      at(B, [face, 1.1], [side, 1.15], [UP, .14]);
      target.copy(A).addScaledVector(side, .05).addScaledVector(UP, -.25);
      subjectFace = face;
      fov = 29; aperture = .7;
    } else if (want.kind === 'choose') {
      // the speaker alone, three quarters, in the middle third: the answers hang either side.
      // She turns 25 degrees toward us, so the face is not lost over the edge of the picture.
      const turned = face.clone().multiplyScalar(Math.cos(.44)).addScaledVector(side, Math.sin(.44));
      who.root.rotation.y = Math.atan2(turned.x, turned.z);
      who.root.updateMatrixWorld(true);
      who.head(A);
      subjectFace = turned;
      at(A, [face, Math.cos(.75) * 1.9], [side, Math.sin(.75) * 1.9], [UP, .05]);
      target.copy(A).addScaledVector(UP, -.14);
      fov = 24; aperture = .9;
    } else if (want.kind === 'tight') {
      at(A, [face, Math.cos(.85) * 1.35], [side, Math.sin(.85) * 1.35], [UP, .02]);
      target.copy(A).addScaledVector(face, .07).addScaledVector(UP, -.07);
      fov = 22; aperture = .9;
    } else if (want.kind === 'insert') {
      const radio = want.on === 'radio';
      const holder = set.actors[cast.includes('sil') && want.on === 'hands' ? 'sil' : cast[0]];
      if (want.on === 'lantern' && set.props) set.props.mark('lamp', target);
      else if (set.data.anchors[want.on]) target.copy(set.anchor(want.on).p);
      else holder.hand(target);
      if (want.on === 'water' || want.on === 'wheel') {
        at(target, [side, 1.7], [face, .4], [UP, want.on === 'water' ? .75 : .25]);
        fov = 34;
      } else {
        at(target, [side, .72], [face, .3], [UP, radio ? .14 : .42]);
        fov = 28;
      }
      subject = target.clone();
      aperture = 1.1; strength = .45;
    } else if (want.kind === 'bag') {
      set.props.mark('key', target);
      const toward = tmp.set(Math.sin(set.props.group.rotation.y), 0, Math.cos(set.props.group.rotation.y));
      at(target, [toward, .72], [UP, .62]);
      target.addScaledVector(UP, -.02);
      subject = target.clone(); subjectFace = toward.clone(); fov = 30; strength = .4;
    } else {
      const middle = A.clone().lerp(B, .5);
      const wide = want.kind === 'wide';
      at(middle, [side, wide ? 4.4 : 2.9], [face, wide ? -1.5 : 0], [UP, wide ? .45 : -.05]);
      target.copy(middle).addScaledVector(UP, wide ? -.45 : -.22);
      subject = middle;
      fov = wide ? 36 : 30;
    }
    // if the set is in the way, try the mirror side, else come closer
    const distance = pos.distanceTo(target);
    let free = clear(set, target, pos);
    if (free < distance) {
      const mirrored = pos.clone().sub(target);
      mirrored.addScaledVector(side, -2 * mirrored.dot(side)).add(target);
      const other2 = clear(set, target, mirrored);
      if (other2 >= distance) { pos.copy(mirrored); side.negate(); }
      else pos.sub(target).setLength(Math.max(.55, free)).add(target);
    }
    light(set, subject, subjectFace, side, strength);
    const look = ['cu', 'profile', 'ots', 'choose', 'tight'].includes(want.kind) ? subject.clone() : null;
    // wider shots still get a soft light on the face that matters
    const fill = !look && ['two', 'wide'].includes(want.kind) ? {at:subject.clone(), from:pos.clone()} : undefined;
    return {pos, target, fov, aperture, look, fill, front:subjectFace.clone(), kind:want.kind, focus:pos.distanceTo(want.kind === 'ots' ? A : target)};
  }

  // From the quay, the Quince and her skipper to the right of the title.
  function titleShot(set) {
    const sil = set.actors.sil.head(new T.Vector3());
    const goal = set.anchor('gangway').p;
    const pos = goal.clone().add(tmp.set(-.9, 1.9, 9.5));
    const target = sil.clone().add(tmp.set(-2.6, .1, 0));
    light(set, sil, flat(pos.clone().sub(sil)), new T.Vector3(1, 0, 0), 1.3);
    return {pos, target, fov:34, aperture:.25, focus:pos.distanceTo(sil)};
  }

  /** Someone whose head is outside the picture stands there as a headless body: out they go, unless they are
   *  speaking or are the shoulder an over-the-shoulder shot looks past. Never everyone. */
  let unseen = [];
  function unbehead(set, cast, speaker) {
    const views = shot.move ? [shot.move.from, shot.move.to].map(v => [vec(v.p), vec(v.at)]) : [[shot.pos, shot.target]];
    const there = cast.map(who => [who, set.actors[who]]).filter(([, actor]) => actor?.root.visible);
    const heads = new Map(there.map(([who, actor]) => [who, actor.head(new T.Vector3())]));
    const framed = who => views.some(([from, at]) => {
      camera.position.copy(from);
      camera.lookAt(at);
      camera.updateMatrixWorld();
      const p = heads.get(who).clone().project(camera);
      return Math.abs(p.x) < .98 && Math.abs(p.y) < .98 && p.z < 1;
    });
    const shoulder = shot.kind !== 'ots' ? null : there.filter(([who]) => who !== speaker)
      .sort((a, b) => heads.get(a[0]).distanceTo(views[0][0]) - heads.get(b[0]).distanceTo(views[0][0]))[0]?.[0];
    const out = there.filter(([who]) => who !== speaker && who !== shoulder && !framed(who));
    if (out.length === there.length) return [];
    for (const [, actor] of out) actor.root.visible = false;
    return out.map(([, actor]) => actor);
  }

  function cut(set, next) {
    // faces in close-up are never drawn under 85 percent
    size(/^(cu|ots|tight|profile|choose)$/.test(next.kind) || next.fov < 32 ? Math.min(wanted, 1) : wanted);
    shot = next;
    shotTime = 0;
    // on a face, or filling an ending's object so it never sits in the dark; otherwise parked unlit
    const lit = next.look ?? next.fill?.at;
    if (set.look) {
      const toward = lit ? tmp.copy(next.fill?.from ?? next.pos).sub(lit) : UP;
      // the key comes from the side the face is turned to, so the hairline falls away into shade
      const yaw = Math.atan2(toward.x, toward.z), lights = a => Math.sin(a) * (next.front?.x ?? 0) + Math.cos(a) * (next.front?.z ?? 0);
      set.look.aim(lit ?? UP, toward, next.kind === 'choose' ? 1.3 : next.look ? .9 : next.fill ? .6 : 0, lights(yaw - .98) > lights(yaw + .98) ? -1 : 1);
      set.look.key.color.set(next.kind === 'choose' ? 0xffc27a : 0xf2ddc2);
      // while choosing, the key is the lantern's: warm, low, from the left of the picture
      if (next.kind === 'choose') set.look.key.position.copy(lit).addScaledVector(toward.normalize(), .8)
        .add(tmp.set(-toward.z, 0, toward.x).multiplyScalar(.75)).add(tmp.set(0, -.3, 0));
    }
    // and the lamp behind her is only an edge of warm light
    set.rimColor ??= set.rim.color.clone();
    set.rim.color.copy(set.rimColor);
    if (next.kind === 'choose') {
      set.rim.color.set(0xffb066);
      set.rim.position.copy(next.look).addScaledVector(flat(tmp.copy(next.pos).sub(next.look)), -1).add(tmp.set(0, .55, 0));
      set.rim.target.position.copy(next.look);
    }
    if (next.look) { set.key.intensity *= .35; set.rim.intensity = next.kind === 'choose' ? 14 : set.rim.intensity * DIM; }
    canvas.dataset.cam = [next.pos, next.target].map(v => v?.toArray().map(n => +n.toFixed(2)).join()).join(' ');
    camera.fov = next.fov;
    camera.updateProjectionMatrix();
    if (!next.move) lens.set({dof:next.aperture ? {focus:next.focus, aperture:next.aperture * SOFT} : null});
  }

  // A slow machine draws fewer pixels: 85 then 72 percent after half a second over budget. The size
  // only changes on a cut, where it cannot be seen happening, and the grain covers the rest.
  const SIZES = [1, .85, .72];
  let step = 0, wanted = 0, mean = 0, slowFor = 0, settling = 0;
  function pace(gap) {
    if (gap > .25) return; // a stall (loading, a hidden tab) is not the frame rate
    if (settling > 0) { settling -= gap; return; } // nor are the first seconds in a place
    mean += ((gap > .0205 ? 1 : 0) - mean) * .05; // the share of late frames: over a tenth means p95 past 20 ms
    slowFor = mean > .1 ? slowFor + gap : 0; // one step to 85 percent; 72 only when that still misses
    if (slowFor > .5 && wanted < SIZES.length - 1) { wanted++; slowFor = 0; mean = 0; }
  }
  function size(to) {
    if (to === step) return;
    step = to;
    canvas.dataset.scale = String(SIZES[to]);
    resize();
  }

  function resize() {
    if (dead) return;
    const width = Math.max(1, host.clientWidth), full = Math.max(1, host.clientHeight);
    const height = walking ? full : Math.min(full, Math.round(width / 2.39 > full * .55 ? width / 2.39 : full));
    canvas.style.top = Math.round((full - height) / 2) + 'px';
    canvas.style.height = height + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.25 : 1,
      Math.sqrt((quality === 'high' ? 1_200_000 : 800_000) / (width * height))) * SIZES[step];
    renderer.setSize(Math.round(width * dpr), Math.round(height * dpr), false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const viewport = new ResizeObserver(resize);
  viewport.observe(host);

  function mouth(who) {
    if (who !== line.who) return 0;
    if (voice && voiceFor === line.key) {
      const {audio, env} = voice;
      return env && !audio.paused && !audio.ended ? env[Math.floor(audio.currentTime * 60)] || 0 : 0;
    }
    const t = time - line.at;
    return t < line.length ? Math.max(0, Math.sin(t * 11) * .3 + Math.sin(t * 4.7) * .2 + .2) : 0;
  }

  const speech = who => who === line.who && voiceFor === line.key && voice?.lips && !voice.audio.paused && !voice.audio.ended
    ? {track:voice.lips, time:voice.audio.currentTime} : null;

  function express(actor, {brow = 0, smile = 0, frown = 0}) {
    const values = {browUp:Math.max(0, brow), browDown:Math.max(0, -brow), smile, frown};
    actor.root.traverse((/** @type {any} */ mesh) => {
      for (const [key, value] of Object.entries(values)) {
        const i = mesh.morphTargetDictionary?.[key];
        if (i !== undefined) mesh.morphTargetInfluences[i] = value;
      }
    });
  }

  const chin = new T.Vector3();
  function draw(now) {
    if (dead) return;
    tick = 0;
    if (!active || paused || !current) return;
    tick = requestAnimationFrame(draw);
    const gap = previous ? (now - previous) / 1000 : 1 / 60;
    if (previous && gap < 1 / 62) return;
    previous = now;
    pace(gap);
    const dt = Math.min(.05, gap);
    time += dt;
    shotTime += dt;
    const set = current;
    walking?.update(set, dt);
    const speaking = set.actors[line.who]?.root.visible ? set.actors[line.who] : null;
    for (const [who, actor] of Object.entries(set.actors)) {
      if (!actor.root.visible) continue;
      let look = null;
      if (speaking && speaking !== actor) look = speaking.head(lookAt);
      else {
        const other = Object.values(set.actors).find(a => a !== actor && (a.root.visible || unseen.includes(a)));
        if (other && (!walking || other.root.position.distanceTo(actor.root.position) < 3)) look = other.head(lookAt);
      }
      // turned toward us while chosen about: eyes follow the turn, not the person beside
      if (shot?.kind === 'choose' && actor === speaking) {
        // ...and go from one answer to the other
        const yaw = actor.root.rotation.y, aside = Math.floor(time / 1.5) % 2 ? .6 : -.6;
        look = actor.head(lookAt);
        look.x += Math.sin(yaw) * 1.5 + Math.cos(yaw) * aside;
        look.z += Math.cos(yaw) * 1.5 - Math.sin(yaw) * aside;
      }
      const weighed = face?.on === who;
      if (weighed && face.eyesDown) {
        look = actor.head(lookAt);
        look.x += Math.sin(actor.root.rotation.y);
        look.z += Math.cos(actor.root.rotation.y);
        look.y -= .55;
      }
      // close in, a chin dropped past fifteen degrees hides the eyes behind the hairline
      if (look && shot?.look && !walking) {
        const own = actor.head(chin);
        look.y = Math.max(look.y, own.y - .27 * Math.hypot(look.x - own.x, look.z - own.z));
      }
      actor.update(dt, {look, mouth:mouth(who), mood:line.mood, speech:speech(who)});
      if (weighed) express(actor, face);
    }
    const sway = api.motion ? 1 : 0;
    const move = !walking && shot?.move;
    if (move) {
      const t = Math.min(1, shotTime / move.secs), k = sway ? t * t * (3 - 2 * t) : 1;
      camera.position.fromArray(move.from.p).lerp(tmp.fromArray(move.to.p), k);
      lookAt.fromArray(move.from.at).lerp(tmp.fromArray(move.to.at), k);
      if (move.hand) {
        camera.position.x += (Math.sin(time * 1.7) * .006 + Math.sin(time * 3.9) * .002) * sway;
        camera.position.y += Math.sin(time * 2.3) * .005 * sway;
      }
      camera.lookAt(lookAt);
      lens.set({dof:{focus:camera.position.distanceTo(lookAt), aperture:shot.aperture * SOFT}});
    } else if (!walking && shot) {
      // slow push-in and a breathing, hand-held frame; still for reduced motion
      const k = Math.min(1, shotTime / 11);
      let push = .085 * k * (2 - k) * sway;
      if (squeeze && sway) push += squeeze.push / Math.max(1, shot.focus);
      camera.position.lerpVectors(shot.pos, shot.target, push);
      camera.position.x += (Math.sin(time * .83) * .004 + Math.sin(time * 2.1) * .0016) * sway;
      camera.position.y += Math.sin(time * 1.55) * .0032 * sway;
      camera.position.z += Math.sin(time * .61) * .0035 * sway;
      camera.lookAt(tmp.copy(shot.target).addScaledVector(UP, Math.sin(time * 1.07) * .003 * sway));
    }
    let power = 0;
    if (shot?.lamp && !walking) { set.flame.position.copy(shot.lamp.p); power = shot.lamp.power; }
    else if (set.props) { set.props.mark('lamp', set.flame.position).y += .02; power = .55; }
    set.flame.distance = 4;
    if (move && move.lantern) { power = 1.65; set.flame.distance = 5; }
    // a lantern already played gutters; a knock makes it stand up
    power *= carried.lantern * (squeeze?.flame ?? 1);
    if (carried.lantern < 1) power *= 1 + .25 * Math.sin(time * 13) * Math.sin(time * 3.1);
    if (flare) {
      const since = time - flare.at, beats = Math.min(flare.count, Math.floor(since / .45) + 1);
      power *= 1 + flare.add * beats * Math.max(0, 1 - Math.max(0, since - .45 * flare.count) / 1.5);
    }
    // the wheelhouse lamp hangs over their heads and put a white shine on both crowns: always half there
    const dim = current.name === 'wheelhouse' || (shot?.look && !walking) ? DIM : 1;
    set.flame.intensity = power * dim * (1 + Math.sin(time * 9.7) * .05 + Math.sin(time * 23) * .03);
    set.data.update?.(time, dt, camera);
    if (!walking) acting(current, dt);
    // update() sets every practical from its base each frame, so this does not compound
    if (dim < 1) for (const {light:lamp} of set.data.practicals ?? []) if (lamp) lamp.intensity *= dim;
    // the wheelhouse's own warm key at full strength burned nose tips and lips orange in close-ups
    const own = set.data.closeKey;
    if (own) own.light.intensity = own.base * (dim < 1 ? .6 : 1);
    // the gate nine years ago is silhouettes; lift it so it never reads as an empty black card
    renderer.toneMappingExposure = (set.data.exposure ?? 1) * (set.name === 'memory' ? 1.3 : shot?.look && !walking ? .9 : 1);
    if (set.data.lean) lamps(set);
    lens.render(set.scene, camera, null, null, dt);
    pinned?.();
  }
  // --- playing: the thing being worked on (hold.js draws the verb, this moves the picture and the world)
  let act = null;
  const spot = new T.Vector3(), from = new T.Vector3(), aimed = new T.Vector3();
  const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

  function thing(set, target, out) {
    if (target === 'engine') return out.copy(set.anchor('sil_helm').p).add(tmp.set(.5, .9, -.3));
    if (target === 'lantern' && set.data.lantern) return set.data.lantern.getWorldPosition(out).add(tmp.set(0, .17, 0));
    if (target === 'lantern' && set.props) return set.props.mark('lamp', out);
    if (set.data.anchors[target]) return out.copy(set.anchor(target).p);
    const who = set.actors[line.who]?.root.visible ? set.actors[line.who] : Object.values(set.actors).find(a => a.root.visible);
    return who ? who.head(out) : out.set(0, 1.3, -1);
  }

  function acting(set, dt) {
    if (!act) return;
    if (act.set !== set) { act.set = set; act.fov = camera.fov; }
    // your own hand on your own thing: nobody stands between
    if (!act.offer && VIEWS[act.target] && act.world !== 'together') for (const a of Object.values(set.actors)) a.root.visible = false;
    const {target, world, paper, kind} = act;
    act.age += dt;
    act.shown += (act.p - act.shown) * Math.min(1, dt * 12);
    const k = act.shown, come = api.motion ? smooth(act.age / .9) : 1;
    if (!act.offer && VIEWS[target]) {
      thing(set, target, spot);
      from.copy(spot).add(tmp.fromArray(world === 'together' ? [0, .35, 2.7] : VIEWS[target]));
      camera.position.lerp(from, come);
      aimed.copy(lookAt.copy(spot)).sub(camera.position).normalize();
      camera.getWorldDirection(tmp);
      camera.lookAt(tmp.lerp(aimed, come).add(camera.position));
      camera.fov = T.MathUtils.lerp(act.fov, 34, come);
      lens.set({dof:{focus:camera.position.distanceTo(spot), aperture:.25}});
    } else if (kind === 'look' && !paper) { // lean in and look
      thing(set, target, spot);
      camera.getWorldDirection(aimed);
      tmp.copy(spot).sub(camera.position).normalize();
      camera.lookAt(aimed.lerp(tmp, smooth(k * 2) * .8).add(camera.position));
      camera.fov = act.fov * (1 - .28 * smooth(k * 1.6));
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    let held = false;
    if (paper && set.papers[paper]) { // up into the light, in your hand
      const sheet = set.papers[paper], height = sheet.geometry.parameters.height;
      const far = height / (1.25 * tan), up = smooth(Math.max(k * 1.8, act.age / 1.2));
      sheet.visible = true;
      sheet.quaternion.copy(camera.quaternion);
      sheet.rotateX(-.12);
      sheet.rotateZ(.045);
      sheet.position.set(.12 * far * tan, (-.05 - 1.6 * (1 - up)) * far * tan, -far).applyMatrix4(camera.matrixWorld);
      sheet.material.emissiveIntensity = .22;
      spot.set(sheet.geometry.parameters.width * .34, -height * .36, .01).applyQuaternion(sheet.quaternion).add(sheet.position);
      held = true;
    } else if (world === 'line' && set.tackle) {
      const sil = set.actors.sil;
      const a = sil ? sil.hand(new T.Vector3()) : set.anchor('gangway').p.clone().setY(1);
      const far = .62, b = new T.Vector3(.2 * far * tan, -.34 * far * tan, -far).applyMatrix4(camera.matrixWorld);
      const end = a.clone().lerp(b, come); // thrown to you; holding takes up the slack
      const mid = a.clone().lerp(end, .5);
      mid.y -= .04 + .16 * (1 - k);
      const rope = set.tackle.children[0];
      rope.geometry.dispose();
      rope.geometry = new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, end), 20, .017, 7);
      set.tackle.visible = true;
      spot.copy(end);
    } else if (!paper) thing(set, target, spot);
    if (world === 'plug' && set.tackle) {
      thing(set, 'engine', set.tackle.position);
      const lamp = set.tackle.userData.lantern;
      lamp.position.x = lamp.position.z = 0;
      lamp.position.y = .22 * (1 - smooth(k * 1.4));
      lamp.rotation.y = k * Math.PI * 1.5;
      set.tackle.visible = true;
      spot.copy(set.tackle.position).add(tmp.set(.05, .24 - .14 * k, .06));
      set.flame.position.copy(set.tackle.position).y += .16;
      set.flame.intensity = .5 + 2.2 * k * k;
      set.flame.visible = true;
    }
    if (world === 'shutter') set.data.shine(.07 + 1.3 * k);
    if (world === 'peel') set.data.peel?.(k);
    if (world === 'bell') set.data.pull?.(k);
    if (world === 'release') set.data.hold?.(k < 1 ? -.2 * k + Math.sin(time * 31) * .03 * k : null);
    if (world === 'together') { // the two of them take a side each
      set.data.hold?.(-.5 - 2.4 * k);
      const hub = set.anchor('wheel').p;
      for (const [who, side] of /** @type {[string, number][]} */ ([['oda', 1], ['ines', -1]])) {
        const actor = set.actors[who];
        if (!actor) continue;
        actor.root.visible = true;
        actor.root.position.set(hub.x + side * .72, set.floor, hub.z + .34);
        actor.root.rotation.y = Math.atan2(-side * .72, -.34);
        for (const [limb, up] of /** @type {[string, number][]} */ ([['left', .2], ['right', -.2]]))
          actor.person?.reach(limb, new T.Vector3(hub.x + side * .5, hub.y + side * (up + .16 * k), hub.z + .08), come);
      }
    }
    act.at.copy(spot);
    // the hand stands a fixed size in the picture, on the line from the eye to the thing
    if (set.hand) {
      set.hand.root.visible = !act.offer && world !== 'together' && !(act.done && act.age > act.done + .5);
      if (set.hand.root.visible) {
        const distance = camera.position.distanceTo(spot);
        const near = held || world === 'line' || world === 'plug' ? distance : Math.min(distance, .3 / (.62 * tan));
        tmp2.copy(spot).sub(camera.position).setLength(near).add(camera.position);
        // coming in from below, and drawn after it arrives
        tmp2.addScaledVector(tmp.setFromMatrixColumn(camera.matrixWorld, 1), -(1 - smooth(act.age / .5)) * near * tan);
        const twist = kind === 'turn' ? k * 2.6 : 0;
        set.hand.pose(camera, tmp2, held ? .5 : smooth(k * 2), twist);
      }
    }
  }

  function clearAct() {
    if (!act) return;
    const {set, fov} = act;
    if (act.world === 'together') for (const actor of Object.values(set.actors)) for (const limb of ['left', 'right']) actor.person?.reach(limb, null);
    for (const sheet of Object.values(set.papers ?? {})) sheet.visible = false;
    if (set.hand) set.hand.root.visible = false;
    if (set.tackle) set.tackle.visible = false;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    act = null;
  }

  function onScreen(point) {
    const p = point.clone().project(camera);
    if (p.z > 1) return null;
    return {x:canvas.offsetLeft + (p.x + 1) / 2 * canvas.clientWidth, y:canvas.offsetTop + (1 - p.y) / 2 * canvas.clientHeight,
      seen:Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05};
  }
  const run = () => { if (!tick && !dead && active && !paused && current) { previous = 0; tick = requestAnimationFrame(draw); } };

  function enter(set) {
    if (current !== set) {
      wanted = 0;
      size(0); // every place is measured afresh
      slowFor = 0;
      mean = 0;
      settling = 2;
      canvas.animate?.([{opacity:0}, {opacity:1}], {duration:520, easing:'ease-out'});
      current = set;
    }
    canvas.style.visibility = 'visible';
  }

  canvas.addEventListener('webglcontextlost', () => { dead = true; canvas.remove(); }, {signal:events.signal});

  let lastSpec = '';
  const api = {
    ok:true,
    motion:true,
    /** Stage one moment. Returns false when it has to be a black card. */
    show(spec) {
      if (dead) return false;
      const {node = {}, art = '', speaker = '', text = '', mood = 'rain'} = spec;
      // an ending is staged by its own row, not by the scene's place
      // some endings open where the scene heading says, before the ending's own set (first N lines)
      const early = spec.line < {'pump-jam':3, 'spire-lost-names':3, 'pump-blue':2, 'pump-almanac':2, 'pump-seven':1,
        'pump-backward':1, 'pump-scales':2, 'pump-ice':2}[node.id];
      // single lines whose words are somewhere else
      const moved = {'pump-terraces:0':'market', 'ferry-clock:0':'market', 'ferry-bridge:5':'market',
        'ferry-count:0':'deck', 'ferry-count:1':'deck', 'ferry-gap:0':'deck', 'ferry-gap:1':'deck', 'ferry-gap:2':'deck',
        'ferry-gap:3':'deck', 'ferry-gap:4':'deck', 'ferry-gap:5':'deck'}[node.id + ':' + spec.line];
      const row = !spec.title && !spec.pov && !early && !moved && endings[node.id];
      const last = row && spec.line >= node.lines.length - 1;
      const set = spec.title ? 'quay' : moved ?? (row ? row.set : openingPlace(node, spec.line) ?? setFor(node, art));
      this.place = set;
      let cast = spec.title ? ['mara', 'sil'] : row ? row.who.slice(0, 3) : castFor(set, art, node.lines?.map(l => l[0]));
      if (set === 'kitchen') cast = []; // seen through her eyes
      if (node.id === 'ferry-lift') cast = cast.filter(who => who !== 'teo'); // a voice from his tunnel
      const kept = inFrame(spec.title ? null : spec.state);
      const who = speaker.toLowerCase();
      const key = speaker + '|' + text;
      if (key !== line.key) line = {key, who, mood, length:who ? text.split(/\s+/).length * .33 : 0, at:time};
      line.mood = mood;
      // the closing move keeps running under the ending's title
      const same = JSON.stringify([set, cast, spec.title, node.id, last ? 'last' : [art, spec.line],
        spec.choosing, spec.insert, spec.pov && spec.face, kept]);
      if (same === lastSpec && current) { canvas.style.visibility = 'visible'; run(); return true; }
      lastSpec = same;
      face = null;
      squeeze = flare = null;
      clearAct();
      const request = ++token;
      // the person who was speaking a moment ago must not linger into the next set
      // main.js holds the line's voice until this settles
      // a place still to be built comes up behind the loading picture: building it stalls the page
      host.querySelector(':scope > .world-loading.cover')?.remove();
      if (!spec.title && !builtPlaces.has(set)) {
        // while there is a picture it stays up and the next place is built behind it
        const held = current && canvas.style.visibility !== 'hidden';
        const cover = host.appendChild(Object.assign(document.createElement('div'), {className:'world-loading cover' + (held ? ' held' : '')}));
        if (!held) cover.innerHTML = '<span class="eyebrow">Bellweather</span>';
      }
      this.loading = stage(set, cast).finally(() => {
        if (request === token) host.querySelector(':scope > .world-loading.cover')?.remove();
      }).then(loaded => {
        if (request !== token || dead) return;
        if (walking) return;
        cast = cast.filter(who => loaded.actors[who]);
        place(loaded, cast, art);
        dropEnding();
        carried = kept;
        const water = spec.title ? 0 : row ? row.water : tide(node.time);
        carry(loaded, water);
        loaded.data.light?.(spec.title ? 'night' : row ? row.light : daylight(node.time));
        loaded.data.water?.(water);
        loaded.data.flood?.(node.id === 'undertow' ? .22 : 0);
        loaded.data.hold?.(null);
        // the places answer to the story
        const hours = /^(\d+):(\d+)$/.exec(node.time ?? '');
        if (hours && loaded.name !== 'memory') loaded.data.clock?.(+hours[1] + hours[2] / 60);
        if (loaded.name === 'lane') {
          loaded.data.door(node.id === 'returns' ? 1 : 0);
          loaded.data.shine(node.id === 'returns' && spec.line >= 2 ? 0 : 1);
          loaded.data.paste(node.id !== 'returns' && spec.line >= 1);
          loaded.data.lantern.position.copy(loaded.data.lantern.userData.rest ??= loaded.data.lantern.position.clone());
        }
        if (loaded.name === 'memory') {
          const woken = node.id === 'recording' && spec.line >= node.lines.length - 1;
          loaded.data.home?.(woken ? 1 : 0);
          loaded.data.pull?.(woken ? 1 : 0);
        }
        if (node.id === 'wick' && loaded.name === 'quay') loaded.data.surge?.(water + .22, 9);
    loaded.data.group.traverse(o => { if (o.name === 'crowd') o.visible = true; });
        if (loaded.props) loaded.props.group.visible = !last;
        for (const actor of Object.values(loaded.actors)) actor.update(.001, {still:true});
        loaded.scene.updateMatrixWorld(true);
        enter(loaded);
        resize();
        // moves.js is set-local: not for a borrowed set, an insert or a choice
        const doorstep = !spec.choosing && !spec.insert && HAND[loaded.name + ':' + node.id]?.[spec.line];
        const move = !spec.insert && !spec.choosing && loaded.name === set && !last && !(TIGHT && STRONG.includes(node.id + ':' + spec.line)) && moveFor(node.id, spec.line);
        if (spec.title) cut(loaded, titleShot(loaded));
        else if (spec.pov) {
          face = {...spec.face};
          cut(loaded, stageEyes(loaded, spec.face.on));
          for (const who of spec.hide ?? []) if (loaded.actors[who]) loaded.actors[who].root.visible = false;
        } else if (last) {
          this.shotKey = 'ending';
          cut(loaded, stageEnding(loaded, row, cast));
        } else if (doorstep) {
          this.shotKey = 'doorstep';
          cut(loaded, stageMove(loaded, doorstep));
        } else if (move && shows(loaded, move, speaker.toLowerCase())) {
          this.shotKey = 'move';
          cut(loaded, stageMove(loaded, move));
        } else {
          let want;
          const item = ['pencil', 'key', 'lamp', 'letters'].includes(spec.insert) && loaded.props;
          if (spec.insert === 'bag' && loaded.props) want = {kind:'bag', on:'mara', key:'bag'};
          else if (spec.insert) want = {kind:'insert', on:item ? 'lantern' : spec.insert, key:'insert:' + spec.insert};
          else if (/^ferry-(account|forgery|promise)$/.test(node.id) && !spec.line) want = {kind:'cu', on:'mara', key:'cu:mara'}; // the wide is behind a cupboard or a post
          else want = shotFor({set:loaded.name, art, speaker, cast, line:spec.line, prev:this.shotKey, choosing:spec.choosing});
          loaded.flip = ['office', 'ward', 'heights', 'tower', 'vault'].includes(loaded.name) && [...node.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 2 === 1;
          if (SIGNATURE[loaded.name] && ['wide', 'two', 'profile'].includes(want.kind) && !spec.choosing) want = {...want, kind:'signature'};
          this.shotKey = want.key;
          if (spec.choosing && ['ots', 'cu', 'profile'].includes(want.kind)) want = {...want, kind:'choose'};
          else if (TIGHT && ['ots', 'cu', 'profile'].includes(want.kind) && STRONG.includes(node.id + ':' + spec.line)) want = {...want, kind:'tight'};
          cut(loaded, frame(loaded, want, cast));
          if (item) {
            loaded.props.mark(spec.insert, shot.target);
            shot.pos.copy(shot.target).add(spec.choosing ? tmp.set(.18, .46, .78) : tmp.set(.12, .34, .42));
            // leave the left of frame for the words
            shot.target.x -= .11;
            shot.focus = shot.pos.distanceTo(shot.target);
            cut(loaded, shot);
          }
        }
        unseen = spec.title || spec.pov || last ? [] : unbehead(loaded, cast, speaker.toLowerCase());
        shown = cast;
        // not for the title or a look through her eyes: those are not a new scene
        if (!spec.title && !spec.pov && node.id !== swept) { swept = node.id; sweep(loaded, cast); }
        canvas.dataset.ready = loaded.name;
        canvas.dataset.cast = cast.join(' ');
        run();
      }).catch(error => {
        console.warn('Afterlight film shot failed, keeping the last picture:', set, error);
        if (request === token) lastSpec = '';
      });
      return true;
    },
    /**
     * Cut to the person a choice will cost, while the player weighs it.
     * {on, brow, smile, frown, eyesDown}; on is a name or 'lantern'.
     */
    consider(want) {
      if (dead || !current || walking || !want) return;
      const lantern = want.on === 'lantern';
      const on = !lantern && shown.includes(want.on) ? want.on : shown.includes('mara') ? 'mara' : shown[0];
      face = lantern ? null : {...want, on};
      // profile until the faces hold up straight on
      // while choosing, the choices stand beside heads: the face answers, the camera does not move
      if (!want.stay) cut(current, frame(current, {kind:lantern ? 'insert' : 'profile', on:lantern ? 'lantern' : on, key:'consider'}, shown));
    },
    shotKey:'',
    place:'',
    /** Something to do in this picture (hold.js). at() is where the verb stands, in the screen's pixels. */
    act(want) {
      if (dead || !current || walking) return null;
      clearAct();
      const mine = act = {...want, set:current, fov:camera.fov, p:0, shown:0, age:0, done:0, at:new T.Vector3()};
      thing(current, want.target, mine.at);
      return {
        at() {
          const point = mine.at.clone().project(camera);
          const x = T.MathUtils.clamp((point.x + 1) / 2, .12, .88), y = T.MathUtils.clamp((1 - point.y) / 2 - .05, .16, .64);
          return {x:canvas.offsetLeft + x * canvas.clientWidth, y:canvas.offsetTop + y * canvas.clientHeight};
        },
        progress(p, done) { mine.p = p; if (done && !mine.done) mine.done = mine.age || .001; },
        end() { if (act === mine) clearAct(); },
      };
    },
    /** A timed choice closing in (beats.js pressure), or a hold. null lets go. */
    pressure(value) { squeeze = value; },
    /** The flame stands up once for each knock. */
    flare(add, count) { flare = {add, count, at:time}; },
    /** Warm up sets one after another, so a cut never waits on a load. A story node means the set and people it opens on. */
    preload(names, built, wanted = () => true) {
      return names.reduce((before, name, i) => before.then(() => dead || !wanted() || stage(...(typeof name === 'string' ? [name, ['mara', 'sil']] : opening(name)))).then(() => built?.(i + 1)), Promise.resolve()).catch(() => {});
    },
    /** The scenes that can come next, so their people are kept. Nothing loads while a picture is live:
        building a set stalls the page for seconds, so it happens under that scene's own loading picture. */
    prepare(nodes) { upcoming = nodes; },
    black() {
      token++;
      lastSpec = '';
      current = null;
      canvas.style.visibility = 'hidden';
      canvas.dataset.ready = 'black';
    },
    listen(audio, url) {
      const key = line.key;
      const take = {audio, env:null};
      voice = take;
      voiceFor = key;
      loadTrack(url.replace('/voices/', '/lips/').replace('.m4a', '.json')).then(t => { take.lips = t; }).catch(() => {});
      envelope(url).then(env => { take.env = env; }).catch(error => console.warn('Afterlight lip sync', error));
    },
    setActive(value) {
      active = value;
      canvas.style.display = value ? '' : 'none';
      if (value) run();
    },
    setPaused(value) { paused = value; if (!value) run(); },
    /** Who is in the picture, for the choices: head centre, head radius and shoulder half width, CSS px from the top left. */
    faces() {
      if (dead || !current || canvas.style.visibility === 'hidden') return [];
      return Object.values(current.actors).filter(a => a.root.visible).flatMap(a => {
        const head = a.head(new T.Vector3()), at = onScreen(head);
        const top = onScreen(head.addScaledVector(tmp.setFromMatrixColumn(camera.matrixWorld, 1), .14));
        if (!at || !top || !at.seen) return [];
        const r = Math.hypot(top.x - at.x, top.y - at.y);
        return [{who:a.name, x:at.x, y:at.y, r, half:r * 2}]; // shoulders are 0.28 m a side, the head 0.14
      });
    },
    /** Position DOM pins over the things in the night bag. */
    pins(container) {
      pinned = !container ? null : () => {
        if (!current?.props || !container.isConnected) return;
        for (const el of container.querySelectorAll('[data-object]')) {
          current.props.mark(el.dataset.object, tmp).project(camera);
          const x = (tmp.x + 1) / 2 * canvas.clientWidth, y = canvas.offsetTop + (1 - tmp.y) / 2 * canvas.clientHeight;
          // hold still under the pointer: only follow real moves, not the handheld sway
          if (Math.hypot(x - parseFloat(el.style.left), y - parseFloat(el.style.top)) < 6) continue;
          el.style.left = x + 'px';
          el.style.top = y + 'px';
        }
      };
    },
    walk(container, {onDone, onStep}) {
      if (dead) return null;
      const request = ++token;
      lastSpec = '';
      dropEnding();
      shot = squeeze = flare = null;
      carried = inFrame();
      const held = new Set();
      const signal = new AbortController();
      const position = new T.Vector3(), camAt = new T.Vector3(), camTarget = new T.Vector3();
      let heading = 0, yaw = 0, ready = false, stopped = false, drag = null, near = null, spoken = null, finished = false;
      const seen = new Set();
      const ui = walkUI(container, {onSkip:() => finish(), onUse:() => use()});
      let opened = null;
      const finish = () => { if (!finished) { finished = true; onDone(); } };
      function speak(entry) {
        const [who, words] = entry.lines[entry.index];
        ui.say(who, words);
        line = {key:who + '|' + words, who:who.toLowerCase(), mood:'rain', at:time, length:who ? words.split(/\s+/).length * .33 : 0};
        entry.until = time + 2.6 + words.length * .055;
      }
      function use() {
        if (stopped || !ready) return;
        if (spoken && ++spoken.index < spoken.lines.length) { speak(spoken); return; }
        if (spoken && spoken.index >= spoken.lines.length && spoken.place === near) { spoken = null; ui.say(); return; }
        if (!near) return;
        if (near.board) { opened ??= time; ui.offer(null); return; }
        seen.add(near);
        spoken = {place:near, lines:near.lines, index:0};
        speak(spoken);
      }
      const update = (set, dt) => {
        if (!ready || set.name !== 'lane') return;
        if (opened !== null) {
          set.data.door(Math.min(1, (time - opened) / 1.4));
          if (time - opened > 1.7) finish();
        }
        const mara = set.actors.mara;
        const has = (...keys) => keys.some(k => held.has(k));
        const ahead = (has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0);
        const right = (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0);
        const moving = Boolean(ahead || right);
        const speed = moving ? (has('shift') ? 2.7 : 1.35) : 0;
        if (moving) {
          const want = yaw + Math.atan2(-right, ahead);
          const turn = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
          heading += turn * Math.min(1, dt * 9);
          const [x, z] = slide(set.data.walk, position.x, position.z, Math.sin(want) * speed * dt, Math.cos(want) * speed * dt);
          position.set(x, position.y, z);
          // the camera drifts round behind her, never while she walks towards it
          if (ahead > 0 && !drag) yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * Math.min(1, dt * .9);
        }
        mara.place(position, heading);
        // the lantern she is bringing home, carried at her side
        const lamp = set.data.lantern, side = Math.sin(time * 5) * (moving ? .015 : 0);
        lamp.position.set(position.x - Math.cos(heading) * .3, position.y + .62 + side, position.z + Math.sin(heading) * .3);
        lamp.rotation.y = heading + Math.PI;
        onStep?.(camera, position, dt);
        mara.play(speed > 2 ? 'run' : moving ? 'walk' : 'idle', speed > 2 ? speed / 2.9 : moving ? speed / 1.3 : 1);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        camTarget.set(position.x - fz * .42 + fx * .5, position.y + 1.42, position.z + fx * .42 + fz * .5);
        tmp.set(position.x - fz * .72 - fx * 2.25, position.y + 1.78, position.z + fx * .72 - fz * 2.25);
        const distance = camTarget.distanceTo(tmp), free = clear(set, camTarget, tmp);
        if (free < distance) tmp.sub(camTarget).setLength(Math.max(.6, free)).add(camTarget);
        camAt.x = damp(camAt.x, tmp.x, 7, dt);
        camAt.y = damp(camAt.y, tmp.y, 7, dt);
        camAt.z = damp(camAt.z, tmp.z, 7, dt);
        camera.position.copy(camAt);
        camera.lookAt(camTarget);
        // lantern-warm from one side, sea-cold from the other
        const head = mara.head(tmp2.set(0, 0, 0));
        set.key.position.set(head.x + fz * 1.6 - fx * .4, head.y + 1.1, head.z - fx * 1.6 - fz * .4);
        set.key.target.position.copy(head).y -= .5;
        set.key.intensity = 9;
        set.rim.position.set(head.x - fz * 1.2 + fx * 1.6, head.y + .9, head.z + fx * 1.2 + fz * 1.6);
        set.rim.target.position.copy(head).y -= .3;
        set.rim.intensity = 11;
        near = null;
        let best = 1;
        for (const place of places) {
          const p = set.anchor(place.anchor).p;
          const d = Math.hypot(p.x - position.x, p.z - position.z) / (place.reach ?? 1.8);
          if (d < best) { best = d; near = place; }
        }
        places.forEach((place, i) => {
          tmp.copy(set.anchor(place.anchor).p);
          tmp.y += place.above ?? .25;
          const away = tmp.distanceTo(position);
          tmp.project(camera);
          const shown = !seen.has(place) && !place.board && away < 14 && tmp.z < 1 && Math.abs(tmp.x) < .95 && Math.abs(tmp.y) < .9;
          ui.mark(i, shown ? {x:(tmp.x + 1) / 2 * canvas.clientWidth, y:canvas.offsetTop + (1 - tmp.y) / 2 * canvas.clientHeight} : null);
        });
        // one verb, standing beside the thing
        const thing = spoken?.place ?? near;
        let beside = null;
        if (thing) {
          tmp.copy(set.anchor(thing.anchor).p).y += thing.above ?? .25;
          tmp.project(camera);
          if (tmp.z < 1) beside = {x:T.MathUtils.clamp((tmp.x + 1) / 2, .08, .92) * canvas.clientWidth, y:canvas.offsetTop + T.MathUtils.clamp((1 - tmp.y) / 2, .12, .84) * canvas.clientHeight};
        }
        ui.offer(opened !== null ? null : spoken && spoken.index < spoken.lines.length - 1 ? 'Go on' : spoken?.place === near ? null : near?.label, beside);
        if (spoken && time > spoken.until) {
          if (++spoken.index < spoken.lines.length) speak(spoken);
          else { spoken = null; ui.say(); line = {key:'', who:'', mood:'rain', at:0, length:0}; }
        }
      };
      for (const actor of unseen) actor.root.visible = true; // on foot the camera is free, and they are still there
      walking = {update};
      // everything the opening cuts to is loaded now, never during play
      const loading = container.appendChild(Object.assign(document.createElement('div'), {className:'world-loading'}));
      loading.innerHTML = '<span class="eyebrow">Bellweather</span>';
      Promise.all([stage('lane', ['mara'])]).then(([set]) => {
        loading.remove();
        if (request !== token || dead) return;
        place(set, ['mara'], '');
        const start = set.anchor('start'), goal = set.anchor('door');
        set.data.lantern.userData.rest ??= set.data.lantern.position.clone();
        set.data.door(0);
        set.data.shine(1);
        set.data.paste(false);
        position.copy(start.p);
        heading = yaw = Math.atan2(goal.p.x - start.p.x, goal.p.z - start.p.z);
        camera.fov = 40;
        lens.set({dof:null});
        camAt.set(position.x - Math.sin(yaw) * 2.6, position.y + 1.9, position.z - Math.cos(yaw) * 2.6);
        enter(set);
        resize();
        ready = true;
        canvas.dataset.ready = 'walk';
        canvas.dataset.walk = '';
        run();
      }).catch(error => {
        console.warn('Afterlight walk unavailable', error);
        loading.remove();
        finish();
      });
      const release = event => held.delete(event.key.toLowerCase());
      window.addEventListener('keyup', release, {signal:signal.signal});
      window.addEventListener('blur', () => held.clear(), {signal:signal.signal});
      ui.root.addEventListener('pointerdown', e => { if (!(/** @type {Element} */ (e.target)).closest('button')) { drag = e.clientX; ui.root.setPointerCapture(e.pointerId); } });
      ui.root.addEventListener('pointermove', e => { if (drag !== null && !stopped) { yaw -= (e.clientX - drag) * .006; drag = e.clientX; } });
      ui.root.addEventListener('lostpointercapture', () => { drag = null; });
      return {
        key(event) {
          const k = event.key.toLowerCase();
          if (k === 'tab') { event.preventDefault(); finish(); return; }
          if (k === 'e' || (k === 'enter' && !(/** @type {Element} */ (event.target)).closest('button'))) { event.preventDefault(); if (!event.repeat) use(); return; }
          if (/^(w|a|s|d|shift|arrow)/.test(k)) { event.preventDefault(); held.add(k); }
        },
        setPaused(value) { held.clear(); drag = null; stopped = value; },
        // the camera position, for the capture scripts
        state:() => ({x:position.x, z:position.z, yaw}),
        destroy() {
          signal.abort();
          walking = null;
          ui.destroy();
          delete canvas.dataset.walk;
          resize();
        },
      };
    },
  };
  return api;
}
