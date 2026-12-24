import * as THREE from 'three'
import { lamps } from '../shared/storm.js'
import { District } from './scenery-mesh.js'
import { scanMaps } from './materials.js'
import { lampsFor } from './light-table.js'

const point = (x,y,z) => new THREE.Vector3(x,y,z)
const iron = 0x344440, brass = 0x977040, lead = 0x242e32, verdigris = 0x517068
const steel = 0x536269, soot = 0x1a2226, oxide = 0x7e4e32
const tau = Math.PI*2

// One batch for the ironwork, one for hot glass. The profile rings, scrolls and
// catenary stay in world metres, including in the mirrored pavement camera.
// The Crosswind fusebox: every avenue standard (and the torn hanging lantern)
// goes out together, wall sconces facing the avenue too. Windows and fires stay.
let avenueOn=true
export function setAvenueLamps(on) { avenueOn=on }
export const avenueLit=() => avenueOn

// The four pairs of standards come on one after another from the south. Which pair a place belongs to:
export const lampRank=z => z>13 ? 0 : z>-2.5 ? 1 : z>-17.5 ? 2 : 3
const rankGlsl='(z) (z>13. ? 0 : z>-2.5 ? 1 : z>-17.5 ? 2 : 3)'

// Wall sconces: x, z, outward normal, height. Loose masonry is shaded toward them.
export const sconceSites = [
    [-8.5,18.03,1,0,3.03], [8.5,9,-1,0,3.22], [-8.5,-9.09,1,0,3.16],
    [8.5,-13.31,-1,0,3.36], [-14.7,24,0,1,3.18], [13.93,23.8,0,1,3.23],
    [-25.2,13,1,0,3.2], [21,12.8,1,0,3.14], [25.35,9.5,-1,0,3.41],
    [-18.2,4.5,0,-1,3.2], [16.3,5,0,-1,3.24], [-28,-16.8,0,1,3.25],
    [-19.46,-16.8,0,1,3.17], [19.25,-3.5,0,1,3.12], [29,-8.4,1,0,3.43],
    [-17.6,-21.7,0,-1,3.18], [20.6,-22.55,0,1,3.12], [-15.55,-31.25,0,1,3.33],
    // Past the bakery: Station Road's third start looked down a street with one light in it.
    [30.1,31.8,0,-1,3.25]
]

