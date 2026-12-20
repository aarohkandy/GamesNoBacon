import * as T from 'three'
import { cold, gold, iron, ivory, ochre, oxide, seeded } from './quays-craft.js'

const sides = [-1,1], half = Math.PI*.5, seaGreen = 0x315857

function crate(b,x,y,z,w,d,h) {
  for (const side of sides) {
    for(let i=0;i<3;i++){
      const level=y+h*(i+.5)/3
      b.box('timber',ivory,x,level,z+side*d*.5,w,h*.283,.028)
      b.box('timber',0xc2af91,x+side*w*.5,level,z,.03,h*.283,d)
    }
    for(const end of sides)b.box('timber',0xb18861,x+side*(w*.5-.04),y+h*.5,z+end*(d*.5-.04),.065,h,.058)
  }
  b.box('timber',0xb3a488,x,y+.035,z,w,.062,d)
}

function fishStall(b,x,z,route) {
  const {box,post,ball,rod,shade}=b, rnd=seeded(7300)
  shade(x,z,2.3,3.82)
  box('timber',ivory,x,.86,z,1.24,.124,2.94)
  for(const end of sides)for(const side of sides){
    box('timber',ivory,x+.52*end,.435,z+1.31*side,.115,.87,.14)
    box('iron',iron,x+.52*end,.13,z+1.31*side,.132,.22,.157)
  }
  for(let i=0;i<3;i++)box('timber',0xd3b98e,x-.542,.27+i*.204,z,.08,.17,2.66)
  box('paint',seaGreen,x-.646,.842,z,.064,.179,2.95)
  b.sign(route.tray,x-.682,.844,z,1.08,.155,-half,true)
  for(let i=-1;i<=1;i++){
    const center=z+i*.912
    crate(b,x,.922,center,.995,.838,.255)
    if(route.kind==='market'){
      for(let j=0;j<6;j++){
        const zz=center+(j-2.5)*.119
        const xx=x+.097*rnd()
        ball('paint',0xa0b9af,xx,1.088,zz,.32,.094,.064)
        ball('iron',0x587679,xx,1.142,zz,.284,.055,.063)
        ball('iron',iron,xx-.271,1.143,zz,.018)
        for (const dir of sides)box('iron',0x6e8383,xx+.32,1.143,zz+dir*.027,.13,.024,.05,[0,dir*.44,0])
      }
    } else {
      for(let j=0;j<3;j++) {
        const zz=center+.232*(j-1)
        box('cloth',route.kind==='ward'?ivory:0xbb905d,x,1.18,zz,.78,.17,.203)
        for(const s of sides)box('cloth',0x60452d,x+.22*s,1.18,zz,.022,.177,.21)
      }
    }
  }
  // The scales hang just inside the edge of the striped awning.
  const sx=x-.45,sz=z+.96
  rod('iron',iron,[sx,2.49,sz],[sx,2.03,sz],.012)
  post('brass',ivory,sx,1.68,sz,.14,.073,.24,20)
  for(const a of [0,2.094,4.189])rod('iron',iron,[sx,2.03,sz],[sx+.218*Math.cos(a),1.71,sz+.218*Math.sin(a)],.007,6)
}

