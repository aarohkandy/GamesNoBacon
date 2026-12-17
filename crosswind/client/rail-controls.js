import * as THREE from 'three'
import { PANELS, TRAM_DISTANCE } from '../shared/tram.js'
import { boxes } from '../shared/storm.js'
import { masonryBatch } from './city-mesh.js'
import { SCAN_METRES, scannedMaterial } from './materials.js'

const brass=0xd6a25a, bronze=0x987048, steel=0x788481, casing=0x546767
const insulated=0x252b2d, ivory=0xf4dda6, ochre=0xf3b537
const tau=Math.PI*2
const states=['SWITCH','MOVING','CLEAR']

// Warm route matrix, stamped key plate and arrows. Both panels occupy a single
// atlas with a row for each state so a route change requires no new allocations.
const type={
  '1':[4,12,4,4,4,4,14], '7':[31,1,2,4,8,8,8],
  A:[14,17,17,31,17,17,17], C:[15,16,16,16,16,16,15], D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31], G:[14,17,16,23,17,17,14], H:[17,17,17,31,17,17,17],
  I:[14,4,4,4,4,4,14], L:[16,16,16,16,16,16,31], M:[17,27,21,17,17,17,17],
  N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], V:[17,17,17,17,17,10,4],
  W:[17,17,17,21,21,21,10], K:[17,18,20,24,20,18,17],
  '>':[4,2,1,31,1,2,4], '<':[4,8,16,31,16,8,4], '-':[0,0,0,31,0,0,0]
}
function matrixAtlas() {
  const w=512,h=256
  const pixels=new Uint8Array(w*h*3*4)
  for(let i=0;i<pixels.length;i+=4){
    pixels[i]=8
    pixels[i+1]=13
    pixels[i+2]=15
    pixels[i+3]=255
  }
  function rect(x,y,width,height,rgb) {
    for(let j=y;j<y+height;j++) for(let i=x;i<x+width;i++) {
      const p=((h*3-1-j)*w+i)*4
      pixels[p]=rgb[0]
      pixels[p+1]=rgb[1]
      pixels[p+2]=rgb[2]
    }
  }
  function letters(text,x,y,size,color,dots=true) {
    for(const ch of text){
      const glyph=type[ch]
      if (glyph) for(let row=0;row<7;row++) for(let col=0;col<5;col++){
        if(glyph[row] & (16 >> col)) rect(x+col*size,y+row*size,size-Number(dots),size-Number(dots),color)
      }
      x+=size*6
    }
  }
  const gold=[255,184,69], black=[10,17,20]
  for(let i=0;i<3;i++) {
    const color=i===2?[72,238,160]:i===1?[255,144,32]:[255,213,110]
    const y=i*h
    for(let k=0;k<2;k++){
      const yy=y+80*k
      rect(6,yy+3,112,74,gold)
      letters('17',18,yy+12,8,black,false)
      letters(states[i],141,yy+12,8,color)
      letters(k===0?'>':'<',448,yy+12,8,color,false)
    }
    rect(6,y+166,84,84,color)
    rect(11,y+171,74,74,black)
    letters(i===0?'E':i===1?'-':'>',28,y+180,8,color,false)
    letters(i===0?'HOLD':i===1?'WAIT':'OK',109,y+184,7,color)
  }
  const texture=new THREE.DataTexture(pixels,w,h*3)
  texture.name='Rail 17 / switch • moving • clear'
  texture.colorSpace=THREE.SRGBColorSpace
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.magFilter=THREE.LinearFilter
  texture.generateMipmaps=true
  texture.anisotropy=4
  texture.repeat.y=1/3
  texture.needsUpdate=true
  return texture
}

