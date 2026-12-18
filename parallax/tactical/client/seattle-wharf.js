import * as T from 'three'
import { wharfShops,northDeck } from '../shared/ridge-explore.js'
import { seeded } from './bay-surfaces.js'

const bronze=0xb98440, tin=0x7d9591, bone=0xe1cea2, cream=0xf6d599, iron=0x283338
const red=0xa63e2c, white=0xffffff, pine=0x9c7454, tar=0x1f2828, green=0x195349
const lit=new T.Color(0xffba57).multiplyScalar(2.94)
const uv=[0,0,1,0,1,1,0,1]

export function wharfSigns(loc,low){
  const sheet=document.createElement('canvas')
  const scale=low?.5:1
  sheet.width=1024*scale;sheet.height=1024*scale
  const c=sheet.getContext('2d'),random=seeded(38920)
  c.scale(scale,scale)
  const lines=[
    ['passage','TICKETS','S E A T T L E    G R E A T    W H E E L','#16443c'],
    ['carousel','CAROUSEL','M I N E R S    L A N D I N G   /   P I E R   5 7','#7e251e'],
    ['chowder','FISH & CHIPS','C L A M    C H O W D E R    •    C O F F E E','#812314'],
    ['landing','BOAT LANDING','P I E R   5 7    /    E L L I O T T   B A Y','#132f3f'],
    ['island','BAINBRIDGE','F O O T   P A S S E N G E R S     /     1 1 : 1 7','#114b40'],
    ['receipt','WESTLAKE      •      017','M .   V A L E     /     A D M I T    T W O','#e4bb81'],
    ['tips','THANK YOU','V I O L I N     /     M .   V A L E','#722727'],
    ['watch','NORTH WATCH','W E S T L A K E     /     M A R K E T','#233345']
  ]
  lines.forEach(([key,name,sub,bg],i)=>{
    const y=i*128,tint=i===5?'#2e2828':'#ffefb9'
    const l=2/1024,t=1-(y+2)/1024,r=1-l,b=1-(y+126)/1024
    loc[key]=[l,b,r,b,r,t,l,t]
    c.fillStyle=bg;c.fillRect(0,y,1024,128)
    c.fillStyle=tint;c.textAlign='center';c.textBaseline='middle'
    c.font='bold 81px Georgia, serif'
    c.fillText(name,512,y+52,839)
    c.font='bold 21px Arial, sans-serif'
    c.fillText(sub,512,y+104,842)
    c.fillRect(4,y+5,1016,2)
    c.fillRect(4,y+121,1016,2)
    for(const x of [55,969]){
      c.font='bold 43px Georgia, serif'
      c.fillText(i===0||i===3?'57':i===5?'17':'✦',x,y+67,65)
      for(const ty of [24,104])c.fillRect(x-23,y+ty,46,2)
    }
    for(let j=0;j<840;j++){
      c.globalAlpha=.07+random()*.21
      c.fillStyle=j%4?'#411408':'#ffd173'
      c.fillRect(4+random()*1016,y+3+random()*117,random()*6,random()*(j%14===0?27:3))
    }
    c.globalAlpha=1
  })
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:5
  return new T.MeshBasicMaterial({map,vertexColors:true})
}

function sign(f,key,loc,u,y,v,w,h) {
  f.box(u,y,v,w+.102,h+.109,.092,tar)
  f.box(u,y,v+.044,w+.056,h+.057,.031,bronze,'trim')
  f.face(u,y,v+.062,w,h,white,'labels',loc[key])
}

function ticketWindow(f,loc,low){
  f.box(0,.907,.048,.871,.059,.298,bronze,'trim')
  f.box(0,.942,.053,.776,.016,.247,tar,'trim')
  for(const s of [-1,1]){
    f.pipe(s*.324,1.056,.033,.028,.255,bronze)
    f.face(s*.183,.988,.106,.32,.069,white,'labels',loc.receipt)
    f.box(s*.318,1.181,.037,.076,.054,.073,tar,'trim')
  }
  const n=low?8:16
  for(let j=0;j<n;j++){
    const a=j*Math.PI/n,b=(j+1)*Math.PI/n
    const x=.323*Math.cos(a),y=1.185+.274*Math.sin(a)
    f.beam(x,y,.323*Math.cos(b),1.185+.274*Math.sin(b),.032,.033,.043,bronze,'trim')
    if(j>0&&j%2===0)f.pipe(x,(y+1.142)*.5,.034,.008,y-1.139,bronze)
  }
  f.box(0,1.14,.039,.635,.021,.022,bronze)
  // The reel feeds a strip of admission stubs onto the brass counter.
  f.box(-.526,1.003,.038,.193,.229,.156,green)
  f.box(-.526,1.092,.061,.152,.039,.134,bronze,'trim')
  f.box(-.526,1.049,.129,.134,.027,.031,tar)
  f.face(-.526,1.017,.149,.112,.058,white,'labels',loc.receipt)
  for(let j=0;j<3;j++){
    f.pipe(.452+j*.051,.977,.073,.026,.148-.02*j,bone)
    f.pipe(.452+j*.051,1.048-.01*j,.073,.026,.012,bronze)
  }
}

