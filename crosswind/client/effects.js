import * as THREE from 'three'
import { createWireSet } from './wire-set.js'
import { RULES } from '../shared/game.js'
import { boxes, mapId } from '../shared/arena.js'
import { streetHeight } from './rainstreet-height.js'
import { visible, eyeHeight, clearPath } from '../shared/physics.js'
import { createGunlight } from './light-rig.js'

const floorHeight = (x, z) => mapId === 'storm' ? streetHeight(x, z) : 0
const UP = new THREE.Vector3(0, 1, 0)
const MAX_QUADS = 1024

// Whose eyes this is, so a hit on me throws nothing into my own face.
let viewer

// Draw every streak, glittering tip, wisp and pigment print in a single batch.
// End points are in world space. Only the ribbon width faces the viewer.
function createBatch(root) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0,   1, -1, 0,   1, 1, 0,   -1, 1, 0
  ], 3))
  function attribute(name) {
    const field = new THREE.InstancedBufferAttribute(new Float32Array(MAX_QUADS * 4), 4)
    field.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, field)
    return field
  }
  const origin = attribute('originWidth')
  const end = attribute('endKind')
  const tint = attribute('tint')
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec4 originWidth, endKind, tint;
      varying vec4 ink;
      varying vec2 v;
      varying float kind;
      void main() {
        ink = tint;
        v = position.xy;
        kind = endKind.w;
        float r = originWidth.w;
        vec3 a = (modelViewMatrix * vec4(originWidth.xyz, 1.)).xyz;
        vec3 q = a;
        if (kind < .5) {
          vec3 b = (modelViewMatrix * vec4(endKind.xyz, 1.)).xyz;
          // Clip in camera space before expanding a streak across the screen.
          if (a.z > -.04 && b.z > -.04) { gl_Position = vec4(2., 2., 2., 1.); return; }
          if (a.z > -.04) a = mix(a, b, (-.04 - a.z) / (b.z - a.z));
          if (b.z > -.04) b = mix(b, a, (-.04 - b.z) / (a.z - b.z));
          vec2 line = b.xy / -b.z - a.xy / -a.z;
          vec2 normal = vec2(-line.y, line.x) / max(length(line), .000001);
          q = mix(a, b, v.x * .5 + .5);
          q.xy += normal * v.y * max(r, -q.z * .00165);
        } else if (kind < 2.5) {
          q.xy += v * r;
        } else {
          vec3 n = endKind.xyz;
          vec3 u = abs(n.y) > .5 ? vec3(1.,0.,0.) : vec3(n.z, 0., -n.x);
          vec3 world = originWidth.xyz + r * (u * v.x + cross(n, u) * v.y);
          q = (modelViewMatrix * vec4(world, 1.)).xyz;
        }
        gl_Position = projectionMatrix * vec4(q, 1.);
      }`,
    fragmentShader: `
      varying vec4 ink;
      varying vec2 v;
      varying float kind;
      void main() {
        float d = length(v);
        vec4 c = ink;
        if (kind < .5) {
          float edge = abs(v.y);
          c.rgb = mix(c.rgb, vec3(1.), .2 * (1. - smoothstep(.02, .38, edge)));
          c.a *= (1. - smoothstep(.25, 1., edge)) * smoothstep(-1., .3, v.x);
        } else if (kind < 1.5) {
          c.rgb = mix(c.rgb, vec3(1.), 1. - smoothstep(.04, .44, d));
          c.a *= (1. - smoothstep(.03, .87, d)) + .18 * (1. - smoothstep(0., .08, abs(v.x * v.y)));
        } else if (kind < 2.5) {
          c.a *= 1. - smoothstep(0., 1., d);
        } else {
          float angle = atan(v.y, v.x);
          float rim = .52 + .09 * sin(angle * 6.) + .09 * cos(angle * 11.) + .045 * sin(angle * 17.);
          float drop = min(length(v - vec2(.63, -.43)), length(v + vec2(.51, .48)));
          c.a *= max(1. - smoothstep(rim - .12, rim + .06, d), 1. - smoothstep(.055, .1, drop));
          c.rgb *= .67 + .33 * smoothstep(0., .47, d);
        }
        gl_FragColor = c;
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 2
  root.add(mesh)
  let count = 0
  return {
    add(a, b, width, kind, color, opacity) {
      if (count >= MAX_QUADS || opacity <= .002) return
      origin.setXYZW(count, a.x, a.y, a.z, width)
      end.setXYZW(count, b.x, b.y, b.z, kind)
      tint.setXYZW(count, color.r, color.g, color.b, opacity)
      count++
    },
    flush() {
      mesh.visible = count > 0
      geometry.instanceCount = count
      if (count) {
        for (const field of [origin, end, tint]) {
          field.clearUpdateRanges()
          field.addUpdateRange(0, count * 4)
          field.needsUpdate = true
        }
      }
      count = 0
    }
  }
}

