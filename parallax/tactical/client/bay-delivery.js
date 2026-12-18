// The vans have a closed cargo cell behind an independently profiled cab.
// Coordinates run from the tail (-z) to the front bumper (+z).
const trim=0x3e4041, dark=0x1a1918, wheel=0x242323
const alloy=0xbab8ad, milk=0xffedcc, gold=0xdd8c32, red=0xbe3821

function lathe(f,u,y,profile,low) {
  const n=low?14:24
  function point(i,k) {
    const [r,z]=profile[k],a=i*2*Math.PI/n
    return f.p(u+r*Math.cos(a),y+r*Math.sin(a),z)
  }
  for(let k=0;k<profile.length-1;k++){
    for(let i=0;i<n;i++){
      f.quad('steel',profile[k][2],point(i,k),point(i+1,k),point(i+1,k+1),point(i,k+1))
    }
  }
}

function tire(f,u,low) {
  const y=.387
  lathe(f,u,y,[
    [.001,-.148,dark],[.334,-.148,wheel],[.381,-.102,dark],[.392,.061,wheel],
    [.378,.091,0x302e2c],[.33,.113,wheel],[.251,.119,trim],[.242,.119,alloy],
    [.217,.115,0x77766f],[.188,.091,dark],[.159,.102,alloy],[.094,.117,trim],
    [.072,.124,alloy],[.001,.124,alloy]
  ],low)
  for(let j=0;j<12;j++){
    const a=2*Math.PI*j/12
    f.beam(u+.088*Math.cos(a),y+.088*Math.sin(a),
      u+.214*Math.cos(a+.14),y+.214*Math.sin(a+.14),.119,.031,.016,alloy,'trim')
    if(!low&&j%2===0)f.box(u+.11*Math.cos(a),y+.11*Math.sin(a),.136,.023,.023,.018,dark,'trim')
  }
  for(let j=0;j<14;j++) {
    const a=j*Math.PI/14,c=(j+1)*Math.PI/14
    const v=(t,r,d)=>f.p(u+r*Math.cos(t),y+r*Math.sin(t),d)
    f.quad('steel',trim,v(a,.49,.054),v(c,.49,.054),v(c,.441,.091),v(a,.441,.091))
    f.quad('trim',dark,v(a,.441,.091),v(c,.441,.091),v(c,.441,.003),v(a,.441,.003))
  }
}

function cab(f,uv,paint) {
  const p=f.p
  // Swept windscreen with compression seal and raised quarter lights.
  for(const {w,z,top,surface,tint} of [
    {w:.934,z:2.02,top:1.45,surface:'steel',tint:dark},
    {w:.863,z:2.051,top:1.513,surface:'glass',tint:0x94b2bd}
  ]){
    const y=surface==='steel'?1.18:1.24
    const v=surface==='steel'?2.104:2.037
    f.quad(surface,tint,p(-w,y,z),p(w,y,z),p(w-.066,v,top),
      p(-w+.066,v,top),surface==='glass'?uv.room7.map((a,i)=>i%2?a:-a):null)
  }
  for(const s of [-1,1]) {
    f.box(.903*s,1.57,1.416,.058,1.03,.112,paint)
    f.beam(-.82*s,1.296,-.21*s,1.342,2.042,.025,.024,dark,'trim')
    f.box(s*.57,1.293,2.047,.659,.028,.052,dark,'trim')
  }
  f.quad('steel',paint,p(-.882,1.04,2.425),p(.882,1.04,2.425),p(.902,1.197,1.981),p(-.902,1.197,1.981))
  // Upper grille, polished horizontal bars, recessed number plate.
  f.box(0,.77,2.416,1.873,.536,.052,paint)
  f.box(0,.843,2.45,1.068,.338,.033,dark)
  for(let i=0;i<6;i++)f.box(0,.706+i*.054,2.481,1.034-.023*i,.017,.022,i===4?alloy:trim,'trim')
  lathe(f,0,.873,[[.091,2.479,alloy],[.078,2.493,trim],[.001,2.51,alloy]],true)
  for(const s of [-1,1]) {
    f.box(.742*s,.895,2.453,.39,.255,.04,dark)
    f.box(.718*s,.92,2.478,.292,.143,.011,alloy)
    f.box(.718*s,.951,2.489,.266,.033,.015,milk,'light')
    f.box(.869*s,.898,2.477,.051,.144,.02,gold,'light')
    f.box(.718*s,.82,2.484,.293,.022,.018,alloy)
    for(let j=0;j<9;j++)f.face((.61+.028*j)*s,.905,2.484,.014,.051,0xe4ded1,'trim')
  }
  f.box(0,.473,2.446,1.847,.303,.202,trim)
  f.box(0,.358,2.52,1.54,.162,.039,dark)
  f.box(0,.495,2.553,.548,.183,.014,dark)
  f.face(0,.495,2.565,.503,.15,0xf1ebd3,'paint',uv.plate)
  for(const s of [-1,1]) {
    f.box(.745*s,.474,2.553,.244,.123,.028,dark)
    f.box(.764*s,.486,2.577,.118,.052,.022,alloy)
    f.box(.913*s,.475,2.377,.161,.29,.216,trim)
  }
}

