import * as THREE from 'three'
import { scanMaps, SCAN_METRES } from './materials.js'
import { lodgeGlass } from './ridge-windows.js'
import { finishDeck } from './ridge-deck.js'
import { finishSnow } from './ridge-snow.js'

// Outdoor windows warm the snow. Interior fixtures are traced separately,
// so their spill cannot show through a case or a wall in the floor texture.
export function bakeStationLight(group, lights, low) {
  const size=low ? 512 : 1024
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const g=canvas.getContext('2d')
  g.fillStyle='#000000'
  g.fillRect(0,0,size,size)
  g.globalCompositeOperation='lighter'
  for (const {x,z,radius} of lights) {
    const u=(x+38)*size/76, v=(z+38)*size/76, r=radius*size/76
    const light=g.createRadialGradient(u,v,0,u,v,r)
    light.addColorStop(0,'#bc6d2d')
    light.addColorStop(.39,'#723c12')
    light.addColorStop(1,'#000000')
    g.fillStyle=light
    g.fillRect(u-r,v-r,r*2,r*2)
  }
  const map=new THREE.CanvasTexture(canvas)
  map.name='Frostline / station irradiance'
  map.colorSpace=THREE.SRGBColorSpace
  map.channel=1
  const deck=group.getObjectByName('Frostline / deck')
  const paving=group.getObjectByName('Frostline / paving')
  const banks=group.getObjectByName('Frostline / plaster')
  for (const mesh of [deck,banks]) {
    const position=mesh.geometry.getAttribute('position')
    const uv=new Float32Array(position.count*2)
    for (let i=0;i<position.count;i++) {
      // Snow caps share the bank batch. Sample an unshaded corner of the
      // ground map above drift height so roofs never inherit their own AO.
      const ground=position.getY(i)<=.35
      uv[i*2]=ground ? (position.getX(i)+38)/76 : 0
      uv[i*2+1]=ground ? (38-position.getZ(i))/76 : 1
    }
    mesh.geometry.setAttribute('uv1',new THREE.BufferAttribute(uv,2))
    mesh.material.aoMap=paving.material.aoMap
    mesh.material.aoMapIntensity=.93
  }
  paving.material.lightMap=map
  paving.material.lightMapIntensity=1.29
}

// Keep the painted station colours in the vertex stream. The tint compensates
// for the dark raw scans, so relief comes from the source grain and mortar.
export function finishRidgeMaterial(mesh, name, atlas) {
  const paint=mesh.material
  if (name==='paving' || name==='plaster') {
    finishSnow(mesh, name==='paving')
  } else if (name==='deck') {
    finishDeck(mesh)
  } else if (name==='metal') {
    const scan=scanMaps('rust')
    paint.normalMap=scan.normalMap
    paint.roughnessMap=scan.roughnessMap
    paint.aoMap=scan.aoMap
    paint.aoMapIntensity=.53
    paint.normalScale.setScalar(.48)
    paint.metalness=.33
    paint.roughness=.8
  } else if (name==='timber' || name==='stone') {
    Object.assign(paint,scanMaps(name))
    const wood = name==='timber'
    if (wood) paint.color.setRGB(3.72,5.23,6.31)
    else paint.color.setRGB(5.4,6.55,8.35)
    paint.normalScale.setScalar(wood ? .87 : .75)
    paint.roughness = .95
    paint.aoMapIntensity = .76
    const uv=mesh.geometry.getAttribute('uv')
    const scale=(wood?2:4)/SCAN_METRES[name]
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*scale,uv.getY(i)*scale)
  } else if (name==='glazing') {
    mesh.material=lodgeGlass(atlas)
    paint.dispose()
    mesh.castShadow=false
  } else if (name==='glow') {
    paint.emissive.set(0xffb348)
    paint.emissiveIntensity=.85
  }
}