function hardware(root, low, bulbs, faults) {
  const metal=new District(), glass=new District(), avenueGlass=new District()
  const sides=low?8:12
  const solid=(a,b,r,tint=iron,n=5) => metal.span(a,b,r,tint,low?4:n)
  function curve(path,n,r,tint=lead) {
    const count=low ? Math.max(3,Math.floor(n*.58)) : n
    let previous=path(0)
    for (let i=1;i<=count;i++) {
      const next=path(i/count)
      solid(previous,next,r,tint,4)
      previous=next
    }
  }
  function cable(a,b,dip,r=.016,tint=soot) {
    curve(t=>a.clone().lerp(b,t).add(point(0,-4*t*(1-t)*dip,0)),18,r,tint)
  }
  function insulator(p) {
    metal.post(p.x,p.y-.14,p.z,.039,.29,lead)
    for(let i=0;i<3;i++) metal.post(p.x,p.y-.105+i*.09,p.z,.083,.046,0xa5a999,.057,6)
  }
  function lamp(id,x,y,z,r,strength,pavement,phase,avenue=false) {
    // Double lip, domed enamel shade, amber diffuser and the cap above it.
    const k=r/.485
    const cap=(h,rad0,rad1,d,c) => metal.post(x,y+h*k,z,r*rad0,d*k,c,r*rad1,sides)
    cap(.018,.963,1,.06,brass)
    cap(.078,1,.88,.04,lead)
    cap(.118,.88,.66,.1,verdigris)
    cap(.218,.66,.24,.108,iron)
    cap(.32,.27,.22,.095,brass)
    cap(.411,.166,.166,.147,lead)
    // The glass glows with the table's colour for this lamp, bleached as a bright source is.
    const [own]=lampsFor('storm',[{id,kind:id.startsWith('sconce')?'sconce':'post',at:[x,y-.116*k,z]}])
    const active=strength>0 && !!own
    const top=own ? Math.max(...own.color) : 1
    const hot=white => active ? new THREE.Color(...own.color.map(v=>v/top*(1-white)+white)).getHex() : 0
    const shell=active ? (avenue?avenueGlass:glass):metal
    shell.post(x,y-.078*k,z,r*.46,.1*k,active?hot(.5):0x615a50,r*.81,sides)
    shell.post(x,y-.125*k,z,r*.19,.047*k,active?hot(.8):0x786c5d,r*.48,sides)
    if (!low) for (let i=0;i<6;i++) {
      const a=i*tau/6
      solid(point(x+r*.89*Math.cos(a),y+.135*k,z+r*.89*Math.sin(a)),
        point(x+r*.22*Math.cos(a),y+.36*k,z+r*.22*Math.sin(a)),.011*k,brass)
    }
    if (strength>0) bulbs.push({ id, at:point(x,y-.116*k,z), scale:k, strength, pavement, phase, avenue })
  }
  function standard(post,i) {
    const {x,z}=post
    const s=-Math.sign(x), right=x>0
    const damaged=right && z>0 && z<10
    const h=damaged ? 4.18 : 4.53+(right?0:.21)
    const u=damaged?1.19:1.53
    const p=(along,y,across=0)=>point(x+s*along,y,z+across)
    const ring=(y,r0,d,r1,c)=>metal.post(x,y,z,r0,d,c,r1,sides)
    ring(0,.208,.17,.207,soot)
    ring(.17,.191,.109,.145,brass)
    ring(.279,.145,.683,.13,iron)
    ring(.96,.158,.083,.164,lead)
    ring(1.04,.178,.195,.092,verdigris)
    ring(1.23,.094,h-.87,.068,iron)
    for (const y of [.338,.854,1.089,1.256,2.88,h-.559,h+.115,h+.348]) ring(y,y<1.2?.157:.105,.052,y<1.2?.157:.105,brass)
    if (!low) for (let j=0;j<8;j++) {
      const a=j*tau/8
      const dx=Math.cos(a), dz=Math.sin(a)
      solid(point(x+.141*dx,.281,z+.141*dz),point(x+.124*dx,.949,z+.124*dz),.018,steel)
      solid(point(x+.086*dx,1.282,z+.086*dz),point(x+.065*dx,h-.516,z+.065*dz),.012,verdigris)
    }
    metal.box(x,1.71,z+.077,.16,.297,.079,lead)
    metal.box(x,1.72,z+.124,.12,.129,.015,0xc3ab69)
    for (let k=0;k<3;k++) metal.box(x,1.7+k*.031,z+.134,.092,.011,.008,soot)
    // Wrought iron crook, paired scroll support and swept finial.
    const aim=damaged ? .45 : 0
    const stem=new THREE.CubicBezierCurve3(p(0,h+.032),p(0,h+1.126),p(u,h+1.164,aim),p(u,h+.522,aim))
    curve(t=>stem.getPoint(t),15,.057,verdigris)
    solid(p(0,h-.52),p(.98,h+.793,aim*.64),.036,brass)
    curve(t=>{
      const a=t*tau*1.22, r=.299*(1-.84*t)
      return p(.782+r*Math.sin(a),h+.537-r*Math.cos(a),aim*.54)
    },19,.026,brass)
    if(!low) {
      curve(t=>{
        const a=-t*tau*1.18, r=.2*(1-.78*t)
        return p(.279+r*Math.sin(a),h-.057-r*Math.cos(a),aim*.18)
      },15,.023,verdigris)
      for(const j of [-1,1]) {
        const start=p(.071,h+.136,j*.077), end=p(1.21,h+.745,aim*.76+j*.04)
        cable(start,end,.09,.018,brass)
      }
    }
    ring(h+.348,.087,.625,.058,verdigris)
    ring(h+.95,.111,.125,.087,brass)
    ring(h+1.074,.094,.26,.008,iron)
    lamp('post-'+(i+1),x+s*u,h,z+aim,.491,damaged ? .54 : 1,.022,2.3*i,true)
  }
  for (const [i,p] of lamps.entries()) standard(p,i)

  function sconce(id,x,z,nx,nz,level,scale=1) {
    const dx=nx*.89*scale, dz=nz*.89*scale
    const h=level+.46*scale
    metal.box(x+nx*.11,h-.155,z+nz*.11,nx?.283:.248,.695,nx?.248:.283,iron)
    solid(point(x,h,z),point(x+dx,h,z+dz),.053,brass)
    solid(point(x,h-.47,z),point(x+dx*.8,h,z+dz*.8),.043,lead)
    curve(t=>{
      const a=1.9+t*tau*1.23,r=.193*(1-.8*t)
      return point(x+dx*(.43+r*Math.sin(a)),h-.161-r*Math.cos(a),z+dz*(.43+r*Math.sin(a)))
    },11,.017,brass)
    lamp(id,x+dx,level,z+dz,.369*scale,.73,.099,1.19*x+.59*z,Math.abs(x+dx)<8.5 && z+dz>-26 && z+dz<23)
  }
  for(const [i,args] of sconceSites.entries()) sconce('sconce-'+(i+1),args[0],args[1],args[2],args[3],args[4])

  // Bent upper extensions reuse the collision bases of the lamp standards.
  // The torn span leans over the stalled tram, leaving both crosswalks open.
  function pylon(x,z,lean,back) {
    const center=(t,side=0)=>{
      const twist=t*1.5+.3
      return point(x+lean*t*t+side*.19*Math.cos(twist),3.174+3.96*t,z+back*t*t+side*.19*Math.sin(twist))
    }
    // The two open rails land on a cast fork locked around the fluted post.
    metal.post(x,2.865,z,.138,.14,iron,.127,sides)
    metal.post(x,3.118,z,.204,.094,lead,.198,sides)
    metal.post(x,3.201,z,.185,.033,brass,.186,sides)
    for (const s of [-1,1]) {
      const foot=center(0,s)
      solid(point(x,2.895,z),foot,.058,lead)
      metal.post(foot.x,3.112,foot.z,.07,.127,oxide,.058,6)
      if (!low) {
        solid(center(.11,s),point(x,3.312,z),.032,iron)
        metal.post(foot.x,3.239,foot.z,.065,.025,brass,.061,6)
      }
    }
    const n=low?6:10
    for (let i=0;i<n;i++) {
      const a=i/n,b=(i+1)/n
      for (const s of [-1,1]) solid(center(a,s),center(b,s),.047,i<5?iron:oxide)
      solid(center(a,-1),center(a,1),.03,steel)
      solid(center(a,i%2?1:-1),center(b,i%2?-1:1),.032,brass)
    }
    const top=center(1)
    solid(center(1,-1),center(1,1),.061,steel)
    solid(point(top.x,top.y,top.z-.75),point(top.x,top.y,top.z+.75),.067,lead)
    for (const offset of [-.61,0,.61]) insulator(top.clone().add(point(0,.12,offset)))
    return top
  }
  const levels=[21.6,4.9,-10,-25]
  const joins=[]
  for (const [i,z] of levels.entries()) {
    const left=pylon(-6.65,z,i===1 ? .29 : .042,i===1?-1.82:0)
    const right=pylon(6.65,z,i===1?-1.76:-.062,i===1?-2.07:0)
    const support=point(i===1?-.83:.15,i===1?5.98:6.49,(left.z+right.z)/2)
    cable(left,support,.127,.021)
    cable(support,right,.119,.021)
    if (i===1) {
      const hinge=point(-1.08,5.71,2.91)
      const hanging=point(-.65,4.55,2.71)
      solid(support,hinge,.042,steel)
      solid(hinge,hanging,.032,oxide)
      solid(hinge,point(-1.68,4.91,2.96),.032,lead)
      cable(hanging,point(-1.36,4.26,3.08),.33,.023)
      lamp('hanging-1',hanging.x,4.14,hanging.z,.36,.53,.022,9.32,true)
      const near=point(1.91,4.79,2.4), far=point(2.053,4.605,2.503)
      cable(right,near,.43,.031)
      cable(far,point(2.93,3.44,1.03),.29,.026)
      faults.push([near,far])
      for (const dz of [-.48,.51]) cable(left.clone().add(point(0,0,dz)),hinge,.269,.017)
    } else {
      const q=left.clone().add(point(0,.063,.62)), r=right.clone().add(point(0,.063,.62))
      cable(q,r,.858,.019)
    }
    joins.push([left,right])
  }
  for(let i=0;i<joins.length-1;i++) {
    for (let side=0;side<2;side++) {
      const a=joins[i][side], b=joins[i+1][side]
      cable(a,b,.67,.021)
      if(!low) cable(a.clone().add(point(0,.165,0)),b.clone().add(point(0,.165,0)),1.041,.014,lead)
    }
  }
  // Across the intersection, contact wires follow the tram east to west.
  for (const z of [.25,.9]) {
    const a=point(-36,7.2,z), c=point(-5.1,6.2,z), d=point(6,6.37,z), e=point(36,7.5,z)
    cable(a,c,.84,.024)
    cable(c,d,.452,.022)
    cable(d,e,.92,.024)
    cable(c,joins[1][0],.04,.016)
    cable(d,joins[1][1],.075,.016)
  }
  const rods=/** @type {THREE.Mesh<THREE.BufferGeometry,THREE.Material>} */ (metal.finish(root,'Blackwater / forged iron and trolley lines',true))
  rods.material.dispose()
  // Weathering is continuous across the forged pieces. Project the existing
  // metal scan at an oblique angle so long vertical and horizontal rods pick
  // up the same fine pitting without tripling the number of texture samples.
  const {position,color}=rods.geometry.attributes
  const uv=new Float32Array(position.count*2)
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i)
    uv[2*i]=(x+.61*z)*.68
    uv[2*i+1]=(y-.28*x+.23*z)*.68
    const weather=Math.sin(x*31+y*13+z*16)*Math.cos(y*8.37-z*4.95+x*13.65)
    const oxide=Math.max(0,weather-.41)*.48
    const dark=Math.min(1,.68+y*.39)
    color.setXYZ(i,(color.getX(i)+oxide*.24)*dark,color.getY(i)*(1-oxide*.49)*dark,color.getZ(i)*(1-oxide)*dark)
  }
  rods.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2))
  const surface=scanMaps('rust')
  rods.material=new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.72, metalness:.56,
    roughnessMap:surface.roughnessMap, aoMap:surface.aoMap, aoMapIntensity:.63,
    normalMap:low?null:surface.normalMap, normalScale:new THREE.Vector2(.34,.34)
  })
  ;[glass,avenueGlass].forEach((batch,i) => {
    const globes=/** @type {THREE.Mesh<THREE.BufferGeometry,THREE.Material>} */ (batch.finish(root,'Blackwater / opaline glass'+(i?' / avenue':'')))
    globes.material.dispose()
    // Brighter than white so bloom and the bounce bake both read them as lamps.
    globes.material=new THREE.MeshBasicMaterial({ vertexColors:true, color:new THREE.Color(1.6,1.6,1.6), side:THREE.DoubleSide })
    return globes
  })
  return /** @type {THREE.MeshBasicMaterial[]} */ (root.children.filter(o => o.name.startsWith('Blackwater / opaline glass'))
    .map(o => /** @type {any} */ (o).material))
}