export function marketFront(b,route) {
  const {box,rod,post,ball,sign,shade}=b
  const rnd=seeded(7332)
  for(let i=0;i<5;i++){
    const z=8-i*4.65, height=8.4+(i%3)*1.2
    box('brick',i%2?0xf7e6dc:0xe8d9cb,8.36,height/2-1,z,6,height+2,4.61)
    for(const h of [.38,3.45,6.55,height-.14]){
      box('stone',ivory,5.24,h,z,.36,.216,4.6)
      box('iron',iron,5.091,h-.117,z,.24,.073,4.6)
    }
    for (const end of sides) {
      box('stone',0xb2b6af,5.26,1.91,z+end*2.04,.34,3.06,.27)
      // Rainwater heads into cast shoes at the base of each downpipe.
      if(end===1) {
        const dz=z+2.175
        post('iron',0x46524c,5.035,height*.5,dz,.065,height)
        for(let k=0;k<5;k++)post('brass',ivory,5.035,.28+1.81*k,dz,.077,.049)
        rod('iron',iron,[5.035,.26,dz],[4.815,.077,dz],.064)
      }
      for(const y of [1.78,5.05,7.56]){
        const dz=z+end*.96
        box('iron',iron,5.225,y,dz,.32,1.96,1.54)
        const lit = rnd()>.26 || y<2
        const light = !lit ? [.04,.07,.086] : y>3&&rnd()<.27 ? [.51,.97,1.27] : [2.35,.87+.25*rnd(),.28]
        box('window',light,5.045,y,dz,.035,1.76,1.359)
        for(const k of [-1,0,1]) {
          box('paint',iron,5.003,y,dz+.337*k,.076,1.79,.042)
          box('paint',iron,5.004,y+k*.44,dz,.068,.048,1.4)
        }
        // A few lit shelves, bottles and a blind interrupt each interior.
        const blind=rnd()*.56
        box('cloth',0x917655,5.018,y+.88-blind*.5,dz,.024,blind,1.34)
        for(let j=0;j<5;j++){
          const h=.105+rnd()*.36
          post('paint',j%2?seaGreen:0x8f4b34,4.992,y-.88+h*.5,dz+(.5-rnd())*1.15,.075,h,.048,6)
        }
        box('stone',ivory,5.038,y-.963,dz,.43,.126,1.73)
      }
    }
    box('paint',i%2?seaGreen:0x4b3028,4.933,3.052,z,.18,.66,3.96)
    sign([route.shop,'ICE  &  SALT',route.name,'PORT OFFICE','ANCHOR INN'][i],4.825,3.055,z,3.77,.59,-half)
    const cloth = i%2?seaGreen:oxide
    for(let k=0;k<14;k++){
      const dz=z+(k-6.5)*.306
      const stripe = k%2?cloth:0xd7c49a
      box('cloth',stripe,4.143,2.59,dz,1.88,.052,.305,[0,0,.158])
      box('cloth',stripe,3.22,2.367,dz,.048,.19,.305)
    }
    rod('iron',iron,[3.18,2.425,z-2.14],[3.18,2.425,z+2.14],.033)
    for (const end of sides)rod('iron',iron,[3.2,2.43,z+end*1.88],[5,1.78,z+end*1.88],.021)
    if (i===0||i===3) {
      shade(4.1,z,2.13,3.35)
      for(const side of sides) {
        crate(b,4.21,0,z+side*.64,1,.99,.57)
        crate(b,4.21,.57,z+side*.64,1,.99,.54)
        for(let j=0;j<15;j++) ball('paint',j%3?ochre:0x9a5224,4.21+(j%5-2)*.163,1.065+.07*rnd(),
          z+side*.64+(Math.floor(j/5)-1)*.206,.103,.112,.105)
      }
    }
  }
  fishStall(b,4.05,1.48,route)
}

function stationClock(b,time) {
  const x=-.11,y=4.81,z=-8.71
  for(const side of sides)b.rod('iron',iron,[x+side*.43,5.23,z],[x+side*.43,5.54,-9.07],.043)
  b.rod('iron',iron,[x,y,z-.212],[x,y,z],.715,44)
  b.rod('lit',[1.63,1.1,.55],[x,y,z],[x,y,z+.028],.639,44)
  b.add('brass',ivory,new T.TorusGeometry(.663,.04,7,44),x,y,z+.017)
  for(let i=0;i<60;i++){
    const a=Math.PI*i/30, r=i%5?.559:.51
    b.rod('iron',iron,[x+r*Math.sin(a),y+r*Math.cos(a),z+.043],
      [x+.605*Math.sin(a),y+.605*Math.cos(a),z+.043],i%5?.008:.021,5)
  }
  const [h,m]=time.split(':').map(Number)
  for(const [a,r,w] of [[Math.PI*(h+m/60)/6,.337,.033],[Math.PI*m/30,.495,.019]]) {
    b.rod('iron',iron,[x,y,z+.065],[x+r*Math.sin(a),y+r*Math.cos(a),z+.065],w)
  }
  b.ball('brass',ivory,x,y,z+.072,.061)
}