function shed(kit,b,loc,low) {
  const {w,d,x,z,h,role}=b,booth=role==='ticket',slim=role==='shed'
  const cedar=booth?green:slim?0x536a72:red
  const key=booth?'passage':slim?'landing':'chowder'
  const f=kit.frame(x,z)
  f.box(0,h*.5,0,w-.17,h-.14,d-.14,tar,'planks')
  f.box(0,.41,0,w,.82,d,cedar,'planks')
  f.box(0,.105,0,w+.052,.182,d+.052,iron)
  f.box(0,.834,0,w+.263,.126,d+.254,pine,'planks')
  f.box(0,h-.447,0,w,.838,d,cedar,'planks')
  f.box(0,h-.071,0,w+.62,.139,d+.642,tar)
  const rise=slim?.55:1.37
  const s=kit.frame(x,z,1,0)
  for(const side of [-1,1]) {
    s.beam(0,h+rise,side*(d/2+.36),h,0,.147,w+.68,tar)
    for(let i=0;i<(slim?2:7);i++){
      const span=(d/2+.36)/(slim?2:7)
      const u=side*(i+.5)*span
      s.box(u,h+rise*(1-(i+.5)/(slim?2:7)),0,span+.06,.169,w+.65,0x343937)
    }
    const end=kit.frame(x+side*w/2,z,side,0)
    for(let i=-12;i<=12;i++){
      const tall=rise*(1-Math.abs(i)/13)
      end.box(i*d/25,h+tall/2-.012,-.036,d/25+.002,tall,.07,cedar,'planks')
    }
    for(const dir of [-1,1]){
      end.beam(0,h+rise,dir*(d/2+.373),h,.342,.164,.09,bone,'trim')
      if(!slim)end.beam(0,h+.086,dir*d*.265,h+.6,.078,.102,.102,bone)
    }
    end.box(0,h+.011,.076,.12,rise*1.85,.093,bone)
  }
  f.box(0,h+rise+.052,0,w+.784,.128,.192,iron)
  for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
    const axis=kit.frame(x+nx*w*.5,z+nz*d*.5,nx,nz)
    const width=nx?d:w,winH=h-1.73,steps=Math.max(1,Math.round((width-.2)/1.69)),pitch=(width-.2)/steps
    const center=.869+winH*.5
    for(let j=0;j<steps;j++){
      const u=(j+.5-steps/2)*pitch
      const main=j===Math.floor(steps/2)
      const filler=booth?['w1','w7','w5','w4']:['w3','w1','w5','w6']
      const card=slim?'w1':main?(booth?'ticketRoom':'kitchenRoom'):filler[j%4]
      axis.face(u,center,-.057,pitch-.015,winH+.015,booth?0xf5dea3:0xe7d2a3,'glass',loc[card])
      if(!low)for(const y of [center+.131,center+winH*.29])axis.box(u,y,-.016,pitch,.028,.048,iron)
      axis.box(u,h-.939,.114,pitch*.72,.039,.074,lit,'led')
      if(!low)axis.face(u,h-.968,.163,pitch*1.29,.69,0xff943d,'haze',uv)
      if(!low)for(let k=0;k<7;k++)axis.face(u+(k-3)*pitch*.139,.45,.006,.012,.629,tar)
    }
    for(let j=0;j<=steps;j++){
      const u=(j-steps/2)*pitch
      axis.box(u,center,.009,.103,winH+.19,.173,tar)
      axis.face(u,center,.101,.076,winH+.16,bone)
    }
    axis.box(0,h-.845,.065,width+.134,.141,.281,bone,'trim')
    axis.box(0,h-.158,.047,width+.126,.094,.216,bone,'trim')
    for(const side of [-1,1])axis.box(side*(width/2-.073),h*.5,.013,.167,h-.042,.122,bone,'trim')
    if(width>3.36)sign(axis,key,loc,0,h-.504,.119,Math.min(width-.56,4.79),.53)
    if(booth&&nz>0) {
      axis.face(.57,1.37,.022,.48,.75,white,'enamel',loc.busk)
      ticketWindow(axis,loc,low)
    }
    if(slim&&nz>0){
      axis.face(1.06,1.34,.052,.605,.163,white,'labels',loc.receipt)
      axis.face(-1.658,1.34,.052,.422,.632,white,'enamel',loc.press)
    }
  }
}

