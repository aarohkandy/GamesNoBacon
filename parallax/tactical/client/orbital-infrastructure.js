import * as THREE from 'three'

const coal=0x121d28,dark=0x273947,steel=0x798995,bright=0xb6c1c2,blue=0x74dfff
const amber=0xffa347,bronze=0xbb633e,iron=0x4e687a,red=0xda3515,white=0xecf4ff
const signs=[-1,1]
const tau=Math.PI*2
const axis=(n,t,a)=>a.map((v,i)=>v+(n===i?t:0))

// Lines are drawn as short straight spools and elliptical bends. A compressed
// Z dimension permits heavy pipework without moving the collision silhouette.
function pipe(f,a,b,r,c,low=false) {
  f.beam(a,b,r,c,'trim',low?5:9)
}
function collar(f,point,ax,r,depth,c,low=false) {
  f.beam(axis(ax,-depth/2,point),axis(ax,depth/2,point),r,c,'trim',low?6:10,true)
}

function buttress(f,x,height,s) {
  f.box(x,height*.5,.113,.44,height,.31,coal,'trim')
  f.box(x,height*.55,.166,.385,height*.87,.26,steel,'trim')
  f.box(x,1.2,.18,.39,2.4,.285,dark,'hull')
  f.plate(x,.735,.314,.345,1.35,.042,.062,iron)
  f.plate(x,1.86,.317,.298,.797,.044,.06,coal)
  f.glow(x,1.89,.365,.066,.624,amber,3.5)
  for(const offset of [2.51,2.92,height-.42]) {
    f.box(x,offset,.294,.53,.13,.142,dark,'trim')
    f.panel(x,offset,.367,.27,.061,bright)
  }
  f.beam([x,2.51,.204],[x+s*.53,3.52,.204],.121,steel,'trim',4)
  f.beam([x,2.86,.299],[x+s*.39,3.57,.299],.051,coal,'trim',5)
  f.glow(x,height-.19,.303,.31,.084,red,3.52)
  f.halo(x,height-.19,.317,.44,red,.08)
}

export function transferBridge(dock,b) {
  const root=dock.frame(b.x,b.z)
  root.box(0,4.17,0,8,1.04,4,dark,'hull',true)
  // The glazed upper transfer tunnel gives the deck a view into orbit.
  for(const z of [-1.94,0,1.94]){
    root.box(0,6.193,z,8,.114,.12,iron,'hull',true)
    root.box(0,6.095,z,8,.072,.11,coal,'trim',true)
  }
  for(const s of signs){
    const f=dock.frame(0,b.z+s*b.d/2,0,s)
    f.panel(0,5.42,.002,7.97,1.48,white,'crystal')
    f.box(0,4.644,.067,8,.16,.156,steel,'trim')
    f.box(0,4.56,.153,8,.062,.164,coal,'trim')
    f.box(0,3.723,.072,8,.13,.179,coal,'trim')
    for(const u of [-3.86,-2.62,-1.26,1.26,2.62,3.86]){
      f.box(u,5.428,.043,.083,1.408,.113,iron,'trim',true)
      f.box(u,4.772,.119,.247,.12,.176,steel,'trim')
      f.box(u,5.984,.108,.155,.226,.136,dark,'trim')
    }
    for(const u of signs){
      f.beam([u*3.8,4.72,.103],[u*3.09,6.132,.103],.077,steel,'trim',5)
      f.beam([u*2.61,4.72,.103],[u*3.35,6.132,.103],.067,coal,'trim',5)
      f.box(u*3.247,4.152,.14,1.47,.738,.14,iron)
      f.plate(u*3.247,4.152,.195,1.3,.636,.052,.132,coal)
      const site=u*s<0?'A':'B'
      f.decal(s>0?site+'via':site,u*3.247,4.23,.251,1.139,.342)
      f.glow(3.15*u,3.86,.299,1.28,.104,amber,6.6)
      f.halo(3.15*u,3.86,.34,1.48,amber,.235)
      for(let i=0;i<5;i++){
        const x=u*(2.28+i*.077)
        f.box(x,4.213,.149,.042,.696,.168,steel,'trim')
      }
    }
    f.plate(0,4.164,.009,4.61,.913,.202,.14,steel)
    f.plate(0,4.164,.206,4.404,.84,.056,.121,coal)
    f.decal(s>0?'transfer':'counter',0,4.163,.267,4.19,.733)
    f.glow(0,4.604,.228,4.29,.028,blue,4.33)
    f.glow(0,3.691,.15,5.396,.033,blue,2.87)
    f.box(0,6.218,.052,8,.074,.122,steel,'trim')
    f.glow(0,6.216,.118,7.76,.021,white,2.92)
  }
  for(const u of signs){
    root.box(3.895*u,5.47,0,.18,1.51,4,coal,'hull',true)
    root.box(3.71*u,6.132,0,.39,.191,4,steel,'hull',true)
    root.box(3.58*u,3.604,0,.44,.108,4.15,coal,'trim',true)
    root.box(3.58*u,3.543,0,.135,.039,3.8,amber,'light',true)
  }
  for(let j=0;j<5;j++){
    const z=-1.86+j*.93
    root.box(0,3.607,z,7.37,.082,.147,iron,'trim',true)
    root.box(0,3.559,z,4.53,.03,.065,j%2?white:blue,'light',true)
  }
  for(const x of [-3.02,-2.67,2.67,3.02])pipe(root,[x,3.51,-1.98],[x,3.51,1.98],.073,steel,dock.low)
}

