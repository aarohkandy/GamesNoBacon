import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const gold=0xe1b65b, ink=0x151923, paper=0xffdfb1, white=0xffffff
const lacquer=0x9f2516, coral=0xe4512a, jade=0x17605a, tile=0x2a5558, bronze=0xb7792a
const gleam=new T.Color(0xffad41).multiplyScalar(1.75)
const uv=[0,0,1,0,1,1,0,1]

export function lanternMaterial(clock){
  const canvas=document.createElement('canvas')
  canvas.width=256;canvas.height=256
  const g=canvas.getContext('2d'),r=seeded(2217)
  const glow=g.createLinearGradient(0,0,0,256)
  for(const [v,color] of [[0,'#632419'],[.07,'#a23312'],[.22,'#ff4d18'],[.49,'#ff9751'],[.72,'#ff6e26'],[.94,'#9b2314'],[1,'#4a1207']]){
    glow.addColorStop(Number(v),String(color))
  }
  g.fillStyle=glow
  g.fillRect(0,0,256,256)
  for(let i=0;i<1940;i++){
    g.fillStyle=i%2?'#ffe9a930':'#63111129'
    g.fillRect(r()*256,r()*256,1+r()*6,1.2)
  }
  for(let y=6;y<=255;y+=11){
    g.fillStyle='#7120197d'
    g.fillRect(0,y,256,2.5)
    g.fillStyle='#ffbb5c73'
    g.fillRect(0,y+3,256,1)
  }
  for(let x=0;x<256;x+=32){
    g.fillStyle='#91271250'
    g.fillRect(x,0,2,256)
  }
  g.fillStyle='#2e1917'
  for(const y of [0,244])g.fillRect(0,y,256,12)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({vertexColors:true,map})
  material.color.setScalar(1.98)
  material.onBeforeCompile=p=>{
    p.uniforms.leeWind=clock
    p.vertexShader='uniform float leeWind;\n'+p.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=leeWind*1.64+position.x*.57+position.z*.75;
      vec2 breeze=vec2(.55*sin(phase*.79),cos(phase*1.21));
      transformed.xz+=breeze*.056*(1.-uv.y);
    `)
  }
  return material
}

function lantern(f,x,y,z,r,low){
  const n=low?6:9
  const levels=[[0,.33],[.049,.33],[.164,.86],[.39,1],[.69,.99],[.855,.78],[.951,.33],[1,.33]]
  function point(i,t){
    const u=i/n*Math.PI*2
    return f.p(x+r*Math.sin(u)*t[1],y+2.46*r*(t[0]-1),z+r*Math.cos(u)*t[1])
  }
  for(let j=0;j<n;j++){
    for(let i=0;i<levels.length-1;i++){
      const a=levels[i],b=levels[i+1]
      const l=j/n,u=(j+1)/n
      f.quad('lantern',white,point(j,a),point(j+1,a),point(j+1,b),point(j,b),[l,a[0],u,a[0],u,b[0],l,b[0]])
    }
  }
  f.pipe(x,y-.002,z,r*.28,.084,ink,'trim',5)
  f.face(x,y-1.23*r,z+r,6.6*r,6.6*r,0xff5d22,'haze',uv)
}

// Tensioned wires run from one cornice to the next, dipping between hard
// points. The glowing paper skin pivots from the porcelain socket above it.
export function strings(kit,low){
  for(const [i,z] of [5.7,10.4,15.1,19.8,24.5,29.2].entries()){
    const start=i>=4?55.765:49.3
    const f=kit.frame(start,z)
    const y=i>=4?4.924:4.31,h=5.67+(i%2)*.47
    const end=67.5-start,n=(low?6:8)-(i>=4?2:0),dip=.87+(i%3)*.087
    const sag=t=>y+(h-y)*t-4*dip*t*(1-t)
    f.box(0,y,.012,.647,.154,.15,ink)
    f.box(end,h,.012,.416,.136,.153,ink)
    for(let j=0;j<n;j++){
      const u=j/n,v=(j+1)/n
      f.beam(end*u,sag(u),end*v,sag(v),0,.027,.031,ink,'trim')
      if(j>0)lantern(f,end*u,sag(u),0,j%2?.235:.187,low)
    }
  }
}

function eave(f,y,w,v,depth,rise,low){
  const segments=low?10:16
  for(let j=0;j<segments;j++){
    const a=2*j/segments-1,b=2*(j+1)/segments-1
    const lift=t=>Math.pow(Math.abs(t),2.4)*rise
    const z=depth*.5
    const p=(t,dy,d)=>f.p(t*w*.5,y+dy+lift(t),v+d)
    f.quad('steel',tile,p(a,0,z),p(b,0,z),p(b,.54,0),p(a,.54,0))
    f.quad('steel',tile,p(a,.54,0),p(b,.54,0),p(b,0,-z),p(a,0,-z))
    f.beam(a*w*.5,y+lift(a),b*w*.5,y+lift(b),v,.184,depth,ink)
    for(const s of [-1,1]){
      f.beam(a*w*.5,y+lift(a),b*w*.5,y+lift(b),v+s*z,.106,.1,gold)
      if(!low)f.beam(a*w*.5,y+lift(a)-.11,b*w*.5,y+lift(b)-.11,v+s*z*.89,.07,.08,jade)
    }
    f.beam(a*w*.5,y+lift(a)+.54,b*w*.5,y+lift(b)+.54,v,.118,.154,bronze)
    for(const q of low?[a]:[a,(a+b)/2]){
      for(const s of [-1,1])f.quad('trim',0x87a882,p(q,.018,s*z),p(q+.013,.018,s*z),p(q+.013,.562,0),p(q,.562,0))
    }
  }
}

export function friendshipGate(kit,loc,low) {
  const f=kit.frame(55.765,26.97,-1,0)
  for(const s of [-1,1]){
    const u=s*4.265
    f.box(u,.433,0,1.03,.866,1.03,0x999897,'mortar')
    f.box(u,.79,0,1.087,.151,1.087,0xbcac8d,'mortar')
    f.pipe(u,3.78,0,.396,5.97,lacquer,'steel',12)
    f.pipe(u,1.04,0,.466,.403,jade,'steel',12)
    for(const h of [1.24,1.43,4.41,4.73,5.29,5.64,6.46])f.pipe(u,h,0,.415,.105,bronze,'trim',10)
    f.box(u,5.52,0,1.31,1,.93,jade)
    for(const dir of [-1,1])for(let k=0;k<3;k++){
      const dy=4.8+.38*k
      f.beam(u,dy,u+dir*(.65+k*.18),dy+.433,0,.281,1.06,coral)
      f.box(u+dir*(.65+k*.18),dy+.471,0,.237,.237,1.2,jade)
    }
    f.box(u,6.28,0,2.59,.241,1.34,lacquer)
    eave(kit.frame(55.765,26.97+u,-1,0),6.51,3.33,0,1.85,.39,low)
    lantern(f,u-s*.97,4.77,0,.397,low)
  }
  f.box(0,5.03,0,9.27,.567,.653,lacquer)
  f.box(0,5.79,0,7.64,.988,.58,ink)
  for(const y of [4.88,5.25,6.37])f.box(0,y,0,8.39,.105,.728,bronze)
  for(let i=-13;i<=13;i++){
    const u=i*.263
    f.box(u,5.785,0,.078,1.06,.72,i%3?jade:lacquer)
    if(!low){
      f.box(u,6.192,0,.184,.18,.726,gold,'trim')
      f.box(u,5.48,0,.142,.133,.726,bronze,'trim')
    }
  }
  for(const s of [-1,1]){
    const face=kit.frame(55.765,26.97,s,0)
    face.box(0,5.82,.419,4.14,1.29,.265,lacquer)
    face.face(0,5.81,.557,4.038,1.175,white,'silk',loc.arch)
    face.face(0,5.81,.563,6.5,2.45,0xff843d,'haze',uv)
    face.face(0,4.846,.368,7.58,.056,gleam,'led')
    face.box(0,6.573,.1,5.94,.255,.95,jade)
    for(const side of [-1,1]){
      face.box(side*2.238,6.84,.33,.351,1.13,.62,lacquer)
      face.face(side*2.238,6.84,.659,.057,1.02,gold,'led')
      face.box(side*1.79,6.853,.28,.16,.861,.47,jade)
      face.beam(side*2.238,6.594,side*2.96,7.17,.28,.137,.532,bronze)
    }
    for(let j=-6;j<=6;j++){
      face.box(j*.216,6.82,.26,.075,.61,.44,bronze)
      face.face(j*.216,6.79,.489,.076,.2,paper,'led')
    }
  }
  eave(f,7.07,6.3,0,2.21,.51,low)
}
