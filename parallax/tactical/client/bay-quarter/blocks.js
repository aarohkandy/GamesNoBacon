import { district } from '../../shared/bay-district.js'

const ivory=0xe3d7c2, brass=0xbe8f43, slate=0x334441, shadow=0x25252a
const cream=0xffeed3, charcoal=0x454448
const colors=[0x836657,0xb59f83,0xad8975,0xbfa997,0x526861,0x726666,
  0x905343,0x8e5e4c,0xa57660,0x515f69,0x99725b,0x726e63,0x6c6c56]
const stone=[0x7a6e60,0xaa9880,0xb89876,0xb1aa98]
const panels=[1,2,3,3,5,0,6,7,10,9,11,8,4]
const signs=[-1,1]

function entry(f,w,tone,uv,sign,low) {
  const trim=tone%3===1?0x574632:slate
  const count=Math.max(2,Math.round(w/2.91)),pitch=(w-.62)/count
  f.box(0,.18,.088,w,.36,.24,shadow,'concrete')
  f.box(0,3.74,.081,w,.67,.182,trim)
  f.box(0,4.169,.149,w+.16,.145,.389,ivory,'concrete')
  const door=Math.floor((count-1)*.5)
  for(let i=0;i<count;i++){
    const u=(i-(count-1)*.5)*pitch,open=i===door&&sign
    const height=open?3.18:2.83
    const y=3.36-height*.5
    f.face(u,y,.022,pitch-.051,height,shadow)
    f.face(u,y,.029,pitch-.16,height-.15,0xc3c9c0,'glass',uv['room'+(tone+i*3)%8])
    f.box(u,2.65,.071,pitch-.03,.078,.091,trim,'trim')
    f.box(u-pitch*.5,1.827,.09,.163,3.425,.207,trim)
    if(tone===1||tone===9)f.box(u-pitch*.5,1.913,.137,.29,3.684,.23,ivory,'concrete')
    if(open||!low){
      f.box(u,y,.05,.054,height,.077,trim,'trim')
      if(open){
        for(const s of signs)f.box(u+s*.093,1.35,.142,.038,.521,.06,brass,'trim')
        f.face(u,2.122,.071,.41,.171,cream,'paint',uv.load)
      }else if((tone+i)%3===0)f.face(u-.34,1.45,.083,.67,.98,0xffe9cf,'paint',uv['post'+i%2])
    }
  }
  for(const s of signs){
    const accent=tone%2?stone[tone%4]:colors[tone]
    f.box(s*(w*.5-.17),2,.124,.352,4.08,.314,accent,'concrete')
    if(!low&&sign){
      f.box(s*(w*.5-.164),2.31,.353,.239,.45,.208,shadow)
      f.face(s*(w*.5-.164),2.31,.462,.145,.315,0xffdf95,'light')
    }
  }
  if(!sign)return
  const length=Math.min(w-.91,5.92)
  f.box(0,3.564,.211,length+.28,.929,.236,brass)
  f.face(0,3.559,.334,length,.834,cream,'district',uv['downtown'+tone])
  if(tone%3===0||tone===7){
    const shade=tone===6||tone===0?0x953b2f:0x254039
    f.box(0,2.993,.65,w-.624,.144,1.34,shade,'shell')
    f.box(0,2.905,1.318,w-.583,.244,.063,shade)
    f.face(0,2.813,1.352,w-.6,.026,brass,'trim')
    for(const s of signs)f.box(s*w*.23,2.927,.832,w*.318,.019,.064,0xffdca2,'light')
  }
}

export function panelWall(f,w,y0,y1,id,uv){
  const cols=Math.max(1,Math.round(w/8.68)),rows=Math.max(1,Math.round((y1-y0)/7.85))
  const pitch=w/cols,h=(y1-y0)/rows
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const u=pitch*(i+.5-cols*.5)
    const tint=[0xebebea,0xfff9ed,0xfff8f3,0xf3eae2,0xe3dbd1][(i+j*7+id)%5]
    f.face(u,y0+h*(j+.5),.015,pitch+.001,h+.001,tint,'district',uv['panel'+id])
  }
}