function valve(f,x,low,index) {
  const n=low?9:16
  const core=.59
  f.plate(x,core,.155,1.048,1.128,.06,.16,dark)
  for(const [z,r,d,c] of [[.22,.47,.12,coal],[.286,.403,.148,iron],[.352,.361,.06,steel],[.388,.303,.04,coal]]){
    f.beam([x,core,z-d/2],[x,core,z+d/2],r,c,'trim',n,true)
  }
  f.beam([x,core,.407],[x,core,.411],.26,index%2?0x245b71:0x82412c,'light',n,true)
  for(let i=-2;i<=2;i++){
    f.box(x,core+.096*i,.421,.483-.037*i*i,.048,.034,graphiteColor(i),'trim')
  }
  if(!low)for(let j=0;j<8;j++){
    const a=j*tau/8,xx=x+.327*Math.cos(a),yy=core+.327*Math.sin(a)
    f.beam([xx,yy,.376],[xx,yy,.406],.023,bright,'trim',6,true)
  }
  for(const s of signs)f.glow(x+s*.408,core,.349,.043,.103,index%2?blue:amber,2.9)
}

function graphiteColor(i){return i===0?steel:dark}

function cable(f,start,end,droop,r,color,low) {
  const n=low?5:12
  let previous=start
  for(let i=1;i<=n;i++) {
    const t=i/n
    const a=start.map((c,j)=>c+(end[j]-c)*t-(j===1?4*t*(1-t)*droop:0))
    f.beam(previous,a,r,color,'trim',4)
    previous=a
  }
}

// Machined coolant headers and insulated feeder runs. All fittings occupy
// the thin service margin, raised clear of the traversable lanes.
function mains(f,from,to,y,low,count=2) {
  const n=Math.floor(Math.abs(to-from)/2.36)+1
  for(let i=0;i<count;i++){
    const r=i===0?.142:i===1?.094:.059
    const h=y+i*.249,d=.255+.01*i
    pipe(f,[from,h,d],[to,h,d],r,[steel,bronze,dark][i],low)
    for(let k=0;k<=n;k++){
      const x=from+(to-from)*k/n
      collar(f,[x,h,d],0,r+.041,.128,coal,low)
      if(!low)collar(f,[x+.01,h,d],0,r+.053,.04,k%2===0?bright:bronze)
    }
  }
}

function turbine(f,u,y,r,low) {
  const n=low?12:24
  f.plate(u,y,.146,r*2.4,r*2.35,.071,.25,coal)
  for(const [z,radius,depth,c] of [[.25,1,.29,iron],[.394,.935,.042,steel],[.42,.871,.035,coal]]){
    f.beam([u,y,z-depth/2],[u,y,z+depth/2],radius*r,c,'trim',n,true)
  }
  for(let j=0;j<n;j++){
    const a=tau*j/n
    const x=l=>u+l*r*Math.cos(a), yy=l=>y+l*r*Math.sin(a)
    f.beam([x(.24),yy(.24),.45],[u+r*.81*Math.cos(a+.28),y+r*.81*Math.sin(a+.28),.45],r*.057,j%2===0?iron:dark,'trim',4)
    if(!low&&j%2===0)f.beam([x(.906),yy(.906),.417],[x(.906),yy(.906),.439],.029,dark,'trim',6,true)
  }
  f.beam([u,y,.43],[u,y,.58],r*.26,steel,'trim',n,true)
  f.beam([u,y,.581],[u,y,.59],r*.18,coal,'trim',n,true)
  f.beam([u,y,.592],[u,y,.594],r*.13,amber,'light',n,true)
  f.halo(u,y,.61,r*.9,amber,.13)
}

