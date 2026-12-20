const cream=0xe8c694,brass=0xd7a54d,milk=0xfff5d2,bronze=0x926c39
const iron=0x474142,oak=0x804925,coal=0x201c1a,rubber=0x161719
const sides=[-1,1]

// Revolve a short profile toward the viewer. A bright lens sits behind
// the raised cast rim. The wheel bosses share the same local coordinates.
function bezel(f,u,y,v,rows,n){
  const point=(k,j)=>{
    const [r,d]=rows[k],a=j*Math.PI*2/n
    return f.p(u+r*Math.cos(a),y+r*Math.sin(a),v+d)
  }
  for(let k=1;k<rows.length;k++){
    const [, ,tint,surface]=rows[k]
    for(let j=0;j<n;j++){
      f.quad(surface||'steel',tint,point(k-1,j),point(k-1,j+1),point(k,j+1),point(k,j))
    }
  }
}

function trucks(side,t,low){
  const u=t*3.11
  side.box(u,.513,-.26,1.93,.43,.333,iron)
  for(const k of sides){
    const x=u+k*.524
    bezel(side,x,.376,-.196,[[.364,0],[.376,.101,rubber],[.266,.112,iron],
      [.221,.108,coal],[.127,.134,iron],[.001,.142,bronze]],low?9:15)
    side.box(x,.38,-.023,.205,.217,.112,iron)
  }
  side.box(u,.423,-.033,.92,.088,.109,iron)
  side.box(u,.337,-.018,.71,.031,.098,bronze)
  if(!low)for(let j=-2;j<=2;j++){
    side.face(u+j*.112,.56,.015,.071,.141,brass,'trim')
  }
}

function end(f,tint,uv,california,low){
  const roll=(u,y,offset=0)=>f.p(u,y,-.312*Math.pow(Math.abs(u)/1.322,2.36)+offset)
  for(const [y,h,delta,color] of [
    [.458,.21,0,iron],[.65,.084,.016,cream],[.732,.754,-.032,tint],
    [.763,.032,.009,brass],[1.395,.032,.003,brass],[1.458,.088,.006,cream]
  ]){
    for(let j=0;j<10;j++){
      const l=(j-5)*.264,r=l+.264
      f.quad('steel',color,roll(l,y,delta),roll(r,y,delta),roll(r,y+h,delta),roll(l,y+h,delta))
    }
  }
  f.box(0,2.08,-.318,2.518,1.17,.181,oak,'wood')
  for(let j=-1;j<=1;j++){
    const u=j*.815
    f.face(u,2.087,-.219,.762,1.073,coal,'trim')
    f.face(u,2.087,-.211,.674,.986,0xcdb693,'cab',uv['vehicle'+(5+j)])
    for(const s of sides)f.box(u+s*.38,2.07,-.182,.066,1.143,.171,cream,'trim')
    f.box(u,2.337,-.178,.713,.047,.081,oak)
    f.box(u,1.578,-.183,.747,.034,.071,brass)
    if(!j){
      f.beam(.178,1.607,-.064,1.96,-.128,.022,.041,coal)
      f.beam(-.131,1.762,.036,2.197,-.113,.031,.019,coal)
    }
  }
  f.box(0,1.531,-.117,2.566,.086,.227,oak,'wood')
  f.box(0,2.746,-.097,2.611,.205,.21,tint)
  f.box(0,2.783,-.036,1.98,.437,.147,coal)
  f.face(0,2.783,.042,1.873,.369,milk,california?'district':'neon',california?uv.downtown14:uv.shop14)
  f.box(0,3.018,.01,2.047,.036,.197,brass,'trim')
  f.box(0,2.548,-.011,1.98,.032,.144,bronze,'trim')
  bezel(f,0,1.128,-.059,[
    [.238,0],[.248,.117,coal],[.222,.152,brass],[.196,.164,bronze],
    [.166,.169,cream],[.097,.197,0xffc477,'light'],[.001,.207,milk,'light']
  ],low?12:24)
  if(!low)for(let j=-4;j<=4;j++){
    const u=j*.036,h=Math.sqrt(.168*.168-u*u)
    f.face(u,1.128,.154,.004,h*1.98,0xac7f44,'trim')
  }
  for(const s of sides){
    f.box(s*1.282,2.119,-.282,.108,1.562,.128,cream)
    f.pipe(s*1.272,1.591,-.026,.029,2.416,brass,'trim',6)
    for(const y of [.51,.88,1.467,2.734])f.box(s*1.275,y,-.121,.093,.082,.309,bronze)
    f.beam(s*.91,2.65,s*1.261,2.357,-.152,.095,.071,cream,'trim')
    const center=s*.728
    const medallion=(dx,dy)=>roll(center+dx*.194,1.102+dy*.194,-.004)
    f.quad('route',milk,medallion(-1,-1),medallion(1,-1),medallion(1,1),medallion(-1,1),
      california?uv.vehicle11:uv.vehicle12)
    if(!low)bezel(f,s*1.101,1.094,-.231,[[.089,0],[.084,.087,bronze],[.061,.089,coal],[.001,.11,0xb92f17,'light']],14)
    f.box(s*.977,.545,-.039,.238,.138,.202,coal)
  }
  // Slotted track guard and a split bumper keep the end silhouette open.
  f.box(0,.298,-.062,2.257,.369,.148,coal)
  f.box(0,.116,.037,2.37,.067,.125,iron)
  for(let k=-7;k<=7;k++)f.face(k*.14,.308,.024,.051,.288,0x62564d,'trim')
  f.box(0,.48,.074,.286,.176,.164,rubber)
  f.face(0,.481,.16,.169,.078,iron,'trim')
}

