// Elliptical sweeps let the carbon wing, the round backstay and the grip
// all share the shell's one material. The end faces land inside collars.
const ink=0x1a1b23,carbon=0x33343c,steel=0xaeafb1,white=0xfff3d9,bronze=0x9b7040
const tau=Math.PI*2
function spar(f,a,b,r,col,n=6,depth=r,tip=1){
  const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
  const d=Math.hypot(dx,dz),len=Math.hypot(d,dy)
  const ux=dz/d,uz=-dx/d
  const point=(p,t,k)=>{
    const h=Math.sin(t)*depth*k,v=Math.cos(t)*r*k
    return f.p(p[0]+ux*h-v*dx*dy/(d*len),p[1]+v*d/len,p[2]+uz*h-v*dz*dy/(d*len))
  }
  let u=point(a,0,1),v=point(b,0,tip)
  for(let j=1;j<=n;j++){
    const p=point(a,tau*j/n,1),q=point(b,tau*j/n,tip)
    f.quad('enamel',col,u,v,q,p)
    u=p;v=q
  }
}

export function wing(f,z,s,pin,height,low,paint){
  const out=pin*s
  // A fairing over the wing root, a swept carbon wing with a polished
  // leading edge and a tensioned tubular return on the stern side.
  f.box(.29*s,.218,z+.487,.091,.045,.133,ink,'enamel')
  spar(f,[s*.282,.225,z+.503],[out,height-.066,z],.032,carbon,low?4:8,.084,.58)
  spar(f,[s*.281,.233,z+.568],[out,height-.062,z+.034],.010,steel,low?3:5)
  spar(f,[s*.286,.212,z-.39],[out,height-.071,z],.017,steel,low?4:6,.017,.79)
  if(!low){
    f.box(s*.301,.212,z-.382,.066,.033,.092,carbon,'enamel')
    spar(f,[s*.636,.274,z-.122],[out,height-.068,z],.019,ink)
    spar(f,[s*.343,.242,z+.445],[s*.421,.253,z+.369],.033,paint,8,.081,.87)
    for(const i of [-1,1])f.pipe(s*.282,.252,z+.487+i*.045,.01,.009,white,'enamel',6)
  }
  f.pipe(out,height-.068,z,.039,.038,steel,'enamel',6)
  f.pipe(out,height-.044,z,.045,.022,paint,'enamel',6)
  f.pipe(out,height,z,.035,.091,ink,'enamel',low?5:8)
  f.pipe(out,height+.052,z,.035,.017,steel,'enamel',6)
  if(!low)f.pipe(out,height+.068,z,.019,.018,bronze,'enamel',6)
}

export function stretchers(f,z,low){
  f.box(0,.122,z-.471,.476,.079,.026,ink,'enamel')
  f.box(0,.142,z-.464,.466,.016,.055,steel,'enamel')
  for(const s of [-1,1]){
    // The coxless eight in motion supplies its own sliding seat and feet.
    f.box(s*.087,.118,z+.213,.036,.048,.866,carbon,'enamel')
    f.box(s*.087,.145,z+.213,.023,.014,.864,steel,'enamel')
    f.box(s*.096,.125,z-.322,.128,.032,.235,ink,'enamel')
    if(!low){
      f.box(s*.087,.153,z+.213,.007,.003,.835,0x616367,'enamel')
      f.box(s*.087,.136,z+.658,.051,.041,.033,ink,'enamel')
      f.box(s*.097,.164,z-.419,.137,.024,.054,0x8b6b46,'enamel')
    }
  }
}

function shoe(f,z,s,low){
  const x=.095*s
  // The toe rests on the inclined plate. The heel is free to lift.
  const profile=[[-.46,.169,.037],[-.413,.203,.057],[-.308,.193,.055],[-.218,.152,.039]]
  for(let i=1;i<profile.length;i++){
    const [a,y,w]=profile[i-1],[b,h,d]=profile[i]
    const p=(o,v,t)=>f.p(x+o,v,z+t)
    f.quad('enamel',i===3?ink:white,p(-w,y,a),p(-d,h,b),p(d,h,b),p(w,y,a))
    for(const j of [-1,1])f.quad('enamel',0xb4a695,p(j*w,y,a),p(j*d,h,b),p(j*d,.127,b),p(j*w,.127,a))
  }
  f.box(x,.199,z-.353,.124,.013,.042,ink,'enamel')
  if(!low)f.box(x,.211,z-.349,.069,.012,.021,0xc7a15f,'enamel')
}

