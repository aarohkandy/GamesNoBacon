import * as T from 'three'
import { buildLoft } from './citysky-loft.js'
import { lampState } from './blackout-light.js'
import { skyUniforms } from './place-sky.js'

// Contiguous strips of curtain wall carry their real span in metres, so
// lighting remains aligned across the rounded corners of each floor.
const css = new T.Color()
const s = (x,y,z) => [x,y,z]
function perimeter(x,z,w,d,r,n) {
  const loop = []
  for (let corner = 0; corner < 4; corner++) {
    const cx = x + (corner === 0 || corner === 1 ? 1 : -1) * (w/2-r)
    const cz = z + (corner === 0 || corner === 3 ? 1 : -1) * (d/2-r)
    for (let i=0; i<=n; i++) {
      const a = Math.PI*.5*(1-corner-i/n)
      loop.push([cx+r*Math.cos(a), cz+r*Math.sin(a)])
    }
  }
  return loop
}

class Facade {
  xyz = []
  normal = []
  paint = []
  uv = []
  attrs = []
  indices = []

  quad(a,b,c,d,n,color,u,v,width,height,style=0,seed=0) {
    const index = this.xyz.length/3
    this.xyz.push(...a,...b,...c,...d)
    css.set(color)
    for (let i=0;i<4;i++) {
      this.normal.push(...n)
      this.paint.push(css.r,css.g,css.b)
      this.attrs.push(style,seed)
    }
    this.uv.push(u,v,u+width,v,u+width,v+height,u,v+height)
    this.indices.push(index,index+1,index+2,index,index+2,index+3)
  }

  // Base height, dimensions and setback radius of a machined floor plate.
  shell(x,y,z,w,h,d,r,color,style=0,seed=0,segments=2) {
    const points = r>0 ? perimeter(x,z,w,d,r,segments) : [
      [x-w/2,z+d/2],[x+w/2,z+d/2],[x+w/2,z-d/2],[x-w/2,z-d/2],
    ]
    let u=0
    for(let i=0;i<points.length;i++) {
      const [x0,z0]=points[i], [x1,z1]=points[(i+1)%points.length]
      const dx=x1-x0, dz=z1-z0
      const length=Math.hypot(dx,dz)
      if(length<.0001)continue
      this.quad(s(x0,y,z0),s(x1,y,z1),s(x1,y+h,z1),s(x0,y+h,z0),
        s(-dz/length,0,dx/length),color,u,y,length,h,style,seed)
      u+=length
    }
    // Both caps are triangulated on the same contour as the fascia.
    for(const dir of [-1,1]) {
      const origin=this.xyz.length/3
      const top=y+(dir===1?h:0)
      css.set(color).multiplyScalar(dir>0?.72:.31)
      for(const [px,pz] of points) {
        this.xyz.push(px,top,pz)
        this.normal.push(0,dir,0)
        this.paint.push(css.r,css.g,css.b)
        this.attrs.push(0,0)
        this.uv.push(px,pz)
      }
      for(let i=1;i<points.length-1;i++)this.indices.push(origin,origin+i+Number(dir<0),origin+i+Number(dir>0))
    }
  }

  // Narrow vertical flat bar with arbitrary endpoints, used for external braces.
  link(a,b,thickness,color,style=0) {
    const axis = new T.Vector3().subVectors(b,a).normalize()
    const cross = new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.94?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize()
    const along = new T.Vector3().crossVectors(axis,cross).normalize()
    const points = [cross,along,cross.clone().negate(),along.clone().negate()]
    for(let i=0;i<4;i++) {
      const u=points[i],v=points[(i+1)%4]
      const lo=a.clone().addScaledVector(u,thickness),hi=b.clone().addScaledVector(u,thickness)
      const l=a.clone().addScaledVector(v,thickness),h=b.clone().addScaledVector(v,thickness)
      this.quad(lo.toArray(),l.toArray(),h.toArray(),hi.toArray(),u.clone().add(v).normalize().toArray(),color,0,0,1,1,style)
    }
  }

  mesh(material,name) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.paint,3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal,3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv,2))
    g.setAttribute('cladding', new T.Float32BufferAttribute(this.attrs,2))
    g.setIndex(this.indices)
    g.computeBoundingSphere()
    const m = new T.Mesh(g,material)
    m.matrixAutoUpdate=false
    m.name=name
    return m
  }
}

