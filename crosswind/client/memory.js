// The city keeps its dead: a flat cap and a chalk ring where each player fell,
// for the whole match. Built from snapshots alone.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { flood } from './footing.js'

const LIMIT = 260
const hash = i => Math.abs(Math.sin(i * 57.3 + 1.7) * 43758.5453) % 1

// Snapshot players to add to the record. Pure so it can be tested.
export function fallen(memory, game) {
  // A new match starts its round and clock again.
  if (game.round < memory.round || game.time < memory.time - 1 || game.map !== memory.map) memory.dead.clear()
  memory.round = game.round
  memory.time = game.time
  memory.map = game.map
  const added = []
  for (const p of game.players) {
    const key = game.round + ':' + p.id
    if (p.alive || p.waiting || !(p.eliminatedAt >= 0) || p.x == null || memory.dead.has(key)) continue
    const death = { x: p.x, y: p.y, z: p.z, team: p.team, name: p.name, round: game.round }
    memory.dead.set(key, death)
    added.push(death)
  }
  return added
}

function capGeometry() {
  const crown = new THREE.SphereGeometry(.15, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
  crown.scale(1, .52, 1.08)
  crown.rotateX(-.12)
  crown.translate(0, .012, .012)
  const brim = new THREE.CylinderGeometry(.1, .11, .014, 18, 1, false, -Math.PI / 2, Math.PI)
  brim.scale(1.15, 1, .85)
  brim.translate(0, .016, .135)
  const band = new THREE.CylinderGeometry(.148, .152, .034, 22)
  band.scale(1, 1, 1.07)
  band.translate(0, .017, .006)
  const button = new THREE.SphereGeometry(.018, 8, 6)
  button.translate(0, .096, .02)
  return mergeGeometries([crown, brim, band, button])
}

function tweed() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')
  for (let i = 0; i < 4096; i++) {
    const v = 150 + hash(i) * 105 | 0
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fillRect(i % 64, i >> 6, 1, 1)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(3, 2)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// A ring drawn once round by hand: wobbly, overshooting, grainy.
function chalk() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')
  for (let i = 0; i < 5200; i++) {
    const a = hash(i) * Math.PI * 2.25
    const r = 108 + Math.sin(a * 2.3 + 1) * 6 + a * 1.4 - 5 + (hash(i + 1) - .5) * 11
    g.fillStyle = `rgba(255,252,238,${.25 + hash(i + 2) * .7})`
    g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1 + hash(i + 3) * 2.6, 1 + hash(i + 4) * 2.6)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function buildMemory(scene, ground = () => 0) {
  const caps = new THREE.InstancedMesh(capGeometry(), new THREE.MeshStandardMaterial({ map: tweed(), roughness: .94 }), LIMIT)
  const map = chalk()
  const ring = new THREE.PlaneGeometry(1.16, 1.16)
  ring.rotateX(-Math.PI / 2)
  const rings = new THREE.InstancedMesh(ring, new THREE.MeshStandardMaterial({ map, transparent: true,
    depthWrite: false, roughness: 1, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .11,
    polygonOffset: true, polygonOffsetFactor: -4 }), LIMIT)
  for (const mesh of [caps, rings]) {
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  caps.castShadow = true
  caps.name = 'Memory / caps'
  rings.name = 'Memory / chalk'
  const label = document.createElement('div')
  label.style.cssText = 'position:fixed;left:50%;bottom:24%;transform:translateX(-50%);z-index:4;pointer-events:none;' +
    'padding:6px 16px;background:#13272bee;color:#f0e6c8;border:2px solid #c59a48;border-radius:3px;' +
    'font:600 17px Georgia,serif;letter-spacing:.04em;white-space:nowrap;display:none'
  document.body.append(label)

  const memory = { dead: new Map(), round: 0, time: 0, map: '' }
  const dummy = new THREE.Object3D(), color = new THREE.Color()
  const tones = { a: [0x8a6446, 0x74523a, 0x93704d], b: [0x46566b, 0x3b4a5e, 0x56677a] }
  let drawn = 0, wet = false

  function place(death, i) {
    const floor = ground(death.x, death.z)
    const base = death.y > .2 ? death.y : floor
    const a = hash(i) * 6.28
    // The cap comes off and lands beside the ring's centre; in the flood it floats.
    const float = flood.zone && death.x > flood.zone.minX && death.x < flood.zone.maxX &&
      death.z > flood.zone.minZ && death.z < flood.zone.maxZ
    dummy.position.set(death.x + Math.cos(a) * .22, float ? Math.max(base, .1) : base + .008, death.z + Math.sin(a) * .22)
    dummy.rotation.set((hash(i + 5) - .5) * .25, hash(i + 9) * 6.28, (hash(i + 6) - .5) * .25)
    dummy.updateMatrix()
    caps.setMatrixAt(i, dummy.matrix)
    caps.setColorAt(i, color.set(tones[death.team]?.[i % 3] ?? 0x666666))
    dummy.position.set(death.x, base + .014, death.z)
    dummy.rotation.set(0, hash(i + 2) * 6.28, 0)
    dummy.updateMatrix()
    rings.setMatrixAt(i, dummy.matrix)
  }

  return function update(game, view) {
    if (!game) {
      caps.visible = rings.visible = false
      label.style.display = 'none'
      return
    }
    const added = fallen(memory, game)
    caps.visible = rings.visible = true
    if (added.length || memory.dead.size !== drawn || !!flood.zone !== wet) {
      wet = !!flood.zone
      const all = [...memory.dead.values()].slice(-LIMIT)
      all.forEach(place)
      drawn = memory.dead.size
      caps.count = rings.count = all.length
      caps.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true
      if (caps.instanceColor) caps.instanceColor.needsUpdate = true
    }
    let near, best = 1
    if (view.alive) {
      for (const d of memory.dead.values()) {
        const gap = Math.hypot(d.x - view.x, d.z - view.z)
        // This round's dead are news already in the feed; older rings are memory.
        if (d.team === view.team && gap < best && Math.abs(d.y - view.y) < 1) {
          best = gap
          near = d
        }
      }
    }
    label.style.display = near ? '' : 'none'
    if (near) {
      const text = near.name + "'s cap \u00b7 round " + near.round
      if (label.textContent !== text) label.textContent = text
    }
  }
}