// Lamp glass and its halo follow the levels of the lamps: one level and tint for the steady ones, one
// per pair along the avenue. Uniforms only.
function glowing(material, level, ranks, tint, avenue) {
  material.onBeforeCompile=shader => {
    Object.assign(shader.uniforms,{ lampRanks:ranks, lampTint:tint, lampSteady:level })
    shader.vertexShader='varying float lampZ;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nlampZ=(modelMatrix*vec4(transformed,1.)).z;')
    shader.fragmentShader=`uniform vec4 lampRanks; uniform vec3 lampTint; uniform float lampSteady; varying float lampZ;\n#define LAMP_RANK${rankGlsl}\n`
      +shader.fragmentShader.replace('#include <opaque_fragment>',
        (avenue ? 'outgoingLight*=lampTint*max(lampRanks[LAMP_RANK(lampZ)],.016);' : 'outgoingLight*=max(lampSteady,.016);')
        +'\n#include <opaque_fragment>')
  }
  material.customProgramCacheKey=() => 'lamp-glass'+avenue
}

// The halo, mist column, narrow optical streak and contact pool share one
// instanced draw. A pool is front-facing upwards so the reflection camera
// beneath the wet road sees the fixture itself, never a floating light disc.
function atmosphere(root, bulbs, level, ranks, shade, avenue) {
  const at=[], config=[], tint=[]
  for (const b of bulbs) {
    const {x,y,z}=b.at
    const s=b.scale
    function add(mode,radius,height,power,baseY=y) {
      at.push(x,baseY,z)
      config.push(mode,radius,height,power*b.strength)
      tint.push(.985,.56+.063*Math.cos(b.phase),.219,b.phase)
    }
    // Only a pin of glow on the glass, no halo or haze cone: a lamp shows by its pool.
    add(0,.26*s,.26*s,.22)
    add(1,1.96*s,y-b.pavement,.06)
  }
  const base=new THREE.PlaneGeometry(2,2)
  const geometry=new THREE.InstancedBufferGeometry()
  geometry.setIndex(base.index)
  geometry.setAttribute('position',base.getAttribute('position'))
  for (const [key,values,n] of /** @type {Array<[string,number[],number]>} */ ([
    ['anchor',at,3],['config',config,4],['tint',tint,4]
  ])) geometry.setAttribute(key,new THREE.InstancedBufferAttribute(new Float32Array(values),n))
  geometry.instanceCount=at.length/3
  const material=new THREE.ShaderMaterial({
    uniforms:{ seconds:{value:0}, lampRanks:ranks, lampTint:shade, lampSteady:level }, transparent:true, depthWrite:false, depthTest:true,
    blending:THREE.AdditiveBlending, toneMapped:false,
    vertexShader:`
      uniform vec4 lampRanks; uniform float lampSteady;
      #define LAMP_RANK${rankGlsl}
      attribute vec3 anchor;
      attribute vec4 config, tint;
      varying vec2 local;
      varying vec4 colour;
      varying float kind, offset;
      void main(){
        kind=config.x;
        offset=tint.w;
        local=position.xy;
        vec3 toEye=cameraPosition-anchor;
        float fade=1.-smoothstep(14.,69.,length(toEye));
        vec4 p=viewMatrix*vec4(anchor,1.);
        if(kind<.5 || kind>2.5){
          p.xy+=position.xy*config.yz;
          p.z+=.05;
          fade*=smoothstep(.3,1.75,length(toEye));
        }else if(kind<1.5){
          vec3 right=vec3(toEye.z,0.,-toEye.x)/max(.03,length(toEye.xz));
          vec3 v=anchor+right*position.x*config.y;
          v.y-=config.z*(1.-position.y)*.5;
          p=viewMatrix*vec4(v,1.);
          fade*=smoothstep(.06,1.8,length(toEye.xz));
        }else{
          vec3 v=anchor+vec3(position.x*config.y,0.,-position.y*config.z);
          p=viewMatrix*vec4(v,1.);
        }
        colour=vec4(tint.xyz,config.w*fade*${avenue ? 'lampRanks[LAMP_RANK(anchor.z)]' : 'lampSteady'});
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float seconds;
      uniform vec3 lampTint;
      varying vec2 local;
      varying vec4 colour;
      varying float kind, offset;
      void main(){
        float r=length(local), d=max(0.,1.-r), glow=0.;
        if(kind<.5){
          glow=pow(d,3.)*.65 + exp(-88.*r*r)*.95 + exp(-730.*r*r);
        }else if(kind<1.5){
          float along=(1.-local.y)*.5;
          float width=.12+.93*along;
          float edge=abs(local.x)/width;
          float band=.94+.056*sin(local.x*39.+along*4.+offset+seconds*.72);
          glow=band*(1.-smoothstep(.14,1.08,edge))*pow(1.-along*.86,1.35);
          glow*=smoothstep(0.,.047,along)*smoothstep(0.,.13,1.-along);
        }else if(kind<2.5){
          float wet=sin(local.y*68.+3.*sin(local.x*17.))*sin(local.y*39.+local.x*8.);
          glow=pow(d,1.83)*(.81+.091*wet);
        }else{
          glow=exp(-abs(local.y)*8.)*d*d;
        }
        float modulate=.983+.017*sin(seconds*9.34+offset);
        if(abs(offset-9.32)<.01)modulate*=.4+.6*smoothstep(-.68,.22,sin(seconds*4.94)+.5*sin(seconds*28.3));
        float a=min(.985,glow*colour.a*modulate);
        if(a<.002)discard;
        gl_FragColor=vec4(colour.rgb${avenue ? '*lampTint' : ''},a);
        #include <colorspace_fragment>
      }
    `
  })
  const batch=new THREE.Mesh(geometry,material)
  batch.name='Blackwater / sodium vapour and pavement pools'
  batch.frustumCulled=false
  batch.renderOrder=3
  root.add(batch)
  return batch
}