function roof(f,x,z,w,d,h,id,low) {
  const span=Math.min(w*.74,6)
  f.box(0,h+.21,0,span,.42,Math.min(d*.7,3.5),coal,'hull',true)
  f.box(0,h+.45,0,span+.17,.115,Math.min(d*.68,3.47),iron,'trim',true)
  const size=Math.min(span*.28,d*.29,1.16)
  for(const s of signs){
    const u=s*span*.244
    for(const [top,radius,c] of [[.67,1.13,graphiteColor(2)],[1.11,.92,iron],[1.24,1,steel],[1.3,.83,coal]]) {
      f.beam([u,h+top-.42,0],[u,h+top,0],radius*size,c,'hull',low?8:16,true)
    }
    for(let j=-3;j<=3;j++) f.box(u,h+1.33,j*size*.207,size*(1.64-.091*j*j),.058,.066,iron,'trim',true)
  }
  if(id%3!==0)return
  const u=(x>0?1:-1)*(w*.5-.54),v=(z>0?1:-1)*(d*.5-.62),rise=2.9+(id%4)*.56
  f.box(u,h+.5,v,.47,1,.47,graphiteColor(1),'hull',true)
  f.beam([u,h+.88,v],[u,h+rise,v],.075,bright,'trim',8,true)
  for(const s of signs){
    f.beam([u+s*.87,h+.02,v],[u,h+1.84,v],.036,steel,'trim',5)
    f.box(u,h+rise-.635,v+s*.29,.092,.72,.092,iron,'trim',true)
  }
  f.box(u,h+rise-.74,v,.098,.088,.63,steel,'trim',true)
  f.box(u,h+rise,v,.137,.18,.137,red,'light',true)
  f.halo(u,h+rise,v,.62,red,.22)
}

function canopy(f,x,y,w,color,low) {
  f.box(x,y,.48,w,.16,.946,coal,'hull',true)
  f.box(x,y-.053,.937,w,.142,.097,steel,'trim',true)
  f.glow(x,y-.06,.989,w*.78,.053,color,3.6)
  for(const s of signs){
    const u=x+s*(w*.5-.15)
    f.beam([u,y+.54,.091],[u,y+.06,.842],.074,iron,'trim',4)
    f.box(u,y+.44,.139,.12,.32,.127,steel,'trim')
    if(!low)f.beam([u,y+.344,.172],[u,y+.05,.617],.038,bright,'trim',6)
  }
}

