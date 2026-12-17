import * as T from 'three'
import { boxes,sites } from '../shared/ridge.js'
import { relayShutter } from '../shared/arena.js'
import { streetscape, eachFace } from './metro-kit.js'
import { metroMaterials, retailCount } from './metro-materials.js'
import { addDistrictDetails } from './metro-detail.js'
import { courier } from './metro-cab.js'

const white = 0xffffff, ink = 0x152431, steel = 0x526575, gunmetal = 0x364f61
const brass = 0xc09a69, aluminum = 0x99acb4, ceramic = 0xb0bcc0, glass = 0x294558
const sky = 0x60eeff, amber = 0xffaf52, red = 0xff5747, rose = 0xff5ca9
const shells=[0x75838b,0x546675,0x3f5361,0x957863]
const accent=[amber,sky,red,rose]
const glowUV=[0,0,1,0,1,1,0,1]
const signs=[4,7,1,11,10,13,2,6,3,14,11,1,8,7,2,13,9,14,1,3]
const nearBuilding=(x,y,z)=>boxes.some(b=>Math.abs(x-b.x)<b.w*.5&&Math.abs(z-b.z)<b.d*.5&&y>=b.y&&y<b.y+b.h)

export function buildMetro(scene,quality='medium'){
  const low=quality==='low'
  const kit=streetscape(low),world=kit.frame()
  const {loc,clock,materials}=metroMaterials(low)
  let seed=120972
  const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  function halo(f,x,y,z,w,h,color){
    f.face(x,y,z,w,h,color,'haze',glowUV)
  }
  function panel(f,key,x,y,z,w,h,bright=true){
    f.box(x,y,z-.062,w+.14,h+.13,.107,ink,'trim')
    f.face(x,y,z+.007,w,h,white,bright?'screen':'sign',loc[key])
  }
  function vent(f,x,y,z,w,h){
    f.face(x,y,z,w,h,ink)
    const rows=Math.max(3,Math.floor(h/(low?.14:.082)))
    for(let i=0;i<rows;i++) {
      const cy=y+h*((i+.5)/rows-.5)
      f.face(x,cy,z+.018,w-.05,h/rows*.35,steel,'grille')
      if(!low)f.face(x,cy+.012,z+.02,w-.08,.009,aluminum,'trim')
    }
    for(const s of [-1,1]) f.box(x+s*w*.49,y,z+.018,.043,h,.064,gunmetal,'trim')
  }
  function streetGlass(f,x,y,z,w,h,index) {
    f.face(x,y,z,w,h,index>=4?0xa6b4be:0xe0dace,'glass',loc['w'+(index%8)])
    for(const s of [-1,1]) {
      f.box(x+s*w*.5,y,z+.027,.067,h+.1,.07,ink,'trim')
      f.face(x+s*w*.5+.013,y,z+.066,.01,h,aluminum,'trim')
    }
    for(const k of [-.5,.29,.5])f.box(x,y+k*h,z+.024,w,.061,.074,gunmetal,'trim')
  }
  function shutter(f,x,y,z,w,h){
    f.box(x,y,z,w+.11,h+.05,.06,ink)
    const count=low?8:Math.ceil(h/.15)
    for(let k=0;k<count;k++) {
      const py=y-h/2+h*(k+.5)/count
      f.face(x,py,z+.038,w-.06,h/count*.9,k%4===0?steel:gunmetal,'steel')
      f.face(x,py+h/count*.4,z+.042,w-.07,.016,aluminum,'trim')
    }
    f.box(x,y-h/2+.086,z+.06,w,.16,.087,gunmetal)
    f.box(x,y+h/2-.05,z+.055,w+.14,.2,.13,ink)
  }
  function pier(f,x,h,z=.065) {
    f.box(x,h*.5,z,.24,h,.15,ink)
    f.box(x,h*.5,z+.064,.14,h,.052,steel,'trim')
    f.face(x-.05,h*.5,z+.1,.016,h-.02,aluminum,'trim')
    for(const y of [.15,.4,2.72])if(y<h)f.box(x,y,z+.056,.25,.083,.12,gunmetal,'trim')
  }
  // The power circuit opens the entire width of the Arcade in one server
  // tick. These three permanent pieces must match the open collision solids.
  function arcade(b,tint){
    const {x,z,w,d,h}=relayShutter
    for(const [lo,hi] of [[b.z-b.d/2,z-d/2],[z+d/2,b.z+b.d/2]]){
      world.box(x,b.h/2,(lo+hi)/2,w,b.h,hi-lo,tint,'shell')
      world.box(x,.2,(lo+hi)/2,w+.08,.4,hi-lo,gunmetal,'concrete')
    }
    world.box(x,(b.h+h)/2,z,w,b.h-h,d,gunmetal,'shell')
    // Service conduits turn the corners of the arch outside the clear span.
    for(const direction of [-1,1]){
      const f=kit.frame(x+direction*w/2,z,direction,0)
      for(const s of [-1,1]){
        const u=s*(d/2+.139)
        f.box(u,h*.5,.09,.27,h,.214,ink,'trim')
        f.box(u,h*.5,.165,.195,h,.095,steel,'trim')
        f.box(u,.19,.203,.256,.38,.055,aluminum,'trim')
        f.box(u,h-.19,.203,.256,.38,.055,aluminum,'trim')
        for(let i=0;i<8;i++)f.face(u,.51+.258*i,.215,.167,.039,gunmetal)
        if(!low)for(const y of [.072,.305,h-.072,h-.305]){
          f.face(u,y,.232,.051,.051,ink)
          f.face(u,y,.234,.027,.027,brass)
        }
      }
      f.box(0,h+.122,.118,d+.56,.243,.251,steel,'trim')
      f.box(0,h+.515,.169,d+.54,.72,.187,ink,'trim')
      // Ribbed ceramic sound baffles and copper trim wrap the inner walls.
      const wall=kit.frame(x,z-direction*d/2,0,direction)
      for(let j=0;j<9;j++){
        const p=(j-4)*w/9
        for(const y of [.295,h-.295]){
          wall.face(p,y,.009,w/9-.017,.563,j%3?steel:gunmetal)
          wall.face(p,y-.183,.014,w/9-.028,.028,brass,'trim')
        }
        wall.face(p,h*.5,.008,w/9-.012,h-1.17,ink)
      }
      for(const y of [.601,h-.601])wall.face(0,y,.012,w,.041,aluminum,'trim')
    }
  }
  function shop(b,index){
    const {x,z,w,d,h,tone}=b
    const tint=shells[tone],light=accent[tone]
    const label=signs[index%signs.length]
    const ledge=3.26
    const hasArcade=x===relayShutter.x&&w===relayShutter.w&&Math.abs(z-relayShutter.z)<d/2
    if(hasArcade)arcade(b,tint)
    else {
      world.box(x,h*.5,z,w,h,d,tint,'shell')
      world.box(x,.2,z,w+.08,.4,d+.08,gunmetal,'concrete')
    }
    world.box(x,h-.14,z,w+.27,.26,d+.27,steel,'trim')
    world.box(x,h-.34,z,w+.16,.18,d+.16,ink)
    world.box(x,ledge-.28,z,w+.34,.24,d+.34,ink)
    world.box(x,ledge+.5,z,w+.38,.13,d+.38,aluminum,'trim')
    world.box(x,ledge+.61,z,w+.23,.08,d+.23,gunmetal)
    eachFace(b,kit,(f,width,nx,nz)=>{
      const outwardX=x+nx*(w/2+.23),outwardZ=z+nz*(d/2+.23)
      if(nearBuilding(outwardX,1.6,outwardZ)&&width<4.8)return
      const n=Math.max(1,Math.round((width-.56)/2.3))
      const cell=(width-.58)/n
      const activeFace=(nx>0&&x<0)||(nx<0&&x>0)||(nz>0&&z<0)||(nz<0&&z>0)
      const ad=Math.min(width-.65,4.2)
      const portal=hasArcade&&nx!==0
      if(portal){
        const u=(z-relayShutter.z)*nx
        const wing=nx*(width/2-2.63)
        panel(f,'s7',-wing,3.36,.198,3.94,.61,false)
        vent(f,u+nx*(relayShutter.d/2+.612),3.345,.113,.65,.461)
      }else if(ad>1.5){
        f.face(0,3.365,.067,width-.09,.63,ink)
        if(activeFace||width>5)panel(f,'s'+label,0,3.36,.198,ad,.65,false)
        else vent(f,0,3.37,.101,width-.58,.45)
      }
      if(!portal){
        f.face(0,2.835,.14,width-.13,.045,light,'led')
        halo(f,0,2.78,.19,width*1.18,.87,light)
      }
      if(activeFace&&width>3.6) {
        f.box(0,2.98,.39,width-.14,.11,.89,gunmetal)
        f.box(0,2.95,.85,width-.18,.075,.071,ink,'trim')
        f.face(0,2.937,.89,width-.3,.024,light,'led')
        f.box(0,2.898,.617,width-.38,.021,.08,0xffcd8b,'led')
        for(const s of [-1,1])f.beam(s*(width*.5-.22),3.2,s*(width*.5-.22),2.94,.8,.044,.043,steel)
      }
      for(let j=0;j<n;j++){
        const u=(j-(n-1)/2)*cell
        const [px,,pz]=f.p(u,2,.19)
        if(portal&&Math.abs(pz-relayShutter.z)<(relayShutter.d+cell)/2)continue
        if(nearBuilding(px,1.9,pz))continue
        if(!activeFace&&(j+index)%3===0)shutter(f,u,1.47,.07,cell-.14,2.5)
        else {
          const door=j===Math.floor(n*.5)
          streetGlass(f,u,door?1.48:1.596,.057,cell-.088,door?2.66:2.325,(j+index*3)%4)
          if(door){
            f.box(u,1.36,.11,.042,2.41,.08,ink,'trim')
            for(const s of [-1,1])f.box(u+s*.101,1.13,.164,.03,.55,.041,brass,'trim')
            f.box(u,.085,.077,cell,.16,.15,steel,'trim')
            f.face(u,2.53,.12,cell*.48,.022,sky,'led')
          }else{
            f.box(u,.37,.085,cell-.037,.1,.205,aluminum,'trim')
            f.face(u,.28,.145,cell-.12,.042,brass,'trim')
          }
        }
        if(!low&&j%2===0) {
          f.box(u,2.77,.166,.51,.074,.101,ink)
          f.face(u,2.77,.223,.415,.036,0xffc67f,'led')
        }
      }
      for(const s of [-1,1])pier(f,s*(width*.5-.15),h-.29,.063)
      const upper=h-4.1
      if(upper>.45){
        const n=Math.max(1,Math.round(width/1.6)),step=(width-.57)/n
        for(let j=0;j<n;j++){
          const u=(j-(n-1)*.5)*step
          if((index+j)%6===0)vent(f,u,3.79+upper/2,.052,step-.09,upper-.11)
          else{
            f.face(u,3.79+upper/2,.032,step-.066,upper-.08,(j+index)%3?0x8ab4d2:0xeadbc8,'glass',loc['w'+(4+(index+j)%4)])
            f.box(u+step*.488,3.79+upper/2,.054,.053,upper,.092,steel,'trim')
          }
        }
      }
      if(!low&&width>4){
        const u=width*.5-.215
        f.pipe(u,h*.49,.12,.053,h*.974,brass)
        for(let i=1;i<h;i+=.85)f.pipe(u,i,.12,.075,.063,ink,'trim',7)
      }
      if(activeFace&&width>5&&index%3===0){
        const u=-width*.5+.49
        f.box(u,4.5,.57,.166,2.93,1.04,ink)
        f.face(u,4.5,1.101,.141,2.68,light,'led')
        for(const s of [-1,1]){
          const [px,,pz]=f.p(u+.09*s,4.5,.57)
          const side=kit.frame(px,pz,nz*s,-nx*s)
          side.face(0,4.5,.009,.99,2.8,white,'sign',loc['a'+(index%4)])
        }
      }
    })
    // A recessed plant deck breaks up the skyline. Taller office stacks are
    // confined to roofs that already block both pedestrian and actor sightlines.
    const tower=(Math.hypot(x,z)>21 && Math.min(w,d)>4.2 && index%3!==0)
    if(tower) {
      const levels=2+(index%4)
      const sw=w-.78,sd=d-.75
      const top={x,z,w:sw,d:sd}
      world.box(x,h+levels*1.41,z,sw,levels*2.82,sd,glass,'shell')
      for(let level=0;level<levels;level++){
        const base=h+level*2.82
        world.box(x,base+.22,z,sw+.33,.36,sd+.33,gunmetal)
        world.box(x,base+.467,z,sw+.22,.07,sd+.22,brass,'trim')
        eachFace(top,kit,(f,width)=>{
          const count=Math.round(width/1.4),step=(width-.3)/count
          for(let j=0;j<count;j++){
            const u=(j-(count-1)/2)*step
            f.face(u,base+1.66,.028,step-.071,2.1,rand()<.28?0xced2cd:0x8196a2,'glass',loc['w'+(4+(index+level+j)%4)])
            f.box(u+step*.49,base+1.67,.06,.064,2.34,.13,steel,'trim')
          }
        })
      }
      const roof=h+levels*2.82
      world.box(x,roof,z,sw+.29,.34,sd+.29,steel)
      world.box(x,roof+.24,z,sw+.15,.1,sd+.15,light,'led')
      world.box(x,roof+.94,z,sw*.65,1.7,sd*.58,gunmetal)
      if(index%2){
        world.pipe(x,roof+2.1,z,.062,3.9,steel)
        world.pipe(x,roof+4,z,.095,.18,red,'led')
      }
    } else {
      world.box(x,h+.35,z,Math.min(4,w*.6),.7,Math.min(2,d*.61),steel)
      for(const s of [-1,1]) {
        world.pipe(x+s*.52,h+.75,z,.355,.17,ink,'steel',12)
        world.pipe(x+s*.52,h+.831,z,.3,.028,gunmetal,'trim',12)
      }
    }
  }
  function railing(b) {
    const {x,z,w,h,d,tone}=b
    const curbside=w<8&&d<8
    if(curbside){
      // Heat exchanger fins and crossbars sit almost flush with the load-bearing lid.
      world.box(x,h+.008,z,w-.22,.021,d-.22,ink,'trim')
      const span=w>d?w:d,depth=w>d?d:w
      const flank=w>d?kit.frame(x,z):kit.frame(x,z,1,0)
      for(let i=0;i<Math.floor((span-.26)/.128);i++){
        const offset=-span/2+.19+i*.128
        flank.box(offset,h+.029,0,.041,.033,depth-.279,steel,'grille')
      }
      for(const k of [-1,0,1])flank.box(0,h+.047,k*(depth*.5-.171),span-.28,.034,.061,gunmetal,'trim')
    }
    world.box(x,h*.5,z,w,h,d,0x596674,'concrete')
    world.box(x,h-.066,z,w+.022,.13,d+.022,ink,'trim')
    world.box(x,.135,z,w+.039,.265,d+.039,gunmetal)
    eachFace(b,kit,(f,width)=>{
      const count=Math.ceil(width/2.8),step=width/count
      for(let j=0;j<count;j++){
        const u=(j-(count-1)*.5)*step
        f.face(u,h*.52,.013,step-.058,h*.53,0x72828c,'shell')
        f.face(u,h-.26,.02,step*.94,.085,ink)
        f.face(u,h-.261,.022,Math.min(.51,step*.68),.045,tone?amber:sky,'led')
        f.box(u+.47*step,h*.49,.021,.053,h*.89,.04,steel,'trim')
        if(!curbside||step<.7)continue
        const y=h*.48
        f.box(u,y,.026,step-.108,h*.386,.052,gunmetal)
        f.face(u,y,.054,step-.169,h*.305,ink)
        const ww=step-.235
        if(j%2===0)vent(f,u,y,.055,ww,h*.284)
        else for(let k=0;k<7;k++){
          const px=u+(k-3)*ww*.116
          f.beam(px-.045,y-h*.139,px+.042,y+h*.139,.073,.027,.028,steel,'trim')
        }
        for(const s of [-1,1]) {
          const ux=u+s*(step/2-.089)
          f.box(ux,h*.5,.048,.082,h*.821,.048,gunmetal,'trim')
          f.face(ux,h*.5,.077,.01,h*.754,aluminum,'trim')
          for(const k of [.237,.752]) {
            f.box(ux,k*h,.079,.111,.063,.04,ink,'trim')
            f.face(ux,k*h,.103,.054,.012,aluminum,'trim')
          }
          f.face(u+s*(step/2-.161),h-.256,.034,.079,.041,0xff674a,'led')
        }
        const ww2=Math.min(step*.23,.492)
        f.face(u,h*.232,.033,ww2,.089,ink)
        for(let k=0;k<5;k++){
          const p=u+(k-2)*ww2*.18
          f.beam(p-.024,h*.232-.033,p+.008,h*.232+.033,.044,.035,.013,0xcd8d48,'trim')
        }
      }
    })
  }
  function cabinet(b,index){
    if(b.w>4.4&&b.h>2&&b.z>16)return courier(kit,b,loc,low)
    const {x,z,w,h,d,tone}=b
    const trim=[0xbc6839,0x3d7e83,0x9b654f][tone%3]
    world.box(x,h*.5,z,w,h,d,gunmetal)
    world.box(x,.13,z,w+.053,.23,d+.053,ink)
    world.box(x,h-.102,z,w+.029,.166,d+.029,aluminum,'steel')
    world.box(x,h-.04,z,w-.11,.079,d-.11,ink,'trim')
    eachFace(b,kit,(f,width)=>{
      if(width<.33)return
      const panels=Math.max(1,Math.round(width/1.4))
      const step=(width-.131)/panels,mid=h/2+.024
      for(let i=0;i<panels;i++){
        const u=(i-(panels-1)*.5)*step,ww=step-.065,hh=h-.46
        f.face(u,mid,.029,ww,hh,trim,'shell')
        if((index+i)%3===1&&h>1.5){
          vent(f,u,mid+.06,.045,ww*.81,hh*.58)
        }else{
          const tilt=(i%2===0?1:-1)*.26*ww
          f.beam(u-tilt,mid-hh*.45,u+tilt,mid+hh*.45,.052,.087,.061,gunmetal,'trim')
          f.beam(u-tilt+.02,mid-hh*.42,u+tilt+.02,mid+hh*.42,.085,.012,.005,aluminum,'trim')
        }
        f.box(u,mid+hh*.36,.055,Math.min(.5,ww*.69),.112,.062,ink)
        f.face(u,mid+.36*hh,.09,ww*.15,.031,i===0?amber:sky,'led')
        f.box(u+step*.48,mid,.034,.064,h-.22,.068,steel,'trim')
        if(!low&&ww>.67){
          f.box(u,mid-hh*.318,.05,ww*.52,.063,.058,ink,'trim')
          f.face(u,mid-hh*.315,.086,ww*.468,.032,gunmetal,'trim')
          f.face(u,mid-hh*.371,.073,ww*.31,.023,ceramic,'trim')
          for(const s of [-1,1]){
            f.box(u+s*.374*ww,mid+.277*hh,.076,.082,.181,.068,gunmetal,'trim')
            f.box(u+s*.374*ww,mid+.28*hh,.113,.063,.111,.019,aluminum,'trim')
            f.face(u+s*.374*ww,mid+.281*hh,.126,.044,.016,ink,'trim')
          }
        }
        if(!low)for(const s of [-1,1]) {
          f.face(u+s*.38*ww,mid-.35*hh,.084,.05,.054,ink)
          f.face(u+s*.38*ww,mid-.35*hh,.086,.025,.029,aluminum)
        }
      }
      for(const side of [-1,1]) {
        f.box(side*(width*.5-.044),h*.5,.042,.09,h-.09,.085,ink,'trim')
        f.face(side*(width*.5-.044),h*.74,.09,.039,h*.17,amber,'led')
      }
      if(h>1.7&&width>2.4&&index%2===1)panel(f,'s'+((index+3)%retailCount),0,mid,.137,Math.min(1.23,width-.41),.32)
    })
  }
  function directions(f,width,y,nz){
    const span=width-.58,body=span*.39,h=body*.5
    f.box(0,y,.105,span+.07,h+.16,.11,ink,'trim')
    for(const side of [-1,1]){
      const west=side*nz<0
      const color=west?amber:sky
      f.face(side*(body/2+.034),y,.169,body,h,white,'sign',loc[west?'routeA':'routeB'])
      const x=side*span*.448
      for(const direction of [-1,1]){
        f.beam(x-.102*side,y+direction*h*.255,x+.1*side,y,.175,.074,.025,color,'led')
      }
      halo(f,x,y,.191,.76,1.13,color)
    }
  }
  function facade(b,index){
    const {x,z,w,d,h,tone}=b
    const tall=h>=4
    world.box(x,h/2,z,w,h,d,glass,'shell')
    world.box(x,.17,z,w+.09,.34,d+.09,gunmetal,'concrete')
    world.box(x,h-.1,z,w+.127,.18,d+.127,steel)
    eachFace(b,kit,(f,width,nx,nz)=>{
      if(width<1.17){
        if(width>.49){
          f.box(0,h/2,.057,width*.42,h-.1,.092,gunmetal)
          f.face(-width*.17,h/2,.109,.04,h-.39,tone?amber:sky,'led')
        }
        return
      }
      for(const side of [-1,1])pier(f,side*(width/2-.13),h-.15,.035)
      if(tall){
        const count=Math.max(1,Math.round(width/1.81)),step=(width-.51)/count
        for(let j=0;j<count;j++){
          const u=(j-(count-1)/2)*step
          if(j===0&&index%3===0) {
            panel(f,'a'+((index%3)+1),u,1.63,.162,step-.14,2.46)
          }else streetGlass(f,u,1.68,.041,step-.062,2.48,(index+j)%4)
        }
        vent(f,0,h-.51,.043,width-.5,.5)
        f.box(0,3.057,.062,width-.16,.139,.21,steel,'trim')
        f.face(0,3.054,.172,width-.31,.053,tone?amber:sky,'led')
        halo(f,0,3.06,.192,width-.11,.88,tone?amber:sky)
      }else if(width>2.4){
        const approach=(Math.abs(z-10.7)<.01&&nz>0)||(Math.abs(z+23.15)<.01&&nz<0)
        f.face(0,h*.5,.038,width-.36,h-.63,ink)
        if(approach)directions(f,width,h*.59,nz)
        else{
          const key=z<-20?'s5':x>29?'s9':'s'+((index+5)%retailCount)
          panel(f,key,0,h*.59,.156,width-.55,Math.min(h*.49,width*.227))
        }
        for(const side of [-1,1])f.face(side*(width*.5-.241),h*.5,.162,.031,h-.36,nx?sky:amber,'led')
        vent(f,0,.48,.05,width-.68,.23)
      } else vent(f,0,h*.5,.039,width-.41,h-.61)
    })
  }
  function roof(b){
    const {x,y,z,w,h,d,tone}=b
    world.box(x,y+h/2,z,w,h,d,steel,'shell')
    world.box(x,y+.10,z,w+.24,.163,d+.24,ink)
    world.box(x,y+h-.092,z,w+.21,.17,d+.21,aluminum,'trim')
    const rails=Math.max(2,Math.floor(w/2.1))
    for(let i=0;i<rails;i++){
      const px=x+w*((i+.5)/rails-.5)
      world.box(px,y-.034,z,.16,.081,d-.05,ink,'trim')
      world.box(px,y-.084,z,.072,.023,d-.42,i%3===0?sky:0xffce92,'led')
    }
    for(let i=0;i<Math.floor(d/3);i++)world.box(x,y-.03,z+d*((i+.5)/Math.floor(d/3)-.5),w,.062,.13,gunmetal)
    eachFace(b,kit,(f,width,nx,nz)=>{
      const light=tone?amber:sky
      f.face(0,y+.23,.043,width,.038,light,'led')
      if(h>1.4){
        const count=Math.ceil(width/1.54),step=width/count
        for(let i=0;i<count;i++){
          const u=(i-(count-1)/2)*step
          streetGlass(f,u,y+h*.52,.033,step-.07,h-.68,4+(i+tone)%4)
        }
        if(nz)panel(f,'s0',0,y+.35,.34,7.05,1.02)
        if(nx)panel(f,'s12',0,y+.44,.37,5.1,.71)
      }
      if(w>12&&h<1.4&&width>8)panel(f,'s9',0,y+.345,.231,4.56,.75)
    })
  }
  function planter(b) {
    const {x,z,w,h,d}=b
    world.box(x,h/2,z,w,h,d,steel,'concrete')
    world.box(x,h-.075,z,w+.029,.13,d+.029,aluminum,'trim')
    world.box(x,h-.03,z,w-.2,.062,d-.2,0x203c3d,'concrete')
    eachFace(b,kit,(f,width)=>f.face(0,.175,.031,width-.35,.03,sky,'led'))
    // Wide folded leaves sit below eye line so the sensing silhouettes stay readable.
    for(let i=0;i<(low?22:46);i++){
      const tx=x+(rand()-.5)*(w-.74),tz=z+(rand()-.5)*(d-.74)
      const a=rand()*Math.PI*2, size=.14+rand()*.25
      const blade=kit.frame(tx,tz,Math.sin(a),Math.cos(a))
      const p=blade.p
      const u=p(0,h,.0),mid=p(0,h+size,.25),tip=p(0,h+size*.72,.46)
      const l=p(-.14,h+size*.89,.22),r=p(.14,h+size*.89,.22)
      const tint=[0x387b5e,0x306052,0x468977,0x618674][i%4]
      blade.quad('trim',tint,u,l,tip,mid)
      blade.quad('trim',0x46856c,u,mid,tip,r)
    }
  }
  let shopIndex=0
  for(const [i,b] of boxes.entries()){
    if(b.kind==='lodge')shop(b,shopIndex++)
    else if(b.kind==='curb')railing(b)
    else if(b.kind==='bin')cabinet(b,i)
    else if(b.kind==='panel')facade(b,i)
    else if(b.kind==='spruce')planter(b)
    else if(b.kind==='canopy')roof(b)
    else throw new Error('Unmapped footprint: '+b.kind)
  }
  // The elevated signs face both approaches, outside the branching paths.
  for(const [i,site] of sites.entries()){
    const px=i?26.77:-22.6,pz=i?-17.25:-16
    const sy=i?5.95:6.28
    for(const side of [-1,1]){
      const f=kit.frame(px,pz,0,side)
      panel(f,'a'+(i+4),0,sy+1.36,.17,1.83,3.64)
      halo(f,0,sy+1.36,.19,3.1,5.9,i?sky:amber)
      panel(f,'s'+(i+8),0,sy-1.37,.217,4.27,.78,false)
    }
    world.box(px,sy+1.27,pz,2.05,3.97,.24,ink)
    for(const sign of [-1,1])world.box(px+sign*.74,sy-.13,pz,.13,2.83,.13,steel)
    const target=kit.frame(site.x,site.z+1.7,0,-1)
    if(i)target.box(0,4.57,0,1.68,.143,.42,sky,'led')
  }
  addDistrictDetails(kit,loc,low)
  const group=kit.finish('Rain District',materials)
  scene.add(group)
  const updater=buildTransit(scene,materials,loc,low)
  return (time,_camera)=>{
    clock.value=time
    updater(time)
  }
}

