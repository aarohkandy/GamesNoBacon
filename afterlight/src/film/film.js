// The persistent 3D film behind the story: one WebGL context, the sets, the two
// people, the camera director and the walk. Without WebGL every call is a no-op
// and the story plays over black.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLens } from './kit/lens.js';
import { createFlooding } from './flood.js';
import { createActor, direct, rainOn, useRenderer } from './cast.js';
import { partnerOf, turnToward, halfTurn } from './acting/regard.js';
import { beatsFor } from './acting/direct.js';
import { feelingFor } from './acting/feelings.js';
import { stageAt, daylight, tide, planShots, peekShot, speakerId, footing } from './shots.js';
import { solidSteps } from './framing.js';
import { standCard } from '../clock-card.js';
import { paced, ready, settled, nextFrame } from './ready.js';
import { createCamera, DIM, vec, flat } from './camera.js';
import { createActs, equip } from './acts.js';
import { createDrowning } from './drowning.js';
import { places, canStand, slide, walkUI } from './walk.js';
import { keepApart } from './apart.js';
import { createStride } from './stride.js';
import { createLantern } from '../lantern-model.js';
import { buildNightBag } from './bag.js';
import { findDesk, warmPaper } from './read.js';
import { loadTrack } from './kit/lips.js';
import { slice, upload, budget } from './sets/lib.js';
import { steady } from './stand-ins.js';
import { createLookLight } from './kit/skin.js';
import { faceLight, holdLamps, litEyes } from './facelight.js';
import { inFrame } from './state.js';
import { dressLoss, mournScene } from './mourn.js';
import { LOSS_LINES } from './loss.js';
import { dialogueId } from '../dialogue-id.js';
import { redPencil } from './sets/signs.js';
import { STREET } from './street-on.js';

const damp = T.MathUtils.damp;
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
// The opening's own places, by scene (and by line where it moves on).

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
const fleets = {
  deck:{y:-1.05, at:[[-7,-5],[-10,-12],[-14,-2],[-9,-19],[-17,-9],[-12,3]]},
  quay:{y:-.95, at:[[7,-9],[10,-17],[8,-26],[15,-12],[13,-31],[19,-22]]},
  heights:{y:-1.7, at:[[-7,-10],[7,-12],[-7,-17],[9,-21],[-9,-24],[9,-30]]},
  market:{y:-1.05, at:[[7,-2],[9,-7],[11,1],[8,-11],[13,-5],[10,4]]},
};
// Where people still waiting to be taken off stand.
const waiting = {quay:[[-2.6,0,-22],[-1.9,0,-21.4],[2,0,-19]], heights:[[-2.4,0,.9],[2.3,0,-.9]]};

// The night bag and what is in it, and the lantern on its own (bag.js). The pictures are fetched once.
let shots = null;
const nightBag = () => shots ??= (() => {
  const load = (path, color) => new T.TextureLoader().loadAsync(new URL('../../assets/' + path, import.meta.url).href)
    .then(t => { if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }).catch(() => null);
  return Promise.all([load('textures/weathered_brown_planks_diff.jpg', true), load('textures/weathered_brown_planks_nor.jpg'), load('art/family-quay.jpg', true)])
    .then(([wood, woodNormal, photo]) => ({wood, woodNormal, photo}));
})();
const page = (width, height) => Object.assign(document.createElement('canvas'), {width, height});
// `height` of the table it stands on, from its top down to the ground.
const delivery = (quality, textures, table, height) =>
  buildNightBag({makeCanvas:page, textures, lantern:createLantern({quality}), table, height});