function benches(kit,b,loc) {
  const {x,y,z,w}=b
  const f=kit.frame(x,z,0,z>18?-1:1)
  for(const u of [-.413*w,0,.413*w]) {
    f.box(u,y+.217,0,.117,.451,.369,iron)
    f.box(u,y+.422,0,.092,.08,.634,tar)
    f.box(u,y+.657,-.294,.091,.819,.093,iron)
    f.box(u,y+.65,0,.078,.063,.636,iron)
    f.box(u,y+.54,.25,.072,.24,.083,iron)
  }
  for(let i=0;i<5;i++) f.box(0,y+.471,(i-2)*.12,w,.062,.102,pine,'planks')
  for(let j=0;j<4;j++) f.box(0,y+.635+j*.124,-.221,w,.109,.065,pine,'planks')
  f.face(0,y+.756,-.181,.448,.095,0xbca479,'labels',loc.receipt)
}

function cargo(kit,b,loc,low) {
  const {x,z,y,w,d,h}=b,f=kit.frame(x,z)
  const count=w<2?1:2
  f.box(0,y+.128,0,w,.242,d,0x745f50,'planks')
  for(let k=0;k<count;k++){
    const u=(k+.5-count/2)*w/count,wide=w/count-.047
    f.box(u,y+(h+.226)/2,0,wide,h-.226,d-.13,0x975d36,'planks')
    for(const side of [-1,1]){
      const face=kit.frame(x+u,z+side*d/2,0,side)
      for(const level of [y+.285,y+h-.057])face.box(0,level,-.054,wide,.116,.107,pine,'planks')
      if(!low)face.beam(-wide*.39,y+.335,wide*.39,y+h-.115,-.046,.141,.096,pine,'planks')
      for(const s of [-1,1])face.box(wide*s*.403,y+h*.5+.102,-.042,.056,h-.163,.128,iron)
      face.face(.105,y+h*.52+.097,.012,.418,.41,b.y>0?white:0xd9c7a4,'poster',loc.label)
    }
    if(z>23&&k===0){
      f.pipe(u-.18,y+h+.204,0,.122,.409,0x91864d,'trim',13)
      f.pipe(u-.18,y+h+.404,0,.136,.027,bronze,'trim',13)
      f.pipe(u-.18,y+h+.418,0,.111,.008,tar)
      const up=kit.frame(x+u-.18,z-.126,0,-1)
      up.face(0,y+h+.179,0,.271,.131,white,'labels',loc.tips)
      up.face(.022,y+h+.432,-.092,.128,.094,cream)
    }
  }
}

export function pierShops(kit,loc,low) {
  for(const b of wharfShops) {
    if(b.role==='bench')benches(kit,b,loc)
    else if(b.role==='baggage')cargo(kit,b,loc,low)
    else if(b.role!=='grill')shed(kit,b,loc,low)
    else {
      const f=kit.frame(b.x+b.w/2,b.z,1,0)
      sign(f,'carousel',loc,0,b.h-.459,.045,b.d-.346,.584)
    }
  }
  for(const [x,z,nx,nz,y,key] of [[-86.91,8.31,1,0,0,'island'],[-70,-16.81,0,1,northDeck,'watch']]){
    const f=kit.frame(+x,+z,+nx,+nz)
    for(const side of [-1,1]){
      f.box(side*1.63,+y+1.19,0,.108,2.58,.12,iron)
      f.box(side*1.63,+y+2.484,0,.152,.148,.164,tin)
    }
    sign(f,key,loc,0,+y+2.211,.029,3.29,.41)
    f.box(0,+y+2.478,.12,3.31,.046,.19,tar)
    f.box(0,+y+2.454,.203,3.13,.024,.035,lit,'led')
  }
}
