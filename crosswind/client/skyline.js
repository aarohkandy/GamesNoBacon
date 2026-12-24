import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { masonryBatch } from './city-mesh.js'
import { scannedMaterial, SCAN_METRES } from './materials.js'
import { buildTerminus, CLOCK } from './skyline-station.js'
import { buildObservatory } from './skyline-observatory.js'
import { buildStormSky } from './skyline-weather.js'
export { stormFlash, stormLightningTime } from './skyline-weather.js'

const roofTile = 0x757777, trim = 0x766f65, wood = 0x363030, dark = 0x1c2024
const colours = [0xacaa9f, 0xc1a18c, 0xc6bcaa, 0xbeb5a7, 0xbcb3a5, 0x969a9d]
const bulbs = [0xe7ba7d, 0xd89d60, 0xb09368, 0x9eacaf, 0xc89f6b, 0x836143]

function lights(level, tint = 0xffffff) {
  return new THREE.MeshBasicMaterial({
    vertexColors: true, color: new THREE.Color(tint).multiplyScalar(level)
  })
}

function makeWall(f, width, floors, random, detail) {
  const n = Math.max(3, Math.round(width / 2.68))
  const bay = width/n
  const height = 4.1 + floors*3.35
  const depth = 8 + random()*5
  const tint = colours[Math.floor(random()*colours.length)]
  const mat = random() > .42 ? 'plaster' : 'brick'
  f.relief(0,height/2,0,width,height,depth,tint,mat,true)
  for (const y of [.48,3.92,height-.45,height-.09]) {
    f.relief(0,y,.29,width+.25,.25,.45,trim,'trim')
    f.plane(0,y-.23,.03,width,.22,dark,'trim',null,[.54,.54,.28,.28])
  }
  for (const side of [-1,1]) {
    f.relief(side*(width/2-.31),height/2,.195,.51,height,.28,trim,'trim')
    if (detail) f.beam([side*(width/2-.26),.02,.32],[side*(width/2-.26),height,.32],.072,dark,'trim')
  }
  for (let i = 0; i < n; ++i) {
    const x = (i+.5-n/2)*bay
    const w = Math.max(1.25,bay*.64)
    for (let j = 0; j <= floors; ++j) {
      const y = j === 0 ? 2.12 : 5.81+(j-1)*3.35
      const h = j === 0 ? 2.76 : 2.12
      const lit = random() < (j ? .136 : .23)
      const c = lit ? bulbs[Math.floor(random()*bulbs.length)] : 0x39424b
      f.plane(x,y,.045,w+.24,h+.16,0x252427,'trim')
      f.plane(x,y,.057,w-.064,h-.077,c,lit ? 'lit' : 'glass',null,[.32,.42,1,.78])
      f.plane(x,y,.072,.084,h,wood,'trim')
      f.plane(x,y+h*.226,.074,w,.096,wood,'trim')
      f.relief(x,y-h/2-.065,.284,w+.43,.153,.35,trim,'trim')
      if (detail) {
        f.relief(x,y+h/2+.117,.19,w+.52,.214,.28,trim,'trim')
        if (random() < .29) {
          f.plane(x,y+h*.335,.078,w-.075,.58,0x615a54,'trim')
        }
        if (j === 1 && i%3 === 1) {
          f.relief(x,y-h/2-.12,.814,w+.78,.19,.85,0x56534d,'trim')
          f.relief(x,y-h/2+.79,.786,w+.75,.07,.085,dark,'trim',true)
          for (let k = -5; k <= 5; ++k) f.plane(x+(w+.73)*k*.1,y-h/2+.39,.778,.049,.85,dark,'trim')
        }
      }
    }
  }
  const peak = height + 1.62 + random()*1.55
  const left = -width/2-.16, right = -left
  f.quad('slate',roofTile,f.pt(left,height,.27),f.pt(right,height,.27),
    f.pt(right,peak,-1.6),f.pt(left,peak,-1.6))
  f.relief(0,(height+peak)/2,-1.61,width,peak-height,depth-1.52,roofTile,'slate',true)
  f.horizontal(0,peak+.01,-depth*.5-.86,width+.13,depth-1.54,0x848789,'slate')
  for (let i = 0; i < n; ++i) {
    const x = (i+.5-n/2)*bay
    if (i%2 === 0) {
      f.relief(x,height+.82,-.18,1.29,1.77,1.55,0x666663,'trim',true)
      f.plane(x,height+.88,-.165,.89,1.19,0x262f37,'glass')
      f.relief(x,height+1.732,-.03,1.62,.13,1.76,0x4b4a47,'trim',true)
    } else {
      const h = random()*1.7+1
      f.relief(x,peak+h*.5,-3.72,.91,h,.78,tint,'brick',true)
      f.relief(x,peak+h,-3.61,1.09,.26,1.04,trim,'trim',true)
      if (detail) f.beam([x,peak+h,-3.99],[x,peak+h+.57,-3.99],.127,wood,'trim')
    }
  }
}