function threshold(b,route) {
  const {box,rod,post,sign}=b
  for(let j=0;j<17;j++){
    const y=.167*j,z=-9.125-.362*j
    box('paving',0xc2cbca,1.33,y-.105,z,5.82,.21,.364)
    box('iron',0x6a7573,1.33,y-.019,z+.159,5.82,.046,.055)
    if(j%2===0)for(const x of [-1.48,1.33,4.13]){
      post('iron',iron,x,y+.49,z,.036,.99)
      post('brass',ivory,x,y+.918,z,.062,.115)
    }
  }
  for(const x of [-1.48,1.33,4.13]) {
    for(const h of [.52,1.02])rod('iron',0x617171,[x,h,-9.11],[x,h+2.69,-14.95],.043)
  }
  box('stone',0xcfc9bd,1.33,2.52,-16.74,6,.5,4)
  for(const x of [-1.86,4.58]){
    box('stone',0xbab9b3,x,1.43,-11.84,.46,3.16,6)
    post('iron',seaGreen,x,2.28,-9.1,.156,4.56)
    b.ball('lit',gold,x,3.27,-8.88,.156,.257,.156)
  }
  box('paint',seaGreen,1.33,3.36,-9.15,5.98,.82,.265)
  sign(route.exit,1.33,3.36,-9,5.71,.775)
  for(const x of [-1.05,1.33,3.72]){
    box('iron',iron,x,.63,-9.07,.29,1.26,.346)
    box('brass',ivory,x,1.24,-9.07,.32,.098,.394)
  }
  function arms(open) {
    return b.assembly(open?'Hill stairs / released':'Hill stairs / latched',()=>{
      for(const x of [-1.05,1.33,3.72]){
        b.ball('lit',open?[.09,2.4,.74]:[2.8,.052,.009],x,1.077,-8.883,.046)
        if(x===1.33)continue
        const dir=x<0?1:-1
        for(const h of [.502,.865])rod('iron',0x869390,[x,h,-9.07],
          [x+dir*(open?.28:1.86),h,-9.07-(open?1.87:0)],.036)
      }
    })
  }
  const latched=arms(false), released=arms(true)
  const barrow=b.assembly('Hill stairs / stranded fish barrow',()=>{
    // Jammed in the left turnstile, beyond the edge of the walkable floor.
    crate(b,.095,.41,-9.42,1.54,.89,.72)
    b.shade(.095,-9.42,1.95,1.5)
    for(const s of sides) {
      const x=.095+.71*s
      rod('timber',ivory,[x,.39,-8.95],[x,.39,-10.34],.05)
      b.add('iron',iron,new T.TorusGeometry(.225,.035,6,20),x,.34,-9.26,[0,Math.PI/2,0])
      for(let j=0;j<6;j++) {
        const a=Math.PI*j/3
        rod('brass',ivory,[x,.34,-9.26],[x,.34+.216*Math.sin(a),-9.26+.216*Math.cos(a)],.017)
      }
    }
    for(let i=0;i<6;i++)b.ball('paint',0xa0b9af,.22*i-.47,1.074,-9.42,.086,.137,.283)
  })
  return ({open,jam})=>{
    latched.visible=!open
    released.visible=open
    barrow.visible=jam
  }
}

function trusses(b) {
  const {box,post,rod,rope,ball}=b
  const axis=-.11
  for(let j=0;j<5;j++){
    const z=3.21-3.07*j
    for(const s of sides) {
      const x=axis+s*4.49
      post('iron',seaGreen,x,2.06,z,.121,4.12,.091,10)
      for(const [h,r,w] of [[.18,.209,.36],[.46,.157,.124],[3.47,.184,.116],[3.86,.193,.29],[4.05,.235,.12]]) {
        post('paint',ivory,x,h,z,r,w,r*.92)
      }
      rod('iron',iron,[x,3.87,z],[axis,5.81,z],.115)
      rod('iron',seaGreen,[x,3.89,z],[axis,3.89,z],.067)
      rope('iron',seaGreen,[[x,2.8,z],[x-.22*s,3.48,z],[x-1.2*s,3.84,z],[x-2*s,3.88,z]],.062)
      for(let k=0;k<4;k++){
        const t=(k+.5)/4
        rod('iron',iron,[x-s*4.49*t,3.88,z],[x-s*4.49*t,3.87+t*1.94,z],.034)
      }
      if(j<4) {
        box('glass',0x80afaf,axis+2.245*s,4.89,z-1.534,4.83,.04,3.062,[0,0,-s*.408])
        for(let k=0;k<=4;k++) {
          const a=k/4
          box('iron',iron,x-a*s*4.49,3.91+a*1.94,z-1.534,.068,.093,3.082)
        }
      }
    }
    post('iron',iron,axis,4.82,z,.056,1.94)
    if(j%2===0) {
      const sag=u=>3.44+u*u*.028
      rope('iron',iron,[[-4.57,sag(-4.57),z],[0,3.44,z],[4.36,sag(4.36),z]],.012)
      for(let k=-7;k<=7;k++) {
        const x=k*.547
        post('iron',iron,x,sag(x)-.048,z,.028,.117)
        ball('lit',k%5?gold:cold,x,sag(x)-.145,z,.052,.068,.052)
      }
    }
  }
}

// After the rush, drop the central rafters into a shallow V. Retaining
// the same UVs keeps each panel attached to its framing on both sides.
export function arcade(b,route) {
  const roof=b.assembly('Market / glazed roof',()=>trusses(b))
  stationClock(b,route.time)
  const gate=threshold(b,route)
  let bowed=false
  return next=>{
    gate(next)
    if(bowed===next.buckled)return
    bowed=next.buckled
    for(const mesh of roof.children) {
      const p=mesh.geometry.getAttribute('position')
      for(let j=0;j<p.count;j++) {
        const weight=Math.max(0,1-Math.abs(p.getX(j)+.11)/4.49)*Math.max(0,1-Math.abs(p.getZ(j)+2.93)/3.07)
        p.setY(j,p.getY(j)+(bowed?-.78:.78)*weight)
      }
      p.needsUpdate=true
      mesh.geometry.computeVertexNormals()
      mesh.geometry.computeBoundingSphere()
    }
  }
}