function roof(f,w,d,tint,low){
  const r=w*.5+.083, half=d*.5+.067
  const n=low?6:10
  const top=t=>3.083+.253*Math.sin(Math.PI*t)
  for(let j=0;j<n;j++){
    const a=j/n,b=(j+1)/n
    const at=(x,s)=>f.p((2*x-1)*r,top(x),s*half)
    f.quad('steel',0x64544b,at(a,1),at(b,1),at(b,-1),at(a,-1))
    for(const s of sides){
      const x=s<0?b:a,y=s<0?a:b
      f.quad('shell',tint,f.p((2*x-1)*r,2.961,s*half),
        f.p((2*y-1)*r,2.961,s*half),at(y,s),at(x,s))
    }
  }
  f.box(0,2.882,0,w+.056,.121,d+.01,cream,'wood')
  f.box(0,2.993,0,w+.216,.143,d+.148,tint,'shell')
  f.box(0,3.331,0,w-.857,.172,d-1.35,0x4a3630,'shell')
  f.box(0,3.445,0,w-.741,.068,d-1.215,bronze)
  for(const s of sides)for(let i=-5;i<=5;i++) {
    f.box(s*.936,3.341,i*.693,.021,.094,.594,i%3?0x362d28:0x876541,'trim')
  }
}

export function tram(kit,b,uv,low,california=false) {
  const {x,z,w,d}=b
  const f=kit.frame(x,z)
  const tint=california?0x1d483c:0x832518
  f.box(0,.529,0,w-.29,.683,d-.79,coal)
  f.box(0,1.058,0,w-.092,.937,d-.673,tint,'shell')
  f.box(0,2.11,0,w-.35,1.343,d-.781,oak,'wood')
  f.box(0,2.765,0,w-.09,.197,d-.591,bronze)
  roof(f,w,d,tint,low)
  for(const s of sides){
    const side=kit.frame(x+s*w*.5,z,s,0)
    side.box(0,.671,0,d-.629,.134,.135,coal)
    side.box(0,.802,0,d-.581,.078,.11,bronze)
    for(const y of [.907,1.469,2.596,2.847])side.box(0,y,-.007,d-.562,.066,.098,cream)
    for(let i=-5;i<=5;i++){
      const u=i*.816,door=Math.abs(i)===5
      side.box(u-.402,2.085,-.085,.076,1.1,.135,oak,'wood')
      side.face(u,2.081,-.071,.721,.913,0xe0daca,'cab',uv['vehicle'+((i+12)%4)])
      side.box(u,2.345,-.055,.736,.056,.065,bronze,'trim')
      side.face(u,1.194,-.029,.726,.381,tint,'trim')
      if(!low)for(let k=-3;k<=3;k++)side.face(u+k*.093,1.194,-.023,.018,.344,0x47211a,'trim')
      if(door)side.face(u,1.937,-.05,.259,.284,milk,'route',uv.vehicle13)
    }
    side.box(0,1.185,.004,3.014,.497,.071,brass,'trim')
    side.face(0,1.187,.043,2.956,.459,milk,'paint',uv.shop15)
    for(const t of sides){
      side.face(t*2.723,1.181,.013,1.221,.392,milk,'route',california?uv.vehicle15:uv.vehicle14)
      side.box(t*4.131,.381,.027,1.106,.079,.247,coal)
      side.box(t*4.131,.414,.125,1.104,.034,.037,cream,'trim')
      for(const a of [3.652,4.507]){
        side.pipe(t*a,1.626,.098,.035,2.526,cream,'trim',7)
        for(const y of [.638,1.472,2.828])side.box(t*a,y,.052,.091,.091,.186,bronze)
      }
      trucks(side,t,low)
    }
    end(kit.frame(x,z+s*d*.5,0,s),tint,uv,california,low)
  }
}