export function seat(f,z,low){
  f.box(0,.161,z+.371,.244,.034,.173,carbon,'enamel')
  const points=[[-.158,.235],[-.124,.202],[-.054,.19],[0,.215],[.054,.19],[.124,.202],[.158,.235]]
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i]
    const a=.121-.022*(1-Math.abs(x)/.16),b=.121-.022*(1-Math.abs(u)/.16)
    const p=(j,h,d)=>f.p(j,h,z+.371+d)
    f.quad('enamel',0x4a3530,p(x,y,-a),p(x,y,a),p(u,v,b),p(u,v,-b))
    for(const s of [-1,1])f.quad('enamel',ink,p(x,y,s*a),p(u,v,s*b),p(u,.167,s*.09),p(x,.167,s*.09))
  }
  for(const s of [-1,1]){
    f.box(s*.149,.202,z+.371,.017,.055,.234,ink,'enamel')
    if(!low)f.pipe(s*.079,.196,z+.372,.03,.013,ink,'enamel',8)
    shoe(f,z,s,low)
  }
}

// Carbon sweep oars are stowed in pairs, feathered so that the blades
// nest over each other. Each pair spans just under three rowing stations.
export function stowed(f,z,s,low,blade,trim){
  const x=s*.222,y=.262
  const point=(d,h=0)=>[x,y+h,z+d]
  spar(f,point(-1.73),point(-1.38),.023,0x98502d,5)
  spar(f,point(-1.39),point(1.45),.026,ink,low?4:6,.026,.66)
  spar(f,point(-.781),point(-.385),.032,trim,5)
  spar(f,point(-.599),point(-.551),.047,ink,5)
  for(const d of [-1.17,.64])f.box(x,.23,z+d,.08,.11,.047,carbon,'enamel')
  const stations=[[1.377,.012,0],[1.456,.079,.013],[1.63,.099,.018],[1.69,.102,.016],[1.874,.108,-.005]]
  for(let i=1;i<stations.length;i++){
    const [a,r,h]=stations[i-1],[b,k,l]=stations[i]
    const p=(u,t,d)=>f.p(x+u,y+t,z+d)
    for(const j of [-1,1])f.quad('enamel',i===3?trim:blade,p(0,h+.012,a),p(r*j,h,a),p(k*j,l,b),p(0,l+.012,b))
  }
  if(!low)spar(f,point(1.36,.008),point(1.742,.019),.013,steel,4,.013,.28)
}

export function ties(f,x,low,trim){
  // Each line clears the gunwale and sags toward an eye at the pier.
  for(const s of [-1,1]){
    const edge=Math.abs(x)===9
    const d=edge?-Math.sign(x):0
    const end=edge?7.85:x>18?9:s>0?13:14
    const a=[.084*d,.26,s*7.48],b=[3*d,.467,s*end]
    const n=low?4:8
    let prev=a
    for(let i=1;i<=n;i++){
      const t=i/n
      const p=b.map((v,j)=>a[j]+(v-a[j])*t)
      p[1]-=.76*t*(1-t)
      spar(f,prev,p,.012,0xb49f76,low?3:5)
      prev=p
    }
    f.box(.084*d,.26,s*7.48,.069,.028,.131,steel,'enamel')
    if(!low&&edge){
      const z=s*5.93
      f.pipe(d*.394,.106,z,.075,.257,white,'enamel',10)
      for(const k of [-1,1])f.pipe(d*.394,.11+k*.12,z,.077,.035,trim,'enamel',10)
      spar(f,[d*.394,.243,z],[d*.214,.23,z+.158],.008,steel,4)
    }
  }
}