// the ending's mourning words are heard over the picture: nobody mouths them, and no face data was made for them
const HEARD_ONLY = new Set(LOSS_LINES.map(([who, text]) => dialogueId(who, text)));
export function createFilm(host, {quality = 'high'} = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'film';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  // the last picture of the place before, kept on top until the new one has drawn a whole frame of its own
  const still = /** @type {HTMLCanvasElement} */ (canvas.cloneNode());
  still.style.display = 'none';
  canvas.after(still);
  let handing = false;
  let renderer, lens;
  try {
    renderer = new T.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance'});
    renderer.autoClear = false;
    // the logs are read with a question that stops the page until the card has finished; only worth it when authoring
    renderer.debug.checkShaderErrors = false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    lens = createLens(renderer, {tonemap:'agx', grade:{saturation:1.05, gamma:.94}, ao:{intensity:1, radius:.5},
      bloom:{strength:.035, threshold:1.6}, grain:.035, vignette:.34});
    lens.setQuality(quality === 'high' ? 'high' : 'medium');
    lens.compile();
  } catch (error) {
    console.warn('Afterlight film unavailable', error);
    canvas.remove();
    return {ok:false, motion:false, show:() => false, black() {}, listen() {}, speak() {}, setActive() {}, setPaused() {},
      walk:() => null, pins() {}, consider() {}, cam() {}, release() {}, keep() {}, screen:() => null, pick:() => null, renderer:null,
      direct:() => Promise.reject(new Error('Afterlight film unavailable')), preload() {}, prepare() {}, pressure() {}, flare() {}, faces:() => [],
      wake() {}, street:() => null, mourn:() => Promise.reject(new Error('Afterlight film unavailable'))};
  }

  useRenderer(renderer);
  const camera = new T.PerspectiveCamera(30, 2.39, .08, 600);
  const sets = new Map();
  const events = new AbortController();
  let current = null, token = 0, walking = null, pinned = null, bagView = null, face = null, shown = [], drown = null, drowned = false;
  let active = true, paused = false, dead = false, tick = 0, previous = 0, time = 0;
  let line = {who:'', mood:'rain', length:0, at:0}, voice = null, voiceFor = null;
  // how the people take what the player's hand did, or did not do (act() below)
  let remark = /** @type {{node:any, at:number, hurt:boolean}|null} */ (null);
  const talk = {who:'', before:''};
  // the script's shots for the line being said (shots.js planShots), and whether a verb has hold of the picture
  let reel = null, acting = false;
  // a thing that is only shown, waiting while the line's own shot is seen (act() below)
  let later = /** @type {any} */ (null);
  let carried = inFrame(), squeeze = null, flare = null;
  let outlook = carried; // the state of the latest line asked for: places built from now on are furnished for it
  let unseen = []; // taken out of this picture by the camera (camera.js unbehead); they are still there
  // a piece of the night (src/night) holds the camera: {set, p, look, fov, from, t, secs}. stays: its things, until the next scene
  let directed = null, stays = [], mourned = null;
  const ray = new T.Raycaster(), eased = new T.Vector3();
  /** The piece's camera (api.cam): eased from where it was, breathing a little. */
  function aim(dt) {
    const d = directed;
    d.t += dt;
    const k = d.secs && api.motion ? T.MathUtils.smoothstep(d.t / d.secs, 0, 1) : 1;
    camera.position.lerpVectors(d.from.p, d.p, k);
    eased.lerpVectors(d.from.look, d.look, k);
    camera.fov = T.MathUtils.lerp(d.from.fov, d.fov, k);
    lens.set({dof:{focus:camera.position.distanceTo(eased), aperture:.2}});
    if (api.motion) camera.position.y += Math.sin(time * 1.55) * .0032;
    camera.lookAt(eased);
    camera.updateProjectionMatrix();
  }
  const tmp = new T.Vector3(), lookAt = new T.Vector3();
  const warmer = new T.PerspectiveCamera(75, 2.39, .08, 600);

  const factory = () => import('./sets/index.js');
  let failed = false;
  const unstand = () => { failed = false; host.querySelector(':scope > .cc-stand')?.remove(); };
  const stand = node => { unstand(); failed = true; standCard(host, node.time, node.place); };

  function loadSet(name) {
    if (sets.has(name)) return sets.get(name);
    let made = (async () => {
      const data = await (await factory()).createSet(name, {renderer, quality});
      data.bake?.fill.set(0, 0, 0); // no flat fill: what is dark is dark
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
      // two lamps that never leave, for whichever lanterns are showing (carryWicks)
      const wicks = [0, 1].map(() => new T.PointLight(0xff8628, 0, 1.95, 2));
      scene.add(...wicks);
      const floor = data.walk?.floorY ?? 0;
      const anchor = id => {
        const a = data.anchors[id] ?? Object.values(data.anchors)[0];
        return {p:vec(a.p), yaw:a.yaw ?? 0};
      };
      let props = null;
      if (name === 'deck' || name === 'wheelhouse' || name === 'lane') {
        const rest = anchor(name === 'deck' ? 'bench' : name === 'lane' ? 'bag' : 'table');
        const top = rest.p.y < floor + .25 ? floor + .62 : rest.p.y;
        props = delivery(quality, await nightBag(), name === 'lane', top - floor);
        props.group.position.set(rest.p.x, top, rest.p.z);
        props.group.rotation.y = rest.yaw;
        props.bag.visible = name !== 'wheelhouse';
        // in the wheelhouse only the lantern stands on the chart table
        if (name === 'wheelhouse') for (const child of props.group.children) child.visible = child.name === 'laid-lamp';
        scene.add(props.group);
      }
      const set = {name, data, scene, key, rim, flame, wicks, actors:{}, loading:{}, props, anchor, floor};
      if (LOOK_LIGHT) set.look = createLookLight(scene, {intensity:0, lite:true, color:0xf2ddc2});
      if (data.lean || data.oneShadow) key.castShadow = false; // the set's own lamp is the one caster
      steady(scene); // one count of lamps in every set, so a material built for one is ready in the next
      await slice();
      await equip(set, {renderer, quality});
      await upload(renderer, scene); // the bag, the papers, the hands and what they hold
      await slice();
      // where a paper can lie here is looked for now, behind the loading picture, not when it is wanted
      try { findDesk(set); warmPaper(scene); } catch (error) { console.warn('Afterlight reading place', name, error); }
      await slice();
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
      litEyes(actor.root);
      wardrobe(actor, set.name, who);
      actor.root.visible = false;
      set.actors[who] = actor;
      set.scene.add(actor.root);
      return actor;
    })();
  }

  const promised = new Set(); // 'set who' asked for by preload() and not yet on screen
  // the set and people a scene opens on
  let upcoming = [], swept = null;
  function opening(node) {
    const {set, cast} = stageAt(node, 0, typeof node.art === 'string' ? node.art : '');
    return [set, cast];
  }

  /** At a new scene, free everyone neither it nor a scene that can follow it needs (65 MB each). */
  function sweep(now) {
    const keep = new Set([...now.flatMap(([name, cast]) => cast.map(who => name + ' ' + who)), ...promised, ...chapter]);
    // (a build still going keeps its people: nothing is disposed under it)
    for (const [name, people] of [...upcoming.map(opening), ...raising]) for (const who of people) keep.add(name + ' ' + who);
    for (const made of sets.values()) made.then(set => {
      for (const [who, actor] of Object.entries(set.actors)) {
        if (keep.has(set.name + ' ' + who)) continue;
        actor.dispose();
        delete set.actors[who];
        delete set.loading[who];
        stocked.delete(set.name + ' ' + who);
      }
    }).catch(() => {});
  }

  // A light at zero still costs every pixel its whole shading, so the dark ones are dropped.
  // Both shader variants are built here (into a render target, as the lens draws), so a cut never compiles.
  // The two go on and off together: two variants to build, not four.
  function lamps(set, on = set.look?.key.intensity > 0 || set.flame.intensity > 0) {
    if (set.look) set.look.group.visible = on;
    set.flame.visible = on;
  }
  /** A lantern coming into someone's hand must not change how many lights a set has: three would build every program
      in it again, mid-scene. A lantern's own light is put where no camera counts it, and the set's two spare lamps
      do its work. Call before every draw of a set, and before compiling one. */
  function carryWicks(set) {
    let n = 0;
    set.scene.traverseVisible(o => {
      if (!o.isLight || o.name !== 'Wick light') return;
      o.layers.set(31);
      const lamp = set.wicks[n++];
      if (!lamp) return;
      o.getWorldPosition(lamp.position);
      lamp.color.copy(o.color);
      lamp.intensity = o.intensity; lamp.distance = o.distance; lamp.decay = o.decay;
    });
    for (; n < set.wicks.length; n++) set.wicks[n].intensity = 0;
  }
  async function compile(set) {
    carryWicks(set);
    if (!set.data.lean) return ready(renderer, set.scene, camera);
    for (const on of [false, true]) await ready(renderer, set.scene, camera, () => { lamps(set, on); return () => lamps(set); });
  }

  /** One draw of everything a set can show, so the graphics card builds it now and not mid-scene:
      compiled programs still wait for their first draw, and that froze the page for up to 10 s. It runs
      only inside stage(), which is only awaited behind the title or a loading picture. */
  // a software renderer (test servers) has no pipelines to build ahead, and takes minutes to draw them
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  const warmed = new WeakSet(); // someone new in a place already drawn warms only themselves
  // behind a picture that is up, building gets a few ms of a frame; behind a curtain or the title, much more
  const curtained = () => rehearsing && !playing || paused || !current || curtain || Boolean(host.querySelector(':scope > .world-loading.cover:not(.held)'));
  // under 100 ms with what a step overshoots: a longer one is a freeze even under a card
  budget(() => curtained() ? 40 : 6);
  paced(() => curtained() ? 40 : 8);
  // A pipeline is made for one kind of target only, and a set is drawn into two: the lens's own (multisampled, with
  // a depth texture) and a mirror's. A 4x4 of each serves, so the picture that is up is never drawn over.
  const lensKind = new T.WebGLRenderTarget(4, 4, {type:T.HalfFloatType, samples:4, depthTexture:new T.DepthTexture(4, 4)});
  const mirrorKind = new T.WebGLRenderTarget(4, 4, {type:T.HalfFloatType});
  warmer.layers.set(30); // only what warmDraw names is drawn; a layer, unlike visible, is not passed on to children
  async function warmDraw(set) {
    let spare = 2500;
    if (software) return;
    // the lens makes its own targets and passes at its first draw: an empty one, while there is no picture
    if (!current) { // the depth of field passes too, or the first close shot builds them
      for (const dof of [{focus:3, aperture:.2}, null]) { lens.set({dof}); lens.render(set.scene, warmer, null, null, 0); }
    }
    const drawn = [];
    set.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !warmed.has(o)) { warmed.add(o); drawn.push(o); } });
    const kinds = set.data.mirrors?.length ? [lensKind, mirrorKind] : [lensKind];
    let size = 1;
    for (let g = 0; g < drawn.length && !dead;) {
      // on the first start every draw may be a new pipeline: no floor on the group, or the page stands for seconds
      const behind = curtained();
      size = behind ? Math.max(size, keepers ? 1 : Math.ceil(drawn.length / 24)) : Math.min(size, 4);
      const began = performance.now();
      const first = set.anchor(Object.keys(set.data.anchors)[0]).p;
      warmer.position.copy(first).add(tmp.set(.5, 2.2, 3.5));
      warmer.lookAt(first);
      const group = drawn.slice(g, g += size), before = renderer.getRenderTarget();
      // everything below happens in one task, so no frame ever sees the set half changed
      for (const on of set.data.lean ? [true, false] : [false]) {
        if (set.data.lean) lamps(set, on);
        carryWicks(set);
        // the lamps that count are the ones lit before anything hidden is shown
        const lit = [], was = new Map();
        set.scene.traverseVisible(o => { if (o.isLight && o.layers.mask & 1) lit.push(o); });
        for (const lamp of lit) lamp.layers.enable(30);
        const keep = o => { if (!was.has(o)) was.set(o, [o.visible, o.frustumCulled, o.layers.mask]); return o; };
        for (const o of group) {
          keep(o).frustumCulled = false;
          o.layers.enable(30);
          for (let up = o; up && up !== set.scene; up = up.parent) if (up !== set.look?.group) keep(up).visible = true;
        }
        for (const kind of kinds) {
          for (const lamp of lit) if (lamp.shadow) lamp.shadow.needsUpdate = true;
          renderer.setRenderTarget(kind);
          renderer.render(set.scene, warmer);
        }
        for (const [o, [visible, culled, mask]] of was) { o.visible = visible; o.frustumCulled = culled; o.layers.mask = mask; }
        // their maps hold only this group now: a lamp that does not redraw by itself must be asked to
        for (const lamp of lit) { lamp.layers.disable(30); if (lamp.shadow) lamp.shadow.needsUpdate = true; }
      }
      renderer.setRenderTarget(before);
      if (set.data.lean) lamps(set);
      // all the waiting for the graphics card shares one budget a place, so no slow machine stands a minute under its card
      const asked = performance.now();
      await (spare > 0 ? settled(renderer, spare) : nextFrame());
      spare -= performance.now() - asked;
      const took = performance.now() - began, [quick, slow] = behind ? keepers ? [50, 100] : [24, 40] : [18, 22];
      size = took < quick ? size * 2 : took > slow ? Math.max(1, size >> 1) : size;
      await stepAside(set.name);
    }
  }

  /** The set, with everyone in `cast` loaded and their shaders compiled. */
  // One at a time per place: two builds of the same place would let one of them finish, and draw, after it is
  // on screen. Different places build side by side, and the one the player is waiting for goes first: the others
  // (the title's quay, a place built ahead) stop at their next step until it is up.
  const building = new Map();
  const builtPlaces = new Set();
  let urgent = null;
  // places only preload() has asked for (behind the title or the chapter chart) are not built under a story picture:
  // their first draws stop the page. Whatever a line, the walk or a night piece needs leaves this set and runs.
  let playing = false, curtain = false, rehearsing = false, keepers = /** @type {Set<string>|null} */ (null);
  let chapter = new Set(), listed = []; // the chapter's people and places
  let lastNode = null; // the scene of the last line
  const stocked = new Set(); // 'place who' that has been built and drawn once
  let titled = false; // the last line shown was the title's
  // asked again every fifth of a second, so two builds can never end up waiting for each other
  async function stepAside(name) {
    // behind a card there is only black to protect, and the card may be waiting for this very build: never park then
    while (!dead && !urgent?.names.has(name) && (urgent || playing && !paused && !curtain && !standing?.open))
      await Promise.race([urgent?.done, new Promise(done => setTimeout(done, 200))].filter(Boolean));
  }
  /** `staged` is what the player is looking at a loading picture for. */
  function jumpQueue(names, staged) {
    const mine = urgent = {names:new Set(names), done:null};
    mine.done = staged.then(() => {}, () => {}).then(() => { if (urgent === mine) urgent = null; });
    return staged;
  }
  // The clock card stands wherever black would last. It swallows the keys, so it never waits for ever. A second wait
  // while a card is up joins it, so there are never two in a row
  let standing = null, sent = null; // sent: the two places the water needs, once asked for
  function card(wait) {
    if (standing?.open) { standing.waits.add(wait); return standing.gone; }
    const mine = standing = {waits:new Set([wait]), open:true, gone:null};
    const all = async () => {
      // (a Set hands out what is added while it is being walked)
      for (const one of mine.waits) await Promise.resolve(one).catch(() => {});
      mine.open = false;
    };
    return mine.gone = Promise.resolve(api.card(all)).catch(error => console.warn('Afterlight clock card', error)).finally(() => { mine.open = false; });
  }
  const painted = () => nextFrame().then(nextFrame);
  // A slow place is waited for, however long, under the card; one that throws is done without (stand). The one limit
  // is for a build that hangs: after 120 s the story goes on and does not wait for that place again. The build itself
  // is never cut off, and if it ends after all the place is there.
  const given = new Set();
  const there = (name, cast) => builtPlaces.has(name) && cast.every(who => stocked.has(name + ' ' + who));
  function within(places, made) {
    if (places.some(([name, cast]) => given.has(name) && !there(name, cast))) {
      made.catch(() => {});
      return Promise.reject(new Error('Afterlight: still not there'));
    }
    let timer;
    return Promise.race([made, new Promise((_, fail) => timer = setTimeout(() => {
      // only what the player is still being kept waiting for is given up
      for (const [name, cast] of places) if (urgent?.names.has(name) && !there(name, cast)) given.add(name);
      fail(new Error('Afterlight: not there after 120 s'));
    }, 120000))]).finally(() => clearTimeout(timer));
  }
  // Nothing of the chapter is built behind a running picture: what is not there yet is built before the next scene,
  // or the walk, comes up, under the card. (A place whose build threw is asked for again only by a line that needs it.)
  const broken = new Set();
  const unready = needed => listed.filter(({place, people}) => !needed.has(place) && !given.has(place) && !broken.has(place) && !there(place, people));
  /** `needed` ([place, people] each) for the picture that waits, and `others` with them; resolves with what was needed. */
  // The card waits for the rest of the chapter no more than CARD_MOST from the start; what is left builds behind.
  const CARD_MOST = 6000;
  function gather(needed, others) {
    let got = null;
    const begun = performance.now();
    const enough = () => new Promise(done => setTimeout(done, Math.max(0, CARD_MOST - (performance.now() - begun))));
    const mine = Promise.all(needed.map(([name, who]) => stage(name, who))).then(built => got = built);
    // the rest of the chapter is a kindness: its failures are its own
    // one after another: when the card lifts at CARD_MOST only one is half built behind the picture, the rest step aside
    const extra = others.reduce((before, {place, people}) => before.then(() => stage(place, people))
      .catch(error => console.warn('Afterlight place ahead', error)), Promise.resolve());
    const all = [...needed, ...others.map(one => [one.place, one.people])];
    return jumpQueue(all.map(([name]) => name), within(all, mine.then(() => Promise.race([extra, enough()]))).then(() => got, error => got ?? Promise.reject(error)));
  }
  const raising = new Map(); // place -> the people its running build is for
  function stage(name, cast, wanted) {
    const run = (building.get(name) ?? Promise.resolve())
      .then(() => { raising.set(name, cast); return build(name, cast, wanted).finally(() => raising.delete(name)); });
    building.set(name, run.then(() => { broken.delete(name); }, () => { broken.add(name); }));
    return run;
  }
  async function build(name, cast, wanted) {
    await stepAside(name);
    // the title's own picture, left before its place was begun: the next card would only wake it under the story
    if (wanted && !wanted()) return null;
    const set = await loadSet(name);
    await stepAside(name);
    if (name === 'market') flooding.stock(set); // compiled with the place: its morning after the water, hidden
    const fresh = cast.some(who => !set.actors[who]);
    await Promise.all(cast.map(who => person(set, who)));
    if (cast.some(who => !set.actors[who])) throw new Error('Afterlight person missing in ' + name);
    const figures = furnish(set, outlook);
    await figures;
    if (name === 'memory') set.pencil ??= (() => { const pencil = redPencil(); pencil.visible = false; set.scene.add(pencil); return pencil; })();
    const more = fresh || Boolean(figures) || !set.warmed;
    if (more) { await upload(renderer, set.scene); await compile(set); }
    await stepAside(name);
    if (more) { await warmDraw(set); set.warmed = true; }
    // what a camera can be blocked by, worked out once behind the loading picture
    if (!set.solid && !(keepers && !playing && !keepers.has(name))) { // not for a place prepared and let go again
      await slice();
      const marks = Object.keys(set.data.anchors).map(id => set.anchor(id).p);
      const steps = solidSteps(set.data.group, marks.reduce((sum, v) => sum.add(v), new T.Vector3()).divideScalar(marks.length || 1), set.floor);
      let step = steps.next();
      while (!step.done) { await slice(); step = steps.next(); }
      set.solid = step.value;
    }
    builtPlaces.add(name);
    for (const who of cast) stocked.add(name + ' ' + who);
    return set;
  }

  function place(set, cast, art) {
    for (const [who, actor] of Object.entries(set.actors)) actor.root.visible = cast.includes(who);
    const marks = new Map(), taken = [];
    const {anchors, walk} = set.data;
    // the set's own silent walk-ons come back unless one of the cast takes their place below
    set.data.group?.traverse(o => { if (o.name === 'walk-on') for (const part of o.children) part.visible = true; });
    for (const who of cast) {
      let id = spots[set.name]?.[who] ?? (anchors[who] ? who : null);
      if (set.name === 'wheelhouse' && who === 'mara' && /^radio|teo|^spire/.test(art)) id = 'mara_radio';
      if (set.name === 'wheelhouse' && who === 'ines' && marks.get('mara') === 'mara_radio') id = 'mara_door';
      let spot = id && anchors[id] ? set.anchor(id) : null;
      if (spot && !spots[set.name]?.[who]) {
        const walkOns = [];
        set.data.group?.traverse(o => { if (o.name === 'walk-on') walkOns.push(o); });
        const {y, doubles} = footing(who, spot.p, walkOns, set.floor);
        if (y !== spot.p.y) spot = {p:spot.p.clone().setY(y), yaw:spot.yaw};
        for (const o of doubles) for (const part of o.children) part.visible = false;
      }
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

  // What the player's state can put into a picture (state.js) is made with the place and hidden: made on the shot that
  // first shows it, it would be built behind a running picture.
  function furnish(set, state) {
    const mara = set.actors.mara;
    if (mara) {
      set.book ??= (() => {
        const book = new T.Mesh(new RoundedBoxGeometry(.035, .17, .12, 2, .008),
          new T.MeshStandardMaterial({color:0x7d1f17, roughness:.6}));
        book.position.set(.19, .95, .03);
        book.visible = false;
        return book;
      })();
      if (set.book.parent !== mara.root) mara.root.add(set.book); // she may have been freed and loaded again
    }
    const fleet = fleets[set.name];
    if (fleet && !set.fleet) {
      set.fleet = new T.Group();
      const glass = new T.MeshBasicMaterial({color:new T.Color(0xffb266).multiplyScalar(3)});
      const hull = new T.MeshStandardMaterial({color:0x15100c, roughness:.8});
      const bulb = new T.SphereGeometry(.07, 10, 8), shell = new RoundedBoxGeometry(1.5, .28, .55, 2, .12);
      for (const [x, z] of fleet.at.slice(0, 6)) {
        const lamp = new T.Mesh(bulb, glass), boat = new T.Mesh(shell, hull);
        lamp.position.set(x, fleet.y + .35, z);
        boat.position.set(x + .3, fleet.y - .05, z);
        set.fleet.add(lamp, boat);
      }
      set.fleet.visible = false;
      set.scene.add(set.fleet);
    }
    // the figures are people to load, so only for a state that has them
    if (!waiting[set.name] || !state.waiting || set.waiting) return null;
    set.waiting = new T.Group();
    set.scene.add(set.waiting);
    return Promise.all(waiting[set.name].map((p, i) => createActor(['spare', 'sil', 'ines'][i], {silhouette:true}).then(actor => {
      actor.place(vec(p), i * 2.3);
      actor.update(.001, {still:true});
      set.waiting.add(actor.root);
    }).catch(error => console.warn('Afterlight waiting figure', error))));
  }

  // What you carried stays in frame (state.js): distance, the ledger, the fleet, the ones left behind.
  function carry(set, water, id) {
    const mara = set.actors.mara;
    for (const [who, dist, turn] of [['sil', carried.silDist, carried.silTurn], ['teo', carried.teoDist, carried.teoDist > 0 ? .7 : 0],
      ['ines', carried.inesDist, carried.inesDist > 0 ? .7 : 0]]) {
      const actor = set.actors[who];
      if (!actor?.root.visible || !mara?.root.visible) continue;
      actor.root.position.addScaledVector(flat(tmp.subVectors(actor.root.position, mara.root.position)), dist);
      actor.root.rotation.y += turn;
    }
    set.data.ledger?.(carried.ledger);
    furnish(set, carried); // made with the place (build below); this covers what the state has only now brought in
    if (set.book) set.book.visible = carried.ledger && id !== 'spire-aprons' && id !== 'spire-salt'; // a box at her hip, nothing holds it
    if (set.fleet) { set.fleet.visible = Boolean(carried.boats); set.fleet.position.y = set.name === 'deck' ? 0 : water; } // the deck stays put; the shore sinks
    if (set.waiting) set.waiting.visible = carried.waiting;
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
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    // setting a canvas's size, even to what it is, waits for the card: 933 ms on an M3 Pro while a place was building
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const rig = createCamera({camera, lens, canvas,
    // faces in close-up are never drawn under 85 percent
    fit:close => size(close ? Math.min(wanted, 1) : wanted)});
  const acts = createActs({camera, canvas, lens, motion:() => api.motion});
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

  // how the face a choice will cost takes it, in the shared people's own feelings
  const reaction = ({brow = 0, smile = 0, frown = 0, eyesDown = false}) =>
    smile > 0 ? ['warm', .55 + brow] : frown > 0 || eyesDown ? ['grief', .55 + frown] : brow < 0 ? ['anger', .55] : ['worry', .6];

  /** Townsfolk never stand between a close shot and what it is on. */
  const spot = new T.Vector3();
  function clearTownsfolk(set, view) {
    if (!view?.subject || !/^(cu|tight|choose|profile|medium|insert|ots|low)$/.test(view.kind)) return;
    const {pos, subject} = view, dx = subject.x - pos.x, dz = subject.z - pos.z, length = dx * dx + dz * dz || 1e-6;
    const clear = o => {
      o.getWorldPosition(spot);
      const t = T.MathUtils.clamp(((spot.x - pos.x) * dx + (spot.z - pos.z) * dz) / length, 0, .85);
      return Math.hypot(pos.x + dx * t - spot.x, pos.z + dz * t - spot.z) >= .6;
    };
    set.data.group.traverse(o => { if (o.name === 'crowd' && !clear(o)) o.visible = false; });
    // the families waiting: nobody of them in front of a face either
    for (const figure of set.waiting?.children ?? []) figure.visible = clear(figure);
  }
  const chin = new T.Vector3();
  // the water the player sent (flood.js): its own shots, in place of the film's while they run
  const flooding = createFlooding({renderer, camera, lens, lamps, carryWicks, software, targets:[lensKind, mirrorKind], picture});
  function draw(now) {
    if (dead) return;
    tick = 0;
    if (!active || paused || !current) return;
    tick = requestAnimationFrame(draw);
    if (rehearsing && !playing) return; // under the first start's page: nothing to see, and the building wants the frame
    const gap = previous ? (now - previous) / 1000 : 1 / 60;
    if (previous && gap < 1 / 62) return;
    previous = now;
    pace(gap);
    const dt = Math.min(.05, gap);
    time += dt;
    if (flooding.draw(gap, time)) return;
    rig.advance(dt, acting || Boolean(later?.on || walking || directed));
    // the script's next shot of this line, when its time comes (never over a verb)
    // A thing only shown: started after its wait, ended after its two seconds (acts.js). The line's shot does not run
    // on under it: a cut there would be given this shot's lens back when the thing went.
    if (later && later.set !== current) later.end();
    if (later && !later.on && (later.wait -= dt) <= 0) later.start();
    if (later?.on && (later.age += dt) > 2) later.end();
    if (reel && !walking && !acting && !later?.on && reel.at + 1 < reel.count && (reel.held += dt) >= reel.seconds(reel.at)) reel.shoot(reel.at + 1);
    const set = current;
    walking?.update(set, dt);
    const speaking = set.actors[line.who]?.root.visible ? set.actors[line.who] : null;
      if (line.who && line.who !== talk.who) { talk.before = talk.who; talk.who = line.who; }
    for (const [who, actor] of Object.entries(set.actors)) {
      if (!actor.root.visible) continue;
      let look = null, mine = false;
      const partner = walking ? null : partnerOf(set.actors, who, line.node, line.i ?? 0, {who:line.who, before:talk.before}, a => a.root.visible || unseen.includes(a));
      if (partner) look = partner.head(lookAt);
      else if (speaking && speaking !== actor) look = speaking.head(lookAt);
      else {
        const other = Object.values(set.actors).find(a => a !== actor && (a.root.visible || unseen.includes(a)));
        if (other && (!walking || other.root.position.distanceTo(actor.root.position) < 3)) look = other.head(lookAt);
      }
      // turned toward us while chosen about: eyes follow the turn, not the person beside
      if (rig.shot?.kind === 'choose' && actor === speaking && !rig.shot.gaze) {
        // ...and go from one answer to the other
        const yaw = actor.root.rotation.y, aside = Math.floor(time / 1.5) % 2 ? .6 : -.6;
        look = actor.head(lookAt);
        look.x += Math.sin(yaw) * 1.5 + Math.cos(yaw) * aside;
        look.z += Math.cos(yaw) * 1.5 - Math.sin(yaw) * aside;
        mine = true;
      }
      // the one the picture is about looks to the one who answers, and Mara looks at what she decides over
      if (rig.shot?.gaze) {
        const at = rig.shot.on === who ? lookAt.copy(rig.shot.gaze) : who === 'mara' ? set.actors[rig.shot.on]?.head(lookAt) : null;
        if (at) { look = at; mine = true; }
      }
      const weighed = face?.on === who;
      if (weighed && face.eyesDown && who !== 'mara') {
        look = actor.head(lookAt);
        look.x += Math.sin(actor.root.rotation.y);
        look.z += Math.cos(actor.root.rotation.y);
        look.y -= .55;
        mine = true;
      }
      // a hard line lands on the one who hears it: the eyes drop to the other's hands for a moment, then come back
      if (partner && speaking !== actor && (line.mood === 'grief' || line.mood === 'hush') && time - line.at > 1.3 && time - line.at < 2.6) {
        look = partner.head(lookAt);
        look.y -= .42;
        mine = true;
      }
      // they look at you when you leave it too long or it goes wrong; a burnt hand is held and looked at
      const took = remark && remark.node === line.node && (remark.hurt || time - remark.at < 6) ? remark : null;
      if (took && !(who === 'mara' && !took.hurt)) {
        look = who === 'mara' ? actor.hand(lookAt) : lookAt.copy(camera.position);
        mine = true;
      }
      if (who === 'mara' && Boolean(took?.hurt) !== Boolean(actor.nursing)) {
        actor.nursing = Boolean(took?.hurt);
        const yaw = actor.root.rotation.y;
        actor.person?.reach('right', took?.hurt ? actor.head(new T.Vector3()).add(tmp.set(Math.sin(yaw) * .26, -.32, Math.cos(yaw) * .26)) : null);
      }
      // acting/direct.js and cast.js read this: whom to attend to, and where this line has got to
      actor.eyes = {own:mine, partner, speaking:who === line.who, feel:feelingFor(line.node, line.i, who === line.who, line.key),
        since:time - line.at, length:line.length || 3, clock:time, level:Boolean(rig.shot?.look && !walking)};
      // close in, a chin dropped past fifteen degrees hides the eyes behind the hairline
      if (look && rig.shot?.look && !walking) {
        const own = actor.head(chin);
        look.y = Math.max(look.y, own.y - .27 * Math.hypot(look.x - own.x, look.z - own.z));
      }
      if (directed && set.looks?.[who]) look = set.looks[who].clone();
      actor.reaction = weighed ? reaction(face) : took ? (who === 'mara' ? took.hurt ? ['grief', .8] : null : ['worry', .75]) : null;
      actor.update(dt, {look, mouth:mouth(who), mood:line.mood, speech:speech(who)});
    }
    // after a walk or a job, too (the night's pieces place their own people)
    if (!walking && !directed) keepApart(set.actors, {set, camera});
    const move = !walking && !directed && rig.follow(time, api.motion ? 1 : 0, squeeze);
    if (directed) aim(dt);
    const shot = rig.shot;
    let power = 0;
    if (shot?.lamp && !walking) { set.flame.position.copy(shot.lamp.p); power = shot.lamp.power; }
    else if (set.props) { set.props.mark('lamp', set.flame.position).y += .02; power = .55; }
    if (set.props) { // the night bag: its rings, and what has just been taken from it
      const satchel = bagView?.isConnected ? bagView.querySelector('.satchel') : null;
      set.props.update(time, Boolean(satchel), satchel?.dataset.taking);
    }
    set.flame.distance = 4;
    // a light the piece carries (set.lamp = {p, power, distance}), so no new light has to compile
    if (directed && set.lamp) { set.flame.position.copy(set.lamp.p); power = set.lamp.power; set.flame.distance = set.lamp.distance ?? 4; }
    if (move && move.lantern) { power = 1.65; set.flame.distance = 5; }
    // a lantern already played gutters; a knock makes it stand up
    power *= carried.lantern * (squeeze?.flame ?? 1);
    if (carried.lantern < 1) power *= 1 + .25 * Math.sin(time * 13) * Math.sin(time * 3.1);
    if (flare) {
      const since = time - flare.at, beats = Math.min(flare.count, Math.floor(since / .45) + 1);
      power *= 1 + flare.add * beats * Math.max(0, 1 - Math.max(0, since - .45 * flare.count) / 1.5);
    }
    // the wheelhouse lamp hangs over their heads and put a white shine on both crowns: always half there
    const lamplit = walking ? null : directed ? directed.lit : shot?.lamplit;
    const dim = current.name === 'wheelhouse' || (shot?.look && !walking) ? DIM : 1;
    set.flame.intensity = power * dim * (1 + Math.sin(time * 9.7) * .05 + Math.sin(time * 23) * .03);
    if (set.data.group) {
      const talker = time - line.at > .5 && time - line.at < line.length + 1.5 ? set.actors[line.who] : null;
      set.data.group.userData.attend = talker?.root.visible ? talker.head(set.voiceAt ??= new T.Vector3()) : null;
    }
    // update() draws the reflections: a lantern that has just come into a hand must already be out of the count,
    // or every program of the set is built again for one lamp more (the draw below moves it, too late)
    carryWicks(set);
    set.data.update?.(time, dt, camera);
    set.data.face?.(set.actors.mara);
    // the tower's city swells with the voice that is speaking: the take's own loudness, 60 values a second
    set.data.voice?.(voice?.env && !voice.audio.paused && !voice.audio.ended ? voice.env[Math.floor(voice.audio.currentTime * 60)] || 0 : 0);
    if (!walking) acts.update(current, dt, time);
    // update() sets every practical from its base each frame, so this does not compound.
    // In a picture of a face its own lamp stays up and the ones in front of it go down (facelight.js).
    holdLamps(set, lamplit);
    if (dim < 1 && !lamplit) for (const {light:lamp} of set.data.practicals ?? []) if (lamp) lamp.intensity *= dim;
    // the wheelhouse's own warm key at full strength burned nose tips and lips orange in close-ups
    const own = set.data.closeKey;
    if (own && !lamplit) own.light.intensity = own.base * (dim < 1 ? .6 : 1);
    // the gate nine years ago is silhouettes; lift it so it never reads as an empty black card
    renderer.toneMappingExposure = (set.data.exposure ?? 1) * (set.name === 'memory' ? 1.3 : lamplit ? lamplit.stop : shot?.look && !walking ? .9 : 1);
    if (set.data.lean) lamps(set);
    carryWicks(set);
    if (drown?.step(dt)) drown.finish();
    lens.render(set.scene, camera, null, null, dt);
    if (handing) handOver();
    pinned?.();
  }
  function onScreen(point) {
    const p = point.clone().project(camera);
    if (p.z > 1) return null;
    return {x:canvas.offsetLeft + (p.x + 1) / 2 * canvas.clientWidth, y:canvas.offsetTop + (1 - p.y) / 2 * canvas.clientHeight,
      seen:Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05};
  }
  const run = () => { if (!tick && !dead && active && !paused && current) { previous = 0; tick = requestAnimationFrame(draw); } };

  /** The picture on screen, taken while the camera still stands where it was taken from. */
  function hold() {
    carryWicks(current);
    lens.render(current.scene, camera, null, null, 0);
    picture();
  }
  function picture() {
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext('2d').drawImage(canvas, 0, 0);
    // the wide picture sits in a band between two black bars (fit): its copy sits in the same band, not stretched
    still.style.top = canvas.style.top;
    still.style.height = canvas.style.height;
    still.getAnimations().forEach(fade => fade.cancel());
    still.style.display = '';
    handing = true;
  }
  /** Called once the new place has drawn: one crossfade from the old picture to it. */
  function handOver() {
    handing = false;
    still.animate([{opacity:1}, {opacity:0}], {duration:520, easing:'ease-in-out', fill:'forwards'})
      .finished.then(() => { if (!handing) still.style.display = 'none'; }, () => {});
  }
  function enter(set) {
    const wet = flooding.drop(); // the flood's last picture is already held, or (stopped early) not to be taken again
    if (current !== set) {
      const shown = current && canvas.style.visibility === 'visible';
      if (shown && !handing && !wet) hold(); // twice before a draw: the one on screen is still the first
      wanted = 0;
      size(0); // every place is measured afresh
      slowFor = 0;
      mean = 0;
      settling = 2;
      if (!shown) canvas.animate?.([{opacity:0}, {opacity:1}], {duration:520, easing:'ease-out'}); // out of black, the story's own or the title's
      current = set;
      rainOn(set.name); // how wet the people here are
    }
    canvas.style.visibility = 'visible';
  }

  canvas.addEventListener('webglcontextlost', () => { dead = true; canvas.remove(); }, {signal:events.signal});

  let lastSpec = '', calmed = ''; // calmed: the line the night street was last set for
  const api = {
    ok:true,
    motion:true,
    /** Stage one moment. Returns false when it has to be a black card. */
    show(spec) {
      if (dead) return false;
      drown?.finish(true);
      mourned?.(); // left in the middle of the ending's pictures: the set is given back first
      const {node = {}, art = '', speaker = '', text = '', mood = 'rain'} = spec;
      flooding.release(node.id);
      drowned &&= node.id === 'recording' && spec.line >= 3;
      if (spec.title) calmed = '';
      playing = !spec.title;
      const fromTitle = titled; // from the title the picture comes up as it always did: no card
      titled = Boolean(spec.title);
      if (drowned) { api.black(); return true; }
      directed = null;
      stays = stays.filter(k => k.node === node.id || (k.object.removeFromParent(), false));
      // which place and who is in it (shots.js; tests/there.test.mjs holds every scene to it)
      const {set, cast, row} = stageAt(node, spec.line, art, spec);
      let last = row && spec.line >= node.lines.length - 1;
      this.place = set;
      const script = () => spec.title || spec.pov || spec.insert ? [] : spec.peek ? peekShot(node, spec.peek) : planShots(node, spec.line, {set, cast, choosing:spec.choosing});
      // an ending's last line keeps its own shot if the script has one; its object closes under the title
      if (last && spec.line < node.lines.length && script().length) last = false;
      const plan = last ? [] : script();
      const kept = outlook = inFrame(spec.title ? null : spec.state);
      const who = speaker ? speakerId(speaker) : '';
      const key = speaker + '|' + text;
      if (key !== line.key) line = {key, who, mood, length:who ? text.split(/\s+/).length * .33 : 0, at:time};
      line.mood = mood;
      line.node = node;
      line.i = spec.line ?? 0;
      // the closing move keeps running under the ending's title
      const same = JSON.stringify([set, cast, spec.title, node.id, last ? 'last' : [art, spec.line],
        spec.choosing, spec.insert, spec.peek, spec.pov && spec.face, kept]);
      if (same === lastSpec && current) { canvas.style.visibility = 'visible'; run(); return true; }
      lastSpec = same;
      face = null;
      squeeze = flare = null;
      acts.clear();
      later = null;
      reel = null;
      acting = false;
      const request = ++token;
      // the person who was speaking a moment ago must not linger into the next set
      // main.js holds the line's voice until this settles
      // a place still to be built comes up behind the loading picture: building it stalls the page
      host.querySelector(':scope > .world-loading.cover')?.remove();
      // every place this line cuts to, with everyone it shows there
      const needed = new Map(plan.length ? [] : [[set, cast]]);
      for (const shot of plan) needed.set(shot.set, [...new Set([...needed.get(shot.set) ?? [], ...shot.cast])]);
      const inScene = !spec.title && !fromTitle && node.id === lastNode;
      if (!spec.title) lastNode = node.id;
      // a scene's other places (a memory, the far end of a call) are built with its first line, not in the middle of it
      if (!spec.title && !inScene) for (let l = spec.line + 1; l < node.lines.length; l++) for (const shot of planShots(node, l, {set, cast})) {
        needed.set(shot.set, [...new Set([...needed.get(shot.set) ?? [], ...shot.cast])]);
      }
      // the callers a plug can cut to (patch.js) are built with their scene, never under the player's hand
      if (!spec.title) for (const c of node.patch ? node.choices : []) for (const shot of c.caller ? peekShot(node, c.caller.see) : []) {
        needed.set(shot.set, [...new Set([...needed.get(shot.set) ?? [], ...shot.cast])]);
      }
      // everything this line cuts to is built before its picture moves: nothing is built behind a running one
      const unbuilt = [...needed].some(([name, who]) => !builtPlaces.has(name) || who.some(one => !stocked.has(name + ' ' + one)));
      // a cut inside a scene is plain black and builds only its own place; a change of scene, and the first one after
      // the title, takes the clock card until the rest of the chapter is built too
      const others = spec.title || inScene ? [] : unready(needed);
      const midway = Boolean(!spec.title && current && (unbuilt || others.length));
      let going = null, covered = null, staged = null;
      const build = () => going ??= spec.title ? Promise.all([...needed].map(([name, who]) => stage(name, who, () => request === token))) : gather([...needed], others);
      curtain = midway;
      if (midway || !spec.title && unbuilt) {
        const cover = host.appendChild(Object.assign(document.createElement('div'), {className:'world-loading cover'}));
        cover.innerHTML = '<span class="eyebrow">Bellweather</span>';
        // a place still to be built is seconds of black: the card goes up with the cover, and the build starts as
        // soon as it has been painted. New people only are quick; if they are not, the card comes after 3 s
        if (api.card && [...needed.keys(), ...others.map(one => one.place)].some(name => !builtPlaces.has(name) && !given.has(name))) {
          staged = painted().then(build);
          covered = card(staged);
        } else if (api.card) setTimeout(() => { if (request === token && cover.isConnected) covered = card(build()); }, 3000);
      }
      staged ??= build();
      // under the card, so that no black is left behind when it goes
      staged.catch(() => { if (request === token && !spec.title) stand(node); });
      this.loading = staged.finally(() => covered).finally(() => {
        if (request !== token) return;
        curtain = false;
        host.querySelector(':scope > .world-loading.cover')?.remove();
      }).then(built => {
        if (request !== token || dead) return;
        unstand();
        if (walking) return;
        const places = new Map([...needed.keys()].map((name, i) => [name, built[i]]));
        rig.dropEnding();
        carried = kept;
        const water = spec.title ? 0 : row ? row.water : tide(node.time);
        const surged = new Set();
        /** One shot: the place dressed, the people put and directed, and the camera on what the note says. */
        if (!spec.title) { for (const [name, people] of needed) for (const who of people) promised.delete(name + ' ' + who); }
        const shoot = k => {
          const note = plan[k];
          const name = note?.set ?? set;
          const loaded = places.get(name);
          const here = (note?.cast ?? cast).filter(who => loaded.actors[who]);
          place(loaded, here, art);
          carry(loaded, water, node.id);
          // hands, feelings and looks change on the shot: the notes up to this one
          const staged = note ? {...node, stage:node.stage.slice(0, note.i + 1)} : node;
          const beats = beatsFor(staged, spec.line, spec.choosing);
          turnToward(loaded.actors, node, spec.line, id => Boolean(beats.get(id)?.do));
          direct(loaded.actors, staged, spec.line, {choosing:spec.choosing, set:loaded});
          keepApart(loaded.actors, {set:loaded});
          halfTurn(loaded.actors, node, spec.line, id => /^steer/.test(beats.get(id)?.do ?? '')); // not a wheel held hard
          loaded.data.light?.(spec.title ? 'night' : row ? row.light : daylight(node.time));
          loaded.data.water?.(water);
          loaded.data.flood?.(node.id === 'undertow' ? .22 : 0);
          loaded.data.hold?.(null);
          // the places answer to the story
          loaded.data.write?.(node.writing ?? [], node); // its signs, tags and headlines, on real things
          flooding.morning(loaded, spec.title ? '' : node.id);
          const hours = /^(\d+):(\d+)$/.exec(node.time ?? '');
          if (hours && loaded.name !== 'memory') loaded.data.clock?.(+hours[1] + +hours[2] / 60);
          if (loaded.name === 'lane') {
            loaded.data.door(node.id === 'returns' ? 1 : 0);
            loaded.data.shine(node.id === 'returns' && spec.line >= 2 ? 0 : 1);
            loaded.data.paste(node.id !== 'returns' && spec.line >= 1);
            loaded.data.lantern.position.copy(loaded.data.lantern.userData.rest ??= loaded.data.lantern.position.clone());
          }
          if (loaded.name === 'memory') {
            if (!spec.title && calmed !== node.id + ':' + spec.line) { calmed = node.id + ':' + spec.line; loaded.data.calm?.(node.id === 'recording' ? spec.line : 0); }
            const woken = node.id === 'recording' && spec.line >= node.lines.length - 1;
            loaded.data.home?.(woken ? 1 : 0);
            loaded.data.pull?.(woken ? 1 : 0);
          }
          if (node.id === 'wick' && loaded.name === 'quay' && !surged.has(loaded)) { surged.add(loaded); loaded.data.surge?.(water + .22, 9); }
          loaded.data.group.traverse(o => { if (o.name === 'crowd') o.visible = true; });
          if (loaded.props) loaded.props.group.visible = !last;
          for (const actor of Object.values(loaded.actors)) actor.update(.001, {still:true});
          loaded.scene.updateMatrixWorld(true);
          enter(loaded);
          resize();
          if (spec.pov && !spec.title) face = {...spec.face};
          rig.take(api, loaded, spec, {cast:here, name:set, last, row, speaker:who, beat:note, scene:node.id});
          unseen = spec.title || spec.pov || last ? [] : rig.unbehead(loaded, here, who);
          clearTownsfolk(loaded, rig.shot);
          // nobody the camera left out keeps a sheet or a lantern hanging in the air
          for (const name of here) {
            const actor = loaded.actors[name];
            if (actor.root.visible || !actor.staged) continue;
            actor.staged.clear();
            actor.staged = null;
          }
          shown = here;
          canvas.dataset.ready = loaded.name;
          canvas.dataset.cast = here.join(' ');
          if (reel) { reel.at = k; reel.held = 0; }
        };
        if (plan.length > 1) {
          const words = text.split(/\s+/).length;
          // a shot gets its share of the line as spoken, never under two seconds, longer where the note says how long
          const span = () => voice && voiceFor === key && Number.isFinite(voice.audio.duration) ? voice.audio.duration : Math.max(3.05, 1 + words * .365);
          // a picture of a thing gives way to the speaker within two seconds (shots.js `brief`)
          reel = {at:0, held:0, count:plan.length, shoot, seconds:k => plan[k].brief ? Math.min(2, Math.max(1.2, span() * .4))
            : Math.max(2.2, span() / plan.length, Math.min(10, plan[k].secs))};
        }
        shoot(0);
        // not for the title or a look through her eyes: those are not a new scene
        if (!spec.title && !spec.pov && node.id !== swept) {
          swept = node.id;
          sweep([...needed].map(([name, people]) => [places.get(name).name, people]));
        }
        run();
      }).catch(error => {
        console.warn('Afterlight film shot failed, keeping the last picture:', set, error);
        if (request !== token) return;
        lastSpec = '';
        if (!spec.title) stand(node);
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
      if (!want.stay) rig.consider(current, {kind:lantern ? 'insert' : 'profile', on:lantern ? 'lantern' : on, key:'consider'}, shown);
    },
    shotKey:'',
    place:'',
    /** Something to do in this picture (hold.js). at() is where the verb stands, in the screen's pixels. */
    act(want, shows) {
      if (dead || !current || walking || failed) return null;
      // Only shown: it cuts in after 1.4 s of drawn time, done before camera.js gives up a very close face (3.5 s).
      // Started at once it was the first picture of the line, and the line's own shot was not seen until it had gone.
      // `shows` is told when it cuts in.
      // Never over a line that is being said: that picture keeps its face (camera.js fault); the thing waits for the words.
      if (want.auto) {
        let made = null;
        const mine = later = {set:current, wait:1.4, age:0, on:false,
          start() {
            const rest = line.length + .4 - (time - line.at);
            if (rig.shot?.said && rest > 0) { mine.wait = rest; return; }
            mine.on = true; made = acts.start(mine.set, want); if (made) shows?.(); else mine.end();
          },
          end() { if (later === mine) later = null; made?.end(); }};
        return {progress() {}, event() {}, free() {}, end:mine.end};
      }
      const made = acts.start(current, want);
      if (!made) return made;
      // while something is being done with the hands, the camera stays with it
      acting = !want.auto;
      return {
        progress(p, done, state) { if (done) acting = false; made.progress(p, done, state); },
        event(name) {
          made.event(name);
          if (['nudge', 'giveup', 'miss', 'slip', 'slam'].includes(name)) remark = {node:line.node, at:time, hurt:name === 'slip' || Boolean(remark?.hurt && remark.node === line.node)};
        },
        free() { made.free(); },
        end() { acting = false; made.end(); },
      };
    },
    /** A timed choice closing in (beats.js pressure), or a hold. null lets go. */
    pressure(value) { squeeze = value; },
    /** The flame stands up once for each knock. */
    flare(add, count) { flare = {add, count, at:time}; },
    // ---- the night's pieces (src/night/play.js) ----
    get renderer() { return renderer; },
    /** A set of the piece's own, dressed for this scene, with `cast` standing on their marks. The shot rig is off
        until release(); cam() moves the camera. Resolves with the set (anchor(), actors, scene, data, looks, lamp). */
    async direct(name, cast = [], {node = /** @type {any} */ ({})} = {}) {
      if (dead) throw new Error('Afterlight film unavailable');
      const request = ++token;
      playing = true;
      reel = null;
      acting = false;
      lastSpec = '';
      face = null;
      squeeze = flare = null;
      acts.clear();
      later = null;
      rig.dropEnding();
      host.querySelector(':scope > .world-loading.cover')?.remove();
      let black = false;
      if (!builtPlaces.has(name)) {
        const held = current && canvas.style.visibility !== 'hidden';
        const cover = host.appendChild(Object.assign(document.createElement('div'), {className:'world-loading cover' + (held ? ' held' : '')}));
        if (!held) cover.innerHTML = '<span class="eyebrow">Bellweather</span>';
        black = !held && Boolean(api.card);
      }
      const start = () => jumpQueue([name], within([[name, cast]], stage(name, cast)));
      const staged = black ? painted().then(start) : start(), covered = black ? card(staged) : null;
      const set = await staged.finally(() => covered).finally(() => { if (request === token) host.querySelector(':scope > .world-loading.cover')?.remove(); });
      for (const who of cast) promised.delete(name + ' ' + who);
      if (request !== token || dead) throw new Error('Another picture took over');
      unstand();
      rig.reset();
      const here = cast.filter(who => set.actors[who]);
      for (const actor of Object.values(set.actors)) {
        actor.staged?.clear();
        actor.staged = null;
        actor.reaction = null;
        actor.play('idle');
      }
      place(set, here, '');
      set.looks = {};
      set.lamp = null;
      set.key.intensity = set.rim.intensity = 0;
      if (set.look) set.look.key.intensity = 0;
      set.data.light?.(daylight(node.time));
      set.data.water?.(tide(node.time));
      set.data.flood?.(0);
      set.data.hold?.(null);
      set.data.write?.(node.writing ?? [], node);
      flooding.morning(set, node.id);
      const hours = /^(\d+):(\d+)$/.exec(node.time ?? '');
      if (hours && name !== 'memory') set.data.clock?.(Number(hours[1]) + Number(hours[2]) / 60);
      set.data.group.traverse(o => { if (o.name === 'crowd') o.visible = true; });
      if (set.props) set.props.group.visible = true;
      for (const actor of Object.values(set.actors)) actor.update(.001, {still:true});
      set.scene.updateMatrixWorld(true);
      const first = set.actors[here[0]];
      const look = first ? first.head(new T.Vector3()) : set.anchor(Object.keys(set.data.anchors)[0]).p.clone().add(tmp.set(0, 1.2, 0));
      const yaw = first?.root.rotation.y ?? 0;
      const p = look.clone().add(tmp.set(Math.sin(yaw) * 2.6, .15, Math.cos(yaw) * 2.6));
      directed = {set, p, look, fov:35, from:{p:p.clone(), look:look.clone(), fov:35}, t:0, secs:0};
      shown = here;
      this.place = name;
      canvas.dataset.ready = name;
      canvas.dataset.cast = here.join(' ');
      enter(set);
      resize();
      run();
      return set;
    },
    /** The ending's three pictures (mourn.js). Everything is built and drawn under a black cover before the first;
        show(i) puts picture i up and end() gives the set back. */
    async mourn(who, saw, ending) {
      const {set:name, node} = mournScene(who);
      const set = await api.direct(name, who === 'teo' ? ['mara', 'teo'] : ['mara'], {node});
      flooding.morning(set, ending); // staged under its own name, but it is that morning
      // direct() runs the picture at once: covered again before its first frame
      const cover = host.appendChild(Object.assign(document.createElement('div'), {className:'world-loading cover'}));
      try {
        const loss = await dressLoss(set, who, saw, renderer), mine = token;
        direct(set.actors, node, 0, {choosing:false, set});
        set.actors.mara.root.visible = true;
        await upload(renderer, set.scene);
        await compile(set);
        mourned = () => { mourned = null; loss.undo(); };
        return {
          count:loss.count,
          line:loss.line,
          seconds:loss.seconds,
          show(i) {
            if (mine !== token) return;
            const shot = loss.show(i);
            api.cam(shot.from, shot.look, shot.fov);
            // the slow move starts once the first position has been drawn
            nextFrame().then(nextFrame).then(() => { if (mine === token) api.cam(shot.to, shot.look, shot.fov, 9); });
          },
          end() { mourned?.(); if (mine === token) api.release(); },
        };
      } finally { cover.remove(); }
    },
    /** While directed: the camera goes to `pos` looking at `look` (Vector3 or [x, y, z]). */
    cam(pos, look, fov = 35, seconds = 0) {
      if (!directed) return;
      const from = {p:camera.position.clone(), look:new T.Vector3().lerpVectors(directed.from.look, directed.look,
        directed.secs ? T.MathUtils.smoothstep(directed.t / directed.secs, 0, 1) : 1), fov:camera.fov};
      const point = v => Array.isArray(v) ? vec(v) : v.clone();
      Object.assign(directed, {from, p:point(pos), look:point(look), fov, t:0, secs:seconds});
      // a piece that frames a face gets the same one lamp from one side (facelight.js)
      const {set} = directed, faces = Object.entries(set.actors).filter(([, a]) => a.root.visible)
        .map(([who, a]) => ({who, head:a.head(new T.Vector3())})).map(f => ({...f, off:f.head.distanceTo(directed.look)}))
        .filter(f => f.off < 1.2).sort((a, b) => a.off - b.off);
      // some pieces call this every frame: light again only when the face or the lens has really moved
      const about = faces.slice(0, 2).map(f => f.who) + ' ' + [...directed.p.toArray(), ...directed.look.toArray()].map(n => Math.round(n * 3));
      if (about === directed.about) return;
      directed.about = about;
      for (const spot of set.look?.group.children ?? []) if (spot.isSpotLight) spot.intensity = 0;
      directed.lit = faces.length ? faceLight(set, {kind:faces.length > 1 && faces[0].off > .3 ? 'two' : 'cu', scene:'night ' + set.name,
        on:faces[0].who, pos:directed.p, target:directed.look, look:faces[0].head, lamp:set.lamp}, () => Infinity) : null;
    },
    /** The piece is over: hands down, and the next line is staged again. */
    release() {
      if (!directed) return;
      for (const actor of Object.values(directed.set.actors)) {
        for (const limb of ['left', 'right']) actor.person?.reach(limb, null);
        actor.person?.play('idle', {root:false, fade:.3});
      }
      directed = null;
      lastSpec = '';
      acts.clear();
    },
    /** A night line is about to be said: set before its audio starts, so the mouth moves and the lip track loads. */
    speak(speaker, text, mood = 'rain') {
      const who = speaker ? speakerId(speaker) : '';
      line = {key:speaker + '|' + text, who, mood, length:who ? text.split(/\s+/).length * .33 : 0, at:time};
    },
    screen:point => onScreen(point),
    /** What of `objects` is under a pointer event, or null. */
    pick(event, objects) {
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2), camera);
      return ray.intersectObjects(objects, true)[0] ?? null;
    },
    /** A piece's object that stays while the story is in this scene. */
    keep(object, node) { stays.push({object, node}); },
    /** Warm up sets one after another, so a cut never waits on a load. A story node means the set and people it opens on. */
    preload(names, built, wanted = () => true, next = false) {
      const cast = Array.isArray(built) ? built : null, list = [names].flat();
      const where = name => typeof name === 'string' ? [name, cast ?? []] : name.place && name.people ? [name.place, name.people] : opening(name);
      const whole = Boolean(list[0]?.people); // a chapter's places (places()): their people are kept until the next one
      if (whole) chapter = new Set(list.flatMap(({place, people = []}) => people.map(who => place + ' ' + who)));
      const make = name => {
        const [place, people] = where(name);
        for (const who of people) promised.add(place + ' ' + who);
        return stage(place, people);
      };
      // next: the first is what the player will press for. Said now, before any other build has started,
      // and only for that one: the rest of this list waits for it like everything else
      const head = next && !dead ? jumpQueue([where(list[0])[0]], make(list[0])) : null;
      // A bare name in a chapter's list is the title's quay. Once the story plays it is not built: no card waits for it, so
      // the next card only woke it and its textures went up under the running picture. The title builds it if asked for.
      const spare = name => whole && playing && typeof name === 'string';
      const all = list.reduce((before, name, i) => before.then(() => head && !i ? head : dead || !wanted() || spare(name) ? undefined : make(name))
        .then(() => { if (!cast) built?.(i + 1); }), Promise.resolve()).catch(error => console.warn('Afterlight preload', names, error));
      if (whole) {
        listed = list.filter(entry => entry.people);
      }
      return all;
    },
    /** The scenes that can come next, so their people are kept. Nothing loads while a picture is live:
        building a set stalls the page for seconds, so it happens under that scene's own loading picture. */
    prepare(nodes) { upcoming = nodes; },
    /** Every place these scenes show, on any line and in any shot, with everyone in each, in story order. */
    places(nodes, late = false) {
      const all = new Map();
      for (const node of nodes) {
        const art = typeof node.art === 'string' ? node.art : '';
        for (let line = 0; line < node.lines.length; line++) {
          const {set, cast} = stageAt(node, line, art);
          // memory and ward come late or in few endings: each gets the black at its own cut
          for (const [name, who] of [[set, cast], ...planShots(node, line, {set, cast}).map(shot => [shot.set, shot.cast])])
            if (late || name !== 'memory' && name !== 'ward') all.set(name, [...new Set([...all.get(name) ?? [], ...who])]);
        }
      }
      return [...all].map(([place, people]) => ({place, people}));
    },
    /** A test server's software renderer: nothing there to prepare. */
    software,
    /** The first start of a build (prepare.js): every place is built and drawn once, so the graphics card has compiled
        it before the player asks; the driver keeps that. `first`: the places met first stay built, the others are let
        go again (memory). No place is started after `until` (performance.now). */
    async rehearse(nodes, first, step, until) {
      const all = api.places(nodes, true).sort((a, b) => first.has(b.place) - first.has(a.place));
      rehearsing = true;
      keepers = first;
      let next = 0, done = 0;
      step(0, all.length);
      // one at a time: two queued twice the compiling, and the page stood still twice as long
      const worker = async () => {
        while (next < all.length && !dead && !playing && performance.now() < until) { // once the story has begun nothing is let go under it
          const {place:name, people} = all[next++];
          try {
            const set = await stage(name, people);
            if (!first.has(name) && !playing && set.name === name) { // another name: a neighbour stood in for it
              for (const actor of Object.values(set.actors)) actor.dispose();
              set.scene.traverse(o => o.shadow?.dispose());
              set.props?.dispose?.();
              set.data.dispose();
              sets.delete(name);
              building.delete(name);
              builtPlaces.delete(name);
              for (const key of stocked) if (key.startsWith(name + ' ')) stocked.delete(key);
            }
          } catch (error) { console.warn('Afterlight first start', name, error); }
          step(++done, all.length);
        }
      };
      await jumpQueue(all.map(one => one.place), worker());
      rehearsing = false;
      keepers = null;
    },
    /** The night street (recording:3): how far its water has come and how many lamps are out; null anywhere else. */
    street: () => STREET && current?.name === 'memory' ? current.data.street?.() ?? null : null,
    /** The wheel has stopped at her sill and the bell has rung: her window lights, on the water. */
    wake() { if (current?.name === 'memory') current.data.wake?.(); },
    /** After the gate wheel: Mum's death (drowning.js), then two seconds of nothing. The story waits for it. */
    async drowning() {
      const set = current;
      if (dead || drown || set?.name !== 'memory') return;
      const mara = await person(set, 'mara');
      if (current !== set) return;
      const left = await new Promise(done => {
        const scene = createDrowning({set, camera, lens, mara});
        drown = {step:scene.step, finish(cut = false) { drown = null; scene.end(); done(cut); }};
      });
      if (left) return; // somebody left the scene: nothing to black out or wait for
      drowned = true; // her last words are heard with nothing to see
      api.black(); // the old picture is gone before anything is said about the next
      await new Promise(done => setTimeout(done, 2000));
    },
    black() {
      flooding.release();
      flooding.drop();
      drown?.finish(true);
      token++;
      reel = null;
      lastSpec = '';
      current = null;
      canvas.style.visibility = 'hidden';
      handing = false;
      still.style.display = 'none';
      canvas.dataset.ready = 'black';
    },
    listen(audio, url) {
      const key = line.key;
      const take = {audio, env:null};
      voice = take;
      voiceFor = key;
      if (!HEARD_ONLY.has(/[0-9a-f]{16}/.exec(url)?.[0])) loadTrack(url.replace('/voices/', '/lips/').replace('.m4a', '.json')).then(t => { take.lips = t; }).catch(() => {});
      envelope(url).then(env => { take.env = env; }).catch(error => console.warn('Afterlight lip sync', error));
    },
    setActive(value) {
      active = value;
      canvas.style.display = value ? '' : 'none';
      if (value) run();
    },
    setPaused(value) { paused = value; if (!value) run(); },
    /** The player's water (flood.js). prepare(): while the choice stands; play(): a promise, or null when not ready. */
    flood:{
      prepare() {
        flooding.prepare(async stay => {
          // never behind a card (a save can open on the choice): the choice has to be on screen first
          const until = performance.now() + 30000, later = ms => new Promise(done => setTimeout(done, ms));
          await Promise.race([Promise.resolve(api.loading).catch(() => {}), later(30000)]);
          while ((standing?.open || host.querySelector(':scope > .world-loading.cover')) && performance.now() < until) await later(200);
          stay(); // the story has gone on: asking now would put these in front of the ending's own place
          sent = Promise.all([stage('tower', []), stage('market', ['mara'])]);
          return jumpQueue(['tower', 'market'], within([['tower', []], ['market', ['mara']]], sent));
        });
      },
      // only the tower has to be there: the market is waited for inside the piece, and the morning needs neither
      play(opts) {
        if (dead || !active || paused || current?.name !== 'tower' || canvas.style.visibility !== 'visible') return null;
        api.flood.prepare(); // chosen before it was asked for, or an earlier try was let go
        if (sent) jumpQueue(['tower', 'market'], sent); // the market is waited for now, whatever took the front since
        return flooding.play(current, opts);
      },
      skip:() => flooding.skip(),
      get age() { return flooding.age; },
      get report() { return flooding.report; },
    },
    /** The script's shots for the line on screen, and a way to jump between them: for the tests and picture scripts. */
    shots:() => reel ? {at:reel.at, count:reel.count} : {at:0, count:1},
    skip(k) { if (reel && k < reel.count) reel.shoot(k); },
    /** what the camera made of the picture that is up: kind, subject, and what still stands in the way (0: nothing) */
    probe:() => ({shot:rig.shot?.kind, on:rig.shot?.on, bad:rig.shot?.bad ?? 0, full:rig.shot?.full ?? 0, set:current?.name}),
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
      bagView = container;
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
      directed = null;
      playing = true;
      const request = ++token;
      reel = null;
      acting = false;
      lastSpec = '';
      rig.dropEnding();
      rig.reset();
      squeeze = flare = null;
      carried = inFrame();
      unstand();
      const held = new Set();
      const signal = new AbortController();
      const position = new T.Vector3(), camAt = new T.Vector3(), camTarget = new T.Vector3();
      let heading = 0, yaw = 0, ready = false, stopped = false, drag = null, near = null, spoken = null, finished = false;
      const seen = new Set();
      const ui = walkUI(container, {onSkip:() => finish(), onUse:() => use()});
      let opened = null, body = null;
      const finish = () => { if (!finished) { finished = true; onDone(); } };
      function speak(entry) {
        const [who, words] = entry.lines[entry.index];
        ui.say(who, words);
        line = {key:who + '|' + words, who:speakerId(who), mood:'rain', at:time, length:who ? words.split(/\s+/).length * .33 : 0};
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
        // the lantern she is bringing home hangs from her hand (stride.js)
        body ??= createStride(mara, set.data.lantern);
        const want = moving ? yaw + Math.atan2(-right, ahead) : heading;
        const [px, pz] = slide(set.data.walk, position.x, position.z, Math.sin(want) * .05, Math.cos(want) * .05);
        const open = Math.hypot(px - position.x, pz - position.z) > .01; // against a wall she stands
        const speed = body.pace(moving && open ? (has('shift') ? 2.7 : 1.25) : 0, dt);
        if (moving) {
          const turn = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
          heading += turn * Math.min(1, dt * 9);
          // the camera drifts round behind her, never while she walks towards it
          if (ahead > 0 && !drag) yaw += Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)) * Math.min(1, dt * .9);
        }
        if (speed > 0) {
          const [x, z] = slide(set.data.walk, position.x, position.z, Math.sin(want) * speed * dt, Math.cos(want) * speed * dt);
          position.set(x, position.y, z);
        }
        mara.place(position, heading);
        body.update(dt, position, heading);
        onStep?.(camera, position, dt);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        camTarget.set(position.x - fz * .42 + fx * .5, position.y + 1.25, position.z + fx * .42 + fz * .5);
        tmp.set(position.x - fz * .72 - fx * 2.5, position.y + 1.76, position.z + fx * .72 - fz * 2.5);
        const distance = camTarget.distanceTo(tmp), free = rig.clear(set, camTarget, tmp);
        if (free < distance) tmp.sub(camTarget).setLength(Math.max(.6, free)).add(camTarget);
        camAt.x = damp(camAt.x, tmp.x, 7, dt);
        camAt.y = damp(camAt.y, tmp.y, 7, dt);
        camAt.z = damp(camAt.z, tmp.z, 7, dt);
        camera.position.copy(camAt);
        camera.lookAt(camTarget);
        // no lamp follows her: the lane's own lamps, the lit window and the lantern in her hand
        set.key.intensity = set.rim.intensity = 0;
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
          const shown = !seen.has(place) && away < 14 && tmp.z < 1 && Math.abs(tmp.x) < .95 && Math.abs(tmp.y) < .9;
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
      const street = ['lane', [...new Set(['mara', ...listed.find(entry => entry.place === 'lane')?.people ?? []])]];
      const others = unready(new Map([street]));
      const unbuilt = [street[0], ...others.map(one => one.place)].some(name => !builtPlaces.has(name));
      const loading = container.appendChild(Object.assign(document.createElement('div'), {className:'world-loading' + (unbuilt || others.length ? ' cover' : '')}));
      loading.innerHTML = '<span class="eyebrow">Bellweather</span>';
      curtain = true;
      const build = () => gather([street], others);
      const staged = unbuilt && api.card ? painted().then(build) : build();
      const covered = unbuilt && api.card ? card(staged) : null;
      staged.finally(() => covered).finally(() => { if (request === token) curtain = false; }).then(([set]) => {
        loading.remove();
        if (request !== token || dead) return;
        place(set, ['mara'], '');
        // on foot nobody keeps the last scene's business
        for (const actor of Object.values(set.actors)) { actor.staged?.clear(); actor.staged = null; }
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
          body?.dispose();
          body = null;
          ui.destroy();
          delete canvas.dataset.walk;
          resize();
        },
      };
    },
  };
  return api;
}
