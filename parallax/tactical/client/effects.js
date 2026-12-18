import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boxes } from '../shared/arena.js'
import { RULES } from '../shared/rules.js'
import { visible, eyeHeight } from '../shared/physics.js'
import { createTrail, drawTrail } from './tag-trail.js'
import { separateLabels } from './label-spacing.js'

const UP = new THREE.Vector3(0, 1, 0)
const HOT = new THREE.Color(0xffeba4)
const MAX_QUADS = 1024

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
          // Keep a fine thread at the finger, even through the Prism zoom.
          float width = kind < -.5 ? -q.z * r * .49 / projectionMatrix[1][1] : clamp(r, -q.z * .00165, -q.z * .009 / projectionMatrix[1][1]);
          q.xy += normal * v.y * width;
        } else if (kind < 2.5) {
          // Cap incoming impact discs when players meet at arm's length.
          if (kind < 1.5) r = min(r, max(.0, -q.z) * .053 / projectionMatrix[1][1]);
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
          c.rgb = mix(c.rgb, vec3(1.), .94 * (1. - smoothstep(.02, .38, edge)));
          float tail = kind < -.5 ? .78 : smoothstep(-1., .3, v.x);
          c.a *= (1. - smoothstep(.21, 1., edge)) * tail;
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
  mesh.name = 'Tag trails and impacts'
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

function createTags(root) {
  const batch = createBatch(root)
  const shots = [], particles = [], marks = []
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  function shot(event, firstPerson) {
    const trail = createTrail(event, firstPerson)
    if (trail) shots.push(trail)
    if (shots.length > 80) shots.shift()
  }
  function burst(s) {
    const normal = s.hit ? null : surfaceNormal(s.dest, s.dir)
    if (!s.hit && !normal) return
    const start = s.dest.clone().addScaledVector(normal || s.dir, normal ? .014 : -.035)
    if (normal) {
      marks.push({ start, normal, color: s.color, size: .083 + Math.random() * .052, age: 0 })
      if (marks.length > 100) marks.shift()
    }
    const count = s.head ? 18 : s.hit ? 12 : 6
    const axis = normal || s.dir.clone().negate()
    for (let i = 0; i < count; i++) {
      const wisp = i % 4 === 0
      const velocity = new THREE.Vector3().randomDirection()
      if (normal && velocity.dot(normal) < 0) velocity.reflect(normal)
      velocity.addScaledVector(axis, .3).multiplyScalar(wisp ? .62 : 1.4 + Math.random() * 2.7)
      velocity.y += wisp ? .55 : .7
      particles.push({
        start, velocity, wisp, color: !wisp && i % 3 === 1 ? HOT : s.color, age: 0,
        life: (wisp ? .36 : .17) + Math.random() * .18,
        size: (wisp ? .17 : .013) * (s.hit ? 1.45 : 1)
      })
    }
    if (particles.length > 720) particles.splice(0, particles.length - 720)
  }
  function update(dt, view, camera, tip, muzzle) {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i]
      m.age += dt
      if (m.age > 8) marks.splice(i, 1)
      else batch.add(m.start, m.normal, m.size, 3, m.color, .87 * Math.min(1, (8 - m.age) / 3))
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]
      const prev = s.age
      // Freeze the remote launch point at the actual pose on the firing
      // frame. Shots from hidden or unrendered actors keep their fallback.
      if (!prev && !s.firstPerson) muzzle?.(s.owner)?.getWorldPosition(s.src)
      s.age += Math.min(dt, .035)
      if (s.age >= s.travel && prev < s.travel) burst(s)
      const end = Math.min(1, s.age / s.travel)
      const start = Math.max(0, (s.age - .055) / s.travel)
      if (start >= 1) { shots.splice(i, 1); continue }
      drawTrail(batch, s, start, end, view, camera, tip, a, b)
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const t = p.age / p.life
      if (t >= 1) { particles.splice(i, 1); continue }
      a.copy(p.start).addScaledVector(p.velocity, p.age * (1 - .4 * t))
      if (p.wisp) {
        batch.add(a, a, p.size * (.45 + 1.6 * t), 2, p.color, .64 * (1 - t) ** 2)
      } else {
        a.y -= 5.4 * p.age ** 2
        b.copy(a).addScaledVector(p.velocity, -.033 * (1 - t))
        b.y += .27 * p.age
        batch.add(b, a, p.size, 0, p.color, 1 - t * t)
      }
    }
    batch.flush()
  }
  return { shot, update, clear() {
    shots.length = particles.length = marks.length = 0
    batch.flush()
  } }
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

