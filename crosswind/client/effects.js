import * as THREE from 'three'
import { buildRelay } from './relay.js'
import { boxes, mapId } from '../shared/arena.js'
import { streetHeight } from './rainstreet-height.js'
import { visible, eyeHeight } from '../shared/physics.js'
import { createFlashGate } from './flash.js'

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
const CLOTH = new THREE.Color(0.18, 0.14, 0.11)
const SPRAY = new THREE.Color(0.68, 0.72, 0.78)
const SMOKE = new THREE.Color(0.24, 0.245, 0.255)

function createGunlight(host) {
  // Lights the shooter's own patch of street and no further.
  const light = new THREE.PointLight(0xffc486, 0, 6, 1.6)
  light.name = 'Gunfire light'
  host.add(light)
  let age = 1, peak = 0
  const gate = createFlashGate()
  return {
    fire(position, strength) {
      if (!gate(performance.now() / 1000)) return
      light.position.copy(position)
      age = 0
      peak = strength
    },
    update(dt) {
      age += dt
      light.intensity = age < 0.11 ? peak * (1 - age / 0.11) : 0
    },
    dispose: () => light.removeFromParent()
  }
}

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
    for (let i = 0; i < 2; i++) {
      particles.push({
        start: src.clone().addScaledVector(dir, firstPerson ? .5 + i * .35 : .1 + i * .2),
        velocity: dir.clone().multiplyScalar(.5 - i * .15).setY(.12 + Math.random() * .1),
        wisp: true, color: SMOKE, alpha: firstPerson ? .1 : .2, age: 0, life: 1.1 + Math.random() * .7, size: firstPerson ? .11 : .2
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
    gunlight.fire(src, event.gun === 'prism' || event.gun === 'coach' ? 34 : 22)
    smoke(src, dir, firstPerson)
    shots.push({
      src, dest, dir, color: TRACER, hit: event.hit != null, victim: event.hit, head: event.head, age: 0,
      width: event.gun === 'prism' ? .008 : .005,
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
    for (let i = 0; i < (s.head ? 20 : 16); i++) {
      const wisp = i < 7
      const velocity = new THREE.Vector3().randomDirection().addScaledVector(i % 2 ? s.dir : back, .9)
        .multiplyScalar(wisp ? .55 : 1.1 + Math.random() * 1.6)
      velocity.y += wisp ? .2 : .6
      particles.push({
        start, velocity, wisp, color: wisp ? CLOTH : SPRAY, alpha: wisp ? .68 : .9, age: 0,
        life: wisp ? .45 + Math.random() * .25 : .2 + Math.random() * .18,
        size: wisp ? .36 : .024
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
      const start = Math.max(0, s.age / s.travel - 3 / length)
      if (start >= 1) { shots.splice(i, 1); continue }
      a.lerpVectors(s.src, s.dest, start)
      b.lerpVectors(s.src, s.dest, end)
      const alpha = .45 * (1 - Math.max(0, s.age - s.travel) / .04)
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

function createSensor(root) {
  const sensor = new THREE.Group()
  sensor.name = 'Weather uplink'
  sensor.visible = false
  root.add(sensor)
  const { rotor, face } = buildRelay(sensor, mapId === 'storm')
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .093, 16), new THREE.MeshBasicMaterial({ color: 0xffbe31 }))
  bulb.name = 'Uplink strobe'
  bulb.position.y = 1.047
  sensor.add(bulb)
  const halo = textureCanvas(64, 64)
  const radial = halo.ctx.createRadialGradient(32, 32, 0, 32, 32, 31)
  radial.addColorStop(0, '#fff')
  radial.addColorStop(.28, '#ffffff8c')
  radial.addColorStop(1, '#ffffff00')
  halo.ctx.fillStyle = radial
  halo.ctx.fillRect(0, 0, 64, 64)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo.texture, transparent: true, depthWrite: false }))
  glow.position.copy(bulb.position)
  sensor.add(glow)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.46),
    new THREE.MeshBasicMaterial({ color: 0x142733, map: halo.texture, transparent: true, opacity: .83, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(-.065, .013, -.036)
  shadow.renderOrder = 1
  sensor.add(shadow)
  const signal = new THREE.Mesh(new THREE.RingGeometry(.966, 1, 64),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))
  signal.rotation.x = -Math.PI / 2
  signal.position.y = .028
  sensor.add(signal)
  const { ctx, texture } = textureCanvas(512, 192)
  const readout = new THREE.Mesh(new THREE.PlaneGeometry(.615, .231), new THREE.MeshBasicMaterial({ map: texture }))
  readout.name = 'Uplink countdown'
  readout.position.z = .065
  face.add(readout)
  let lastText = ''
  return (device, view, time) => {
    sensor.visible = !!device
    if (!device) return
    sensor.position.set(device.x, Math.max(device.y ?? 0, floorHeight(device.x, device.z)), device.z)
    const distance = Math.hypot(view.x - device.x, view.z - device.z)
    const yaw = Math.atan2(view.x - device.x, view.z - device.z)
    const tilt = Math.min(.57, Math.atan2(.79, distance))
    const offset = .275 + .06 * Math.sin(tilt)
    face.position.set(offset * Math.sin(yaw), .437, offset * Math.cos(yaw))
    face.rotation.set(-tilt, yaw, 0, 'YXZ')
    rotor.rotation.y = time * 5.2
    const left = Math.max(0, device.remaining)
    const urgent = left <= 8
    const period = urgent ? .5 : 1
    const phase = (1 - (left % period) / period) % 1
    bulb.material.color.setHex(urgent ? 0xff4020 : 0xffca33)
    signal.material.color.copy(bulb.material.color)
    glow.material.color.copy(bulb.material.color)
    const flash = Math.exp(-phase * 5)
    bulb.material.color.multiplyScalar(1.05 + flash * 1.65)
    glow.scale.setScalar(.31 + flash * .42)
    glow.material.opacity = .35 + .64 * flash
    signal.scale.setScalar(.45 + phase * 2.05)
    signal.material.opacity = .9 * (1 - phase)
    const stamp = device.site + left.toFixed(1)
    if (stamp === lastText) return
    lastText = stamp
    const accent = urgent ? '#ff5823' : '#ffc448'
    ctx.fillStyle = '#07171b'
    ctx.fillRect(0, 0, 512, 192)
    ctx.fillStyle = accent
    ctx.fillRect(10, 10, 108, 139)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#09171a'
    ctx.font = '900 98px system-ui'
    ctx.fillText(device.site, 64, 78)
    ctx.fillStyle = '#f8ffe9'
    ctx.font = 'bold 145px monospace'
    ctx.fillText(left.toFixed(1).padStart(4, '0'), 312, 87)
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = i * (device.total ?? 35) / 25 < left ? accent : '#254148'
      ctx.fillRect(10 + 19.8 * i, 163, 16, 16)
    }
    texture.needsUpdate = true
  }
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
  }
  return { sprite, update }
}

export function createEffects(scene) {
  const root = new THREE.Group()
  root.name = 'Match effects'
  scene.add(root)
  const tags = createTags(root)
  const sensor = createSensor(root)
  const labels = []
  let round
  return {
    shot: tags.shot,
    // Name plates are built ahead: the first teammate in view must not stall a frame.
    warm() { while (labels.length < 9) labels.push(createLabel(root)) },
    update(game, view, dt) {
      viewer = view.id
      if (game.round !== round) {
        if (round != null) tags.clear()
        round = game.round
      }
      tags.update(dt)
      sensor(game.device, view, game.time)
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
    },
    dispose() {
      root.removeFromParent()
      tags.clear()
      tags.dispose()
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
