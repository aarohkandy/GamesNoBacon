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
    const death = { x: p.x, y: p.y, z: p.z, team: p.team, id: p.id, name: p.name, round: game.round }
    memory.dead.set(key, death)
    added.push(death)
  }
  return added
}

// An eight-panel flat cap: low crown slouched forward over a short stiff peak.
function capGeometry() {
  const crown = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2)
  const at = crown.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i)
    const seam = 1 - .045 * Math.max(0, Math.cos(Math.atan2(x, z) * 8)) ** 8
    const crease = .012 * Math.sin(x * 7 + z * 4) * Math.sin(z * 9)
    at.setXYZ(i, x * .145 * seam, (Math.pow(y, .65) * (.064 - .026 * z) + crease * y) * seam + .012,
      (z * .155 + Math.max(0, z) * .028) * seam)
  }
  crown.computeVertexNormals()
  const peak = new THREE.CylinderGeometry(.11, .11, .011, 24, 1, false, -Math.PI / 2, Math.PI)
  const tip = peak.getAttribute('position')
  for (let i = 0; i < tip.count; i++) tip.setY(i, tip.getY(i) - tip.getZ(i) ** 2 * 1.5)
  peak.scale(1.08, 1, .7)
  peak.translate(0, .022, .168)
  peak.computeVertexNormals()
  const band = new THREE.CylinderGeometry(.141, .147, .026, 32, 1, true)
  band.scale(1, 1, 1.09)
  band.translate(0, .006, .004)
  const button = new THREE.SphereGeometry(.013, 10, 6)
  button.scale(1, .6, 1)
  button.translate(0, .078, 0)
  return mergeGeometries([crown, peak, band, button])
}

// Herringbone with flecks, and a stitched seam between the panels.
function tweed() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')
  for (let y = 0; y < 256; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const twill = ((x + (x % 16 < 8 ? y : -y)) % 8 + 8) % 8 < 4 ? 46 : 0
      const v = 150 + twill + hash(x * 7 + y * 313) * 60 | 0
      g.fillStyle = hash(x + y * 917) > .985 ? '#fff3d0' : `rgb(${v},${v},${v})`
      g.fillRect(x, y, 2, 2)
    }
  }
  for (let k = 0; k < 8; k++) {
    const x = (k + .25) * 32
    g.fillStyle = '#2a2a2a'; g.fillRect(x - 1, 0, 3, 256)
    g.fillStyle = '#e8e2d0'
    for (let y = 0; y < 256; y += 9) g.fillRect(x + 4, y, 2, 4)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A ring drawn once round by hand: thin, broken, overshooting, scuffed.
function chalk() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const g = canvas.getContext('2d')
  for (let i = 0; i < 2600; i++) {
    const a = hash(i) * Math.PI * 2.2
    if (hash(Math.floor(a * 9) + 3) < .14) continue
    const r = 108 + Math.sin(a * 2.3 + 1) * 6 + a * 1.6 - 5 + (hash(i + 1) - .5) * 6
    g.fillStyle = `rgba(226,222,208,${.2 + hash(i + 2) * .65})`
    g.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1 + hash(i + 3) * 2, 1 + hash(i + 4) * 2)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

/** @param {THREE.Scene} scene @param {(x: number, z: number) => number} [ground] */
export function buildMemory(scene, ground = () => 0) {
  const caps = new THREE.InstancedMesh(capGeometry(), new THREE.MeshStandardMaterial({ map: tweed(), roughness: 1, side: THREE.DoubleSide }), LIMIT)
  const map = chalk()
  const ring = new THREE.PlaneGeometry(.95, .95)
  ring.rotateX(-Math.PI / 2)
  const rings = new THREE.InstancedMesh(ring, new THREE.MeshStandardMaterial({ map, transparent: true,
    depthWrite: false, roughness: 1, color: 0xb9b6ac, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .012,
    polygonOffset: true, polygonOffsetFactor: -4 }), LIMIT)
  for (const mesh of [caps, rings]) {
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  caps.castShadow = true
  caps.name = 'Memory / caps'
  // The colours exist from the start: adding them at the first death would mean a new shader.
  caps.setColorAt(0, new THREE.Color())
  rings.name = 'Memory / chalk'
  const label = document.createElement('div')
  label.className = 'memory-plate'
  label.style.display = 'none'
  document.body.append(label)

  const memory = { dead: new Map(), round: 0, time: 0, map: '' }
  const dummy = new THREE.Object3D(), color = new THREE.Color()
  const tones = { a: [0x5b4332, 0x46382c, 0x6a5439], b: [0x2e3b52, 0x383d45, 0x25314a] }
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
    // Not while there is a fight on: with an enemy this close the sights need the glass.
    const contact = game.phase === 'live' && game.players.some(p => p.alive && p.team !== view.team && !p.hidden &&
      Math.hypot(p.x - view.x, p.z - view.z) < 22)
    if (view.alive && !contact) {
      for (const d of memory.dead.values()) {
        const gap = Math.hypot(d.x - view.x, d.z - view.z)
        // This round's dead are news already in the feed; older rings are memory.
        if (d.team === view.team && gap < best && Math.abs(d.y - view.y) < 1) {
          best = gap
          near = d
        }
      }
    }
    // The one line you need at a site, and the watching card, come before any plaque.
    const busy = ['interaction', 'spectating', 'downed', 'banner'].some(id => document.getElementById?.(id)?.hidden === false)
    label.style.display = near && !busy ? '' : 'none'
    if (near) {
      const text = near.id === view.id ? 'Your cap, from round ' + near.round : near.name + ' fell here in round ' + near.round
      if (label.textContent !== text) label.textContent = text
    }
  }
}
