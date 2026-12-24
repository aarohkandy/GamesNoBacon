import * as THREE from 'three'
import { SCAN_METRES, scannedMaterial, scanMaps } from './materials.js'
import { masonryBatch } from './city-mesh.js'
import { scalableDetail } from './city-lod.js'
import { makeCityPaint } from './city-paint.js'
import { buildFacades } from './city-facades.js'
import { buildRooms, addInteriorLighting } from './city-rooms.js'
import { dressMaterial } from './dress-kit.js'
import { makeDressAtlas } from './dress-posters.js'
import { STATION_METRES, stationSurfaces } from './dress-station.js'

function finishes(art) {
  const scanned = (key, gain, roughness) => {
    const material = scannedMaterial(key,{ vertexColors:true,roughness })
    material.color.multiplyScalar(gain)
    if (key==='masonry' || key==='plaster' || key==='stone') {
      // Neutralise the ochre in the scans; the fire supplies the warm cast.
      material.color.r *= .78
      material.color.b *= 1.29
    }
    return material
  }
  const glossy = (roughness,metalness) => new THREE.MeshStandardMaterial({
    vertexColors:true, roughness, metalness, envMapIntensity:1.25
  })
  const lit = (atlas, brightness, roughness) => new THREE.MeshStandardMaterial({
    vertexColors:true, roughness, metalness:.15, map:atlas.texture,
    emissiveMap:atlas.texture, emissive:0xffffff, emissiveIntensity:brightness
  })
  const iron = glossy(.61,.45)
  iron.normalMap=scanMaps('rust').normalMap
  iron.roughnessMap=scanMaps('rust').roughnessMap
  iron.normalScale.set(.18,.18)
  const tile = glossy(.27,.08)
  tile.normalMap=scanMaps('concrete').normalMap
  tile.normalScale.set(.16,.16)
  return {
    plaster:scanned('plaster',2.18,.91), masonry:scanned('masonry',1.84,.86),
    brick:scanned('brick',1.18,.82), stone:scanned('stone',2.53,.76),
    walnut:dressMaterial('dark_wood',{ orm:true, gain:1.22, color:0xaedcf4, roughness:1.45, bump:1.5 }),
    limewash:dressMaterial('painted_plaster_wall',{ gain:1.05, roughness:.93, bump:.8 }),
    parquet:dressMaterial('herringbone_parquet',{ orm:true, gain:1.1, roughness:.78 }),
    cloth:dressMaterial('hessian_230',{ gain:1.5, roughness:.97, side:THREE.DoubleSide }),
    bill:new THREE.MeshStandardMaterial({ vertexColors:true, map:art.dress.texture, roughness:.86,
      emissiveMap:art.dress.texture, emissive:0xffffff, emissiveIntensity:.07,
      polygonOffset:true, polygonOffsetFactor:-1 }),
    zinc:scanned('rust',2.01,.67), slate:scanned('slate',1.18,.58),
    concrete:scanned('concrete',1.33,.82), timber:scanned('timber',2.95,.67),
    glass:glossy(.22,.39), tile, iron,
    pane:lit(art.windows,.83,.19), sign:lit(art.signs,.95,.34), print:lit(art.signs,.24,.78),
    fixture:new THREE.MeshBasicMaterial({ vertexColors:true,color:new THREE.Color(3.8,3.8,3.8) }),
    glazed:stationSurfaces().glazed, ironwork:stationSurfaces().ironwork,
    stain:new THREE.MeshBasicMaterial({ map:art.grime.texture, transparent:true,opacity:.54,depthWrite:false })
  }
}

export function buildCity(scene,quality='medium') {
  const world=masonryBatch({ ...SCAN_METRES, cloth:.4 },true)
  const art={ ...makeCityPaint(), dress:makeDressAtlas() }
  let seed=703239
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  buildFacades(world,art,random,true)
  buildRooms(world,art,random,true,scene)
  const materials = finishes(art)
  const group=world.finish(materials)
  const clock=scalableDetail(group)
  group.userData.setQuality(quality)
  addInteriorLighting(group,clock)
  scene.add(group)
  return group
}