function sidePanel(f,s,uv,paint,tone,low) {
  const p=f.p
  const doors=[.367,-1.874]
  for(const u of doors) {
    f.box(-s*u,1.197,.012,.018,1.514,.019,trim,'trim')
    f.box(-s*u,1.921,.014,.053,.017,.024,alloy,'trim')
  }
  for(const u of [.66,-.02]) {
    f.box(-s*u,1.061,.028,.24,.081,.039,trim)
    f.box(-s*u,1.085,.052,.185,.023,.026,alloy,'trim')
  }
  const tint=0x9bafa9
  // Side glass follows the identical raked profile as the windscreen.
  const glass=[p(-.523*s,1.226,.023),p(-1.927*s,1.226,.023),
    p(-1.382*s,2.035,.023),p(-.523*s,2.035,.023)]
  if(s>0)glass.reverse()
  f.quad('glass',tint,...glass,uv.room7)
  f.beam(-s*1.97,1.211,-s*1.42,2.064,.036,.092,.049,paint)
  f.beam(-s*1.77,1.22,-s*1.272,2.055,.044,.037,.036,dark,'trim')
  f.box(-s*.489,1.64,.055,.061,.844,.039,trim)
  f.box(-s*1.15,1.235,.057,1.41,.042,.074,trim)
  f.box(-s*1.672,1.374,.135,.102,.061,.213,dark)
  f.box(-s*1.65,1.47,.221,.142,.278,.128,trim)
  f.box(-s*1.613,1.49,.225,.117,.209,.109,alloy,'trim')
  f.box(.717*s,1.588,.018,2.02,.755,.028,paint)
  f.box(.717*s,1.211,.017,2.063,.038,.047,trim)
  f.face(.717*s,1.617,.034,1.94,.432,0xfff4e0,'paint',uv['shop'+(tone+7)])
  f.face(.717*s,1.325,.034,1.41,.016,alloy,'trim')
  f.box(0,.945,.034,4.48,.072,.043,trim)
  f.box(.023,.441,.021,1.92,.136,.131,dark)
  f.box(2.207*s,.594,.064,.298,.134,.081,dark)
  f.box(2.233*s,.723,.067,.226,.038,.074,gold)
  f.box(-2.151*s,.786,.071,.15,.054,.039,gold)
  for(const t of [-1,1])tire(f,1.587*t,low)
  if(!low)for(let k=0;k<3;k++)f.box((-1.21+k*.16)*s,.421,.086,.079,.031,.023,alloy,'trim')
}

export function delivery(kit,b,uv,low) {
  const {x,z,h,tone}=b
  const paint=[0xc4c9c2,0x608086,0xc6995b][tone], f=kit.frame(x,z)
  // Each row gives height, half-width and the front/rear profile.
  const rows=[
    [.328,.875,2.343,-2.327],[.563,.954,2.411,-2.425],
    [.994,.947,2.417,-2.442],[1.19,.94,2.021,-2.462],
    [2.105,.884,1.408,-2.427],[2.197,.853,1.292,-2.37],
    [h,.754,1.153,-2.263]
  ]
  function ring(row) {
    const [y,w,z,b]=row
    const d=.085
    return [[-w+d,z],[w-d,z],[w,z-d],[w,b+d],[w-d,b],[-w+d,b],[-w,b+d],[-w,z-d]]
      .map(([x,t])=>f.p(x,y,t))
  }
  for(let i=1;i<rows.length;i++){
    const from=ring(rows[i-1]),to=ring(rows[i])
    for(let j=0;j<8;j++){
      const k=(j+1)%8
      f.quad('steel',i===1?trim:paint,from[j],from[k],to[k],to[j])
    }
  }
  f.box(0,h-.033,-.55,1.53,.074,3.43,paint,'shell')
  f.box(0,.347,0,1.63,.278,4.42,dark)
  cab(f,uv,paint)
  const rear=kit.frame(x,z-2.465,0,-1)
  for(const s of [-1,1]){
    sidePanel(kit.frame(x+s*.948,z,s,0),s,uv,paint,tone,low)
    rear.box(.421*s,1.347,.004,.819,1.539,.04,paint)
    rear.box(.304*s,1.025,.036,.211,.051,.048,dark)
    rear.box(.882*s,1.06,.023,.109,.671,.089,trim)
    rear.face(.891*s,1.145,.071,.093,.382,red,'light')
    rear.face(.891*s,.885,.071,.093,.082,creamTint,'trim')
    rear.face(.415*s,1.706,.029,.666,.513,0x77868a,'glass',uv.room7)
    for(const t of [.735,1.923])rear.box(.79*s,t,.036,.117,.073,.032,trim)
    f.box(s*.56,h+.051,-.59,.048,.119,2.82,trim)
    f.box(0,h+.116,s*1.086-.63,1.73,.069,.093,dark)
  }
  rear.box(0,.485,.042,1.847,.212,.103,dark)
  rear.face(0,.598,.107,.376,.177,milk,'paint',uv.plate)
  if(tone===1) {
    for(const s of [-1,1])f.box(s*.177,h+.197,-.48,.046,.076,3.24,alloy)
    for(let j=0;j<9;j++)f.box(0,h+.204,.84-j*.33,.318,.047,.039,ironTint)
  }
}
const creamTint=0xddd9d1, ironTint=0x434842
