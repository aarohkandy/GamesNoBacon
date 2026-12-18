import * as T from 'three'
import { seeded } from '../bay-surfaces.js'
import { mist } from './spring.js'

const chalk=0xfff5d8, coal=0x29262a, copper=0xc49253
/** @type {[string,string,string,string,string[],string[]][]} */
const stock=[
  ['The Old Stacks', '#462636', 'Espresso', 'Bakery',
    ['Cortado','Maple latte','Long black','Mocha'],['Butter croissant','Hazelnut knot','Almond tart','Olive loaf']],
  ['Moss & Rain', '#223c34', 'Steeped tea', 'Garden blends',
    ['Yuzu sencha','Osmanthus','Genmaicha','Pear oolong'],['Sakura mint','Earl grey','Chamomile','Jasmine ice']],
  ['Orchard No. 7', '#402d46', 'Coffee', 'House specials',
    ['Flat white','Filter','Affogato','Café au lait'],['Cherry cream','Lavender fog','Honey cold brew','Sea salt cocoa']]
]

// All nine stalls share one backlit enamel sheet. Lettering remains crisp
// from across the courtyard and at the short viewing angles near the till.
export function enamel(low) {
  const c=document.createElement('canvas')
  c.width=low?1024:2048
  c.height=low?512:1024
  const g=c.getContext('2d'),rand=seeded(2719)
  g.scale(c.width/2048,c.width/2048)
  for(let i=0;i<stock.length;i++){
    const [name,paint,...menus]=stock[i]
    const x=i===1?1024:0, y=i===2?512:0
    g.fillStyle=paint
    g.fillRect(x,y,1024,512)
    const glow=g.createRadialGradient(x+536,y-16,5,x+516,y,650)
    glow.addColorStop(0,'#ffcc6660')
    glow.addColorStop(.75,'#29170910')
    glow.addColorStop(1,'#06010a45')
    g.fillStyle=glow
    g.fillRect(x,y,1024,512)
    g.fillStyle='#f4d499'
    g.fillRect(x+490,y+17,44,3)
    g.font='italic 72px Georgia, serif'
    g.textAlign='center'
    g.fillStyle='#fff5da'
    g.fillText(name,x+512,y+89)
    g.strokeStyle='#d4b271'
    g.lineWidth=3
    g.strokeRect(x+12,y+12,1000,488)
    g.fillStyle='#d4b271'
    g.fillRect(x+13,y+114,998,2)
    g.fillRect(x+511,y+145,2,320)
    for(let j=0;j<2;j++){
      const offset=x+512*j
      g.textAlign='left'
      g.font='bold 29px Helvetica, sans-serif'
      g.fillStyle='#ecca89'
      g.fillText(String(menus[j]).toUpperCase(),offset+49,y+179)
      const entries=menus[j+2]
      for(let k=0;k<4;k++){
        g.textAlign='left'
        g.font='41px Georgia, serif'
        g.fillStyle='#fff4dc'
        g.fillText(entries[k],offset+48,y+244+k*65,328)
        g.font='32px Georgia, serif'
        g.textAlign='right'
        g.fillText(['4','5.5','4.5','6'][(k+i+j)%4],offset+460,y+244+k*65)
      }
    }
  }
  g.fillStyle='#26181a'
  g.fillRect(1024,512,1024,512)
  for(let i=0;i<43000;i++){
    g.fillStyle=i%2?'#fff8d211':'#28141218'
    g.fillRect(rand()*2048,rand()*1024,rand()*5.4,rand()*1.6)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=8
  return new T.MeshStandardMaterial({map,roughness:.58,emissiveMap:map,emissive:0xffe7cb,emissiveIntensity:.82})
}

function cup(f,x,z,y,color){
  f.pipe(x,y+.077,z,.052,.154,chalk,'cloth',12)
  f.pipe(x,y+.072,z,.054,.071,color,'cloth',12)
  f.pipe(x,y+.152,z,.058,.013,chalk,'cloth',12)
  f.pipe(x,y+.158,z,.051,.004,0x75422a,'trim',12)
  f.pipe(x+.007,y+.161,z,.034,.003,0xe1bb86,'trim',10)
}
function espresso(f,x,z,fabric) {
  f.box(x,1.05,z,.87,.08,.486,coal,'metal')
  f.box(x,1.286,z-.132,.767,.397,.176,fabric,'cloth')
  f.box(x,1.426,z,.861,.18,.46,0xbbad98,'metal')
  f.box(x,1.522,z,.85,.028,.455,coal,'metal')
  for(const s of [-1,1]){
    f.box(x+s*.39,1.227,z,.054,.33,.42,0xb49272,'metal')
    f.pipe(x+s*.155,1.319,z+.097,.071,.066,coal,'metal',10)
    f.box(x+s*.245,1.309,z+.126,.175,.032,.04,coal,'trim')
    f.pipe(x+s*.174,1.25,z+.098,.012,.08,0xbab6ae,'metal')
    f.pipe(x+s*.168,1.145,z+.093,.061,.11,0xfff6da,'cloth',10)
    for(let j=0;j<3;j++){
      f.face(x+s*.168+(j-1)*.058,1.43,z+.231,.033,.023,0x191915,'trim')
      f.face(x+s*.168+(j-1)*.058,1.434,z+.232,.022,.006,0xffbb67,'glow')
    }
  }
  for(let i=0;i<5;i++)f.pipe(x-.275+.13*i,1.587,z-.056,.058,.101,chalk,'cloth')
  const grinder=x-.67
  f.box(grinder,1.247,z-.08,.207,.477,.209,coal,'metal')
  f.pipe(grinder,1.591,z-.08,.117,.221,0x97532d,'glass',12)
  f.pipe(grinder,1.709,z-.08,.13,.028,coal,'metal')
  f.box(grinder,1.28,z+.061,.151,.087,.089,copper,'metal')
}

function tins(f,x,z,tone) {
  for(let j=-2;j<3;j++){
    const h=.215+.056*((j+3+tone)%3)
    const u=x+j*.193
    f.pipe(u,1.01+h/2,z,.083,h,[0xc9ada1,0x5b3630,0x668383,0x526645,0xcb784f][j+2],'cloth',9)
    f.pipe(u,1.018+h,z,.09,.026,copper,'metal',9)
    f.face(u,1+h*.51,z+.086,.084,.087,chalk,'cloth')
    f.face(u,1+h*.51,z+.087,.037,.029,0x735549,'trim')
  }
}

export function kiosk(f,w,d,h,tone,vapour){
  const fabric=[0x8c3842,0x368279,0x563b66][tone]
  const edge=w/2-.071,back=-d/2+.085, lip=d*.5
  f.box(0,.46,0,w-.04,.92,d-.04,0x93573c,'wood')
  for(let x=-edge+.087;x<edge;x+=.184)f.box(x,.486,lip-.01,.173,.79,.026,0xce8954,'oak')
  f.box(0,.937,0,w+.057,.12,d+.1,0xd4c2aa,'concrete')
  f.box(0,1,0,w+.078,.024,d+.125,0xebcda9,'oak')
  f.box(0,.891,lip+.043,w,.031,.03,copper,'metal')
  f.box(0,1.66,back,w,1.305,.106,0xb56a40,'oak')
  const base=back+.149
  for(const side of [-1,1]){
    for(const z of [back,-back])f.pipe(side*edge,1.3,z,.052,2.6,coal,'trim')
    f.box(side*edge,1.196,0,.081,.454,d,0xc59d66,'wood')
    const awning=lip+.238
    f.quad('awning',fabric,f.p(-w*.55*side,2.39,awning*side),f.p(w*.55*side,2.39,awning*side),f.p(w*.55*side,h,0),f.p(-w*.55*side,h,0))
    f.box(0,2.311,awning*side,w*1.1,.173,.041,fabric,'cloth')
    f.box(0,2.244,awning*side,w*1.1,.023,.053,0xfce1ab,'cloth')
    f.beam(side*edge,1.823,side*(edge-.512),2.386,-back,.058,.064,0x402f2d,'trim')
  }
  f.box(0,1.87,base,2.135,1.063,.077,copper,'metal')
  const u=tone===1?.5:0,v=tone===2?0:.5
  f.face(0,1.87,base+.04,2.101,1.041,chalk,'signs',[u,v,u+.5,v,u+.5,v+.5,u,v+.5])
  f.box(0,1.316,base+.063,w-.27,.054,.343,0xe39762,'oak')
  for(let i=-1;i<=1;i++){
    const x=i*(w*.317)
    f.pipe(x,2.341,d*.222,.008,.41,coal,'trim')
    f.pipe(x,2.152,d*.222,.079,.125,copper,'metal',9)
    f.pipe(x,2.083,d*.222,.13,.037,coal,'metal',14)
    f.pipe(x,2.063,d*.222,.111,.021,0xffda88,'glow',14)
    f.pipe(x,2.047,d*.222,.041,.064,0xffeda9,'glow',8)
  }
  if(tone!==1)espresso(f,-.676,.02,fabric)
  else {
    tins(f,-.686,-.29,tone)
    for(let i=-1;i<=1;i++){
      f.pipe(-.68+i*.304,1.149,.087,.133,.277,0x99a7a3,'metal',12)
      f.pipe(-.68+i*.304,1.309,.087,.143,.051,coal,'metal',12)
      f.pipe(-.68+i*.304,1.36,.087,.037,.067,copper,'metal',8)
    }
  }
  tins(f,w*.229,.037,tone)
  for(const x of [.12,.274]){
    cup(f,x,lip-.123,1.012,fabric)
    vapour.push(f.p(x,1.18,lip-.123))
  }
  f.box(-.782,1.049,lip-.211,.646,.069,.346,0x71352b,'oak')
  for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
    const height=(3-Math.abs(j))*.023
    f.pipe(-.773+i*.194+j*.027,1.078+height*.5,lip-.216+j*j*.014,.044,height,Math.abs(j)%2?0xe09a4e:0xf5cb79,'cloth',8)
  }
}

export function steam(group,sources){
  const g=new T.BufferGeometry(),n=sources.length*8,coords=new Float32Array(n*3)
  g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage))
  const clouds=new T.Points(g,new T.PointsMaterial({map:mist(),transparent:true,opacity:.063,
    size:.166,color:0xfaf4e6,depthWrite:false}))
  clouds.frustumCulled=false
  clouds.userData.skipDeckReflection=true
  group.add(clouds)
  return (t,camera,reduced)=>{
    let count=0
    for(const [x,y,z] of sources){
      if(Math.abs(camera.position.x-x)>14||Math.abs(camera.position.z-z)>14)continue
      for(let i=0;i<(reduced?4:8);i++){
        const a=(t*.82+i*.13+x*2.8+200)%1
        coords[count++]=x+Math.sin(t*3+a*6.1+x)*a*.044+a*a*.152
        coords[count++]=y+.27*a
        coords[count++]=z+a*.055
      }
    }
    clouds.visible=count>0
    if(count){g.setDrawRange(0,count/3);g.attributes.position.needsUpdate=true}
  }
}
