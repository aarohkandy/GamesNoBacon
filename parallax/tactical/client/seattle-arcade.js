import * as T from 'three'
import { fishCounter } from './seattle-stalls.js'
import { marketFlowers } from './seattle/bouquet.js'
import { eachFace } from './metro-kit.js'

const coal=0x171916,cast=0x303433,iron=0x4c5354,bronze=0xb18d59,old=0xe3c4a2
const cream=0xfad294,linen=0xe4c89f,brick=0xb87558,red=0x8d241e,green=0x194634
const orange=0xff8442,white=0xffffff,warm=new T.Color(0xffbd74).multiplyScalar(2.8)
const lightUV=[0,0,1,0,1,1,0,1]
const sides=[-1,1]

// A slightly bowed canvas canopy, taut at the ribs and dropping between them.
// Draw both faces so the colour catches light from the kitchen underneath.
function awning(f,width,salmon,low) {
  const span=width-.27, count=Math.ceil(span/(low?.57:.29)), rows=low?2:4
  const shade=salmon?0xb73322:0x19523c, stripe=salmon?0x942417:0xbdae8c
  function edge(u,t,y=0) {
    return f.p(u,3.38-.71*t-.106*Math.sin(t*Math.PI)+y,.17+t*1.32)
  }
  for(let i=0;i<count;i++) {
    const u=span*(i/count-.5), v=u+span/count
    const color=salmon?(i%3?shade:stripe):(i%2?shade:stripe)
    for(let j=0;j<rows;j++) {
      const a=j/rows,b=(j+1)/rows
      const points=[edge(u,b),edge(v,b),edge(v,a),edge(u,a)]
      f.quad('shell',color,...points)
      f.quad('shell',color,...points.reverse())
    }
    f.quad('shell',color,edge(u,1,-.174),edge(v,1,-.174),edge(v,1),edge(u,1))
    f.face((u+v)/2,2.523,1.495,v-u,.021,salmon?linen:green)
    if(i%4===0)f.box(u,2.636,1.428,.054,.112,.076,iron)
  }
  f.box(0,2.621,1.392,span,.081,.089,cast)
  f.box(0,3.367,.174,span,.072,.127,iron)
  f.box(0,2.619,1.327,span-.41,.031,.042,warm,'led')
  for(const u of [-.47,-.155,.155,.47]) {
    const pos=u*span
    f.box(pos,2.629,.756,.064,.079,1.36,cast)
    f.box(pos,2.733,.164,.136,.522,.11,iron)
    f.box(pos,2.547,1.416,.077,.1,.07,bronze)
  }
}

function display(f,loc,width,salmon,low) {
  const count=Math.max(3,Math.round(width/1.6)), step=(width-.49)/count
  const wood=salmon?0x502a23:0x173a31
  for(let i=0;i<count;i++){
    const u=(i-(count-1)/2)*step,door=i===Math.floor(count/2)
    const key=door?(salmon?'w6':'w2'):salmon?['salmonRoom','w1','kitchenRoom'][i%3]:(i%3===1?'w6':'bouquetRoom')
    f.face(u,1.71,.045,step-.041,2.14,salmon?0xffe4bf:0xffdfa1,'glass',loc[key])
    f.face(u,2.42,.056,step-.091,.112,warm,'led')
    f.face(u,2.38,.111,step*1.34,1.23,salmon?orange:cream,'haze',lightUV)
    f.box(u,2.27,.092,step,.071,.094,wood)
    for(const side of sides){
      f.box(u+side*step*.483,1.49,.083,.085,2.86,.132,wood)
      f.box(u+side*step*.477,1.49,.145,.032,2.76,.06,cast)
      if(!low)f.box(u+step*side*.168,2.42,.085,.035,.32,.061,cast)
    }
    if(door){
      f.box(u,.368,.078,step-.15,.71,.156,wood)
      f.box(u,.4,.16,step-.36,.42,.035,cast)
      f.box(u,.4,.191,step-.424,.36,.025,wood)
      f.box(u,.073,.143,step,.07,.22,iron)
      f.box(u+.33,1.16,.2,.036,.58,.04,bronze,'trim')
      for(const y of [.91,1.39])f.box(u+.33,y,.15,.055,.047,.14,bronze,'trim')
      for(const s of sides)f.beam(u+s*.206,1.693,u,1.856,.153,.008,.01,cast,'trim')
      f.face(u,1.606,.164,.413,.169,0xffdbbf,'fares',loc.welcome)
    }else {
      f.box(u,.461,.093,step-.014,.873,.188,salmon?0x885842:0x418068,'planks')
      f.box(u,.806,.163,step-.064,.111,.172,cast)
      f.box(u,.119,.155,step,.18,.11,iron)
      f.box(u,.917,.166,step,.093,.278,bronze,'planks')
      f.box(u,1.857,.094,step,.075,.091,cast)
      if(salmon)fishCounter(f,u,step,i,loc,low)
      else {
        marketFlowers(f,u,step,i,low)
        if(i===0)f.face(u,1.784,.169,.535,.237,cream,'enamel',loc.price2)
      }
      if(i%3===1)f.face(u,.51,.191,.326,.337,old,'poster',loc.label)
    }
  }
}

