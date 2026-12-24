// Shared helpers and the kit for places-art/<id>.js (one file per place, both maps). Nothing a place adds
// collides or stands on a walked route. The Rain District's pieces go into blackout.js's merged batches, so
// they cost no draw calls; the ship's are a few meshes of their own (buildDeckPlaces, called by night.js).
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { textured } from './blackout-textures.js'
import { driftingSteam } from './blackout-rain.js'
import { washing } from './blackout-props.js'
import { lampLit, lampState } from './blackout-light.js'
import { burstLight } from './flash.js'
import { shellUniforms } from './impact.js'
import { ART, MOODS, registry } from './places-art/index.js'

const browser = () => typeof document !== 'undefined' && !!document.createElementNS
/** Shared by every place: seconds, a slow gusting 0..1, and the player's thrown light (flash.js). */
const uniforms = { time: { value: 0 }, wind: { value: .3 }, burst: burstLight.burst, burstAt: burstLight.burstAt, shell: shellUniforms.shell, shellAt: shellUniforms.shellAt, shellDir: shellUniforms.shellDir }

// Each place draws from its own run of numbers, so one place's change never moves another's pieces.
// The seeds are where the single shared run stood when each place began.
const SEEDS = { 'south-quay': 40503, 'orchid-row': 40503, 'needle-lane': 294618523, 'north-quay': 1409055354, concourse: 1409055354, 'relay-club': 4255304820, 'flight-deck': 40503, 'port-meridian': 665965125 }
const chance = id => {
  let seed = SEEDS[id] ?? 40503
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
}

// Painted and marquee letters on a 5 by 5 grid.
const GLYPHS = {
  D: '11110 10001 10001 10001 11110', I: '11111 00100 00100 00100 11111', M: '10001 11011 10101 10001 10001',
  N: '10001 11001 10101 10011 10001', O: '01110 10001 10001 10001 01110', P: '11110 10001 11110 10000 10000',
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '01111 10000 10000 10000 01111',
  E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000', H: '10001 10001 11111 10001 10001',
  L: '10000 10000 10000 10000 11111', R: '11110 10001 11110 10010 10001', S: '01111 10000 01110 00001 11110',
  T: '11111 00100 00100 00100 00100', U: '10001 10001 10001 10001 01110', Y: '10001 01010 00100 00100 00100',
}
export function letters(text, pixel, dot) {
  const wide = text.length*6 - 1
  for (const [n, letter] of [...text].entries()) GLYPHS[letter].split(' ').forEach((row, j) => {
    for (let i = 0; i < 5; i++) if (row[i] === '1') dot((n*6 + i - wide/2 + .5)*pixel, (2 - j)*pixel, n)
  })
}