function panelShell(batch,p,h,low) {
  const f=batch.frame(p.x,p.z,0,p.side)
  const block=(x,y,z,w,t,d,color,mat='fittings')=>f.relief(x,h+y,z,w,t,d,color,mat,true)
  const face=(x,y,z,w,t,color,mat='fittings',uv=null)=>f.plane(x,h+y,z,w,t,color,mat,uv)
  const rod=(a,b,r,tint,material='fittings',sides=7)=>
    f.beam([a[0],a[1]+h,a[2]],[b[0],b[1]+h,b[2]],r,tint,material,sides)

  // A bolted nickel rim and folded steel hood sit on two cast channel feet.
  for(const sign of [-1,1]){
    block(sign*.375,-.102,-.225,.065,.592,.122,steel,'oxidised')
    block(sign*.375,.018,-.237,.131,.036,.256,bronze)
    block(sign*.515,-.01,-.082,.06,.591,.228,steel,'oxidised')
  }
  block(0,-.006,-.085,1.049,.592,.251,casing,'oxidised')
  block(0,-.008,-.072,1.008,.541,.033,bronze)
  block(0,-.011,-.061,.981,.518,.02,insulated)
  block(0,.278,-.01,1.132,.044,.354,0x869da1,'oxidised')
  block(0,.251,-.003,1.113,.027,.033,brass)
  block(0,-.288,-.058,1.087,.035,.245,0x8e9891,'oxidised')
  block(0,.12,-.048,.962,.219,.018,brass)
  const sy=p.side===1?0:80
  const displayUV=(left,top,right,bottom)=>{
    const u0=left/512,u1=right/512,v0=1-bottom/256,v1=1-top/256
    return [u0,v0,u1,v0,u1,v1,u0,v1]
  }
  face(0,.12,-.044,.941,.19,0xffffff,'sign',displayUV(1,sy+1,511,sy+79))
  block(-.222,-.123,-.047,.498,.199,.025,0xb6b7a0)
  face(-.222,-.123,-.042,.477,.18,0xffffff,'sign',displayUV(1,161,294,255))
  for(const s of [-1,1]){
    for(const y of [-.221,.208]){
      rod([s*.514,y,-.099],[s*.514,y,-.06],.018,brass,'fittings',6)
      face(s*.514,y,-.058,.019,.004,insulated)
    }
  }

  // Knurled pivot escutcheon and fixed mechanical end stops.
  block(.259,-.123,-.05,.396,.203,.025,0x60716f,'oxidised')
  for(const sign of [-1,1]) block(.266+sign*.147,-.113,-.019,.025,.098,.036,brass)
  rod([.266,-.198,-.055],[.266,-.198,.002],.072,bronze,'fittings',16)
  rod([.266,-.198,-.01],[.266,-.198,.012],.053,insulated,'fittings',16)

  // Striped enamel lip below the door, with a handful of old paint chips.
  for(let i=0;i<20;i++) {
    const x=-.471+i*.049
    f.quad('fittings',i%2===0?ochre:insulated,
      f.pt(x,h-.269,-.049),f.pt(x+.046,h-.269,-.049),
      f.pt(x+.027,h-.234,-.049),f.pt(x-.019,h-.234,-.049))
    if(!low && i%3===0) face(x-.004,-.255,-.048,.017,.006,steel)
  }
  for(const side of [-1,1]) {
    for(let y=-.13;y<.14;y+=.13) {
      block(side*.553,y,-.128,.02,.076,.09,bronze)
    }
  }
  // The 17 transfer relay has a small glass lantern protected by a wire cage.
  const centre=-.285
  const z=-.155
  for(const [y,r,thickness,tint] of [[.3,.132,.036,insulated],[.334,.112,.024,bronze],[.521,.116,.022,bronze],[.542,.092,.019,steel]]){
    const n=low?10:16
    const pt=(i,dy=0)=>f.pt(centre+Math.cos(tau*i/n)*r,h+y+dy,z+Math.sin(tau*i/n)*r)
    for(let j=0;j<n;j++){
      const midpoint=f.pt(centre,h+y+thickness,z)
      f.quad('fittings',tint,pt(j+1),pt(j),pt(j,thickness),pt(j+1,thickness))
      f.quad('fittings',tint,pt(j+1,thickness),pt(j,thickness),midpoint,midpoint)
    }
  }
  for(let i=0;i<6;i++) {
    const a=tau*i/6
    const u=centre+Math.cos(a)*.103,v=z+Math.sin(a)*.103
    rod([u,.352,v],[u,.523,v],.0054,bronze,'fittings',4)
  }
  // Curved insulated harnesses run into brass compression glands. Their
  // conduits hug the barrier to avoid cluttering the active footpath.
  for(let n=0;n<(low?1:3);n++) {
    const x=.343-n*.087
    const cable=new THREE.CatmullRomCurve3([
      new THREE.Vector3(x,-.282,-.135),new THREE.Vector3(x,-.418,-.118),
      new THREE.Vector3(-.094-n*.058,-.525-n*.032,-.096),
      new THREE.Vector3(-.58-n*.039,-.417,-.139),
      new THREE.Vector3(-.617-n*.039,-.219,-.29)
    ])
    const points=cable.getPoints(low?9:17)
    for(let j=1;j<points.length;j++) rod(points[j-1].toArray(),points[j].toArray(),.016,n===1?0xb28549:insulated)
    rod([x,-.26,-.135],[x,-.342,-.135],.028,brass,'fittings',6)
  }
  if(!low) for(let i=0;i<6;i++) {
    block(.052+i*.062,.301,-.127,.026,.008,.128,insulated)
  }
}

function leverGeometry(material) {
  const batch=masonryBatch(SCAN_METRES)
  const f=batch.frame(0,0)
  f.beam([0,0,0],[0,.166,.019],.018,brass,'brass',10)
  f.beam([0,0,-.018],[0,0,.034],.041,brass,'brass',14)
  f.beam([0,0,.033],[0,0,.039],.023,ivory,'brass',6)
  f.beam([-.068,.151,.018],[.068,.151,.018],.035,0xa6532f,'brass',14)
  for(const s of [-1,1]) {
    f.beam([s*.07,.151,.018],[s*.085,.151,.018],.037,brass,'brass',14)
    for(let k=0;k<4;k++) {
      const x=s*(.019+k*.012)
      f.beam([x,.151,.018],[x+s*.004,.151,.018],.036,insulated,'brass',12)
    }
  }
  const mesh=batch.finish({brass:material}).children[0]
  if (!(mesh instanceof THREE.Mesh)) throw new Error('Missing signal lever geometry')
  return mesh.geometry
}

