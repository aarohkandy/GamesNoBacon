// Path-traced light per campaign place, baked by kit/bake (kit/bake/README.md). Each place has its own maps in
// public/light/<place>/: bounce.webp (light the place's lamps bounce; their direct light stays live), sky.webp
// (how much sky each surface sees) and ao.webp (contact shade). Unbaked meshes keep the live light.
// On a map with a baked place, every standard material of the scenery is patched once, before the first compile; a new
// place only swaps textures and one vertex attribute, so no shader is built in play. A map with none is left alone.
import * as T from 'three'
import { lampState } from './blackout-light.js'
import { PLACES } from './places.js'

/** Which places use their bake. A place switched on needs its maps in public/light/<place>/ (copies of all
 * nine are in kit/bake/maps/parallax/). Off: looked the same or worse against the live light (Dec 24). */
export const PLACE_BAKE = {
  'south-quay': false, 'orchid-row': false, 'needle-lane': false, 'north-quay': false, concourse: false, 'relay-club': false,
  turbine: true, 'flight-deck': true, 'port-meridian': false,
}
// bounce: the lamps' bounced light. sky: the sky fill where it is seen (replaces the flat fill). floor: what is
// left of the everywhere-light. contact: how far contact shade darkens the live lamps.
const STRENGTH = { bounce: 120, sky: 3.4, floor: .2, contact: .9 }

const KNOWN = new Set(['position', 'normal', 'uv', 'uv1', 'color', 'tangent', 'bakeUv'])
/** Indexed geometry with attributes of its own is rewritten in play by vertex number: it cannot be split up. */
export const unbakeable = mesh => !!mesh.geometry.index && Object.keys(mesh.geometry.attributes).some(name => !KNOWN.has(name))

const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
blank.needsUpdate = true
const uniforms = {
  pbBounce: { value: blank }, pbSky: { value: blank }, pbAO: { value: blank },
  // bounce scale, sky scale, floor, contact
  pbGain: { value: new T.Vector4() }, pbOn: { value: 0 },
}

