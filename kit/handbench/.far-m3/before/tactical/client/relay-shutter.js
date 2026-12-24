import * as T from 'three'
import { isShutterOpen, relayShutter } from '../shared/arena.js'
import { powerSites } from '../shared/power.js'
import { streetscape } from './metro-kit.js'
import { lampLit } from './blackout-light.js'
import { textured } from './blackout-textures.js'

const {x,z,w,h,d}=relayShutter
const black=0x14140f,slate=0x3f4240,steel=0x6c6e69,brass=0x8a6a28

// Stencilled paint on the steel: route plates and the lock notice.
function relayLivery(low){
  const canvas=document.createElement('canvas')
  canvas.width=low?512:1024
  canvas.height=canvas.width/4
  const c=canvas.getContext('2d')
  c.scale(canvas.width/1024,canvas.width/1024)
  const cells={}
  function tile(name,x,y,w,h,lines){
    const l=(x+2)/1024,r=(x+w-2)/1024,t=1-(y+2)/256,b=1-(y+h-2)/256
    cells[name]=[l,b,r,b,r,t,l,t]
    c.fillStyle='#24251f'
    c.fillRect(x,y,w,h)
    c.fillStyle='#b9b2a0'
    c.textAlign='center'
    c.textBaseline='middle'
    for(const [text,dy,size] of lines){
      c.font='bold '+size+'px Arial, sans-serif'
      c.fillText(text,x+w/2,y+dy,w-48)
    }
  }
  for(const side of [0,1]){
    tile('way'+side,side*512,0,512,112,[[side?'ARCADE':'RELAY ALLEY',58,58]])
    tile('lock'+side,side*512,112,512,144,[['POWER LOCK',52,52],
      [side?'FOLLOW THE CABLE TO THE RELAY':'CHARGE RELAY IN EAST ALLEY',108,23]])
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return {cells,map}
}

function shutter(f,cells,side,low){
  // Both skins meet the actual collision plane. The back of the tunnel is
  // never visible through a closed door, even from an extreme grazing angle.
  f.box(0,h/2,-.05,d,h,.1,black)
  const count=low?10:16
  for(let i=0;i<count;i++){
    const y=(i+.5)*h/count
    f.face(0,y,.005,d-.08,h/count-.014,i%4===2?0x55584f:0x494c45)
    f.face(0,y+h/count*.36,.008,d-.11,.011,steel)
    for(const s of [-1,1])f.face(1.26*s,y,.009,.041,.045,black)
  }
  for(const s of [-1,1]){
    f.box(.071*s,h/2,.012,.113,h,.027,slate)
    f.box(1.47*s,h/2,.012,.155,h,.034,steel)
    f.face(1.47*s,h/2,.034,.082,h,black)
    for(let i=0;i<8;i++)f.face(1.47*s,.25+i*.34,.035,.054,.17,brass)
    for(const y of [.41,2.43])f.beam(s*.12,y,s*1.37,y+(y>1?.29:-.29),.03,.12,.035,steel)
    for(const y of [.51,2.34])f.beam(s*.12,y,s*1.37,y+(y>1?.29:-.29),.03,.026,.034,brass)
  }
  f.box(0,1.4,.055,2.28,.683,.065,black)
  f.face(0,1.4,.089,2.16,.594,0xffffff,'graphics',cells['lock'+side])
  // Painted caution bars make the lower edge readable under a bright sky.
  f.box(0,.085,.024,d-.08,.17,.074,black)
  for(let j=-7;j<=7;j++)f.beam(j*.19-.05,.025,j*.19+.049,.145,.064,.086,.01,brass)
}

function electricTrim(kit) {
  const sheet=kit.frame(),dim=0x777777
  function strip(a,b,normal,size,offset=0,color=0xffffff){
    const at=(point,side)=>point.map((v,i)=>v+side*normal[i]*size)
    const end=offset+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    sheet.quad('trace',color,at(a,-1),at(b,-1),at(b,1),at(a,1),[offset,-1,end,-1,end,1,offset,1])
    return end
  }
  // A continuous embedded circuit meets the foot of the actual use panel.
  const site=powerSites.ridge
  const path=[[site.console.x,site.console.z],[site.x+.42,site.z],[site.x,site.z+.42],
    [site.x,z-.61],[site.x-.61,z],[x+w/2,z]]
  let distance=0
  for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[c,e]=path[i],len=Math.hypot(c-a,e-b)
    const n=[(b-e)/len,0,(c-a)/len]
    const start=[a,.023,b],end=[c,.023,e]
    strip(start,end,n,.345,distance,dim)
    distance=strip(start,end,n,.088,distance)
  }
  for(const s of [-1,1]){
    // The power cable stays on the floor, running through both mouths.
    const v=z+s*(d/2-.18)
    strip([x+w/2,.02,v],[x-w/2,.02,v],[0,0,1],.105,distance)
  }
}

function circuit(){
  return new T.ShaderMaterial({
    uniforms:{clock:{value:0},unlocked:{value:0},burst:{value:0}},
    transparent:true,depthWrite:false,toneMapped:false,vertexColors:true,
    side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec3 traceData;
      void main(){
        traceData=vec3(uv,color.r);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float clock,unlocked,burst;
      varying vec3 traceData;
      void main(){
        float d=abs(traceData.y);
        float core=1.-smoothstep(.04,.52,d);
        float heat=pow(1.-d,2.)+.52*core;
        float phase=fract(traceData.x*.48-clock*mix(-.67,1.19,unlocked));
        float pulse=pow(1.-abs(phase-.5)*2.,4.);
        float k=heat*(.1+.45*pulse+.86*burst)*traceData.z*.14;
        vec3 tint=mix(vec3(1.,.2,.015),vec3(1.,.62,.2),unlocked);
        gl_FragColor=vec4(mix(tint,vec3(1.),.08*core+.21*burst),min(k,1.));
        #include <colorspace_fragment>
      }`
  })
}

export function buildRelayShutter(scene,quality='medium'){
  const low=quality==='low',leaves=streetscape(low),fixed=streetscape(low)
  const {cells,map}=relayLivery(low)
  for(const [i,s] of [-1,1].entries()){
    const px=x+s*w/2
    shutter(leaves.frame(px,z,s,0),cells,i,low)
    fixed.frame(px,z,s,0).face(0,h+.517,.266,d+.36,.621,0xffffff,'graphics',cells['way'+i])
  }
  electricTrim(fixed)
  const graphics=lampLit(new T.MeshStandardMaterial({map,roughness:.6,metalness:.2}))
  const scan=textured('iron')
  const steelSkin=lampLit(new T.MeshStandardMaterial({vertexColors:true,color:0xd8d4cc,map:scan.map,normalMap:scan.normalMap,roughnessMap:scan.roughnessMap,roughness:.85,metalness:.55}))
  const trace=circuit()
  const doors=leaves.finish('Relay / shutters',{steel:steelSkin,graphics})
  const arcade=fixed.finish('Relay / gallery',{graphics,trace})
  // Shadows are cached for the static architecture. Do not bake a closed
  // gate into that map or it would cast a solid shadow after it disappears.
  for(const mesh of doors.children)mesh.castShadow=false
  scene.add(arcade,doors)
  let last=false,activated=-Infinity
  return (time,power)=>{
    const open=isShutterOpen('ridge',power)
    if(open!==last){
      last=open
      doors.visible=!open
      activated=open?time:-Infinity
      trace.uniforms.unlocked.value=Number(open)
    }
    trace.uniforms.clock.value=time
    trace.uniforms.burst.value=Math.max(0,1-(time-activated)*1.58)
  }
}
