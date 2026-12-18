import * as T from 'three'
import { shops } from '../../shared/lantern-walk.js'
import { windowBox } from './interiors.js'

const white=0xffffff, warm=0xffcc81, ruby=0xe1472d, ice=0xb1e8f9, wood=0x926649
const iron=0x141d23, tin=0x4c5a62, doors=0x3a251e, limestone=0xc2ab8e, bone=0xe4ccae
const red=0x94301e,brass=0xae7643,green=0x295844
const glow=new T.Color(0xffbd76).multiplyScalar(2.19)
const uv=[0,0,1,0,1,1,0,1]
const bricks={cinema:0xe4c6ad,noodles:0xcb9274,laundry:0xcdbcb2,vinyl:0xb08f78,inn:0xd59973}

function windows(f,loc,w,h,entrance,low) {
  const floors=Math.ceil((h-4.15)/3.33),dy=(h-4.15)/floors
  const bays=Math.max(2,Math.floor((w-.68)/2.03)),dx=(w-.68)/bays
  for(let i=0;i<floors;i++){
    const y=4.15+(i+.487)*dy
    const ww=dx*.696,height=dy*.66
    for(let j=0;j<bays;j++){
      const x=(j-(bays-1)*.5)*dx
      const idx=(i*79+j*41+Math.floor(h))%13,lit=idx%3===1
      f.face(x,y,.014,ww+.159,height+.143,0x18161a)
      f.face(x,y,.025,ww,height,lit?0xffcd93:idx%3?0x758083:0x4d687a,'glass',loc['w'+(4+idx%4)])
      f.box(x,y-height/2-.054,.087,ww+.276,.125,.186,limestone,'mortar')
      f.face(x,y+.081,.038,ww,.057,iron)
      f.face(x,y,.043,.061,height,tin)
      if(lit)f.face(x,y+.264*height,.06,ww-.121,.064,0xffcd8b,'led')
      if(!low&&entrance){
        f.box(x,y+height/2+.119,.06,ww+.366,.233,.155,bone,'mortar')
        f.box(x,y+height/2+.15,.12,.207,.297,.101,limestone,'mortar')
        for(const side of [-1,1])f.box(x+side*ww*.49,y,.065,.072,height,.104,tin)
      }
      if(idx===3||idx===9){
        f.box(x,y-height*.31,.283,ww*.721,.419,.467,tin)
        for(let r=-3;r<=3;r++)f.face(x,y-height*.31+r*.048,.519,ww*.561,.029,iron)
      }
    }
  }
  f.box(0,h+.253,.115,w+.24,.263,.327,limestone,'mortar')
  f.box(0,h+.41,.161,w+.422,.123,.418,tin)
  f.box(0,h-.171,.051,w,.23,.121,bone,'mortar')
  if(!entrance)return
  for(const side of [-1,1]){
    f.box(side*(w-.389)/2,h*.5,.104,.399,h,.236,limestone,'mortar')
    f.box(side*(w-.389)/2,3.72,.142,.607,.296,.317,tin)
    f.box(side*(w-.389)/2,.361,.093,.482,.783,.256,tin)
  }
  if(!low)for(let i=0;i<Math.ceil(w/.38);i++){
    f.box(.38*(i+.5)-w/2,h+.042,.124,.152,.156,.274,bone,'mortar')
  }
}

function door(f,x,w,loc,role){
  const depth=2.73
  f.box(x,depth*.5,-.066,w,depth,.281,doors)
  const n=2,step=(w-.12)/n
  for(let i=0;i<n;i++){
    const u=x+(i-.5)*step
    f.face(u,1.571,.079,step-.089,2.072,0xd1b58b,'glass',loc.w2)
    f.box(u,.253,.111,step-.086,.369,.071,wood,'planks')
    f.face(u,1.16,.148,step-.07,.135,iron)
    const latch=u+.328*step*(i===0?1:-1)
    f.box(latch,1.163,.178,.039,.543,.045,brass,'trim')
    f.box(latch,1.371,.119,.057,.053,.112,brass,'trim')
  }
  f.box(x,2.879,-.153,w,.248,.517,iron)
  f.face(x,2.865,.113,w*.919,.202,0xfdf4dc,'silk',role==='vinyl'?loc.late:loc[role])
  f.face(x,1.952,.134,.717,.237,white,'silk',loc.onair)
}