function bayFace(f,w,h,tone,uv,sign,low){
  const id=panels[tone]
  entry(f,w,tone,uv,sign,low)
  panelWall(f,w-.12,4.15,h-.15,id,uv)
  const modern=id===4||id===9||id===8
  const marble=modern?0x989d9e:tone%2?0xd7c0a5:0xc39c7b
  const trim=modern?0x465359:colors[tone]
  const pitch=modern?3.15:7
  const count=Math.ceil(w/pitch)
  for(let k=0;k<=count;k++){
    const u=(k/count-.5)*(w-.17)
    f.box(u,h*.5+2.09,.094,modern?.193:.253,h-3.93,.241,marble,modern?'steel':'concrete')
    if(!modern&&!low){
      f.box(u,4.47,.142,.339,.461,.29,trim,'concrete')
      f.box(u,h-.522,.12,.341,.113,.31,marble,'concrete')
    }
  }
  f.box(0,h-.154,.11,w+.215,.311,.32,marble,'concrete')
  f.box(0,h+.096,.196,w+.479,.21,.466,trim,'shell')
  if(h>10&&!modern)f.box(0,h-.745,.035,w+.081,.098,.191,marble,'trim')
  if(sign&&(tone===6||tone===7||tone===4)){
    // Projecting painted galleries, with brass railings above the shop.
    const levels=Math.max(1,Math.round((h-4.3)/3.8))
    for(let j=0;j<levels;j++){
      const y=4.42+j*(h-4.35)/levels
      f.box(0,y,.615,w,.153,1.29,0x2f453a,'shell')
      f.box(0,y+.777,1.211,w-.084,.113,.074,0x823325,'steel')
      for(let k=-w*.5+.124;k<w*.5;k+=low?.71:.406) {
        f.face(k,y+.38,1.202,.047,.723,brass,'trim')
      }
      for(let n=0;n<=count;n++)f.box((n/count-.5)*(w-.29),y+1.73,1.174,.103,3.46,.132,0x781f19)
    }
  }
}

function block(kit,b,uv,low) {
  const {x,z,w,d,h,tone}=b
  const f=kit.frame(x,z)
  f.box(0,h*.5,0,w,h,d,colors[tone],'shell')
  f.box(0,h+.217,0,w-.21,.15,d-.21,charcoal,'concrete')
  for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const depth=nx?w:d, width=nx?d:w
    const sx=x+nx*depth*.5,sz=z+nz*depth*.5
    if(sx>=129||sz>=52)continue
    const touching=district.some(p=>p!==b&&p.h>=h*.92&&
      Math.abs(sx+nx*.44-p.x)<p.w*.5&&Math.abs(sz+nz*.44-p.z)<p.d*.5)
    if(touching)continue
    const main=(nz&&Math.abs(sz-16)<=Math.abs(z-16))||(Math.abs(nx)&&width>10&&tone%2===0)
    bayFace(kit.frame(sx,sz,nx,nz),width,h,tone,uv,main,low)
  }
  const crown=tone===9||tone===12
  if(crown||tone%3!==0){
    f.box(-w*.14,h+1.06,d*.06,w*.51,1.76,d*.47,0x524f4a,'concrete')
    if(!low)for(const u of [-.193,.142])f.box(w*u,h+2,d*.127,1.27,.51,1.64,0x85837d)
    if(crown){
      f.box(-w*.15,h+3,d*.076,w*.377,2.4,d*.237,0xbec0b8,'steel')
      f.pipe(-w*.132,h+6,d*.079,.102,5.91,0x433f3a,'trim',5)
    }
  }
}

export function blocks(kit,uv,low){
  for(const b of district){
    if(b.role==='lobby')block(kit,b,uv,low)
    if(b.role==='arch'){
      const {x,z,w,d,h,y}=b
      const side=w>d
      const f=kit.frame(x,z,side?0:1,side?1:0),width=Math.max(w,d),depth=Math.min(w,d)
      f.box(0,y+h/2,0,width,h,depth,stone[b.tone%4],'concrete')
      for(const s of signs){
        const p=f.p(0,y,s*depth*.5)
        const g=kit.frame(p[0],p[2],side?0:s,side?s:0)
        g.face(0,y+h*.5,.01,width-.44,h-.51,cream,'district',uv.panel10)
        g.box(0,y+.121,.057,width,.23,.273,brass)
      }
      f.box(0,y-.012,0,width*.66,.064,.183,0xffdb95,'light')
    }
  }
}