// Cloth that lets the light behind it through. A lamp behind it shows through, with the shadow of whoever
// stands between (the place lamp, place-lamp.js); it sways, and goes white when the player's light hits it.
// at = the middle of the top edge; it hangs from there, facing +z before yaw.
export function sheet({ at, width = 1.5, height = 2.3, yaw = 0, colour = 0xcfc4aa, sag = .06, folds = .035, sway = .06, through = 1 }) {
  const g = new T.PlaneGeometry(width, height, Math.ceil(width*14), Math.ceil(height*8)).translate(0, -height/2, 0)
  const p = g.attributes.position, uv = g.attributes.uv, hang = new Float32Array(p.count)
  const turn = at[0]*3.1 + at[2]*1.7
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), h = -y/height
    hang[i] = h
    uv.setXY(i, x/1.2, y/1.2)
    p.setY(i, y - sag*Math.sin((x/width + .5)*Math.PI)*(1 - h*.6) - .018*h*Math.sin(x*13 + turn))
    p.setZ(i, folds*(.35 + h)*(Math.sin(x*11 + turn + h*2) + .4*Math.sin(x*29 - h*5)))
  }
  g.setAttribute('hang', new T.BufferAttribute(hang, 1))
  g.computeVertexNormals()
  const material = lampLit(new T.MeshStandardMaterial({ color: colour, normalMap: textured('hessian').normalMap, roughness: .92, side: T.DoubleSide }))
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  const own = { sheetSway: { value: sway }, sheetThrough: { value: through } }
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, own, { sheetTime: uniforms.time, sheetWind: uniforms.wind })
    shader.vertexShader = 'attribute float hang; uniform float sheetTime, sheetWind, sheetSway; varying float vHang;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vHang = hang;
      transformed.z += hang*hang*sheetSway*(.4 + sheetWind)*(sin(sheetTime*1.7 + position.x*2.3 + modelMatrix[3].x*3.) + .4*sin(sheetTime*3.9 - position.x*5. + hang*4.));`)
    shader.fragmentShader = 'uniform float sheetThrough; varying float vHang;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      {
        // the baked street lamps that stand behind it
        vec3 glowThrough = lampE * .32 * lampD.a * max(-dot(lampN, lampL), 0.);
        // the place lamp: the first shadowed spot without a cookie (the burst's has one and sorts before it)
        #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS > NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS
          SpotLight back = spotLights[NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS];
          SpotLightShadow backShadow = spotLightShadows[NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS];
          vec3 toBack = back.position + vViewPosition;
          float reachBack = length(toBack);
          vec3 backDir = toBack / reachBack;
          float lit = smoothstep(back.coneCos, back.penumbraCos, dot(backDir, back.direction)) * getDistanceAttenuation(reachBack, back.distance, back.decay);
          lit *= getShadow(spotShadowMap[NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS], backShadow.shadowMapSize, backShadow.shadowIntensity, backShadow.shadowBias, backShadow.shadowRadius, vSpotLightCoord[NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS]);
          glowThrough += back.color * lit * smoothstep(0., .2, -dot(normal, backDir)) * .318;
        #endif
        // the player's light: the whole cloth goes white as the front reaches it
        float hit = clamp(dot(burst.rgb, vec3(.6)), 0., 1.) * (1. - smoothstep(burst.w*.7, max(burst.w, .01), distance(burstAt, lampPos)));
        // thicker at the hem and along the folds' seams
        float thin = (1. - .3*smoothstep(.85, 1., vHang)) * (.85 + .15*grimeNoise(vec2(lampPos.x + lampPos.z, lampPos.y)*9.));
        outgoingLight += (glowThrough*thin*sheetThrough + hit*.55) * diffuseColor.rgb;
      }
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => key + '-sheet'
  const mesh = new T.Mesh(g, material)
  mesh.name = 'sheet'
  mesh.position.fromArray(at)
  mesh.rotation.y = yaw
  mesh.receiveShadow = true
  return mesh
}

let round = null
function soft() {
  if (round) return round
  const n = 64, data = new Uint8Array(n*n*4)
  for (let i = 0; i < n*n; i++) {
    const d = Math.hypot((i % n + .5)/n - .5, (Math.floor(i/n) + .5)/n - .5)*2
    data.set([255, 255, 255, 255*Math.max(0, 1 - d)**2], i*4)
  }
  round = new T.DataTexture(data, n, n)
  round.magFilter = T.LinearFilter
  round.needsUpdate = true
  return round
}
// A flat piece: glow, flame, mist, leaf, poster. colour may be [r, g, b] above 1. face: turns to the eye.
// Without a map it is a soft round spot; lit: it takes the town's lamps instead of shining by itself.
export function card({ at, size = [1, 1], colour = 0xffffff, map, alpha = 1, additive = false, face = false, yaw = 0, pitch = 0, lit = false }) {
  const tint = Array.isArray(colour) ? new T.Color(...colour) : new T.Color(colour)
  const settings = { color: tint, map: map || (lit ? null : soft()), opacity: alpha, transparent: true, depthWrite: false, side: T.DoubleSide, blending: additive ? T.AdditiveBlending : T.NormalBlending }
  const material = lit ? lampLit(new T.MeshStandardMaterial({ ...settings, roughness: .9 })) : new T.MeshBasicMaterial(settings)
  const mesh = new T.Mesh(new T.PlaneGeometry(...size), material)
  mesh.name = 'card'
  mesh.position.fromArray(at)
  mesh.rotation.set(pitch, yaw, 0, 'YXZ')
  if (face) mesh.onBeforeRender = (_r, _s, camera) => { mesh.quaternion.copy(camera.quaternion); mesh.updateMatrixWorld() }
  return mesh
}

const loads = new Map()
/** A prop, fetched once; every call gets its own copy (shared geometry and materials).
 * lit: it takes the town's baked lamps and throws shadows. */
function load(path, { lit = true } = {}) {
  // Node tests have no loader: the prop just never arrives.
  if (!browser()) return new Promise(() => {})
  if (!loads.has(path)) loads.set(path, new GLTFLoader().loadAsync(path).then(gltf => gltf.scene))
  return loads.get(path).then(scene => {
    const copy = scene.clone(true)
    if (lit) copy.traverse(node => {
      const mesh = /** @type {any} */ (node)
      if (!mesh.isMesh) return
      for (const m of [mesh.material].flat()) if (m.isMeshStandardMaterial) lampLit(m)
      mesh.castShadow = mesh.receiveShadow = true
    })
    return copy
  }, error => { console.warn('Did not load', path, error); return new T.Group() })
}

function place(id, root, base) {
  const group = new T.Group()
  group.name = 'place ' + id
  root.add(group)
  const kit = {
    T, ...base, letters, rand: chance(id), root, group, uniforms, load,
    sheet: o => { const m = sheet(o); group.add(m); return m },
    card: o => { const m = card(o); group.add(m); return m },
  }
  return { id, group, hooks: ART[id].build(kit) || {}, woken: false }
}

const burst = { k: 0, at: burstLight.burstAt.value, front: 0 }
const state = { woken: false, stop: 0, eye: /** @type {any} */ (null), burst, wind: 0, spot: /** @type {any} */ (null) }
let clock = 0
// Tell the places which one is up, then run the ones that are there.
function run(places, dt, time, changed, all) {
  const up = lampState.place, k = burstLight.burst.value
  uniforms.time.value = time % 600
  uniforms.wind.value = state.wind = .5 + .3*Math.sin(time*.37) + .2*Math.sin(time*.93 + 1)
  burst.k = Math.min(1, (k.x + k.y + k.z)*.6)
  burst.front = k.w
  state.stop = lampState.stop
  state.spot = registry.spot
  for (const p of places) {
    const woken = lampState.woken && up === p.id
    if (changed) {
      p.group.visible = up ? up === p.id : all
      p.hooks.show?.(up, lampState.woken)
      if (p.woken !== woken) { p.woken = woken; p.hooks.woken?.(woken) }
    }
    state.woken = woken
    if (p.group.visible) p.hooks.frame?.(dt, time, state)
  }
}

// ---- The Rain District ----
let town = null
/** kit = { add, box, rod, glow, washing, dress } from blackout.js. glow(geometry, place, asleep, lit) is a
 * piece of its lamp batch: a colour while the place waits and another once its lamp is lit.
 * What moves goes in the place's group, which createPlaces (places-art/index.js) puts in the scene. */
export function ridgePlaces(base) {
  const root = new T.Group()
  root.name = 'Town places'
  town = { root, seen: -1, places: Object.keys(ART).filter(id => MOODS[id].map === 'ridge').map(id => place(id, root, base)) }
}
registry.drive = (parent, dt, eye) => {
  if (!town) return
  if (town.root.parent !== parent) parent.add(town.root)
  clock += dt
  state.eye = eye
  const changed = town.seen !== lampState.version
  town.seen = lampState.version
  run(town.places, dt, clock, changed, true)
}

/** The ship's three pieces, there only while the campaign is at a place (never in a match). */
export function buildDeckPlaces(scene) {
  const root = new T.Group()
  root.name = 'Aphelion places'
  scene.add(root)
  const batches = new Map(), color = new T.Color(), materials = {}, glows = []
  function add(key, geometry, tint = 0xffffff) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    for (const name of Object.keys(g.attributes)) if (!['position','normal','uv','color'].includes(name)) g.deleteAttribute(name)
    color.set(tint)
    const c = new Float32Array(g.attributes.position.count*3)
    for (let i = 0; i < c.length; i += 3) color.toArray(c, i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(g)
    return g
  }
  const rod = (key, a, b, r, tint, sides = 6) => {
    const from = new T.Vector3(...a), d = new T.Vector3(...b).sub(from)
    add(key, new T.CylinderGeometry(r, r, d.length(), sides, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
      .translate(a[0] + d.x/2, a[1] + d.y/2, a[2] + d.z/2), tint)
  }

  function box(key, x, y, z, w, h, d, tint, bevel = 0) {
    if (w <= .001 || h <= .001 || d <= .001) return
    const r = Math.min(bevel, w*.45, h*.45, d*.45)
    add(key, (r > .016 ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)).translate(x, y, z), tint)
  }
  // Lit things that are not lamps: a second colour for when the place's own lamp is lit.
  function glow(geometry, at, asleep, lit) {
    const from = (batches.get('glow') || []).reduce((n, g) => n + g.attributes.position.count, 0)
    const g = add('glow', geometry, 0xffffff)
    glows.push({ from, to: from + g.attributes.position.count, at, asleep, lit })
  }
  // Everything added after this call, to be moved as one.
  function since() {
    const from = new Map([...batches].map(([key, list]) => [key, list.length]))
    return matrix => { for (const [key, list] of batches) for (const g of list.slice(from.get(key) || 0)) g.applyMatrix4(matrix) }
  }
  const canvas = textured('hessian')
  Object.assign(materials, {
    wool: new T.MeshStandardMaterial({ vertexColors: true, map: canvas.map, normalMap: canvas.normalMap, roughness: .97, side: T.DoubleSide }),
    skin: new T.MeshStandardMaterial({ vertexColors: true, roughness: .72 }),
    steel: new T.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .45 }),
    lens: new T.MeshBasicMaterial({ vertexColors: true }),
    louvre: new T.MeshBasicMaterial({ vertexColors: true }),
    glow: new T.MeshBasicMaterial({ vertexColors: true }),
    paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: T.DoubleSide }),
  })
  // Any other key is a scan of that name, or plain cloth and leaf.
  const scans = ['brick', 'concrete', 'planks', 'iron', 'hessian', 'plaster', 'shutter', 'cobble']
  const material = key => materials[key] ||= new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide, ...(scans.includes(key) ? textured(key) : {}) })

  const base = { add, box, rod, glow, washing, dress: (_id, build) => build(), materials, since }
  const places = Object.keys(ART).filter(id => MOODS[id].map === 'cape').map(id => place(id, root, base))
  for (const [key, list] of batches) {
    const mesh = new T.Mesh(mergeGeometries(list.map(g => { if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count*2), 2)); return g })), material(key))
    for (const g of list) g.dispose()
    mesh.name = 'Aphelion places / ' + key
    mesh.receiveShadow = true
    mesh.castShadow = key === 'skin'
    root.add(mesh)
  }
  // Steam off the plant and the deck vents.
  const ids = Object.keys(MOODS)
  const steam = driftingSteam(ids.filter(id => MOODS[id].map === 'cape').flatMap(id => MOODS[id].steam.map(([x, y, z, rise, spread, size, alpha, warm]) =>
    ({ at: [x, y, z], rise, spread, size, alpha: alpha*.45, warm, only: ids.indexOf(id) }))), 12)
  root.add(steam.mesh)
  root.visible = false

  let up = null, changed = false, last = 0
  function show(name, lit) {
    up = name
    changed = true
    root.visible = !!name
    steam.show(ids.indexOf(name))
    const colour = materials.glow && /** @type {any} */ (root.getObjectByName('Aphelion places / glow'))?.geometry.attributes.color
    if (colour) {
      for (const g of glows) for (let k = g.from, c = lit && name === g.at ? g.lit : g.asleep; k < g.to; k++) colour.setXYZ(k, ...c)
      colour.needsUpdate = true
    }
    run(places, 0, clock, true, false)
  }
  // night.js calls this every frame with the time in seconds.
  function time(t) {
    steam.time(t)
    const dt = Math.min(.1, Math.max(0, t - last))
    last = clock = t
    if (up) run(places, dt, t, changed, false)
    changed = false
  }
  show(null, false)
  return { show, time }
}
