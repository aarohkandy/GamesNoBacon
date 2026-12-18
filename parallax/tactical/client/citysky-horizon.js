import { buildNeedle } from './seattle-center.js'
import * as T from 'three'
import { buildLoft } from './citysky-loft.js'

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
    vertexColors:true, metalness:.56, roughness:.43, fog:false, envMapIntensity:.58,
  })
  // The window pattern is procedural in local facade metres. Lighting is PBR
  // on every pane. Its tinted blinds depend on both a room and a floor mask.
  material.onBeforeCompile = shader=>{
    shader.uniforms.cityFlash = flash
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
      uniform float cityFlash;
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
      if(zone>.5 && zone<4.5) {
        float floorSeed=suite(vec2(cell.y,number));
        float light=suite(cell+number);
        float bay=suite(floor(cell*vec2(.34,1.))+number);
        float wide=float(zone>1.5);
        vec2 lip=vec2(.456,.326+.063*wide);
        vec2 inset=1.-smoothstep(lip-aa*.53,lip+aa*.53,outer);
        float pane=inset.x*inset.y;
        float transom=1.-smoothstep(.028,.028+aa.y*.6,abs(f.y-.594));
        float storey=step(.61,floorSeed);
        float blind=mix(1.,.32,step(.61,light)*step(.41+bay*.33,f.y));
        float room=smoothstep(.43,.65,light*.28+floorSeed*.34+bay*.38);
        float office=suite(floor(cell*vec2(.145,.50))+number);
        vec3 indoor=mix(vec3(.38,.64,.92),vec3(1.,.63,.315),step(.45,office));
        indoor=mix(indoor,vec3(.82,.92,1.),smoothstep(.74,.94,bay));
        vec3 tenant=mix(vec3(.007,.016,.024),vec3(.028,.071,.109),bay);
        // A moving grazing reflection uses the actual camera and the varying
        // glass normal, rather than painting stripes into a static window.
        vec3 facadeNormal=normalize(cross(dFdx(vCityPosition),dFdy(vCityPosition)));
        vec3 reflectedSky=reflect(normalize(vCityPosition-cameraPosition),facadeNormal);
        float fluting=.5+.5*sin(vCity.x*.47+number+reflectedSky.x*6.4);
        float fresnel=pow(1.-abs(dot(facadeNormal,normalize(cameraPosition-vCityPosition))),3.);
        float shine=smoothstep(.21,.94,reflectedSky.y)*.061+fresnel*.085;
        float facing=.5+.5*clamp(dot(facadeNormal,normalize(vec3(.82,.3,-.38))),-1.,1.);
        vec3 glass=tenant*(.44+.76*fluting)*(.72+floorSeed*.40);
        float louver=1.-smoothstep(.27,.27+aa.y*4.,abs(fract(f.y*5.)-.5));
        float grille=mix(1.,.65+.35*louver,float(zone>2.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,glass,pane)*grille;
        diffuseColor.rgb*=mix(.32,1.,smoothstep(.006,.058+aa.y,f.y));
        roughnessFactor=mix(.56,.11+.078*light,pane);
        metalnessFactor=mix(.54,.45,pane);
        float stripLight=1.-smoothstep(.035,.052+aa.y*.5,abs(f.y-(.708+.056*light)));
        float officeSpine=1.-smoothstep(.018,.033+aa.x*.36,abs(f.x-.47));
        float occlusion=mix(.25,1.,smoothstep(.13,.44,f.y+bay*.12));
        float frame=(1.-.81*transom)*(1.-.54*officeSpine);
        totalEmissiveRadiance+=indoor*(.032+.14*light+.21*stripLight+.068*storey)
          *room*blind*pane*frame*occlusion;
        totalEmissiveRadiance+=vec3(.20,.46,.71)*pane*shine*(.45+.65*fluting);
        totalEmissiveRadiance+=vec3(.008,.020,.034)*pane*facing*bay;
        float gasket=1.-smoothstep(.012,.022+aa.y*.4,abs(f.y-.049));
        totalEmissiveRadiance+=gasket*mix(vec3(.043,.080,.12),vec3(.18,.098,.032),office)*(.22+.75*storey);
      }
      if(zone>4.5){
        float dropout=zone>6.5?smoothstep(.03,.07,abs(fract(vCity.x*.27)-.5)):1.;
        totalEmissiveRadiance+=diffuseColor.rgb*dropout*(zone>5.5?3.1:1.24);
        diffuseColor.rgb*=.18;
        metalnessFactor=.06;
      }
    `).replace('#include <opaque_fragment>',`
      vec3 cityRay=vCityPosition-cameraPosition;
      float cityDistance=length(cityRay);
      float heightBlur=smoothstep(32.,102.,vCityPosition.y);
      float mist=1.-exp(-.0052*max(cityDistance-34.,0.));
      mist=mix(mist,.91,heightBlur*.39);
      vec3 vapor=mix(vec3(.080,.134,.201),vec3(.109,.163,.234),heightBlur);
      float bright=pow(max(dot(normalize(cityRay),normalize(vec3(-.35,.36,-.84))),0.),8.);
      vapor+=vec3(.057,.084,.12)*bright;
      outgoingLight+=vec3(.032,.061,.092)*cityFlash*(.25+.75*bright);
      outgoingLight=mix(outgoingLight,vapor*(1.+.34*cityFlash),min(mist,.96));
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey=()=> 'rain-district-facades-4'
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
  const span=axis?192:164,offset=axis?14:0
  bar(offset,y,0,span,1.4,4.1,graphite)
  bar(offset,y-.47,0,span,.47,2.8,steel)
  for(const dir of [-1,1]){
    bar(offset,y+1.3,dir*1.82,span,.8,.24,alloy)
    bar(offset,y+1.68,dir*1.95,span,.12,.09,dir>0?amber:cyan,7)
  }
  for(let i=-4;i<=(axis?5:4);i++){
    // The east portal and real supporting piers belong to the walkable street.
    if(!axis&&sign===1&&Math.abs(i)<=2)continue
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
  const x=39,z=70,y=38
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

export function buildHorizon(scene,quality,random,flash) {
  buildNeedle(scene,quality==='low')
  const material=cityMaterial(flash)
  let serial=1
  for(let side=0;side<4;side++) {
    const axis=side%2===0
    const sign=side<2?-1:1
    const g=new Facade()
    if(side===1) {
      g.shell(-40,-11,0,5,10,77,.17,alloy)
      g.shell(-42,-4,0,4,.63,77,.12,steel)
    }
    if(side!==1)transportSpine(g,axis,sign,45.5+side*.8,[7.3,0,9.6,4.85][side])
    if(side===3) {
      // Bridge 27 enters a terminal above the east end of the monorail.
      buildLoft(g,100,10.5,18,16,29.8,1,375,true)
      tower(g,93,-4,17,11,18,2,386,true)
      // Carry the viaduct into real abutments beyond the eastern gardens.
      for(const sign of [-1,1]){
        g.shell(68,-9,sign*41.2,53,7.64,7.1,.81,steel,2,388)
        g.shell(68,-1.41,sign*41.2,53.46,.26,7.5,.83,alloy)
        for(let i=0;i<7;i++){
          const x=44+i*8.38
          g.shell(x,-1.14,sign*42.1,6.1,.51+i%3*1.25,4.31,.24,graphite,2,407+i)
          g.shell(x,-.5+i%3*1.25,sign*42.1,6.25,.16,4.54,.26,steel)
        }
      }
      g.shell(82.88,-12,0,6.72,11.46,79,.76,alloy,2,388)
      g.shell(82.88,-.53,0,6.72,.317,79,.76,steel)
    }
    if(side===0){
      // The northern end of the elevated highway meets this short terminal.
      buildLoft(g,-11,-71,14,13.7,20.4,1,351,true)
      tower(g,-27,-111,13,17,33,5,92,true)
    }
    if(side===2)stratosphere(g)
    if(side===2)buildLoft(g,1,67,21,14,49,2,373,true)
    for(let row=0;row<(quality==='low'?2:3);row++){
      const count=row===0?8:row===1?13:17
      const gap=row===0?18.9:row===1?18.5:20.6
      for(let j=0;j<count;j++){
        const u=(j-(count-1)/2)*gap+(random()-.5)*3.2
        const v=sign*([59,95,145][row]+random()*(row?16:4))
        if(side===0 && row===0 && u>-40 && u<26)continue
        if(side===2 && row===0 && u>-17 && u<64)continue
        if(side===3 && row===0 && Math.abs(u)<11)continue
        if(row===0 && Math.abs(u)>60)continue
        const w=gap*(.61+random()*.25),d=gap*(.56+random()*.38)
        const h= row===0 ? 17+random()**1.5*34 : row===1 ? 28+random()**1.8*58 : 36+random()**1.3*94
        const px=axis?u:v+(side===3?32:0),pz=axis?v:u,style=Math.floor(random()*12)
        // Elliott Bay opens down the entire west side. Reserve a wedge of
        // open sky behind the Needle, including when crossing the district.
        if(side===1)continue
        if(side!==3 && px < -47)continue
        if(side===0 && px < 17 && px < -v*.16){
          if(px>-23)buildLoft(g,px,pz,w,d,28+serial%7,0,serial++,false)
          continue
        }
        // Keep taller sculpted towers clear of the transit shafts and offset
        // the two opposing skylines, including their low skyline gaps.
        const close=row===0
        const landmark=side===0&&row===1&&Math.abs(u)<51
        if(landmark||((serial*17+style+side)%7)<4){
          const family=landmark?[1,3,0,4,2][j-4]:(style+side+serial)%5
          const rise=landmark?[69,52,91,48,76][j-4]:h*(.83+.051*(serial%8))
          buildLoft(g,px,pz,w*1.03,d,rise,family,serial,close||landmark)
        }else tower(g,px,pz,w,d,h,style,serial,close)
        serial++
      }
    }
    scene.add(g.mesh(material,'Rain District / skyline sector '+side))
  }
}