function patch(material) {
  if (material.userData.placeBake) return
  material.userData = { ...material.userData, placeBake: true }
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute vec2 bakeUv;\nvarying vec2 vBakeUv;\n' + shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBakeUv = bakeUv;')
    shader.fragmentShader = 'uniform sampler2D pbBounce, pbSky, pbAO;\nuniform vec4 pbGain;\nuniform float pbOn;\nvarying vec2 vBakeUv;\n' + shader.fragmentShader
      // the street's flat sky fill (blackout-light.js): from the path-traced sky where there is one
      .replace('reflectedLight.directDiffuse += placeFill * diffuseColor.rgb * lampC.a*lampC.a * (.25 + .75*max(dot(lampN, vec3(-.3, .86, -.41)), 0.)) + placeFloor;', `
        if (pbOn * (vBakeUv.x + vBakeUv.y) > 0.) reflectedLight.directDiffuse += placeFill * diffuseColor.rgb * texture2D(pbSky, vBakeUv).r * pbGain.y + placeFloor * pbGain.z;
        else reflectedLight.directDiffuse += placeFill * diffuseColor.rgb * lampC.a*lampC.a * (.25 + .75*max(dot(lampN, vec3(-.3, .86, -.41)), 0.)) + placeFloor;`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (pbOn * (vBakeUv.x + vBakeUv.y) > 0.) {
          float pbOpen = texture2D(pbAO, vBakeUv).r;
          reflectedLight.directDiffuse *= mix(1., pbOpen, pbGain.w);
          reflectedLight.indirectDiffuse *= pbOpen;
          reflectedLight.indirectSpecular *= mix(1., pbOpen, pbGain.w);
          // the bounce is turned up for this city's near-black walls; bright things (dyed cloth) get less of the lift
          float pbPale = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          vec3 pbLift = texture2D(pbBounce, vBakeUv).rgb * pbGain.x;
          pbLift /= 1. + max(pbLift.r, max(pbLift.g, pbLift.b)) / 2.2; // beside a lamp the turned-up bounce would burn flat
          reflectedLight.indirectDiffuse += pbLift * min(1., sqrt(.08 / max(pbPale, .001))) * diffuseColor.rgb * (1. - metalnessFactor) * RECIPROCAL_PI;
        }`)
  }
  material.customProgramCacheKey = () => key + '|pb'
  material.needsUpdate = true
}

// same as kit/bake/export.mjs
const shapeHash = a => { let h = 0; for (let i = 0; i < a.count; i++) h = (Math.imul(h, 31) + Math.round(a.getX(i) * 500) + Math.imul(Math.round(a.getY(i) * 500), 7) + Math.imul(Math.round(a.getZ(i) * 500), 13)) | 0; return h }

async function load(id) {
  const url = `/light/${id}/`
  const get = async file => { const r = await fetch(url + file); if (!r.ok) throw new Error(url + file + ' ' + r.status); return r }
  const loader = new T.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }) // decoded off the main thread
  const bake = await (await get('bake.json')).json()
  const [packed, ...maps] = await Promise.all([get('uv.bin').then(async r => {
    const bytes = new Uint8Array(await r.arrayBuffer())
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new Uint16Array(bytes.buffer)
    return new Uint16Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  }), ...['lamp', 'sky', 'ao'].map(n => loader.loadAsync(url + n + '.webp').then(i => Object.assign(new T.Texture(i), { flipY: false, needsUpdate: true })))])
  for (const t of maps) {
    t.colorSpace = T.SRGBColorSpace
    t.generateMipmaps = false // mips would bleed unrelated islands into each other
    t.minFilter = T.LinearFilter
  }
  return { bake, packed, maps }
}

/** `root` is the 'Arena scenery' group of `mapId`. Call frame() after every scenery update. */
export function createPlaceBake(root, mapId) {
  if (typeof document === 'undefined' || !PLACES.some(p => p.map === mapId && PLACE_BAKE[p.id])) return { frame() {}, reset() {}, dispose() {} }
  let place, loaded = null, worn = [], ticket = 0, gone = false
  const seenBy = () => {
    const seen = {}, list = []
    root.traverse(o => { if (/** @type {any} */ (o).isMesh) { const n = seen[o.name] = (seen[o.name] ?? -1) + 1; list.push([`${o.name}#${n}`, o]) } })
    return list
  }
  const wants = m => m?.isMeshStandardMaterial && !m.transparent
  function strip() {
    uniforms.pbOn.value = 0
    for (const o of worn) { o.geometry.deleteAttribute('bakeUv'); o.geometry.dispose() }
    worn = []
    for (const t of loaded?.maps || []) t.dispose()
    loaded = null
  }
  const nextFrame = () => new Promise(requestAnimationFrame)
  async function wear(data, mine) {
    loaded = data // so that strip() frees the maps if the place changes half way
    const { bake, packed, maps } = data
    const wanted = new Map()
    let at = 0
    for (const m of bake.meshes) { wanted.set(m.id, { ...m, at }); at += m.count * 2 }
    const used = new Set()
    let matched = 0, expected = bake.meshes.length
    let t = performance.now()
    for (const [id, o] of seenBy()) {
      if (performance.now() - t > 8) { await nextFrame(); t = performance.now() }
      if (gone || mine !== ticket) return
      const entry = wanted.get(id)
      if (!entry || unbakeable(o)) continue
      if (o.userData.live) { expected--; continue } // reshaped in play: keeps the live light
      let geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
      if (geometry.attributes.position.count !== entry.count || shapeHash(geometry.attributes.position) !== entry.h) continue
      if (used.has(geometry)) geometry = geometry.clone()
      used.add(geometry)
      const uv = new Uint16Array(entry.count * 2)
      for (let k = 0; k < 2; k++) for (let i = 0, v = 0; i < entry.count; i++) uv[i * 2 + k] = v = (v + packed[entry.at + i * 2 + k]) & 65535
      geometry.setAttribute('bakeUv', new T.BufferAttribute(uv, 2, true))
      o.geometry.dispose() // a fresh upload with the attribute
      o.geometry = geometry
      for (const m of [o.material].flat()) if (wants(m)) patch(m)
      worn.push(o)
      matched++
    }
    if (matched < expected * .9) console.error(`STALE BAKE parallax/${bake.set}: ${matched}/${expected} meshes match. Re-run kit/bake/bake.py.`)
    for (const [i, u] of [uniforms.pbBounce, uniforms.pbSky, uniforms.pbAO].entries()) {
      u.value = maps[i]
      await nextFrame()
      if (gone || mine !== ticket) return
    }
    uniforms.pbGain.value.set(bake.scale.lamp * STRENGTH.bounce, bake.scale.sky / Math.PI * STRENGTH.sky, STRENGTH.floor, STRENGTH.contact)
    uniforms.pbOn.value = 1
  }
  let ready = false
  return {
    // The meshes were rebuilt (quality): start again.
    reset() { strip(); place = undefined; ready = false },
    frame() {
      // Patched before the first compile, whatever place comes first; after the ship has gone dark, which
      // writes its own shaders.
      if (!ready) { ready = true; root.traverse(o => { for (const m of [/** @type {any} */ (o).material].flat()) if (wants(m)) patch(m) }) }
      // The lamp going out or coming on keeps the maps: only the lamps are live.
      if (lampState.place === place) return
      place = lampState.place
      const mine = ++ticket
      strip()
      if (!place || !PLACE_BAKE[place]) return
      load(place).then(data => { if (!gone && mine === ticket) return wear(data, mine); data.maps.forEach(t => t.dispose()) })
        .catch(error => console.warn('no baked light', error))
    },
    dispose() { gone = true; strip() },
  }
}