function sash(f,loc,u,y,w,h,i) {
  const frame=i%3?cast:coal
  f.box(u,y,.057,w,h,.108,frame)
  f.face(u,y,.119,w-.102,h-.11,i%5?0x979498:0xffc689,'glass',loc['w'+(i%4+4)])
  for(const k of [-.5,0,.5])f.box(u+k*(w-.08),y,.139,.047,h,.08,frame)
  f.box(u,y+.023,.145,w,.067,.087,frame)
  f.box(u,y-h*.5,.132,w+.23,.115,.261,old,'mortar')
  f.box(u,y+h*.5+.034,.113,w+.16,.17,.158,0xd29f7a,'brick')
  if(i%4===3) {
    f.box(u,y-.43*h,.182,.69,.34,.34,iron)
    f.face(u,y-.43*h,.357,.63,.24,coal)
    for(let k=-2;k<=2;k++)f.face(u,y-.43*h+k*.043,.366,.63,.016,iron)
  }
}

function sign(f,u,y,salmon,loc,w) {
  const pigment=salmon?red:green
  f.box(u,y,.171,w+.17,.74,.177,pigment)
  f.face(u,y,.265,w,.631,white,'enamel',loc[salmon?'salmon':'flowers'])
  for(const s of sides){
    f.box(u,y+.35*s,.23,w+.19,.065,.175,bronze,'trim')
    f.box(u+w*.36*s,y+.46,.42,.069,.084,.77,cast)
    f.pipe(u+w*.36*s,y+.449,.781,.142,.144,cast)
    f.pipe(u+w*.36*s,y+.366,.781,.123,.05,warm,'led')
  }
}

function plinth(f,w,salmon) {
  for(const s of sides) {
    const u=s*(w/2-.154)
    f.box(u,1.831,.084,.311,3.648,.139,salmon?0x784433:0x4d473f,'brick')
    f.box(u,2.859,.121,.33,.18,.19,linen,'mortar')
    f.box(u,.381,.137,.37,.75,.18,0xc1a48c,'mortar')
    f.box(u,.73,.162,.38,.166,.226,old,'mortar')
    f.box(u,.067,.162,.411,.134,.241,iron)
  }
}

function warehouse(f,w,loc,h,tone,low) {
  const count=Math.max(2,Math.floor(w/1.81)),step=(w-.44)/count
  for(let k=0;k<2;k++)for(let i=0;i<count;i++){
    const u=(i-(count-1)/2)*step
    sash(f,loc,u,1.91+k*2.02,step*.78,1.42,i+tone+k)
    if(k>0||low)continue
    for(let j=-2;j<=2;j++)f.box(u+.124*j,1.92,.193,.021,1.39,.022,cast)
  }
  f.box(0,.412,.08,w,.81,.153,0xb2a692,'mortar')
  f.box(0,.827,.086,w,.117,.17,iron)
  f.box(w*.44,h*.489,.146,.075,h*.97,.068,cast)
  if(!low)for(let i=0;i<3;i++)f.pipe(w*.44,.7+i*1.75,.146,.07,.047,bronze)
}

export function heritageShop(kit,b,loc,low) {
  const {x,z,w,h,d}=b
  const world=kit.frame(x,z),salmon=x<0
  const height=salmon?9.71:8.63
  // Preserve the load-bearing roof and its contact footprint at server height.
  world.box(0,h/2,0,w,h,d,coal,'shell')
  world.box(0,(height+h)*.5,0,w,height-h,d,brick,'shell')
  eachFace(b,kit,(f,width,nx,nz)=>{
    f.face(0,height*.5,.034,width,height,salmon?0xcf8062:0xa8755a,'brick')
    const main=salmon?nx>0:nx<0
    if(main||nz>0){
      display(f,loc,width,salmon,low)
      awning(f,width,salmon,low)
      if(main)sign(f,0,3.851,salmon,loc,width-.77)
      else f.box(0,3.43,.12,width,.227,.251,cast)
      plinth(f,width,salmon)
    } else warehouse(f,width,loc,h,0,low)
    const count=Math.max(3,Math.floor(width/1.73)),step=(width-.511)/count
    const high=h+.214
    for(let k=0;k<(salmon?2:1);k++){
      for(let i=0;i<count;i++) {
        const u=(i-(count-1)/2)*step
        sash(f,loc,u,high+.836+2.07*k,step*.68,salmon?1.48:1.86,2*i+k)
      }
    }
    for(const s of sides) {
      f.box(s*(width/2-.149),height/2,.074,.307,height,.147,0xb66e4e,'brick')
      f.box(s*(width/2-.163),height-.361,.147,.433,.521,.25,old,'mortar')
    }
    f.box(0,height-.437,.091,width,.111,.204,cast)
    f.box(0,height-.034,.193,width+.34,.158,.394,old,'mortar')
    f.box(0,height+.103,.197,width+.47,.142,.441,cast)
    if(!low)for(let k=0;k<count*3;k++) {
      const u=(k+.5)*width/(count*3)-width/2
      f.box(u,height-.273,.122,.22,.198,.213,0xcbad86,'mortar')
    }
    f.pipe(width*.45,height*.49,.187,.056,height*.987,iron)
  })
  world.box(0,height+.41,.37,w*.52,.84,d*.43,iron)
  world.box(0,height+.874,.37,w*.56,.13,d*.46,coal)
  for(const s of sides){
    const u=s*w*.41
    world.box(u,height+.58,-d*.33,.81,1.42,.79,brick,'brick')
    world.box(u,height+1.213,-d*.33,.94,.164,.89,iron)
    world.pipe(u,height+1.413,-d*.33,.261,.294,coal)
  }
}
