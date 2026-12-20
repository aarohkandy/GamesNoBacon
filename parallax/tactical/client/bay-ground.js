import { avenuePaint, islands } from './bay-quarter/paving.js'
import { reflectionPass } from './deck-reflection.js'
import * as T from 'three'
import { boxes, sites } from '../shared/bay.js'
import { scan, seeded } from './bay-surfaces.js'

const length = 104
// X/Z bounds of the sidewalk islands. Real geometry at the island edges
// meets the street at a shaved curb, preserving the camera and bot sweep.
const pads = [
  [-29,18,-6.55,34.4], [6.5,19,25.9,36.1], [29.3,22,38.6,36.1],
  [-45,23,-33.1,37.2], [-36.5,-.2,-21,15.1], [-17.2,-5,-7,14.2],
  [8,-5.1,20,13.4], [22,.95,35,13.1], [44,.5,52,14.2], [43.7,18,52,35],
  [-24,-23,-14.7,-9],[-12,-21,-3.1,-11],[3.2,-21,12,-10],[15,-22,23,-7],
  [34,-27,43,-18],[44,-11,52,.5],[-52,41.1,-13,52],[8,42.9,52,52]
]
function streetPaint(low) {
  const n=low?1024:2048, rand=seeded(5099)
  const canvas=document.createElement('canvas')
  canvas.width=n*2
  canvas.height=n
  const c=canvas.getContext('2d')
  c.scale(n/length,n/length)
  c.translate(52,52)
  function rect(x,z,w,d,color) {
    c.fillStyle=color
    c.fillRect(x,z,w,d)
  }
  function ring(x,z,r,w,color) {
    c.beginPath()
    c.arc(x,z,r,0,Math.PI*2)
    c.lineWidth=w
    c.strokeStyle=color
    c.stroke()
  }
  function line(x,z,x2,z2,w,color) {
    c.beginPath()
    c.moveTo(x,z)
    c.lineTo(x2,z2)
    c.lineWidth=w
    c.strokeStyle=color
    c.stroke()
  }
  const warm='#d9a03acf', white='#d2cec1c7'
  // Old asphalt patches, tar repairs, kerb stains and skid trails.
  for(let i=0;i<200;i++) {
    let x=rand()*100-50, z=rand()*100-50
    rect(x,z,.8+rand()*3,1+rand()*5,rand()>.6?'#181a1a20':'#76746b14')
    for(let j=0;j<9;j++){
      const a=x+rand()*.66-.32,b=z+rand()*.5
      line(x,z,a,b,.04,'#1c1714aa')
      x=a;z=b
    }
  }
  for (const sign of [-1,1]) {
    for(let i=0;i<9;i++) {
      c.beginPath()
      c.moveTo(sign*(3.25+i*.12),48)
      c.bezierCurveTo(sign*3,23,sign*(3.5+i*.15),9,sign*4,-3)
      c.lineWidth=.31;c.strokeStyle='#1f181124';c.stroke()
    }
    rect(sign*2.32,-9,.095,48,warm)
    for(let z=-8;z<35;z+=4.8) rect(sign*5.96,z,.1,2.75,white)
    for(const z of [16.1,37.5,-8.8]){
      for(let x=2.6;x<6.3;x+=.76) rect(sign*x-.15,z,.36,1.95,white)
      rect(sign===1?2.1:-6.25,z+2.3,4.15,.23,white)
    }
    for(const x of [-22,23]) for(let k=0;k<4;k++) rect(x+sign*2.5,36.69+k*1.34,2,.41,white)
    // The old concrete grips sink into a dark joint under the setts.
    rect(sign*1.46-.068,-10,.14,51.31,'#231e1aa6')
    rect(sign*1.54-.072,-10,.12,51.31,'#34281d59')
  }
  ring(0,45,3.836,.32,'#2d231c68')
  ring(0,45,3.81,.093,'#241c189f')
  for(const [x,z,x2,z2] of pads) {
    const w=x2-x,d=z2-z
    rect(x-.1,z-.1,w+.2,.16,'#32201774')
    rect(x-.1,z2-.08,w+.2,.19,'#32201789')
    for(let u=x+.45;u<x2;u+=1.85) rect(u,z,.034,d,'#211817a6')
    for(let v=z+.3;v<z2;v+=1.86) rect(x,v,w,.043,'#26170799')
    rect(x,z,w,.15,'#d75532b0')
    rect(x,z2-.21,w*.33,.14,warm)
  }
  for(let x=-51;x<48;x+=1.8) rect(x,-36.2,1.07,.15,warm)
  for(let z=-34;z<21;z+=3) rect(-44.4,z,.2,1.8,white)
  for (const b of boxes) {
    if(b.y>0)continue
    const x0=b.x-b.w/2,z0=b.z-b.d/2
    if(['van','tram','goods','palm'].includes(b.kind)){
      // A static penumbra under the wheel wells and carried freight.
      // Vary each concentric footprint so the hard edge stays under bodywork.
      for(let i=0;i<11;i++){
        const r=.019*i*i
        rect(x0+.22-r,z0+.13-r,b.w-.44+2*r,b.d-.26+2*r,'rgba(9,10,11,'+(.21-i*.019)+')')
      }
    }
    for (const rim of [.55,.28,.13,.04]) {
      rect(x0-rim,z0-rim,b.w+rim*2,b.d+rim*2,'#1d180d14')
    }
  }
  for (const s of sites) {
    c.setLineDash([1.08,.21])
    ring(s.x,s.z,s.r,.21,'#f4bd4aeb')
    c.setLineDash([])
    ring(s.x,s.z,s.r-.29,.045,'#ebe8dbb6')
    c.font='900 4.3px Arial'
    c.textAlign='center'; c.textBaseline='middle'
    c.fillStyle='#f9e4a8df'
    c.fillText(s.id,s.x,s.z+.1)
  }
  avenuePaint(c,rect,line)
  // Stamp wear across the lettering after all the stencil passes.
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<57000;i++)rect(rand()*208-52,rand()*104-52,.024+rand()*.14,.018+rand()*.07,'#0007')
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=low?2:6
  return t
}