// A tag reaching open sky has no print. At a seam choose the face that was
// turned most toward the incoming ray so the decal lies on the correct wall.
function surfaceNormal(p, dir) {
  if (Math.abs(p.y) < .025 && dir.y < 0) return UP
  let normal, best = -.001
  for (const b of boxes) {
    const x = p.x - b.x, y = p.y - (b.y || 0), z = p.z - b.z
    if (Math.abs(x) > b.w / 2 + .025 || Math.abs(z) > b.d / 2 + .025 || y < -.025 || y > b.h + .025) continue
    const sx = Math.sign(x), sz = Math.sign(z)
    if (Math.abs(Math.abs(x) - b.w / 2) < .025 && sx * dir.x < best) {
      normal = new THREE.Vector3(sx, 0, 0)
      best = sx * dir.x
    }
    if (Math.abs(Math.abs(z) - b.d / 2) < .025 && sz * dir.z < best) {
      normal = new THREE.Vector3(0, 0, sz)
      best = sz * dir.z
    }
    const sy = y < b.h / 2 ? -1 : 1
    if (Math.min(Math.abs(y), Math.abs(y - b.h)) < .025 && sy * dir.y < best) {
      normal = new THREE.Vector3(0, sy, 0)
      best = sy * dir.y
    }
  }
  return normal
}

// The guns fire lead, not paint: one warm tracer, stone chips and dust, a
// dark pock in the wall and a flash that lights the street for a few frames.
const TRACER = new THREE.Color(1.1, 0.62, 0.26)
const SPARK = new THREE.Color(4, 2.2, 0.7)
const DUST = new THREE.Color(0.11, 0.1, 0.095)
const HOLE = new THREE.Color(0.035, 0.03, 0.027)
// Wool dust and road dirt knocked off a coat: a shade lighter than the coat, never a white cloud.
const CLOTH = new THREE.Color(0.15, 0.125, 0.1)
const SPRAY = new THREE.Color(0.68, 0.72, 0.78)
const SMOKE = new THREE.Color(0.24, 0.245, 0.255)