// Combine the small mechanical parts by their moving frame, with baked paint.
function instrumentFrame(parent, material, build) {
  const pieces = []
  const paint = new THREE.Color()
  function part(geometry, color, x, y, z, yaw = 0, roll = 0) {
    geometry.rotateZ(roll).rotateY(yaw).translate(x, y, z)
    paint.setHex(color)
    const colors = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) paint.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    pieces.push(geometry.index ? geometry.toNonIndexed() : geometry)
  }
  build(part)
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material)
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function createSensor(root) {
  const sensor = new THREE.Group()
  sensor.name = 'Weather uplink'
  sensor.visible = false
  root.add(sensor)
  const shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .53, metalness: .3 })
  const dark = 0x182d34, steel = 0x677d81, orange = 0xff681d, ivory = 0xf4e7cf
  const cylinder = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n)
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
  instrumentFrame(sensor, shell, part => {
    part(cylinder(.33, .38, .075), dark, 0, .08, 0)
    part(cylinder(.31, .33, .04), orange, 0, .137, 0)
    part(cylinder(.256, .3, .19), steel, 0, .25, 0)
    part(cylinder(.24, .245, .31), dark, 0, .47, 0)
    part(cylinder(.26, .26, .042), ivory, 0, .625, 0)
    part(cylinder(.12, .23, .09), orange, 0, .69, 0)
    part(cylinder(.04, .054, .35), steel, 0, .87, 0)
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3
      const x = Math.sin(angle), z = Math.cos(angle)
      part(box(.105, .08, .24), dark, x * .355, .044, z * .355, angle)
      part(box(.087, .025, .093), orange, x * .419, .092, z * .419, angle)
      part(box(.105, .28, .065), ivory, x * .255, .409, z * .255, angle)
      part(box(.072, .024, .073), dark, x * .256, .493, z * .256, angle)
    }
    part(cylinder(.072, .07, .065), dark, 0, .972, 0)
    part(cylinder(.07, .085, .049), dark, 0, 1.112, 0)
  })
  const rotor = instrumentFrame(sensor, shell, part => {
    part(cylinder(.054, .063, .08), orange, 0, .891, 0)
    for (let i = 0; i < 3; i++) {
      const angle = 2 * i * Math.PI / 3
      const x = Math.sin(angle), z = Math.cos(angle)
      part(box(.02, .019, .28), steel, x * .14, .89, z * .14, angle)
      const cup = new THREE.SphereGeometry(.061, 10, 6, 0, Math.PI)
      part(cup, ivory, x * .27, .89, z * .27, angle + Math.PI / 2)
      part(cylinder(.062, .062, .008).rotateX(Math.PI / 2), dark, x * .27, .89, z * .27, angle + Math.PI / 2)
    }
  })
  const bulb = new THREE.Mesh(cylinder(.072, .072, .087), new THREE.MeshBasicMaterial({ color: 0xffbe31 }))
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
  const face = new THREE.Group()
  sensor.add(face)
  // Reflect the instrument itself, excluding camera-facing UI and flat effects.
  for (const fx of [face, glow, signal, shadow]) fx.userData.skipDeckReflection = true
  instrumentFrame(face, shell, part => {
    part(box(.699, .319, .091), dark, 0, 0, 0)
    part(box(.705, .029, .1), orange, 0, .144, 0)
    part(box(.68, .023, .106), steel, 0, -.144, 0)
  })
  const { ctx, texture } = textureCanvas(320, 128)
  const readout = new THREE.Mesh(new THREE.PlaneGeometry(.645, .253), new THREE.MeshBasicMaterial({ map: texture }))
  readout.position.z = .047
  face.add(readout)
  let lastText = ''
  return (device, view, time) => {
    sensor.visible = !!device
    if (!device) return
    sensor.position.set(device.x, device.y ?? 0, device.z)
    const distance = Math.hypot(view.x - device.x, view.z - device.z)
    const yaw = Math.atan2(view.x - device.x, view.z - device.z)
    face.position.set(.265 * Math.sin(yaw), .437, .265 * Math.cos(yaw))
    face.rotation.set(-Math.atan2(.79, distance), yaw, 0, 'YXZ')
    rotor.rotation.y = time * 5.2
    const left = Math.max(0, device.remaining)
    const urgent = left <= 8
    const period = urgent ? .5 : 1
    const phase = (1 - (left % period) / period) % 1
    bulb.material.color.setHex(urgent ? 0xff4020 : 0xffca33)
    signal.material.color.copy(bulb.material.color)
    glow.material.color.copy(bulb.material.color)
    const flash = Math.exp(-phase * 5)
    glow.scale.setScalar(.31 + flash * .42)
    glow.material.opacity = .35 + .64 * flash
    signal.scale.setScalar(.45 + phase * 2.05)
    signal.material.opacity = .9 * (1 - phase)
    const stamp = device.site + left.toFixed(1)
    if (stamp === lastText) return
    lastText = stamp
    ctx.fillStyle = '#0b191f'
    ctx.fillRect(0, 0, 320, 128)
    ctx.fillStyle = urgent ? '#ff6033' : '#ffcd43'
    ctx.fillRect(9, 10, 69, 90)
    ctx.fillRect(9, 110, 301 * Math.min(1, left / 35), 8)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#0b191f'
    ctx.font = '900 64px system-ui'
    ctx.fillText(device.site, 43, 51)
    ctx.fillStyle = '#fff8e0'
    ctx.font = 'bold 84px monospace'
    ctx.fillText(left.toFixed(1).padStart(4, '0'), 196, 58)
    texture.needsUpdate = true
  }
}