function faultArc(root, ends, low) {
  const [a,b]=ends
  const segments=low?7:12, sparks=low?11:22
  const coords=new Float32Array((segments*2+sparks)*6)
  const colors=new Float32Array(coords.length)
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.BufferAttribute(coords,3).setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage))
  const material=new THREE.LineBasicMaterial({
    vertexColors:true, toneMapped:false, transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false
  })
  const lines=new THREE.LineSegments(geometry,material)
  lines.name='Blackwater / tram contact flash'
  lines.frustumCulled=false
  lines.renderOrder=4
  root.add(lines)
  const lerp=THREE.MathUtils.lerp
  return t=>{
    const phase=(t+.27)%5.71
    const dt=phase>3.28 ? phase-3.28 : phase
    lines.visible=dt<.82
    if(!lines.visible) return
    let index=0
    function vertex(x,y,z,r,g,b) {
      coords[index]=x; colors[index++]=r
      coords[index]=y; colors[index++]=g
      coords[index]=z; colors[index++]=b
    }
    if(dt<.21 && (dt<.067 || dt>.112)) {
      for(let k=0;k<2;k++) {
        let x=a.x,y=a.y,z=a.z
        for(let i=1;i<=segments;i++) {
          const f=i/segments, j=Math.sin(f*Math.PI)*.049
          const nx=lerp(a.x,b.x,f)+j*Math.sin(376*t-i*6.77+k*2.6)
          const ny=lerp(a.y,b.y,f)+j*Math.sin(211*t+i*7.51-k*.91)
          const nz=lerp(a.z,b.z,f)+j*Math.cos(157*t+i*2.7+k*.74)
          vertex(x,y,z,.52,.81,1)
          vertex(nx,ny,nz,.85,.95,1)
          x=nx; y=ny; z=nz
        }
      }
    }
    for (let i=0;i<sparks;i++) {
      const q=dt-(i%5)*.028
      const life=.35+(i%8)*.051
      if(q<0 || q>life) continue
      const phi=i*2.39996, speed=.6+(i*17%9)*.26
      const dx=Math.cos(phi)*speed, dz=Math.sin(phi)*speed, dy=.9-(i%8)*.44
      const f=1-q/life, trail=Math.max(0,q-.018)
      vertex(a.x+dx*trail,a.y+dy*trail-5.74*trail*trail,a.z+dz*trail,.23*f,.05*f,.016*f)
      vertex(a.x+dx*q,a.y+dy*q-5.74*q*q,a.z+dz*q,1.9*f,1.17*f,.52*f)
    }
    geometry.setDrawRange(0,index/3)
    geometry.attributes.position.needsUpdate=true
    geometry.attributes.color.needsUpdate=true
  }
}