export function pressureSystems(dock,boxes) {
  const {low}=dock
  for(const [n,b] of boxes.entries()){
    dock.locate(b.x,b.z)
    if(b.kind==='house'){
      const f=dock.frame(b.x,b.z+b.d/2)
      const facing=dock.frame(b.x,b.z-b.d/2,0,-1)
      const height=b.h
      if(b.w>4.5&&b.d>3.1)roof(dock.frame(b.x,b.z),b.x,b.z,b.w,b.d,height,n,low)
      if(height>5.65&&b.w>4.2){
        mains(f,-b.w*.5+.226,b.w*.5-.226,height-.93,low,height>7.3?3:2)
        if(n%3===2)mains(facing,-b.w*.46,b.w*.46,height-.93,low)
      }
      if(n%2===0&&b.w>4.1)canopy(f,0,3.42,Math.min(3.53,b.w*.66),n%4===0?blue:white,low)
      if(b.h>6.6&&b.d>4.7){
        const side=dock.frame(b.x+b.w/2,b.z,1,0)
        turbine(side,0,5.67,.68,low)
      }
      if(!low&&b.d>5.5){
        const side=dock.frame(b.x-b.w/2,b.z,-1,0)
        mains(side,-b.d*.46,b.d*.46,3.48,low)
      }
    }
    if(b.kind==='cargo'){
      for(const s of signs){
        const f=dock.frame(b.x,b.z+s*b.d*.5,0,s)
        for(const k of signs){
          const x=k*(b.w*.5-.177)
          for(const h of [.18,b.h-.18]){
            f.box(x,h,.153,.21,.187,.094,steel,'trim')
            f.panel(x,h,.202,.102,.054,coal)
          }
          f.box(x,b.h*.5,.151,.061,b.h-.22,.059,iron,'trim')
          if(!low)f.glow(x,b.h-.13,.205,.071,.021,k<0?amber:blue,1.41)
        }
      }
    }
  }
  for(const [x,z,side,h] of [[-4.34,22,-1,8.25],[4.34,23.5,1,6.6],[-12.31,25,-1,6.1],[14.34,25,1,4.6]]){
    dock.locate(x,z)
    buttress(dock.frame(x,z-.092),0,h,side)
  }
  for(const [i,[x,z]] of [[-5.15,22],[10.5,23.5],[-20,-18.5],[18.24,-20]].entries()){
    dock.locate(x,z)
    valve(dock.frame(x,z-.102),0,low,i)
  }
  dock.locate(-8,22)
  const port=dock.frame(-8,22)
  turbine(port,-1.16,5.94,.92,low)
  turbine(port,.98,5.94,.92,low)
  for(const x of [-3.16,3.16]){
    pipe(port,[x,3.36,.17],[x,7.87,.17],.111,bronze,low)
    for(const h of [3.57,4.66,6.86,7.81])collar(port,[x,h,.17],1,.144,.125,iron,low)
  }
  dock.locate(9,23.5)
  const star=dock.frame(9,23.5)
  star.plate(.93,5.005,.145,5.25,1.04,.154,.12,coal)
  star.decal('flight',.93,5.005,.305,4.96,.84)
  star.glow(.93,5.548,.313,5.11,.038,amber,3.6)
  for(const s of signs){
    const routes=dock.frame(s>0?14.95:-17.08,25)
    routes.box(0,3.92,.13,3.39,1.042,.25,coal)
    routes.decal(s<0?'Avia':'Bvia',0,3.92,.26,3.14,.859)
  }
  const line=dock.frame(0,0)
  /** @type {Array<[number[],number[],number]>} */
  const feedLines=[
    [[-19.3,6.07,21.1],[-30,4.58,18],.94],
    [[-12.6,6.21,16.68],[-13.4,7.57,6.42],1.61],
    [[12.6,6.38,17.2],[15.68,5.28,4.8],1.19],
    [[16,5.19,2.1],[21.51,6.12,6.38],.94],
    [[-9.4,7.52,-2.86],[-6.42,5.24,-6.3],1.13],
    [[-19.68,6.17,-19.3],[-15.72,4.57,-13.45],.82],
    [[9.36,8.58,-12.78],[16.99,7.22,-21.51],1.38],
  ]
  for(const [a,b,sag] of feedLines){
    dock.locate(a[0],a[2])
    cable(line,a,b,sag,.048,coal,low)
    cable(line,axis(0,.14,a),axis(0,.18,b),sag+.29,.031,steel,low)
    if(!low)cable(line,axis(2,.27,a),axis(2,.28,b),sag+.11,.023,bronze,low)
  }
}

// A small bank of asynchronous facade beacons without per-lamp frame work.
export function activeMarkers(group) {
  const geometry=new THREE.BufferGeometry(),points=[],colors=[],phases=[]
  for(const [i,b] of beaconLocations().entries()){
    const c=new THREE.Color(i%3===0?amber:blue)
    colors.push(c.r,c.g,c.b);points.push(...b);phases.push(i*2.23)
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('phase',new THREE.Float32BufferAttribute(phases,1))
  const mat=new THREE.ShaderMaterial({
    uniforms:{clock:{value:0}},vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float phase;uniform float clock;varying vec3 light;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);
      light=color*(.25+.75*pow(.5+.5*sin(clock*2.2+phase),4.));
      gl_PointSize=clamp(72./max(.01,-p.z),2.,21.);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying vec3 light;void main(){
      float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(light,1.-smoothstep(.3,1.,d));
      #include <colorspace_fragment>
    }`
  })
  const mesh=new THREE.Points(geometry,mat)
  mesh.name='Carrier / running lights';mesh.frustumCulled=false
  mesh.userData.skipDeckReflection=true
  group.add(mesh)
  return t=>{mat.uniforms.clock.value=t}
}

function beaconLocations() {
  const markers=[]
  for(const s of signs){
    for(let i=0;i<7;i++)markers.push([s*(2.57+.172*i),3.705,21.745])
    for(let i=0;i<4;i++)markers.push([s*3.86,4.86+.26*i,21.64])
  }
  return markers
}