function createLabel(root) {
  const { ctx, texture } = textureCanvas(320, 80)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: true, depthWrite: false, fog: false
  }))
  sprite.name = 'Teammate label'
  sprite.center.set(.5, 0)
  sprite.renderOrder = 3
  root.add(sprite)
  let team, callsign, health
  function update(p, distance, exploring) {
    const width = THREE.MathUtils.clamp(distance * .17, .28, 5.35)
    sprite.visible = true
    sprite.scale.set(width, width / 4, 1)
    sprite.position.set(p.x, p.y + (p.crouch ? 1.43 : 1.94), p.z)
    sprite.material.opacity = THREE.MathUtils.clamp((43 - distance) / 10, 0, .95)
    const value=exploring ? Math.max(1,Math.round(distance))+'m' : p.hp
    if (team === p.team && callsign === p.name && health === value) return
    team = p.team
    callsign = p.name
    health = value
    const ink = p.team === 'a' ? '#ff944f' : '#43e6d8'
    ctx.clearRect(0, 0, 320, 80)
    ctx.font = 'bold 32px system-ui'
    let name = p.name
    while (name.length > 1 && ctx.measureText(name).width > 204) name = name.slice(0, -1)
    if (name !== p.name) name = name.slice(0, -1) + '…'
    const left = Math.max(4, Math.round((320 - ctx.measureText(name).width - 109) / 2))
    const right = 320 - left
    sprite.userData.ink = (right - left + 6) / 320
    ctx.fillStyle = '#08171de6'
    ctx.beginPath()
    ctx.roundRect(left, 3, right - left, 54, 8)
    ctx.fill()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, left + 11, 27, 202)
    ctx.textAlign = 'right'
    const fraction = exploring ? 1 : THREE.MathUtils.clamp(p.hp / RULES.maxHealth, 0, 1)
    ctx.fillStyle = fraction <= .25 ? '#ff9475' : ink
    ctx.font = 'bold 31px monospace'
    ctx.fillText(exploring ? value : String(Math.ceil(p.hp)), right - 11, 29)
    if (!exploring) ctx.fillRect(left + 5, 52, (right - left - 10) * fraction, 5)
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
  // This stable parent is in the omission list before any nameplates spawn.
  const transient = new THREE.Group()
  transient.userData.skipDeckReflection = true
  root.add(transient)
  const tags = createTags(transient)
  const sensor = createSensor(root)
  const labels = []
  let round
  function hideLabels() {
    for (const label of labels) if (label) label.sprite.visible = false
  }
  function reset() {
    round = undefined
    tags.clear()
    sensor(null, null, 0)
    hideLabels()
  }
  return {
    reset, shot: tags.shot,
    update(game, view, dt, camera = null, tip = null, muzzle = null) {
      if (game.round !== round) {
        if (round != null) tags.clear()
        round = game.round
      }
      tags.update(dt, view, camera, tip, muzzle)
      sensor(game.device, view, game.time)
      // The server keeps roster slots stable across bot substitutions. Occlusion
      // in one slot must not reassign every other teammate's canvas.
      hideLabels()
      for (let i = 0; i < game.players.length; i++) {
        const p = game.players[i]
        if (p.id === view.id || p.team !== view.team || !p.alive || p.hidden || p.waiting) continue
        const distance = Math.hypot(p.x - view.x, p.z - view.z)
        if (distance >= 43 || distance < .45) continue
        if (!visible(view.x, view.z, p.x, p.z, view.y + eyeHeight(view), p.y + eyeHeight(p))) continue
        const label = labels[i] ??= createLabel(transient)
        label.update(p, distance,game.mode==='explore')
      }
      separateLabels(labels, camera)
    },
    dispose() {
      root.removeFromParent()
      reset()
      const resources = new Set()
      root.traverse(object => {
        if (object instanceof THREE.Mesh) resources.add(object.geometry)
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
