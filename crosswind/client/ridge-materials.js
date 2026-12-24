import * as THREE from 'three'
import { scanMaps, SCAN_METRES } from './materials.js'
import { lodgeGlass } from './ridge-windows.js'

// All three layers describe the same four-metre tile. Heights in millimetres
// let both presets use the same physical slope at a different sample density.
export function snowLayers(low) {
  let seed = 2983
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296
  const size = low ? 256 : 512, count = size*size
  const height = new Float32Array(count)
  const smooth = t => t*t*(3-2*t)

  // Wind streaks are skewed by an integer number of cells so the edges wrap.
  for (const [cols,rows,skew,mm] of [
    [3,5,1,46], [5,13,3,19], [11,29,6,9], [22,47,10,5],
    [51,86,18,3.2], [121,158,27,2.1], [217,230,41,1.4]
  ]) {
    const cells = Float32Array.from({length:rows*cols},()=>random()-.5)
    for (let x=0;x<size;x++) {
      const p=x*cols/size, l=Math.floor(p), r=(l+1)%cols, u=smooth(p-l)
      for (let y=0;y<size;y++) {
        const q=(y*rows+x*skew)/size, row=Math.floor(q), v=smooth(q-row)
        const a=(row%rows)*cols, b=((row+1)%rows)*cols
        const north = cells[a+l]*(1-u)+cells[a+r]*u
        const south = cells[b+l]*(1-u)+cells[b+r]*u
        height[x+y*size] += (north*(1-v)+south*v)*mm
      }
    }
  }
  const albedo = new Uint8ClampedArray(count*4)
  const slope = new Uint8ClampedArray(count*4)
  const packed = new Uint8ClampedArray(count*4)
  const mask = size-1
  for (let i=0;i<count;i++) {
    const x = i&mask, row = i-x, j=i*4
    const dx = (height[row+((x-1)&mask)]-height[row+((x+1)&mask)])*size/8000
    const dy = (height[(i-size+count)%count]-height[(i+size)%count])*size/8000
    const inverse = 127.5 / Math.hypot(dx,dy,1)
    slope[j] = 127.5 + dx*inverse
    slope[j+1] = 127.5 + dy*inverse
    slope[j+2] = 127.5 + inverse
    const grit = random()+random()-1
    const value = 239+height[i]*.51+grit*29
    albedo[j] = value-3
    albedo[j+1] = value
    albedo[j+2] = value+6
    packed[j] = 255
    packed[j+1] = 206+height[i]*1.54+43*grit
    slope[j+3] = albedo[j+3] = packed[j+3] = 255
  }
  function layer(data, name) {
    const tile = new THREE.DataTexture(new Uint8Array(data.buffer),size,size)
    tile.name = 'Frostline / snow '+name
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping
    tile.anisotropy = low ? 2 : 4
    tile.generateMipmaps = true
    tile.minFilter = THREE.LinearMipmapLinearFilter
    tile.magFilter = THREE.LinearFilter
    tile.needsUpdate = true
    return tile
  }
  const map = layer(albedo,'albedo')
  map.colorSpace = THREE.SRGBColorSpace
  return {map,normalMap:layer(slope,'relief'),roughnessMap:layer(packed,'compaction')}
}

// The small bulbs on the strings are too many to light one by one: their pools
// are painted into a UV1 irradiance field at the places the bulbs hang. Lamps
// and windows are lit live in ridge-light.js.
export function bakeStationLight(group, lights, low) {
  const size=low ? 512 : 1024
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const g=canvas.getContext('2d')
  g.fillStyle='#000000'
  g.fillRect(0,0,size,size)
  g.globalCompositeOperation='lighter'
  const px=size/76
  for (const light of lights) {
    const {x,z,radius,ceiling}=light
    const u=(x+38)*px, v=(z+38)*px, r=radius*1.4*px
    const pool=g.createRadialGradient(u,v,0,u,v,r)
    pool.addColorStop(0,ceiling?'#ffc084':'#c4945f')
    pool.addColorStop(.39,ceiling?'#a47c55':'#7a5c3f')
    pool.addColorStop(1,'#000000')
    g.fillStyle=pool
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
  deck.material.lightMap=map
  deck.material.lightMapIntensity=2
  paving.material.lightMap=map
  paving.material.lightMapIntensity=3.6
}

// The waiting halls are floored in worn boards, with meltwater and grit walked in.
function boards(mesh, paint) {
  const scan=scanMaps('timber')
  paint.map=scan.map
  paint.normalMap=scan.normalMap
  paint.roughnessMap=scan.roughnessMap
  paint.metalness=0
  paint.roughness=.9
  paint.normalScale.setScalar(1.1)
  paint.color.setRGB(2.9,3.55,4.25)
  const uv=mesh.geometry.getAttribute('uv')
  for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*4/SCAN_METRES.timber,uv.getY(i)*4/SCAN_METRES.timber)
  paint.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 hallAt;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nhallAt = position.xz;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec2 hallAt;
        float hallHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4371.7); }
        float hallNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hallHash(i), hallHash(i + vec2(1, 0)), f.x), mix(hallHash(i + vec2(0, 1)), hallHash(i + 1.), f.x), f.y);
        }`)
      .replace('#include <map_fragment>',`#include <map_fragment>
        float wear = hallNoise(hallAt * .55) * .65 + hallNoise(hallAt * 2.3) * .35;
        float melt = smoothstep(.6, .72, wear);
        float grit = smoothstep(.74, .9, hallNoise(hallAt * 7.) * .5 + wear * .5);
        diffuseColor.rgb *= mix(.82, 1.12, wear) * mix(1., .55, melt);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .45, .5), grit * .45);`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .16, melt);`)
  }
  paint.customProgramCacheKey=()=>'frostline-boards'
}