function cityMaterial(flash) {
  const material=new T.MeshStandardMaterial({
    vertexColors:true, metalness:.56, roughness:.43, fog:false, envMapIntensity:.25,
  })
  // The window pattern is procedural in local facade metres. Lighting is PBR
  // on every pane. Its tinted blinds depend on both a room and a floor mask.
  // Off where the Needle Lane view is being rebuilt elsewhere, so that view's shading stays as it was.
  const real = material.userData.real = { value: 1 }
  material.onBeforeCompile = shader=>{
    shader.uniforms.cityReal = real
    shader.uniforms.cityFlash = flash
    for (const name of ['zenith','mid','horizon','glow','glowDir']) shader.uniforms[name] = skyUniforms[name]
    shader.vertexShader=`
      attribute vec2 cladding;
      varying vec4 vCity;
      varying vec3 vCityPosition;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCity=vec4(uv,cladding);
      vCityPosition=position;
    `)
    shader.fragmentShader=`
      varying vec4 vCity;
      varying vec3 vCityPosition;
      uniform float cityFlash, cityReal;
      uniform vec3 zenith, mid, horizon, glow, glowDir;
      float suite(vec2 p) {
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q += dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
    `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float zone=vCity.z, number=vCity.w;
      vec2 panel = vCity.xy/vec2(1.12+fract(number*.319)*.53,2.82+.52*fract(number*.787));
      vec2 aa=max(fwidth(panel),vec2(.002));
      vec2 cell = floor(panel);
      vec2 f = fract(panel);
      vec2 outer = abs(f-.5);
      // Blackout: dead glass, a very few battery lit rooms, aircraft lamps only.
      if(zone>.5 && zone<4.5) {
        float light=suite(cell+number);
        vec2 inset=1.-smoothstep(vec2(.34,.28)-aa*.53,vec2(.34,.28)+aa*.53,outer);
        float pane=inset.x*inset.y;
        diffuseColor.rgb=mix(diffuseColor.rgb*.3,vec3(.006,.01,.017),pane);
        roughnessFactor=mix(.7,.16,pane);
        metalnessFactor=.4;
        totalEmissiveRadiance+=vec3(.9,.42,.13)*pane*step(.992,light)*(.25+.5*suite(cell*1.7+number))*(1.-cityReal);
        // Floors counted by their slabs, a shade off the glass; only a rare room still has a battery.
        float slab=1.-smoothstep(.06,.06+aa.y*1.5,min(f.y,1.-f.y));
        float fine=1.-smoothstep(.25,.7,max(aa.x,aa.y));
        diffuseColor.rgb*=1.+slab*fine*.7;
        float floorUp=step(.82,suite(vec2(cell.y,number*3.1)));
        float on=step(mix(.998,.965,floorUp),suite(cell*.73+number*1.3));
        float seen=suite(cell*1.7+number);
        vec3 bulb=mix(vec3(.85,.45,.16),vec3(.45,.55,.62),step(.78,suite(cell+number*2.7)));
        totalEmissiveRadiance+=bulb*on*pane*fine*step(.5,f.y+seen*.4)*(.05+.3*seen*seen)*cityReal;
      }
      if(zone>4.5){
        float beacon=step(5.5,zone)*(1.-step(6.5,zone));
        totalEmissiveRadiance+=diffuseColor.rgb*beacon*2.6;
        diffuseColor.rgb*=.08;
        metalnessFactor=.06;
      }
    `).replace('#include <opaque_fragment>',`
      vec3 cityRay=vCityPosition-cameraPosition;
      float cityDistance=length(cityRay);
      float heightBlur=smoothstep(32.,102.,vCityPosition.y);
      // Haze takes distance towards the sky that stands behind (the same sum as place-sky.js),
      // so a tower is a shape against it: darker when near, nearly gone when far.
      vec3 way=cityRay/cityDistance;
      float up=max(way.y,0.);
      vec3 air=up<.16?mix(horizon,mid,smoothstep(0.,.16,up)):mix(mid,zenith,smoothstep(.16,.75,up));
      float near=max(dot(way,glowDir),0.);
      float side=max(dot(normalize(way.xz+1e-5),normalize(glowDir.xz+1e-5)),0.);
      air+=glow*(pow(near,6.)*.3+pow(side,4.)*exp(-up*9.)*.45);
      float deep=1.-exp(-.0092*max(cityDistance-30.,0.));
      // It lies thickest at street level, between the blocks.
      deep=mix(deep,1.,(1.-smoothstep(-2.,26.,vCityPosition.y))*.4);
      outgoingLight=outgoingLight*.4+vec3(.03,.045,.07)*cityFlash;
      outgoingLight=mix(outgoingLight,air*(.9+.3*cityFlash),min(deep*.93,.93));
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey=()=> 'rain-district-blackout-3'
  return material
}