function back(f,w,h,loc,b){
  const n=Math.max(1,Math.floor(w/3.1))
  f.box(0,3.782,.115,w,.342,.272,limestone,'mortar')
  for(let i=0;i<n;i++){
    const u=((i+.5)/n-.5)*w
    const width=w/n-.37
    if(i===1 && h>10)door(f,u,width,loc,b.role)
    else{
      f.box(u,1.774,.038,width,3.26,.106,iron)
      f.face(u,1.702,.097,width-.206,2.868,0x696965,'grille')
      for(let j=0;j<13;j++)f.face(u,.399+j*.208,.106,width-.233,.029,iron)
      if(i%2===0)f.face(u,1.78,.131,1.17,1.43,0xc09f80,'silk',loc.playbill)
    }
    f.box(u,3.322,.166,width*.82,.166,.533,tin)
    f.face(u,3.273,.444,width*.554,.052,warm,'led')
  }
  for(const s of [-1,1]){
    f.pipe(s*(w-.372)*.5,h/2,.153,.068,h,tin,'trim',6)
    for(let j=.56;j<h;j+=2.12)f.pipe(s*(w-.372)*.5,j,.153,.091,.084,iron,'trim',6)
  }
  windows(f,loc,w,h,false,true)
}

function marquee(f,w,loc) {
  f.box(0,3.737,.907,w+.71,1.184,1.96,red)
  f.face(0,3.766,1.899,w-.39,.977,white,'silk',loc.now)
  for(const y of [3.092,4.398]){
    f.box(0,y,.936,w+.94,.163,2.142,brass)
    f.face(0,y,2.02,w+.82,.071,ruby,'led')
    for(let j=-18;j<=18;j++)f.face(j*.232,y,2.024,.093,.088,glow,'led')
  }
  f.box(0,5.58,.391,6.75,1.427,.683,iron)
  f.face(0,5.581,.744,6.546,1.231,white,'silk',loc.cinema)
  f.face(0,5.579,.757,8.62,2.498,ruby,'haze',uv)
}

function storefront(f,loc,b,low) {
  const {role,d:w,h}=b
  const count=Math.round((w-.74)/2.197),dx=(w-.74)/count
  const front=role==='laundry'?0x385d68:role==='vinyl'?green:role==='noodles'?red:doors
  const lamp=role==='laundry'?ice:glow
  for(let j=0;j<count;j++){
    const u=(j-(count-1)/2)*dx
    if(j===(role==='noodles'?count-2:Math.floor(count/2)))door(f,u,dx,loc,role)
    else windowBox(f,u,dx,j,role,loc,low)
  }
  f.box(0,3.373,.059,w-.516,.855,.391,front)
  f.face(0,3.392,.261,Math.min(w*.785,5.033),.827,white,'silk',loc[role])
  windows(f,loc,w,h,true,low)
  if(role==='cinema')return marquee(f,w,loc)
  for(const y of [2.88,3.846]){
    f.box(0,y,.287,w-.019,.147,.786,tin)
    f.face(0,y-.035,.694,w-.03,.037,lamp,'led')
  }
  f.box(0,2.882,.778,w-.23,.103,.565,front)
  f.face(0,2.805,1.064,w-.209,.147,front,'planks')
  f.face(0,2.826,1.068,w-.353,.034,brass,'trim')
  for(let j=0;j<=count;j++){
    const u=(j-count/2)*dx
    f.box(u,2.701,.639,.072,.061,.776,iron)
    if(!low)f.face(u,2.662,1.042,.106,.074,warm,'led')
  }
  if(role==='noodles'){
    for(let i=-4;i<=4;i++){
      const u=(count-3)*dx*.5+i*.337
      f.box(u,2.47,.912,.326,.666,.028,0x6c2219,'planks')
      if(i%2===0)f.face(u,2.482,.932,.216,.269,0xffd397,'silk',loc['record'+(i+4)])
    }
  }
}

export function blocks(kit,loc,low){
  for(const b of shops){
    const side=b.x>50?-1:1,front=kit.frame(b.x+side*b.w/2,b.z,side,0)
    const {d,w,h,x,z,role}=b
    const color=bricks[role]
    front.box(0,(h+2.914)*.5,-w/2,d,h-2.914,w,color,'brick')
    front.box(0,1.477,-(w+1.87)/2,d,2.954,w-1.87,color,'brick')
    for(const s of [-1,1]){
      front.box(s*(d-.293)*.5,1.526,-.818,.332,3.05,1.988,color,'brick')
      const adjacent=shops.some(q=>q!==b&&q.x>50&&b.x>50&&Math.abs(q.z-s*(q.d+d)*.5-z)<.003)
      if(!adjacent){
        const sideWall=kit.frame(x,z+s*d*.5,0,s)
        back(sideWall,w,h,loc,b)
      }
    }
    storefront(front,loc,b,low)
    if(x<50)back(kit.frame(x-w/2,z,-1,0),d,h,loc,b)
    front.box(0,h+.16,-w*.64,d*.48,.328,w*.35,tin)
    for(const s of [-1,1]){
      front.pipe(d*.143*s,h+.752,-w*.56,.284,1.088,iron)
      front.pipe(d*.143*s,h+1.32,-w*.56,.358,.058,brass)
    }
  }
}