export function buildLamps(scene,quality='medium') {
  const group=new THREE.Group()
  group.name='Blackwater / transit infrastructure'
  scene.add(group)
  const low=quality==='low'
  const bulbs=[], faults=[]
  const level={value:1}, ranks={value:new THREE.Vector4(1,1,1,1)}, tint={value:new THREE.Vector3(1,1,1)}
  const [steadyGlass,avenueGlass]=hardware(group,low,bulbs,faults)
  glowing(steadyGlass,level,ranks,tint,false)
  glowing(avenueGlass,level,ranks,tint,true)
  const halos=[false,true].map(avenue => atmosphere(group,bulbs.filter(b => b.avenue===avenue),level,ranks,tint,avenue))
  const animate=faults.map(ends=>faultArc(group,ends,low))
  // The light the lamps give is in the lamp grid (storm-scene.js); this only draws them.
  function updateLamps(time) {
    for(const halo of halos) halo.material.uniforms.seconds.value=time
    for(const run of animate) run(time)
  }
  // How brightly the glass burns: `steady` for the lamps that never switch, `pairs` for the avenue's
  // four from the south, `colour` a tint on the avenue ([1,1,1] is their own).
  updateLamps.glow=(steady,pairs,colour) => {
    level.value=steady
    ranks.value.fromArray(pairs)
    tint.value.fromArray(colour)
    halos[1].visible=ranks.value.lengthSq()>0
  }
  updateLamps.bulbs=bulbs
  return updateLamps
}
