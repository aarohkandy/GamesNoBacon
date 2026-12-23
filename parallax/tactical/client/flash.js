// The flashgun's light (BLACKOUT, Rain District): every shot is a hard white camera flash.
// fire(e, local): e = shot event {id,team,gun,hit,x,y,z,tx,ty,tz}
// burst({origin,dir,cone,range,big}): the bare-hand flash (light-events.js). cone = degrees half-angle,
//   origin/dir in world space. Returns false when the 3/s gate refused it (dim, but it still hits).
// ember: the hand rig writes the gather here (charge seconds, camera-local position) every frame.
// update(dt, camera, renderer): call once per frame before the world draw.
// imprint(): afterimage strength (0..1) for this frame's picture, else 0.
// retroShader(shader, maskGLSL): make part of a material retroreflective.
// Lights stay in the scene at intensity 0, so programs never recompile.
import * as THREE from 'three'
import { TIERS } from './light-events.js'

// Photosensitivity: never more than `limit` full-strength flashes per `span` seconds.
export function createFlashGate(limit = 3, span = 1) {
  const times = []
  return now => {
    while (times.length && now - times[0] >= span) times.shift()
    if (times.length >= limit) return false
    times.push(now)
    return true
  }
}

let reduced = false
export function setReducedFlashes(value) { reduced = !!value }

export const ember = { charge: 0, at: new THREE.Vector3(.17, -.14, -.5) }

// Tape returns light to its source: it only blazes for a flash fired from near the viewer.
export const retro = {
  retroPos: { value: new THREE.Vector3() },
  retroDir: { value: new THREE.Vector3(0, 0, -1) },
  retroPower: { value: 0 }
}

// maskGLSL: a float expression (0..1) selecting the tape fragments of the material.
export function retroShader(shader, maskGLSL = '1.0') {
  Object.assign(shader.uniforms, retro)
  shader.vertexShader = 'varying vec3 vRetroPos;\n' + shader.vertexShader.replace('#include <project_vertex>',
    '#include <project_vertex>\nvRetroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = 'uniform vec3 retroPos, retroDir;\nuniform float retroPower;\nvarying vec3 vRetroPos;\n' +
    shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      vec3 toFlash = retroPos - vRetroPos;
      float away = length(toFlash);
      vec3 ray = toFlash / max(away, .001);
      float cone = smoothstep(.68, .88, dot(-ray, retroDir));
      float back = smoothstep(.95, .992, dot(ray, normalize(cameraPosition - vRetroPos)));
      totalEmissiveRadiance += (diffuseColor.rgb * 7.0 + .6) * (${maskGLSL}) * retroPower * cone * back * clamp(1.4 - away / 45., 0., 1.);
    }`)
  // Exposure for whoever stands close: inverse square from the hand turns black wool pale grey inside 7 m.
  // The include stays literal so a material's own patch of this chunk still finds it.
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    {
      float nearK = mix(1., clamp(pow(length(retroPos - vRetroPos) / 7., 2.2), .07, 1.), clamp(retroPower * 4., 0., 1.));
      reflectedLight.directDiffuse *= nearK;
      reflectedLight.directSpecular *= nearK;
    }`)
}

const PEAK = 100, HOLD = .035, FADE = .018, LENGTH = .095, DROPS = 650, FROZEN = .3
const WHITE = 0xf3f6ff