function createTags(root) {
  const batch = createBatch(root)
  // Added to the scene itself so the light count never changes mid-match.
  const gunlight = createGunlight(root.parent?.parent ?? root)
  const shots = [], particles = [], marks = []
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  let puffed = -1
  // Powder smoke hangs where it left the muzzle: rain keeps it low and slow.
  function smoke(src, dir, firstPerson) {
    const now = performance.now()
    if (now - puffed < 70 && firstPerson) return
    puffed = now
    // Thin, past the muzzle and clear of the line of it: mine sinks under the sight, another man's
    // climbs over his head. Neither may sit on a man.
    for (let i = 0; i < 2; i++) {
      const start = src.clone().addScaledVector(dir, firstPerson ? .5 + i * .35 : .3 + i * .25)
      start.y += firstPerson ? -.14 : .12
      particles.push({
        start, velocity: dir.clone().multiplyScalar(.5 - i * .15).setY((firstPerson ? .1 : .7) + Math.random() * .15),
        wisp: true, color: SMOKE, alpha: firstPerson ? .08 : .085, age: 0,
        life: (firstPerson ? .8 : .45) + Math.random() * .3, size: firstPerson ? .11 : .085
      })
    }
  }
  function shot(event, firstPerson) {
    const src = new THREE.Vector3(event.x, event.y, event.z)
    const dest = new THREE.Vector3(event.tx, event.ty, event.tz)
    const distance = src.distanceTo(dest)
    if (!Number.isFinite(distance) || distance < .001) return
    const dir = dest.clone().sub(src).normalize()
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize()
    const up = new THREE.Vector3().crossVectors(side, dir)
    const reach = Math.min(distance / 2, firstPerson ? .67 : .53)
    src.addScaledVector(dir, reach).addScaledVector(side, reach * .26).addScaledVector(up, reach * -.28)
    // A guard's warning shot is drawn whole and held a moment, so the eye can follow it back to him.
    const warn = event.warn
    gunlight.fire(src, warn ? 48 : event.gun === 'prism' || event.gun === 'coach' ? 34 : 22)
    smoke(src, dir, firstPerson)
    shots.push({
      src, dest, dir, color: TRACER, hit: event.hit != null, victim: event.hit, head: event.head, age: 0,
      width: warn ? .018 : event.gun === 'prism' ? .008 : .005,
      glow: warn ? .8 : .22, trail: warn ? 60 : 3, hold: warn ? .25 : 0,
      travel: Math.min(.108, .021 + distance * .00145)
    })
    if (shots.length > 80) shots.shift()
  }
  function burst(s) {
    const normal = s.hit ? null : surfaceNormal(s.dest, s.dir)
    if (!s.hit && !normal) return
    // On a man it starts clear of his coat, which stands well outside the hit box.
    const start = s.dest.clone().addScaledVector(normal || s.dir, normal ? .014 : -.22)
    if (normal === UP) start.y += floorHeight(start.x, start.z)
    if (normal) {
      marks.push({ start, normal, color: HOLE, size: .026 + Math.random() * .016, age: 0 })
      if (marks.length > 100) marks.shift()
    }
    // Not on me: it would hang in front of my own eyes. The screen's red rim tells me.
    if (s.hit) return s.victim === viewer ? undefined : struck(s, start)
    const count = 6
    const axis = normal || s.dir.clone().negate()
    for (let i = 0; i < count; i++) {
      const wisp = i % 4 === 0
      const velocity = new THREE.Vector3().randomDirection()
      if (normal && velocity.dot(normal) < 0) velocity.reflect(normal)
      velocity.addScaledVector(axis, .3).multiplyScalar(wisp ? .62 : 1.4 + Math.random() * 2.7)
      velocity.y += wisp ? .55 : .7
      particles.push({
        start, velocity, wisp, color: wisp ? DUST : SPARK, age: 0,
        life: (wisp ? .36 : .17) + Math.random() * .18,
        size: wisp ? .17 : .013
      })
    }
    if (particles.length > 720) particles.splice(0, particles.length - 720)
  }
  // A man is not a wall: no sparks. Wool dust bursts off the coat and the rain on it flies.
  function struck(s, start) {
    const back = s.dir.clone().negate()
    for (let i = 0; i < (s.head ? 22 : 18); i++) {
      const wisp = i < 9
      const velocity = new THREE.Vector3().randomDirection().addScaledVector(i % 2 ? s.dir : back, .9)
        .multiplyScalar(wisp ? .55 : 1.1 + Math.random() * 1.6)
      velocity.y += wisp ? .2 : .6
      particles.push({
        start, velocity, wisp, color: wisp ? CLOTH : SPRAY, alpha: wisp ? .55 : .9, age: 0,
        life: wisp ? .5 + Math.random() * .3 : .2 + Math.random() * .18,
        size: wisp ? .24 : .024
      })
    }
  }
  function update(dt) {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]
      m.age += dt
      if (m.age > 8) marks.splice(i, 1)
      else batch.add(m.start, m.normal, m.size, 3, m.color, .87 * Math.min(1, (8 - m.age) / 3))
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]
      const prev = s.age
      s.age += Math.min(dt, .035)
      if (s.age >= s.travel && prev < s.travel) burst(s)
      const end = Math.min(1, s.age / s.travel)
      const length = s.src.distanceTo(s.dest)
      const start = Math.max(0, (s.age - s.hold) / s.travel - s.trail / length)
      if (start >= 1) { shots.splice(i, 1); continue }
      a.lerpVectors(s.src, s.dest, start)
      b.lerpVectors(s.src, s.dest, end)
      const alpha = s.glow * (1 - Math.max(0, s.age - s.travel - s.hold) / .04)
      if (alpha <= 0) { shots.splice(i, 1); continue }
      batch.add(a, b, s.width, 0, s.color, alpha)
      batch.add(b, b, s.width * (s.hit && end === 1 ? 8 : 1.6), 1, s.color, alpha)
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const t = p.age / p.life
      if (t >= 1) { particles.splice(i, 1); continue }
      a.copy(p.start).addScaledVector(p.velocity, p.age * (1 - .4 * t))
      if (p.wisp) {
        batch.add(a, a, p.size * (.45 + 1.6 * t), 2, p.color, (p.alpha ?? .64) * (1 - t) ** 2)
      } else {
        a.y -= 5.4 * p.age ** 2
        b.copy(a).addScaledVector(p.velocity, -.033 * (1 - t))
        b.y += .27 * p.age
        batch.add(b, a, p.size, 0, p.color, (p.alpha ?? 1) * (1 - t * t))
      }
    }
    batch.flush()
    gunlight.update(dt)
  }
  return {
    shot, update,
    clear() { shots.length = particles.length = marks.length = 0 },
    dispose: () => gunlight.dispose()
  }
}

function textureCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  return { ctx: canvas.getContext('2d'), texture }
}

// The wire, as the street sees it: the set comes down on its crate as a striker plants it, the
// mast goes up, the key sends faster as it nears the end, and a cut parts the wire.
function createPlant(root) {
  const wire = createWireSet(root)
  let job = null, last = null, place = null, clock = 0, round
  function update(game, dt) {
    clock += dt
    if (game.round !== round || game.phase === 'buy') job = last = place = null
    round = game.round
    for (const e of game.events ?? []) {
      if ((e.type === 'planting' || e.type === 'cutting') && job?.n !== e.n) job = { ...e, at: clock }
    }
    // The server says it once a second: silent longer than that, the hands have left it.
    const since = job ? clock - job.at : Infinity
    const hands = since < 1.3 ? job : null
    const done = game.phase === 'end' || game.phase === 'finished'
    const outcome = !done ? undefined : game.reason === 'Signal unlinked' ? 'cut' : game.reason === 'Uplink complete' ? 'sent' : undefined
    let device = game.device
    if (device) last = { ...device }
    else if (outcome) device = last
    const planting = !device && !done && hands?.type === 'planting'
      ? 1 - Math.max(0, hands.left - since) / RULES.link : undefined
    if (planting !== undefined) device = { x: hands.x, z: hands.z, site: hands.site }
    if (!device) {
      place = null
      return wire.update(null, dt)
    }
    if (!place || Math.hypot(place.from.x - device.x, place.from.z - device.z) > 1) {
      // Set down in front of the man planting it, not through his boots, unless a wall is there.
      const man = game.players.find(p => p.id === job?.id)
      const yaw = man?.yaw ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw)
      const ahead = man && clearPath(device.x, device.z, device.x + fx * 1.1, device.z + fz * 1.1, .2) ? .72 : 0
      const x = device.x + fx * ahead, z = device.z + fz * ahead
      place = { from: { x: device.x, z: device.z }, x, z, yaw }
    }
    return wire.update({ ...device, x: place.x, z: place.z }, dt, {
      yaw: place.yaw, floor: Math.max(device.y ?? 0, floorHeight(place.x, place.z)), total: device.total,
      planting, outcome,
      cutting: device && !done && hands?.type === 'cutting' ? 1 - Math.max(0, hands.left - since) / RULES.unlink : 0
    })
  }
  return { update, group: wire.group, dispose: wire.dispose }
}