const graphite=0x253140, pewter=0x4e6170, alloy=0x3c4e60, steel=0x667482
const amber=0xff9839, coral=0xfe5948, cyan=0x45e1fa, ice=0xd9f4fe
const trim=[0xb3eafb,amber,0x64a9ca,0x9faabb,cyan,0x53b4ca,coral]
const skins=[0x394758,0x414953,0x273644,0x465567,0x334458,0x4b5b6e,0x375368]
function tower(g,x,z,w,d,height,type,seed,near) {
  const rad=type%3===1?Math.min(w,d)*.39:Math.min(w,d)*.093
  const taper=type%2===0?.84:.93
  const focus=trim[type%trim.length], skin=skins[type%skins.length]
  const walls=type%3+1
  const seg=near&&rad>3?5:near?2:1
  const shell=(y,span,h,color,style=0,offset=0)=>{
    g.shell(x,y,z,w*span+offset,h,d*span+offset,rad*span,color,style,seed,seg)
  }
  const collar=(y,span)=>{
    shell(y,span,.8,graphite,0,.85)
    shell(y+.74,span,.21,focus,5,.87)
    shell(y+.95,span,.45,steel,0,.64)
  }
  const first=height*(.52+(seed%5)*.032)
  shell(-5,1,first+5,skin,walls)
  collar(first,1)
  shell(first+1.4,taper,height-first-1.4,skin,walls)
  if(near) {
    if(first>13)collar(first*.42,1.01)
    // Split outriggers project beyond the glass. One side carries a lift shaft.
    for(const sign of [-1,1]){
      for(const handed of [-1,1]){
        const sx=x+sign*(w*.5-rad*.85)
        const sz=z+handed*(d*.5-.18)
        g.shell(sx,-2,sz,.75,first+3,.9,.09,pewter,0,seed,1)
        if(handed>0||type%2===0)g.shell(sx,.4,sz+handed*.49,.11,first-.5,.055,0,focus,5)
      }
    }
    const liftX=x+w*.46
    g.shell(liftX,-.5,z,2.45,height*.84,d*.29,.38,alloy,2,seed)
    for(let i=-1;i<=1;i++)
      g.shell(liftX+1.24,1,z+i*.84,.12,height*.79,.21,0,i===0?focus:steel,i===0?5:0)
    if(type%3!==1){
      for(let i=0;i<4;i++){
        const sx=x-.28*w+i*.18*w
        for(const side of [-1,1])
          g.shell(sx,first+1.3,z+side*d*taper*.5,.23,height-first-1,.34,0,steel)
      }
    }
  }
  collar(height-.6,taper)
  const rim=seed%3
  if(rim===0||type===2){
    shell(height+.8,taper*.74,2.8,graphite,3)
    shell(height+3.6,taper*.75,.23,ice,7)
    shell(height+3.83,taper*.63,1.5,alloy)
  } else {
    shell(height+.8,taper*.62,1.16,graphite)
    if(near)for(let j=0;j<3;j++){
      g.shell(x+(j-1)*2.4,height+1.9,z-.6,1.76,1.4+.35*j,2.8,.14,alloy)
    }
  }
  if(near||seed%4===0){
    const mastY=height+(rim===0||type===2?5.2:1.92)
    for(let j=0;j<(seed%2?2:1);j++){
      const mast=height*(j===0?.158:.088)
      g.shell(x+2.1*j,mastY,z,.19,mast,.19,0,graphite)
      g.shell(x+2.1*j,mastY+mast,z,.27,.49,.27,0,coral,6)
    }
  }
}

