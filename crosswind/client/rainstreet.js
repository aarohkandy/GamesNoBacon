import * as THREE from 'three'
import { rooms } from '../shared/storm.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'
import { District } from './scenery-mesh.js'
import { grain, groundMap } from './rainstreet-maps.js'
import { dressMaterial } from './dress-kit.js'
import { barFloor } from './dress-interiors.js'
import { stationFloor, stationSurfaces } from './dress-station.js'
import { weather } from './weathering.js'
import { streetMirror, weatherSurface } from './rainstreet-reflection.js'
import { blocks, pavement, roadEdge, roomHeight } from './rainstreet-height.js'
export { streetHeight } from './rainstreet-height.js'

const stripe = .72

function paving(group, mirror, uniforms) {
  function panels(id, materialId, areas, coverage, color, checker = false, flags = false) {
    const coords = [], tex = [], indices = []
    const scale = SCAN_METRES[materialId]
    // A sixth value turns the stone a quarter so its long side follows z.
    for (const [x0,z0,x1,z1,y,turned] of areas) {
      const base = coords.length / 3
      for (const [x,z] of [[x0,z0],[x0,z1],[x1,z1],[x1,z0]]) {
        coords.push(x, y, z)
        if (turned) tex.push(z / scale, x / scale)
        else tex.push(x / scale, -z / scale)
      }
      indices.push(base,base+1,base+2,base,base+2,base+3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const source = scannedMaterial(materialId, {color})
    if (materialId === 'cobbles' || flags) source.normalScale.setScalar(1.35)
    const material = weatherSurface(source, uniforms, coverage, flags, checker)
    const mesh = new THREE.Mesh(geo, material)
    mesh.name = 'Blackwater / ' + id
    mesh.renderOrder = -4
    mesh.receiveShadow = true
    group.add(mesh)
    return material
  }
  function barBoards(room) {
    const source = dressMaterial('herringbone_parquet', { orm: true, gain: 1.1, roughness: .78 })
    const mesh = new THREE.Mesh(barFloor(room, roomHeight), weatherSurface(source, uniforms, .084))
    mesh.name = 'Blackwater / ' + room.id
    mesh.renderOrder = -4
    mesh.receiveShadow = true
    group.add(mesh)
  }
  // York flags in the station hall, worn pale along the way through.
  function stationFlags(room) {
    // A clone drops any shader hook, so the flags are weathered here, on the copy that is drawn.
    const material = weather(weatherSurface(stationSurfaces().flags.clone(), uniforms, .12), { splash: 0, streak: 0, crevice: .8, patches: 1 })
    const mesh = new THREE.Mesh(stationFloor(room, roomHeight, [[15, 9.45], [15, 12.75]]), material)
    mesh.name = 'Blackwater / ' + room.id
    mesh.renderOrder = -4
    mesh.receiveShadow = true
    group.add(mesh)
  }
  // Courses of setts run across the street, except the runs laid along each rail
  // and the two channel courses under the kerbs.
  const cuts = [-40,-roadEdge,-roadEdge+.44,-stripe-.31,-stripe+.31,stripe-.31,stripe+.31,roadEdge-.44,roadEdge,40]
  panels('avenue','cobbles',cuts.slice(1).map((x1,i) => [cuts[i],-40,x1,40,0,i % 2]),1,0xaab2bd)
  const paving = []
  for (const [start,end] of blocks) {
    paving.push([-38,start,-roadEdge,end,pavement],[roadEdge,start,38,end,pavement])
  }
  panels('quays','stone',paving,.69,0xffffff,false,true).color.setRGB(1.7, 1.8, 1.95)
  for (const r of rooms) {
    const rect = [[r.x-r.w/2,r.z-r.d/2,r.x+r.w/2,r.z+r.d/2,roomHeight]]
    if (r.id === 'bar') barBoards(r)
    else if (r.id === 'gallery') panels(r.id,'concrete',rect,.31,0xebe7d8,true)
    else stationFlags(r)
  }
}

function curbEdges(mesh) {
  let i = 0
  function run(x, z, length, lateral, width, height) {
    const n = Math.ceil(length / 1.26)
    const pitch = length / n
    for (let j = 0; j < n; j++) {
      const pos = (j + .5) * pitch
      const color = [0x8f9393,0x767b7c,0x6a7172,0x85888a,0x747c7d][(i++ * 13) % 5]
      const s = .001 + .003 * (i % 7) / 6
      mesh.box(x + (lateral ? pos : 0), (height + s) / 2, z + (lateral ? 0 : pos),
        lateral ? pitch - .009 : width, height + s, lateral ? width : pitch - .009, color)
    }
  }
  for (const sign of [-1, 1]) {
    const x = sign * (roadEdge+.105)
    for (const [start,end] of blocks) {
      run(x,start,end-start,false,.21,.081)
      for (const lip of [start+.094,end-.094]) run(sign < 0 ? -37 : roadEdge+.21,lip,37-roadEdge-.21,true,.19,.08)
    }
  }
}

function trackbed(metal, black, quality) {
  function track(start, end, cross, side, dy) {
    const run = end - start
    const p = .72 * side + (cross ? .5 : 0), q = (start+end)*.5
    const strip = (batch, offset, width, y, color) => {
      const t = p + offset * side
      batch.box(cross ? q : t, y*.5, cross ? t : q, cross ? run : width, y, cross ? width : run, color)
    }
    strip(black, 0,.204,.004+dy,0x111619)
    strip(metal,.014,.068,.015+dy,0x8b8e90)
    strip(metal,.039,.012,.016+dy,0xd8d9d4)
    strip(metal,-.066,.034,.012+dy,0x413427)
    strip(metal,.064,.014,.008+dy,0x523a2b)
    if (quality !== 'low') {
      for (let t = start + 2; t < end-.14; t += 5.36) {
        black.box(cross ? t : p,.008+dy,cross ? p : t,cross ? .016 : .14,.019,cross ? .14 : .016,0x141818)
      }
    }
  }
  for (const side of [-1,1]) {
    track(-38,38,false,side,0)
    for (const [a,b] of [[-38,-stripe-.099],[-stripe+.099,stripe-.099],[stripe+.099,38]]) track(a,b,true,side,.001)
  }
}

function streetIron(metal, black, quality) {
  const near = quality !== 'low'
  for (const [x,z] of [[-.14,26.5],[3.9,11.1],[-4.6,-5.6],[.1,-24.7],[12,1.1],[-12,.4]]) {
    black.post(x,.001,z,.48,.006,0x151416,.48,36)
    metal.post(x,.007,z,.455,.007,0x75695b,.455,36)
    black.post(x,.014,z,.414,.002,0x151818,.414,36)
    metal.post(x,.016,z,.382,.003,0x453f39,.382,36)
    if (!near) continue
    for (let k = 0; k < 20; k++) {
      const t = 2 * Math.PI * k / 20
      const tx = Math.sin(t), tz = Math.cos(t)
      metal.post(x+.435*tx,.013,z+.435*tz,.009,.004,0x888275,.009,6)
      for (const d of [.223,.33]) metal.box(x+tx*d,.021,z+tz*d,.025,.006,.08,0x6c6457,t)
    }
    black.post(x,.019,z,.158,.003,0x242426,.158,24)
    metal.post(x,.022,z,.13,.004,0x6f6656,.13,24)
    // Raised diagonal stud pattern on cast inspection lids. The outer and
    // inner rings have different pitches and a break for the lifting holes.
    for (let i=-2; i<=2; i++) {
      for (let j=-2; j<=2; j++) {
        if (i*i + j*j > 6) continue
        metal.box(x+i*.04,.029,z+j*.04,.025,.007,.025,0x948b78,Math.PI/4)
      }
    }
    for (let k = 0; k < 32; k++) {
      const t = 2 * Math.PI * k / 32 + .09
      metal.box(x+.277*Math.sin(t),.022,z+.277*Math.cos(t),.017,.006,.017,0x918570,t+.77)
    }
    for (const s of [-1,1]) black.box(x + s*.231,.024,z,.054,.005,.028,0x070909)
  }
  for (const side of [-1,1]) {
    for (const z of [-31,-20,-8,6.1,17.4,23.7,32.2]) {
      const x = side * (roadEdge - .24)
      black.box(x,.002,z,.397,.007,.78,0x0d1013)
      for (const dz of [-.38,.38]) metal.box(x,.007,z+dz,.395,.009,.025,0x60584d)
      for (const dx of [-.18,.18,0]) metal.box(x+dx,.006,z,.028,.012,.753,0x6c5f4c)
      for (let k = -6; k <= 6; k++) metal.box(x,.01,z+k*.056,.33,.008,.019,0x655a4e)
    }
  }
}

function weatheredIron() {
  const iron = scannedMaterial('rust', {
    vertexColors: true, normalScale: new THREE.Vector2(.26, .26), metalnessMap: null,
    roughness: .47, metalness: .61, aoMapIntensity: .63
  })
  // Transferred rust stains the recessed steel more than the polished rail
  // crown. A thin exposed stripe maintains a clean, bright grazing highlight.
  iron.customProgramCacheKey = () => 'street-cast-iron'
  iron.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 corrosion = texture2D(map, vMapUv).rgb;
        float crown = smoothstep(.25,.68,vColor.g);
        float wear = max(crown, smoothstep(.022,.25,corrosion.g));
        diffuseColor.rgb *= mix(vec3(.50,.34,.25) + corrosion * 1.35,vec3(.92,.95,.99),wear);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.42, .18, wear) + .12 * roughnessFactor;
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor *= .49 + .51 * wear;
      `)
  }
  return iron
}

function finish(batch, group, name, props, tile = '') {
  const mesh = batch.finish(group, 'Blackwater / ' + name, true)
  mesh.material.dispose()
  mesh.material = props
  if (tile) {
    const values = [], pos = mesh.geometry.getAttribute('position')
    const normal = mesh.geometry.getAttribute('normal')
    for (let i = 0; i < pos.count; i++) {
      const u = Math.abs(normal.getX(i)) > .5 ? -pos.getZ(i) : pos.getX(i)
      const v = Math.abs(normal.getY(i)) > .5 ? -pos.getZ(i) : pos.getY(i)
      values.push(u / SCAN_METRES[tile], v / SCAN_METRES[tile])
    }
    mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(values,2))
  }
}

export function buildRainStreet(scene, quality = 'medium') {
  const group = new THREE.Group()
  group.name = 'Blackwater wet streets'
  scene.add(group)
  const mirror = streetMirror(group, quality)
  const ground = groundMap(), noise = grain()
  const uniforms = { ...mirror.uniforms,
    streetGrain: { value: noise }, streetGround: { value: ground }
  }
  paving(group,mirror,uniforms)
  const curbs = new District(), metal = new District(), dark = new District()
  curbEdges(curbs)
  trackbed(metal,dark,quality)
  streetIron(metal,dark,quality)
  finish(curbs,group,'hand-set kerbs',scannedMaterial('concrete',{ vertexColors:true,roughness:.63 }),'concrete')
  finish(metal,group,'tram rails and cast iron',weatheredIron(),'rust')
  finish(dark,group,'rail flanges and drains',new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.65, metalness:.13
  }))
  function update(time, _camera) { mirror.uniforms.rainTime.value = time }
  update.setQuality = mirror.setQuality
  // Drawn before the frame, not from inside the street's draw call: switching targets mid-pass
  // makes a tile GPU store the half-finished multisampled picture and load it back.
  update.reflect = mirror.render
  update.again = mirror.again
  update.dispose = () => {
    group.removeFromParent()
    for (const child of group.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose()
        child.material.dispose()
      }
    }
    for (const tex of [ground, noise]) tex.dispose()
    mirror.dispose()
  }
  return update
}