function streetMaterial(paint,key,low) {
  const [name,period,roughness,relief,scale] = {
    street:['asphalt_01',3.45,.76,.82,1.31],
    curb:['concrete',4.2,.92,.6,1.24],
    timber:['wood_planks',2.46,.8,.68,.97]
  }[key]
  const mat = new T.MeshStandardMaterial({
    ...scan(name,1/period,low,relief),roughness,
    color:new T.Color().setRGB(scale*.86,scale*.94,scale)
  })
  mat.onBeforeCompile = program => {
    program.uniforms.paintAtlas = { value:paint }
    program.vertexShader = 'varying vec2 siteUv;\n'+program.vertexShader.replace(
      '#include <begin_vertex>',`
        #include <begin_vertex>
        siteUv = (modelMatrix*vec4(position,1.)).xz*vec2(.5,-1.)/104.+vec2(.25,.5);
      `)
    program.fragmentShader = 'uniform sampler2D paintAtlas; varying vec2 siteUv;\n'+program.fragmentShader.replace(
      '#include <map_fragment>', `
        #include <map_fragment>
        vec4 stencil = texture2D(paintAtlas,siteUv);
        float pebbles = clamp(3.8*diffuseColor.g+.28, .42, 1.08);
        diffuseColor.rgb = mix(diffuseColor.rgb,stencil.rgb*pebbles,stencil.a);
      `)
  }
  return mat
}

// Shared, world-aligned UVs keep the scans continuous across each island.
// All upper surfaces and curb returns are batched by finish.
function patchGeometry(rects,h){
  const pos=[],uv=[],indices=[]
  function quad(a,b,c,d) {
    const offset=pos.length/3
    for(const [x,y,z] of [a,b,c,d]) {
      pos.push(x,y,z)
      uv.push(x,-z)
    }
    indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  for(const [x,z,r,b] of rects) {
    const A=[x,h,b], B=[r,h,b], C=[r,h,z], D=[x,h,z]
    quad(A,B,C,D)
    if (h>0) for(const [l,t] of [[A,B],[B,C],[C,D],[D,A]]) quad([l[0],0,l[2]],[t[0],0,t[2]],t,l)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function bayGround(scene,quality) {
  const low=quality==='low'
  const group=new T.Group(), paint=streetPaint(low)
  group.name='San Francisco / waterfront'
  for(const [name,regions,h] of [
    ['street',[[-52,-52,130,52]],0], ['curb',[...pads,...islands],.042],
    ['timber',[[-52,-52,52,-35.75],[52,-52,130,-38.62],[-52,-35.75,-44.2,23]],.018]
  ]) {
    const floor = new T.Mesh(patchGeometry(regions,h),streetMaterial(paint,name,low))
    floor.name='Waterfront / '+name
    floor.receiveShadow=true
    group.add(floor)
  }
  scene.add(group)
  const water=scene.getObjectByName('Pacific / ebb tide')
  const uniforms=water?.material?.uniforms
  const mirror=water&&uniforms?reflectionPass(scene,water,uniforms,-1.1):null
  let last=-Infinity
  const update=(time,camera,renderer,current=quality)=>{
    if(!mirror)return
    // Surface chop hides subframe motion. Reproject the last full scene
    // between captures and keep the motion camera's low-cost fallback.
    if(current==='low'){
      mirror(time,camera,renderer,current)
      last=-Infinity
      return
    }
    const p=camera.position
    if(p.y<5&&p.x>-41&&p.z>-35){
      uniforms.deckBlend.value=0
      last=-Infinity
      return
    }
    if(time>=last && time-last<1/(current==='high'?24:14))return
    mirror(time,camera,renderer,current)
    last=time
  }
  update.refreshOmissions=()=>mirror?.refreshOmissions()
  update.dispose=()=>{
    group.removeFromParent()
    for(const mesh of group.children){
      if(!(mesh instanceof T.Mesh))continue
      mesh.geometry.dispose()
      const mat=mesh.material
      mat.map.dispose(); mat.normalMap.dispose(); mat.roughnessMap.dispose()
      mat.dispose()
    }
    paint.dispose()
  }
  return update
}