function transportSpine(g,axis,sign,limit,y) {
  const point=(along,up,across)=>axis?[along,up,across]:[across,up,along]
  const bar=(u,h,v,len,rise,width,c,style=0)=>{
    const [x,py,z]=point(u,h,sign*(limit+v))
    g.shell(x,py,z,axis?len:width,rise,axis?width:len,0,c,style,12)
  }
  bar(0,y,0,164,1.4,4.1,graphite)
  bar(0,y-.47,0,164,.47,2.8,steel)
  for(const dir of [-1,1]){
    bar(0,y+1.3,dir*1.82,164,.8,.24,alloy)
    bar(0,y+1.68,dir*1.95,164,.12,.09,dir>0?amber:cyan,7)
  }
  for(let i=-4;i<=4;i++){
    bar(i*18,y-27,0,1.8,26.8,2.35,pewter)
    bar(i*18,y-2.4,0,4,1.95,3.15,alloy)
    for(const dir of [-1,1]){
      const start=point(i*18+dir*.3,y-6.2,sign*limit)
      const end=point(i*18+dir*4,y-.42,sign*limit)
      g.link(new T.Vector3(...start),new T.Vector3(...end),.46,pewter)
    }
  }
}

// A split toroidal observatory sits on the weather side of the district. Its
// bridge, turbine ring and suspended service floors read clearly through rain.
function stratosphere(g) {
  const x=-17,z=-72,y=38
  for(const side of [-1,1]){
    buildLoft(g,x+side*10.3,z,10.55,13.4,43+(side===1?5:0),side===1?2:4,side===1?284:286,true)
    for(let j=0;j<3;j++){
      g.shell(x+side*(8.6+j*1.25),11,z+6.4,.42,23+j*3,.51,.1,alloy)
    }
  }
  g.shell(x,21,z,24,4.4,9,1.1,alloy,2,111)
  g.shell(x,25.4,z,24.2,.25,9.15,1,amber,7)
  g.shell(x,42,z,23,2.8,7,1.15,graphite,2,63)
  for(const radius of [6.3,7.4]) {
    const vertices=44
    const ring=i=>new T.Vector3(x+radius*Math.cos(i*Math.PI*2/vertices),y+radius*Math.sin(i*Math.PI*2/vertices),z+8.2)
    for(let i=0;i<vertices;i++){
      g.link(ring(i),ring(i+1),radius===6.3?.16:.53,radius===6.3?ice:steel)
    }
  }
}

// What breaks a roofline in a working city: tanks on legs, cranes, fire stairs and ledges.
function works(g,px,pz,w,d,h,axis,sign,serial,close) {
  const at=(along,y,out)=>axis?new T.Vector3(px+along,y,pz-sign*(d*.5+out)):new T.Vector3(px-sign*(d*.5+out),y,pz+along)
  const bar=(a,b,t,color=graphite)=>g.link(a,b,t,color)
  const slab=(y,out,thick)=>axis?g.shell(px,y,pz,w+out*2,thick,d+out*2,0,pewter,0,serial):g.shell(px,y,pz,d+out*2,thick,w+out*2,0,pewter,0,serial)
  for(let y=6+serial%4;y<h*.5;y+=7+serial%3*2)slab(y,.55,.35)
  if(serial%3===0) {
    // A water tank on four braced legs, with a cone lid.
    const x=px+(serial%2?w*.22:-w*.22), top=h+4.2
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])bar(new T.Vector3(x+i*1.3,h-.5,pz+j*1.3),new T.Vector3(x+i*1.3,top,pz+j*1.3),.13)
    for(const j of [-1,1]){bar(new T.Vector3(x-1.3,h,pz+j*1.3),new T.Vector3(x+1.3,top,pz+j*1.3),.07);bar(new T.Vector3(x+1.3,h,pz+j*1.3),new T.Vector3(x-1.3,top,pz+j*1.3),.07)}
    g.shell(x,top,pz,4.2,3.4,4.2,2,graphite,0,serial,3)
    g.shell(x,top+3.4,pz,2.6,.5,2.6,1.2,graphite,0,serial,3)
    g.shell(x,top+3.9,pz,.8,.45,.8,.35,graphite,0,serial,2)
  }
  if(serial%7===2) {
    // A tower crane, stopped where it was at 21:14.
    const x=px-w*.3, top=h+13+serial%5*2.4, turn=serial*1.9, ux=Math.cos(turn), uz=Math.sin(turn)
    const post=(i,y)=>new T.Vector3(x+(i&1?.7:-.7),y,pz+(i&2?.7:-.7))
    for(let i=0;i<4;i++)bar(post(i,h-1),post(i,top),.14)
    for(let y=h,i=0;y<top-1.6;y+=1.6,i++){bar(post(i%2?1:0,y),post(i%2?0:1,y+1.6),.07);bar(post(i%2?3:2,y),post(i%2?2:3,y+1.6),.07)}
    const jib=(r,y)=>new T.Vector3(x+ux*r,y,pz+uz*r)
    const reach=19+serial%4*3
    bar(jib(-7,top),jib(reach,top),.16);bar(jib(0,top+1.5),jib(reach*.8,top+.1),.08);bar(jib(0,top+1.5),jib(-6,top),.08)
    bar(jib(0,top),jib(0,top+2.8),.16);bar(jib(0,top+2.8),jib(reach*.72,top),.05);bar(jib(0,top+2.8),jib(-6.5,top),.05)
    for(let r=0;r<reach-1.5;r+=1.8)bar(jib(r,top),jib(r+.9,top+.8*(1-r/reach)),.05)
    g.shell(x-ux*6,top-1.6,pz-uz*6,2.4,1.6,2.4,0,graphite,0,serial)
    bar(jib(reach*.66,top),jib(reach*.66,top-7-serial%3*3),.04);g.shell(x+ux*reach*.66,top-8-serial%3*3,pz+uz*reach*.66,.9,.8,.9,0,graphite,0,serial)
    g.shell(x,top+2.8,pz,.3,.35,.3,0,coral,6)
  }
  if(close&&serial%2===0) {
    // Fire stairs zigzag down the face that looks at the streets.
    const x0=-w*.34, x1=-w*.34+3.4
    for(let y=2,i=0;y<h*.62;y+=3.2,i++){
      bar(at(i%2?x1:x0,y,.9),at(i%2?x0:x1,y+3.2,.9),.12,pewter)
      bar(at(i%2?x1:x0,y+1,.9),at(i%2?x0:x1,y+4.2,.9),.045,pewter)
      bar(at(x0-.8,y+3.2,.9),at(x1+.8,y+3.2,.9),.09,pewter)
      bar(at(x0-.8,y+3.2,0),at(x0-.8,y+3.2,.9),.07);bar(at(x1+.8,y+3.2,0),at(x1+.8,y+3.2,.9),.07)
    }
  }
}