function beaconGeometry(low) {
  const shape=new THREE.CylinderGeometry(.083,.096,.164,low?12:24,1,true)
  const p=shape.getAttribute('position')
  const colors=[]
  for(let i=0;i<p.count;i++) {
    // A directional reflector inside the circular fresnel lens. As it turns,
    // the bright lobe visibly sweeps around the guard bars of the housing.
    const v=.24+3.55*Math.max(0,p.getZ(i)/.095)**4
    colors.push(v,v,v)
  }
  shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  return shape
}

function lampHalo() {
  const n=64
  const bytes=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++) {
    const r=Math.hypot(i%n-31.5,Math.floor(i/n)-31.5)/32
    bytes[i*4]=bytes[i*4+1]=bytes[i*4+2]=255
    bytes[i*4+3]=255*Math.max(0,1-r)**3
  }
  const texture=new THREE.DataTexture(bytes,n,n)
  texture.magFilter=THREE.LinearFilter
  texture.needsUpdate=true
  return texture
}

export function buildRailControls(scene,quality='medium') {
  const low=quality==='low'
  const group=new THREE.Group()
  group.name='Blackwater / signal controls'
  scene.add(group)
  const batch=masonryBatch(SCAN_METRES)
  const metal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.64,roughness:.39})
  const oxidised=scannedMaterial('rust',{vertexColors:true,metalness:.47,roughness:.72})
  const sign=new THREE.MeshBasicMaterial({map:matrixAtlas(),color:new THREE.Color(1.58,1.58,1.58)})
  const lever=leverGeometry(metal)
  const beacon=beaconGeometry(low)
  const glow=lampHalo()
  const panels=PANELS.map(panel=>{
    const {x,z,side}=panel
    const barrier=boxes.find(b=>b.kind==='barrier' && Math.abs(b.x-x)<b.w/2 && Math.abs(b.z-z)<b.d/2+.1)
    if (!barrier) throw new Error('Missing Blackwater switch barrier at '+x+', '+z)
    const h=barrier.h
    panelShell(batch,panel,h,low)
    const root=new THREE.Group()
    root.name='Signal '+side
    root.position.set(x,h,z)
    root.rotation.y=side===1?0:Math.PI
    const handle=new THREE.Mesh(lever,metal)
    handle.name='Brass handle'
    handle.position.set(.266,-.198,.033)
    handle.castShadow=handle.receiveShadow=true
    const lens=new THREE.Mesh(beacon,new THREE.MeshBasicMaterial({vertexColors:true}))
    lens.name='Revolving beacon'
    lens.position.set(-.285,.44,-.155)
    const halo=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glow,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
    }))
    halo.name='Lamp haze'
    halo.position.set(-.285,.441,-.042)
    halo.scale.setScalar(.81)
    root.add(handle,lens,halo)
    group.add(root)
    return {handle,lens,halo,side,x,z}
  })
  const fixtures=batch.finish({fittings:metal,oxidised,sign})
  fixtures.name='Rail 17 / enclosures'
  const display=fixtures.getObjectByName('Blackwater / sign')
  display.name='Route displays'
  group.add(fixtures)
  let last=-1
  const amber=new THREE.Color(0xff9d36), green=new THREE.Color(0x42f29e)
  function update(time,camera,tram) {
    const state=tram?.moving ? 1 : tram?.shift>=TRAM_DISTANCE-.001 ? 2 : 0
    if(state!==last) {
      last=state
      sign.map.offset.y=(2-state)/3
      display.userData.status=states[state]
    }
    const move=state===1
    const phase=time*(move?8.2:2.3)
    const pulse=.5+.5*Math.sin(phase)
    sign.color.setScalar(move?1.25+pulse*1.65:1.6)
    for(const {handle,lens,halo,side,x,z} of panels) {
      const pulled=state===0?0:move?THREE.MathUtils.smoothstep(tram.transition,0,.19):1
      handle.rotation.z=side*(.73-1.46*pulled)
      const spin=state===2?0:phase+side*.7
      lens.rotation.y=spin
      const color=state===2?green:amber
      lens.material.color.copy(color).multiplyScalar(move?2.65:1.62)
      const direction=camera?Math.atan2((camera.position.x-x)*side,(camera.position.z-z)*side):0
      const glint=Math.pow(Math.max(0,Math.cos(spin-direction)),5)
      halo.material.color.copy(color)
      halo.material.opacity=state===2?.34:(move?.46:.26)+glint*.51
    }
  }
  update(0,null,null)
  return update
}