function blocks(frame, quality) {
  let seed = 29840
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const detail = quality !== 'low'
  const faces = [frame(0,-43),frame(43,0,-1,0),frame(0,43,0,-1),frame(-43,0,1,0)]
  for (const [k,f] of faces.entries()) {
    for (let i = -3; i <= 3; ++i) {
      if ((k === 0 && Math.abs(i) < 3) || (k === 2 && Math.abs(i) < 2)) continue
      const width = 12.3
      const floors = k === 0 ? 3 : 3 + Math.floor(random()*3)
      makeWall(f.child(i*width,-random()*1.2),width-.04,floors,random,detail)
    }
    for (let i = -5; i <= 5; ++i) {
      if ((k === 0 && Math.abs(i) < 3) || (k === 2 && Math.abs(i) < 2)) continue
      const bg = f.child(i*13.19,-17-random()*6.5)
      const w = 11+random()*4.5
      const h = 14+random()*16
      bg.relief(0,h*.5,0,w,h,13,0x4b5056,'trim',true)
      bg.relief(0,h-.69,.46,w+.73,.45,13.73,0x555259,'trim',true)
      if (random() < .5) {
        bg.relief(1,h+.98,-1.27,5.03,2.14,3.73,0x49474a,'trim',true)
        bg.beam([2,h,-3],[2,h+7,-3],.067,dark,'trim')
        bg.beam([.82,h+6.55,-3],[3.18,h+6.55,-3],.054,dark,'trim')
      }
      for (let j = 0; j < 3; ++j) {
        for (let i = 0; i < 5; ++i) {
          const lit = random() < .086
          bg.plane((i-2)*2.13,h-2.4-3.3*j,.021,1.36,1.96,lit ? 0xe3ad73 : 0x262a32,lit ? 'lit' : 'glass')
        }
      }
    }
    f.horizontal(0,-.084,-9,92,33,0x494846,'trim')
  }
}

// The dial as a thing of its own: 'Blackwater / clock face' stands at the dial's centre, and in it
// 'Blackwater / clock hour' and 'Blackwater / clock minute' turn about that centre. rotation.z is
// minus the turn clockwise from twelve, in radians.
function clockFace(parts, surfaces) {
  const centred = batch => batch.finish(surfaces).children.slice().map(mesh => {
    mesh.geometry.translate(-CLOCK.x, -CLOCK.y, -CLOCK.z)
    mesh.castShadow = mesh.receiveShadow = false
    mesh.name = mesh.name.replace('Blackwater / ', 'Blackwater / terminus / ')
    return mesh
  })
  const face = new THREE.Group()
  face.name = 'Blackwater / clock face'
  face.position.set(CLOCK.x, CLOCK.y, CLOCK.z)
  for (const mesh of centred(parts.face)) face.add(mesh)
  for (const name of /** @type {const} */ (['hour', 'minute'])) {
    const [hand] = centred(parts[name])
    hand.name = 'Blackwater / clock ' + name
    hand.rotation.z = CLOCK[name]
    face.add(hand)
  }
  return face
}