function buildTransit(scene,materials,loc,low) {
  const kit=streetscape(low),world=kit.frame()
  // The upper concourse is on one long curve. Cambered rails, girders and
  // ribbons of glass are built from parallel offsets on the same spline.
  const route=new T.CatmullRomCurve3([
    new T.Vector3(-52,8.7,-4),new T.Vector3(-29,8.35,-5),
    new T.Vector3(-12,8.24,-1),new T.Vector3(7,8.24,1),
    new T.Vector3(22,8.51,4),new T.Vector3(42,9.3,2),new T.Vector3(54,10,-3),
  ])
  const n=low?38:72
  const at=(t,offset,y)=>{
    const point=route.getPointAt(t),a=route.getTangentAt(t)
    return [point.x-a.z*offset,point.y+y,point.z+a.x*offset]
  }
  const rails=[[-2.4,-1.1,-1.95,-.43,steel,'steel'],[-2.39,-.43,-2.42,-.15,ink,'steel'],
    [-2.359,-.41,-2.36,-.34,sky,'led'],[-2.42,-.15,2.42,-.15,steel,'shell'],
    [2.42,-.15,2.39,-.43,ink,'steel'],[2.39,-.43,1.95,-1.1,steel,'steel'],
    [1.95,-1.1,-2.4,-1.1,gunmetal,'shell']]
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n
    for(const [u,y,v,z,col,kind] of rails)world.quad(kind,col,at(a,v,z),at(b,v,z),at(b,u,y),at(a,u,y))
    for(const side of [-1,1]){
      const v=2.426*side
      for(const k of [0,.71]){
        const y=k-.12
        const q=[at(a,v,y),at(b,v,y),at(b,v,y+.08),at(a,v,y+.08)]
        if(side<0)q.reverse()
        world.quad('steel',aluminum,...q)
      }
      const light=[at(a,v,-.38),at(b,v,-.38),at(b,v,-.327),at(a,v,-.327)]
      if(side<0)light.reverse()
      world.quad('led',i%8===1?amber:sky,...light)
      const [x,y,z]=at(a,v,0)
      world.box(x,y+.26,z,.075,1.02,.08,steel,'trim')
    }
  }
  const station=kit.finish('Rain District / elevated line',materials)
  scene.add(station)
  const cars=[]
  for(let j=0;j<3;j++){
    const shell=streetscape(low)
    const base=shell.frame()
    base.box(0,1.31,0,8.84,2.35,2.63,gunmetal)
    base.box(0,.33,0,8.95,.54,2.78,ink)
    base.box(0,2.46,0,8.71,.25,2.58,ceramic,'trim')
    for(const s of [-1,1]){
      const f=shell.frame(0,1.32*s,0,s)
      f.box(0,.72,.02,8.8,.39,.14,ceramic)
      f.face(0,.59,.1,8.69,.063,sky,'led')
      f.face(0,2.27,.037,8.73,.069,amber,'led')
      for(let k=0;k<7;k++) {
        const x=(k-3)*1.224
        f.face(x,1.57,.025,1.111,1.13,0xffded4,'glass',loc['w'+(4+(j+k)%4)])
        if(k===1||k===5)f.box(x,1.41,.055,.079,1.85,.076,steel,'trim')
      }
      const cab=shell.frame(s*4.429,0,s,0)
      cab.face(0,1.59,.02,2.42,1.29,ink)
      cab.face(0,1.76,.046,2.1,.44,white,'sign',loc.s12)
      for(const i of [-1,1])cab.face(i*.92,.77,.03,.42,.159,s>0?sky:red,'led')
    }
    const car=shell.finish('Rainline / carriage '+j,materials)
    scene.add(car)
    cars.push(car)
  }
  return time=>{
    const distance=(time*6+30)%163
    for(const [i,car] of cars.entries()){
      const k=(distance-i*9.35)/route.getLength()
      car.visible=k>.015&&k<.985
      if(!car.visible)continue
      car.position.copy(route.getPointAt(k))
      const direction=route.getTangentAt(k)
      car.rotation.y=-Math.atan2(direction.z,direction.x)
    }
  }
}