function createLabel(root) {
  const { ctx, texture } = textureCanvas(320, 80)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: true, depthWrite: false, fog: false
  }))
  sprite.name = 'Teammate label'
  sprite.layers.set(1)
  sprite.center.set(.5, 0)
  sprite.renderOrder = 3
  root.add(sprite)
  let previous = ''
  function update(p, distance) {
    const width = THREE.MathUtils.clamp(distance * .17, .28, 5.35)
    sprite.visible = true
    sprite.scale.set(width, width / 4, 1)
    sprite.position.set(p.x, Math.max(p.y, floorHeight(p.x, p.z)) + (p.crouch ? 1.43 : 1.94), p.z)
    sprite.material.opacity = THREE.MathUtils.clamp((43 - distance) / 10, 0, .95)
    const key = [p.team, p.name, p.hp].join('|')
    if (previous === key) return
    previous = key
    const ink = p.team === 'a' ? '#ff944f' : '#43e6d8'
    ctx.clearRect(0, 0, 320, 80)
    ctx.font = 'bold 32px system-ui'
    let name = p.name
    while (name.length > 1 && ctx.measureText(name).width > 204) name = name.slice(0, -1)
    if (name !== p.name) name = name.slice(0, -1) + '…'
    const left = Math.max(4, Math.round((320 - ctx.measureText(name).width - 109) / 2))
    const right = 320 - left
    ctx.fillStyle = '#08171de6'
    ctx.beginPath()
    ctx.roundRect(left, 3, right - left, 54, 8)
    ctx.fill()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, left + 11, 27, 202)
    ctx.textAlign = 'right'
    ctx.fillStyle = p.hp <= 25 ? '#ff9475' : ink
    ctx.font = 'bold 31px monospace'
    ctx.fillText(String(Math.ceil(p.hp)), right - 11, 29)
    ctx.fillRect(left + 5, 52, (right - left - 10) * p.hp / 100, 5)
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.moveTo(146, 62)
    ctx.lineTo(174, 62)
    ctx.lineTo(160, 77)
    ctx.closePath()
    ctx.fill()
    texture.needsUpdate = true
  }
  return { sprite, update }
}

export function createEffects(scene) {
  const root = new THREE.Group()
  root.name = 'Match effects'
  scene.add(root)
  const tags = createTags(root)
  const plant = createPlant(root)
  const labels = []
  let round
  return {
    shot: tags.shot, wire: plant.group,
    // Name plates are built ahead: the first teammate in view must not stall a frame.
    warm() { while (labels.length < 9) labels.push(createLabel(root)) },
    update(game, view, dt) {
      viewer = view.id
      if (game.round !== round) {
        if (round != null) tags.clear()
        round = game.round
      }
      tags.update(dt)
      const { tap, urgent, lamp } = plant.update(game, dt)
      let used = 0
      for (const p of game.players) {
        if (p.id === view.id || p.team !== view.team || !p.alive) continue
        const distance = Math.hypot(p.x - view.x, p.z - view.z)
        if (distance >= 43 || distance < .45) continue
        if (!visible(view.x, view.z, p.x, p.z, view.y + eyeHeight(view), p.y + eyeHeight(p))) continue
        if (!labels[used]) labels.push(createLabel(root))
        labels[used++].update(p, distance)
      }
      for (let i = used; i < labels.length; i++) labels[i].sprite.visible = false
      // The Morse key just struck: where, for whoever is listening.
      return tap ? { x: lamp.x, y: lamp.y, z: lamp.z, urgent } : null
    },
    dispose() {
      root.removeFromParent()
      tags.clear()
      tags.dispose()
      plant.dispose()
      const resources = new Set()
      root.traverse(object => {
        if (object instanceof THREE.Mesh) resources.add(object.geometry)
        // The chassis uses the same weather finishes as the first-person kit.
        if (object.userData.kitFinish) return
        if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) {
          resources.add(object.material)
          if (object.material.map) resources.add(object.material.map)
        }
      })
      for (const resource of resources) resource.dispose()
      root.clear()
    }
  }
}