// The light leaving the palm: a hard small core and lens streaks. No soft ball; bloom does the rest.
function palmTexture() {
  const size = 128, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1
    const core = Math.max(0, 1 - Math.hypot(x, y) * 5.5) ** 1.5
    const streak = Math.max(0, 1 - Math.abs(x)) ** 2.5 * Math.exp(-Math.abs(y) * 90) * .7
    const rays = Math.max(0, 1 - Math.hypot(x, y) * 1.7) ** 3 * Math.max(0, Math.sin(Math.atan2(y, x) * 13 + 1) * Math.sin(Math.atan2(y, x) * 7)) * .8
    data.set([255, 255, 255, Math.min(255, 255 * (core + streak + rays))], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function glintTexture() {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1
    const core = Math.max(0, 1 - Math.hypot(x, y) * 2.2) ** 2
    const streak = Math.max(0, 1 - Math.abs(x)) ** 3 * Math.exp(-Math.abs(y) * 38)
    const halo = Math.max(0, 1 - Math.hypot(x, y)) ** 3 * .35
    data.set([255, 255, 255, Math.min(255, 255 * (core + streak * .8 + halo))], i * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createFlash(scene, overlay) {
  const spot = new THREE.SpotLight(WHITE, 0, 55, .8, .6, 1.3)
  spot.castShadow = true
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.camera.near = .25
  spot.shadow.bias = -.0004
  spot.shadow.normalBias = .03
  spot.shadow.autoUpdate = false
  spot.shadow.needsUpdate = true
  const spill = new THREE.PointLight(0xdfe8ff, 0, 16, 1.7)
  const red = new THREE.PointLight(0xff3a18, 0, 6, 1.2)
  scene.add(spot, spot.target, spill, red)

  // The viewmodel has its own scene. Make it night there too, and let the flash rim it.
  let key = null
  const glow = new THREE.PointLight(WHITE, 0, 2.5, 2)
  glow.position.set(.08, .05, -.52)
  if (overlay) {
    for (const light of overlay.children) {
      // Hands in a blackout: a low cold fill, and one sodium lamp behind and to the side to rim them.
      if (light instanceof THREE.HemisphereLight) { light.color.set(0x8fa0c4); light.groundColor.set(0x33261d); light.intensity = .85 }
      else if (light instanceof THREE.DirectionalLight) { light.color.set(0xffb267); light.intensity = 2; light.position.set(-3, 1.6, -2.2); key = light }
    }
    overlay.environmentIntensity = .25
    overlay.add(glow)
  }

  // Raindrops caught mid-air by the strobe.
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), new THREE.MeshBasicMaterial({
    color: 0xcfdcf0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
  }), DROPS)
  drops.frustumCulled = false
  for (let i = 0; i < DROPS; i++) {
    drops.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
    // a drop catches the flash or barely does, by how it happens to sit
    drops.setColorAt(i, new THREE.Color().setScalar(.12 + Math.random() ** 3 * 1.3))
  }
  drops.name = 'Frozen rain'
  drops.userData.skipDeckReflection = true
  scene.add(drops)

  const map = glintTexture()
  const bursts = Array.from({ length: 6 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map, opacity: 0, color: WHITE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false
    }))
    sprite.visible = false
    sprite.userData.age = 1
    sprite.userData.skipDeckReflection = true
    scene.add(sprite)
    return sprite
  })

  // The source in the palm: the hand stands black against it.
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: palmTexture(), opacity: 0, color: WHITE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false
  }))
  if (overlay) overlay.add(flare)

  const gate = createFlashGate()
  let pending = null, bare = false, peak = PEAK
  const queue = [], held = []
  const dir = new THREE.Vector3(), from = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3()
  const matrix = new THREE.Matrix4(), spin = new THREE.Quaternion(), size = new THREE.Vector3(), at = new THREE.Vector3()
  let age = 1, level = 0, full = false, own = false, burn = 0, rain = 1, nextBurst = 0, lastShadow = 0
  // Draw the invisible drops and glints once, so the first shot compiles nothing.
  let warm = 2

  function freeze() {
    side.crossVectors(dir, THREE.Object3D.DEFAULT_UP).normalize()
    up.crossVectors(side, dir)
    for (let i = 0; i < DROPS; i++) {
      const d = 1 + Math.random() ** 1.4 * 9
      const r = Math.sqrt(Math.random()) * .75 * d, a = Math.random() * Math.PI * 2
      at.copy(from).addScaledVector(dir, d).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
      const w = .0016 + Math.random() ** 4 * .0055
      matrix.compose(at, spin, size.set(w, w * (1.3 + Math.random() ** 2 * 6), w))
      drops.setMatrixAt(i, matrix)
    }
    drops.instanceMatrix.needsUpdate = true
    rain = 0
  }

  // Light one shot. Returns nothing: the frame loop animates what it starts.
  function light({ e, local }, camera, renderer, now) {
    if (local) {
      camera.getWorldDirection(dir)
      // Aim a touch high so the near ground does not swallow the exposure.
      dir.y += .07
      dir.normalize()
      from.set(.3, -.17, -.3).applyMatrix4(camera.matrixWorld)
    } else {
      from.set(e.x, e.y, e.z)
      dir.set(e.tx - e.x, e.ty - e.y, e.tz - e.z).normalize()
      from.addScaledVector(dir, .8)
    }
    const ok = gate(now)
    bare = false
    peak = PEAK
    spot.distance = 55
    spill.distance = 16
    flare.position.set(0, 0, 1)
    if (!local) {
      const sprite = bursts[nextBurst++ % bursts.length]
      sprite.position.copy(from)
      sprite.userData.age = 0
      sprite.userData.size = Math.min(5, .5 + from.distanceTo(camera.position) * .09) * (ok && !reduced ? 1 : .3)
    }
    ignite(ok, local, ok ? (reduced ? .6 : .8) : .3, renderer, now)
  }

  // A burst from the player's own hand. The gate has already ruled on it.
  function release(shot, camera, renderer, now) {
    from.copy(shot.origin)
    dir.copy(shot.dir).normalize()
    // An origin at the eye casts no visible shadow: put it in the hand it was aimed with.
    at.copy(from)
    camera.worldToLocal(at)
    if (at.length() < .3) {
      side.set(1, 0, 0).applyQuaternion(camera.quaternion)
      at.set(side.dot(dir) < -.2 ? -.17 : .17, -.12, -.5)
      from.copy(at).applyMatrix4(camera.matrixWorld)
    }
    flare.position.set(shot.big ? 0 : at.x, at.y + .03, at.z - .1)
    // Light from the eye casts no shadow you can see. Throw it from an arm held out to that side, low.
    from.set(Math.sign(at.x || 1) * .8, -.55, -.35).applyMatrix4(camera.matrixWorld)
    bare = true
    peak = PEAK * 2 * THREE.MathUtils.clamp(shot.range / 16, .9, 2.2) * (shot.big ? 1.4 : 1)
    spot.distance = shot.range * 1.5
    spill.distance = 32
    flare.material.color.setScalar(reduced ? 1.1 : 3)
    // Hot core on the hit cone, with a wide soft skirt so the street still reads around a narrow beam.
    const angle = Math.min(1.1, shot.cone * Math.PI / 180 * 1.2 + .28)
    ignite(shot.full, true, reduced ? Math.min(.6, angle) : angle, renderer, now, camera)
  }

  function ignite(ok, local, angle, renderer, now, camera) {
    full = ok
    own = local
    age = 0
    spot.position.copy(from)
    spot.target.position.copy(from).addScaledVector(dir, 10)
    spot.target.updateMatrixWorld()
    spot.angle = angle
    spot.penumbra = bare ? .75 : .6
    spill.position.copy(from).addScaledVector(dir, .3)
    // tape answers the eye, not the arm
    retro.retroPos.value.copy(camera ? camera.position : from)
    retro.retroDir.value.copy(dir)
    if (full && !reduced) freeze()
    if (local && full) burn = reduced ? .12 : .75
    // Redraw only the strobe's shadow. Others keep their baked maps unless
    // the renderer already asked for them this frame. Weak beams reuse theirs.
    if (!full && now - lastShadow < .2) return
    lastShadow = now
    if (!renderer.shadowMap.needsUpdate) {
      scene.traverse(node => {
        if (node !== spot && node.isLight && node.castShadow && node.shadow.autoUpdate && node.shadow.map) {
          node.shadow.autoUpdate = false
          node.shadow.needsUpdate = false
          held.push(node)
        }
      })
      renderer.shadowMap.needsUpdate = true
    }
    spot.shadow.needsUpdate = true
  }

  return {
    fire(e, local) { if (queue.length < 24) queue.push({ e, local }) },
    burst({ origin, dir: aim, cone = TIERS.spark.cone, range = TIERS.spark.range, big = false }) {
      const ok = gate(performance.now() / 1000)
      // A refused burst never steals the frame from a full one.
      if (ok || !pending?.full)
        pending = { origin: { x: origin.x, y: origin.y, z: origin.z }, dir: { x: aim.x, y: aim.y, z: aim.z }, cone, range, big, full: ok }
      return ok
    },
    update(dt, camera, renderer) {
      for (const node of held) node.shadow.autoUpdate = true
      held.length = 0
      age += dt
      rain += dt
      const glowK = Math.min(1, ember.charge / TIERS.full.min)
      red.position.copy(ember.at).applyMatrix4(camera.matrixWorld)
      red.intensity = 6 * glowK
      red.distance = 2 + 4 * glowK
      // The sodium rim gives way as the hand fills with its own light.
      if (key) key.intensity = 2 - 1.3 * glowK
      ember.charge = 0
      if (pending) {
        release(pending, camera, renderer, performance.now() / 1000)
        pending = null
        queue.length = 0
      } else if (queue.length) {
        const now = performance.now() / 1000
        // Own shot wins the one spotlight, then the nearest other.
        const mine = queue.find(q => q.local)
        const distance = q => (q.e.x - camera.position.x) ** 2 + (q.e.z - camera.position.z) ** 2
        if (mine) light(mine, camera, renderer, now)
        else if (!own || age > LENGTH) light(queue.sort((a, b) => distance(a) - distance(b))[0], camera, renderer, now)
        queue.length = 0
      }
      const envelope = age > LENGTH ? 0 : age < HOLD ? 1 : Math.exp(-(age - HOLD) / FADE)
      level = envelope * (full ? 1 : .07) * (reduced ? .28 : 1)
      spot.intensity = level * peak
      spill.intensity = full ? level * (own ? (bare ? 34 : 5) : 14) : 0
      glow.intensity = own ? level * (bare ? 1.2 : 1.3) : 0
      if (bare) glow.position.set(flare.position.x, flare.position.y + .05, flare.position.z - .04)
      else glow.position.set(.08, .05, -.52)
      flare.material.opacity = bare ? Math.min(1, level * 1.1) : 0
      flare.visible = flare.material.opacity > 0 || warm > 0
      flare.scale.setScalar(.36 + age * .9)
      retro.retroPower.value = level
      drops.visible = rain < FROZEN || warm > 0
      drops.material.opacity = rain < FROZEN ? .85 * (1 - (rain / FROZEN) ** 3) : 0
      for (const sprite of bursts) {
        const t = (sprite.userData.age += dt)
        sprite.visible = t < .11 || warm > 0
        sprite.material.opacity = 0
        if (t >= .11) continue
        const k = t < .05 ? 1 : 1 - (t - .05) / .06
        sprite.material.opacity = k * (reduced ? .35 : 1)
        sprite.scale.setScalar(sprite.userData.size * (.8 + t * 2))
      }
      if (warm) warm--
    },
    imprint() {
      const value = burn
      burn = 0
      return value
    },
    reset() {
      queue.length = 0
      pending = null
      ember.charge = 0
      age = rain = 1
      flare.visible = false
      burn = red.intensity = spot.intensity = spill.intensity = glow.intensity = retro.retroPower.value = 0
      drops.visible = false
      for (const sprite of bursts) { sprite.visible = false; sprite.userData.age = 1 }
    }
  }
}