// Years of weather, so no two walls read as one clean brick: boards differ, the foot
// of a wall is splashed and damp, melt runs down it and the wind silvers the wood.
function weathered(paint, row) {
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 ageAt;\nvarying float ageFlat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nageAt = position;\nageFlat = abs(normal.y);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 ageAt;
        varying float ageFlat;
        float ageHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4371.7); }
        float ageNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(ageHash(i), ageHash(i + vec2(1, 0)), f.x), mix(ageHash(i + vec2(0, 1)), ageHash(i + 1.), f.x), f.y);
        }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float along = ageAt.x + ageAt.z, course = floor(ageAt.y / ${row.toFixed(2)});
        float piece = ageHash(vec2(course, floor((along + ageHash(vec2(course, 3.)) * 7.) / 2.3)));
        float broad = ageNoise(vec2(along, ageAt.y) * .5);
        float streak = smoothstep(.55, .9, ageNoise(vec2(along * 6.5, ageAt.y * .5)));
        float upright = 1. - step(.5, ageFlat);
        float foot = upright * (1. - smoothstep(.12, .75 + .6 * ageNoise(vec2(along * 1.7, 0.)), ageAt.y));
        diffuseColor.rgb *= mix(.66, 1.3, piece) * mix(.74, 1.16, broad) * (1. - .32 * streak);
        float silver = smoothstep(.48, .82, ageNoise(vec2(along * .32, ageAt.y * .8) + 9.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))) * 1.08, silver * .55);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.4, .38, .37), foot * .85);
        float splash = smoothstep(.7, .9, ageNoise(vec2(along * 9., ageAt.y * 13.))) * (1. - smoothstep(.08, .5, ageAt.y)) * upright;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .32, .37), splash * .7);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .5, foot * .7);`)
  }
  paint.customProgramCacheKey = () => 'frostline-weathered-' + row
}

// Keep the painted station colours in the vertex stream. The tint compensates
// for the dark raw scans, so relief comes from the source grain and mortar.
export function finishRidgeMaterial(mesh, name, snow, atlas) {
  const paint=mesh.material
  if (name==='paving' || name==='plaster') {
    Object.assign(paint,snow)
    paint.normalScale.setScalar(name==='paving' ? 1.1 : .86)
    paint.roughness = .93
    // Snow is the palest thing in the district: undo the soot wash the batches carry.
    paint.color.setRGB(1.45,1.43,1.38)
  } else if (name==='metal' || name==='deck') {
    const scan=scanMaps('rust')
    paint.normalMap=scan.normalMap
    paint.roughnessMap=scan.roughnessMap
    paint.aoMap=scan.aoMap
    paint.aoMapIntensity=.53
    paint.normalScale.setScalar(.48)
    paint.metalness=.33
    paint.roughness=.8
    if (name==='deck') boards(mesh, paint)
  } else if (name==='timber' || name==='stone') {
    Object.assign(paint,scanMaps(name))
    const wood = name==='timber'
    if (wood) paint.color.setRGB(3.72,5.23,6.31)
    else paint.color.setRGB(5.4,6.55,8.35)
    paint.normalScale.setScalar(wood ? .87 : .75)
    paint.roughness = .95
    paint.aoMapIntensity = .76
    weathered(paint, wood ? .22 : .31)
    const uv=mesh.geometry.getAttribute('uv')
    const scale=(wood?2:4)/SCAN_METRES[name]
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*scale,uv.getY(i)*scale)
  } else if (name==='glazing') {
    mesh.material=lodgeGlass(atlas)
    paint.dispose()
    mesh.castShadow=false
  } else if (name==='glow') {
    paint.emissive.set(0xffc084)
    paint.emissiveIntensity=1.15
  }
}