// Give the Vesper's front the avenue's own stone, brick and windows (the same material objects, so
// nothing new to compile), darkened and wet toward the ground. After prepareWindows on the city.
export function dressVesper(scene, city) {
  const house = name => /** @type {THREE.Mesh} */ (city.getObjectByName('Blackwater / ' + name))
  const glazed = house('pane').geometry.attributes
  let room = 0
  while (room + 4 < glazed.position.count && !glazed.paneBox.getW(room)) room += 4
  for (const mesh of /** @type {THREE.Mesh[]} */ (scene.getObjectByName('Blackwater / vesper').children)) {
    const kind = mesh.name.split(' / ').pop()
    const geometry = mesh.geometry, { position, color, uv } = geometry.attributes
    if (kind === 'trim' || kind === 'brick') {
      mesh.material = house(kind === 'trim' ? 'stone' : 'brick').material
      for (let i = 0; i < position.count; i++) {
        const k = .3 + .7 * THREE.MathUtils.smoothstep(position.getY(i), 1, 4)
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k)
      }
    } else if (kind === 'pane') {
      mesh.material = house('pane').material
      const at = new Float32Array(position.count * 2), box = new Float32Array(position.count * 4)
      for (let i = 0; i < position.count; i++) {
        const corner = i % 4, quad = (i - corner) / 4
        uv.setXY(i, glazed.uv.getX(room + corner), glazed.uv.getY(room + corner))
        at.set([corner === 1 || corner === 2 ? 1 : 0, corner > 1 ? 1 : 0], i * 2)
        // Width, height (under 2, so a room and not a shop), seed, how brightly lit.
        box.set([1.5, 1.9, (.17 + quad * .37) % 1, .9], i * 4)
      }
      geometry.setAttribute('paneAt', new THREE.BufferAttribute(at, 2))
      geometry.setAttribute('paneBox', new THREE.BufferAttribute(box, 4))
    }
  }
}

export function buildSkyline(scene, quality = 'medium') {
  const city = masonryBatch(SCAN_METRES)
  const parts = { face: masonryBatch(SCAN_METRES), hour: masonryBatch(SCAN_METRES), minute: masonryBatch(SCAN_METRES) }
  buildTerminus(city.frame, quality === 'low', { face: parts.face.frame(CLOCK.x,CLOCK.z),
    hour: parts.hour.frame(CLOCK.x,CLOCK.z), minute: parts.minute.frame(CLOCK.x,CLOCK.z) })
  // The Vesper's front closes the South Gate's view: batched apart, to wear the houses' materials.
  const vesper = masonryBatch({ ...SCAN_METRES, trim: SCAN_METRES.stone })
  const updateObservatory = buildObservatory(city.frame, scene, quality === 'low', vesper.frame)
  blocks(city.frame, quality)
  const surfaces = {
    brick: scannedMaterial('brick', { vertexColors: true }),
    plaster: scannedMaterial('plaster', { vertexColors: true }),
    slate: scannedMaterial('slate', { vertexColors: true, roughness: .54 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .67, metalness: .14 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .18, metalness: .4 }),
    lit: lights(1.23),
    bronze: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .28, metalness: .59, side: THREE.DoubleSide }),
    beacon: lights(4.3),
    dial: lights(1.58)
  }
  const group = city.finish(surfaces)
  group.name = 'Blackwater / Meridian terminus'
  for (const mesh of group.children) {
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.name = mesh.name.replace('Blackwater / ', 'Blackwater / terminus / ')
  }
  const front = vesper.finish({ ...surfaces, pane: surfaces.lit })
  front.name = 'Blackwater / vesper'
  for (const mesh of /** @type {THREE.Mesh[]} */ ([...front.children])) {
    const kind = mesh.name.split(' / ').pop()
    mesh.castShadow = false
    mesh.name = 'Blackwater / vesper / ' + kind
    // Only the masonry and windows change dress; the rest is drawn with the terminus, no extra calls.
    if (kind === 'trim' || kind === 'brick' || kind === 'pane') continue
    const host = /** @type {THREE.Mesh} */ (group.getObjectByName('Blackwater / terminus / ' + kind))
    host.geometry = mergeGeometries([host.geometry, mesh.geometry])
    front.remove(mesh)
  }
  scene.add(front)
  scene.add(group)
  scene.add(clockFace(parts, surfaces))
  const update = buildStormSky(scene, quality)
  return (timeSeconds, _camera) => {
    update(timeSeconds)
    updateObservatory(timeSeconds)
  }
}