export function buildHorizon(scene,quality,random,flash) {
  const material=cityMaterial(flash)
  let serial=1
  for(let side=0;side<4;side++) {
    const axis=side%2===0
    const sign=side<2?-1:1
    const g=new Facade()
    transportSpine(g,axis,sign,45.5+side*.8,side===1?12:side===0?7.3:9.6)
    if(side===0){
      stratosphere(g)
      buildLoft(g,12.2,-61.7,17.7,14.5,37.6,1,351,true)
    }
    if(side===2)buildLoft(g,1,67,21,14,49,2,373,true)
    for(let row=0;row<(quality==='low'?2:3);row++){
      const count=row===0?8:row===1?13:17
      const gap=row===0?18.9:row===1?18.5:20.6
      for(let j=0;j<count;j++){
        const u=(j-(count-1)/2)*gap+(random()-.5)*3.2
        const v=sign*([59,95,145][row]+random()*(row?16:4))
        if(side===0 && row===0 && u>-40 && u<26)continue
        if(side===2 && row===0 && Math.abs(u)<17)continue
        if(side===3 && row===0 && Math.abs(u)<11)continue
        if(row===0 && Math.abs(u)>60)continue
        const w=gap*(.61+random()*.25),d=gap*(.56+random()*.38)
        const h= row===0 ? 17+random()**1.5*34 : row===1 ? 28+random()**1.8*58 : 36+random()**1.3*94
        const px=axis?u:v,pz=axis?v:u,style=Math.floor(random()*12)
        // Keep taller sculpted towers clear of the transit shafts and offset
        // the two opposing skylines, including their low skyline gaps.
        const close=row===0
        const landmark=side===0&&row===1&&Math.abs(u)<51
        if(landmark||((serial*17+style+side)%7)<4){
          const family=landmark?[1,3,0,4,2][j-4]:(style+side+serial)%5
          const rise=landmark?[69,52,91,48,76][j-4]:h*(.83+.051*(serial%8))
          buildLoft(g,px,pz,w*1.03,d,rise,family,serial,close||landmark)
        }else tower(g,px,pz,w,d,h,style,serial,close)
        if(row<2)works(g,px,pz,w,d,h,axis,sign,serial,close)
        serial++
      }
    }
    const sector=g.mesh(material,'Rain District / skyline sector '+side)
    sector.onBeforeRender=()=>{ material.userData.real.value = lampState.place==='needle-lane' ? 0 : 1 }
    scene.add(sector)
  }
}
