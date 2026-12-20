import { plateUV } from './orbital-wear.js'

// Equipment on Aphelion is grouped into serviceable bays rather than random
// trim. Long pipes terminate in junctions, observation decks have railings,
// and each pressure lock carries its own indicator and emergency release.
const charcoal=0x14212b,dark=0x293944,haze=0x4b697c,old=0x817b67,silver=0x9aa9ae
const brass=0xbe8452,copper=0xb35a32,ice=0x89ecff,amber=0xfb9836,red=0xb83b21
const signs=[-1,1]

function display(f,u,w,seed,low){
  const pad=w*.29
  f.plate(u,1.84,.136,w*.83,1.68,.041,.13,charcoal)
  f.plate(u,1.83,.176,w*.79,1.56,.03,.112,seed%3?dark:haze)
  f.plate(u,2.02,.203,w*.66,.614,.028,.084,charcoal)
  f.decal('monitor'+seed%4,u,2.02,.232,w*.59,.443)
  f.box(u,2.388,.217,w*.61,.059,.107,silver,'trim')
  f.glow(u,2.35,.243,w*.48,.021,seed%2?ice:amber,2)
  f.plate(u+pad*.43,1.4,.207,w*.3,.41,.021,.039,dark)
  f.decal('chart'+((seed+1)%4),u+pad*.43,1.4,.231,w*.27,.31)
  for(let j=0;j<4;j++){
    const x=u-pad+.057+j*.102
    f.box(x,1.419,.227,.084,.26,.046,charcoal,'trim')
    f.glow(x,1.457,.253,.033,.058,(j+seed)%3===0?amber:ice,(j+seed)%2===0?2:.44)
    if(!low)f.box(x,1.359,.25,.04,.04,.035,silver,'trim')
  }
  for(const s of signs){
    const x=u+s*w*.358
    f.panel(x,1.83,.213,.034,1.15,silver)
    f.panel(x,1.42,.215,.039,.19,copper)
    f.panel(x,2.31,.215,.039,.13,copper)
  }
}

function pumps(f,u,w,seed,low){
  const bottom=.84,top=2.69
  f.plate(u,1.79,.136,w*.86,2,.028,.121,charcoal)
  const offset=u-w*.217
  for(let j=0;j<3;j++){
    const x=offset+j*w*.118,col=[silver,copper,haze][j],radius=j===0?.063:.047
    f.beam([x,bottom,.21],[x,top,.21],radius,col,'trim',low?5:9)
    for(const y of [1.14,2.33]){
      f.beam([x,y-.069,.21],[x,y+.069,.21],radius+.018,old,'trim',low?6:9,true)
      if(!low)f.beam([x,y-.021,.21],[x,y+.021,.21],radius+.026,dark,'trim',9,true)
    }
  }
  const right=u+w*.222
  f.plate(right,1.88,.172,w*.294,1.54,.057,.067,seed%2?copper:haze)
  f.decal('station'+seed%4,right,2.306,.231,w*.255,.174)
  for(let i=0;i<5;i++)f.box(right,1.25+.059*i,.237,w*.209,.029,.033,charcoal,'trim')
  f.panel(right,1.92,.233,w*.21,.42,dark)
  f.decal('chart'+seed%4,right,1.92,.235,w*.195,.343)
  f.glow(right,1.604,.235,w*.111,.027,amber,2)
}

function braces(f,u,w,seed,low){
  f.plate(u,1.8,.138,w*.83,1.84,.027,.161,dark)
  const span=w*.328
  for(const s of signs){
    f.beam([u+s*span,.976,.214],[u-s*span,2.622,.214],.066,haze,'trim',4)
    f.box(u+s*span,1.82,.187,.087,1.75,.107,silver,'trim')
    for(const y of [1.045,2.54]){
      f.box(u+s*span,y,.224,.183,.165,.087,dark,'trim')
      if(!low)f.beam([u+s*span,y,.266],[u+s*span,y,.278],.044,old,'trim',6,true)
    }
  }
  f.plate(u,1.8,.25,w*.378,.548,.028,.068,charcoal)
  f.decal(seed%3===0?'freight':'station'+seed%4,u,1.8,.28,w*.335,.317)
}

function louvres(f,u,w,seed,low) {
  const width=w*.76
  f.plate(u,1.77,.133,width,1.48,.035,.11,charcoal)
  const n=low?7:11
  for(let k=0;k<n;k++){
    const v=1.155+k*1.22/(n-1)
    f.box(u,v,.18,width-.179,.057,.089,k%4===0?dark:haze,'trim')
  }
  f.box(u+width*.285,1.766,.221,.046,1.33,.046,dark,'trim')
  f.box(u-width*.285,1.766,.221,.046,1.33,.046,dark,'trim')
  if(seed%3===1)f.glow(u,2.478,.171,w*.374,.021,amber,1.22)
  if(seed%2===0)f.decal('fire',u,2.676,.141,.86,.14)
}

function locker(f,u,w,seed,low) {
  const code=seed%9
  const offset=seed%2===0?-.1:.1
  f.decal('id'+code,u+w*offset,2.129,.143,Math.min(2.08,w*.68),.541)
  f.panel(u,1.711,.142,w*.826,.016,charcoal)
  f.panel(u,1.682,.141,w*.834,.009,silver)
  f.box(u-w*.24,1.412,.18,.287,.064,.068,charcoal,'trim')
  f.panel(u-w*.24,1.412,.216,.174,.027,old)
  f.decal(seed%3===1?'service':'chart'+seed%4,u+w*.168,1.348,.143,Math.min(.823,w*.36),.191)
  f.panel(u,.97,.141,w*.65,.048,seed%2?silver:brass)
  if(!low){
    for(const s of signs){
      f.box(u+w*.376*s,1.23,.158,.082,.316,.061,charcoal,'trim')
      for(const j of signs)f.box(u+w*.376*s,1.23+j*.084,.18,.092,.041,.041,silver,'trim')
    }
  }
}

export function fitBay(f,u,w,seed,low) {
  const kind=(seed*31+Math.floor(seed/7)*17)%13
  if(w<2.05||kind===0||kind===4||kind===8)return louvres(f,u,w,seed,low)
  if(kind===1||kind===9)return pumps(f,u,w,seed,low)
  if(kind===3||kind===5)return braces(f,u,w,seed,low)
  if(kind===2||kind===6)return display(f,u,w,seed,low)
  return locker(f,u,w,seed,low)
}

// A dark pocket behind each pull, powder-coated feet and a polished centre
// where gloves have worn the coating away. Max projection stays under 30 cm.
export function deckPull(f,x,y,vertical,low) {
  const point=(t,v)=>[x+(vertical?0:t),y+(vertical?t:0),v]
  const span=vertical?.167:.262
  const w=vertical?.186:.71,h=vertical?.51:.204
  const base=vertical?.19:.166
  if(low)f.box(x,y,(base+.245)/2,w,h,.245-base,0x727d7d,'trim')
  else f.plate(x,y,base,w,h,.245-base,.04,0x727d7d,'trim')
  f.panel(x,y,.246,w-.043,h-.045,0x0e161a)
  for(const s of signs) {
    const [u,v]=point(span*s,0)
    f.box(u,v,.267,.071,.074,.039,0x995129,'trim')
    if(!low)f.panel(u,v,.287,.018,.018,silver,'trim')
    if(!low)f.beam(point(s*span,.276),point(s*span*.62,.276),.022,0xca773a,'trim',6)
  }
  const grip=low?span:.62*span
  f.beam(point(-grip,.276),point(grip,.276),.021,0xcad3cf,'trim',low?4:6)
}

// The tracks keep the ends straight. In the middle the folded steel yields
// around a cart-height strike. The same crease crosses neighbouring slats.
function rolledSteel(f,u,w,seed,low) {
  const n=low?10:16
  const tile=seed%2?0:3
  const hit=tile===0?.28:.69, level=tile===0?.32:.27
  const straight=[0,1],dented=low?[0,hit,1]:[0,hit-.172,hit-.043,hit+.037,hit+.185,1]
  const tint=seed%2?0x8a9ca2:0x748e99
  function point(x,t,v) {
    const dent=Math.max(0,1-Math.abs(x-hit)*4.8)*Math.max(0,1-Math.abs(t-level)*6.6)
    return [u+(x-.5)*w,.189+t*2.48-.029*dent,v-.033*dent]
  }
  for(let i=0;i<n;i++){
    const bottom=i/n,fold=(i+.124)/n,top=(i+.934)/n
    const shade=.95+.054*Math.sin(i*79+seed)
    // Beyond the impact all five strips are coplanar. Keep one span there.
    const stops=bottom>level+1/6.6||(i+1)/n<level-1/6.6?straight:dented
    for(let j=1;j<stops.length;j++){
      const a=stops[j-1],b=stops[j]
      const lb=point(a,bottom,.152),rb=point(b,bottom,.152)
      const lf=point(a,fold,.188),rf=point(b,fold,.188)
      const lt=point(a,top,.169),rt=point(b,top,.169)
      f.surface([lb,rb,rf,lf],0x3b484d,'trim',.77,plateUV(tile,a,bottom,b,fold))
      f.surface([lf,rf,rt,lt],tint,'hull',shade,plateUV(tile,a,fold,b,top))
      if(!low){
        const lip=(i+.995)/n
        f.surface([lt,rt,point(b,lip,.146),point(a,lip,.146)],0xb2bab5,'trim',.98,plateUV(tile,a,top,b,lip))
      }
    }
  }
}

export function shutter(f,u,w,seed,low){
  const rim=seed%2?dark:old
  f.plate(u,1.49,.025,w,2.919,.082,.14,charcoal)
  f.plate(u,1.47,.107,w-.28,2.77,.005,.127,0x0b1218)
  rolledSteel(f,u,w-.398,seed,low)
  deckPull(f,u,1.13,false,low)
  for(const s of signs){
    const x=u+s*(w*.5-.117)
    f.box(x,1.53,.13,.193,2.85,.139,silver,'trim')
    f.box(x,1.539,.196,.087,2.62,.063,dark,'trim')
    f.glow(x,2.318,.23,.039,.57,s===1?red:amber,2.13)
    f.decal('warning',u+s*w*.242,.366,.191,w*.345,.113)
  }
  f.box(u,2.79,.163,w-.16,.236,.148,rim,'trim')
  f.glow(u,2.754,.241,w*.551,.047,amber,2)
  f.plate(u,1.717,.189,w*.67,.706,.041,.073,charcoal)
  f.decal('station'+seed%4,u,1.733,.234,w*.61,.352)
  f.panel(u,1.51,.234,w*.53,.014,brass)
}

function fence(f,w,h,v,low) {
  const n=Math.ceil(w/1.75)
  for(let i=0;i<=n;i++){
    const u=-w*.5+i*w/n
    f.box(u,h+.485,v,.067,.97,.067,dark,'trim',true)
    f.box(u,h+.113,v,.126,.226,.139,haze,'trim',true)
    if(i%3===0)f.box(u,h+.966,v,.094,.055,.097,amber,'light',true)
  }
  for(const y of low?[.928]:[.442,.928]){
    f.beam([-w*.5,h+y,v],[w*.5,h+y,v],.045,y>.8?old:haze,'trim',low?4:6)
  }
}

function antenna(f,x,h,z,r,low) {
  const point=(y,v=0)=>[x,h+y,z+v]
  f.beam(point(0),point(.94),.49,dark,'hull',8,true)
  f.beam(point(.84),point(1.58),.298,silver,'trim',8,true)
  f.beam(point(1.32),point(r),.127,haze,'trim',8,true)
  for(const side of signs){
    f.beam(point(.12,side*.99),point(2.17),.073,old,'trim',5)
    f.box(x,h+r-.87,z+.5*side,.146,1.12,.124,old,'trim',true)
    f.box(x,h+r-.881,z+.32*side,.11,.113,.584,dark,'trim',true)
    if(!low)f.beam(point(1.635,side*.29),point(r+.44,side*.29),.019,silver,'trim',5)
  }
  f.beam(point(r),point(r+.18),.069,red,'light',6,true)
  f.halo(x,h+r+.113,z,.78,red,.198)
}

function duct(f,x,h,z,w,m,low) {
  f.box(x,h+.44,z,w,.879,m,charcoal,'hull',true)
  f.box(x,h+.881,z,w+.108,.102,m+.14,old,'trim',true)
  for(const s of signs){
    f.box(x,h+.421,z+s*m*.5,w-.197,.628,.07,haze,'trim',true)
    for(let i=0;i<(low?3:6);i++){
      f.box(x,h+.235+i*(low?.19:.084),z+s*(m*.5+.076),w-.291,.034,.089,charcoal,'trim',true)
    }
  }
}

export function skyline(dock,blocks){
  const low=dock.low
  for(const [i,b] of blocks.entries()){
    if(b.kind!=='house'||b.w<4.34||b.d<3.71)continue
    const f=dock.frame(b.x,b.z),h=b.h
    dock.locate(b.x,b.z)
    const span=Math.min(9,b.w-.24)
    if(i%3===0||b.z>12)fence(f,span,h,b.d*.5-.153,low)
    if(i%2===0&&b.d>5.6)fence(f,span,h,-b.d*.5+.153,low)
    if(i%4===0&&b.w>5.19){
      const side=b.x>0?-1:1
      duct(f,side*(b.w*.5-1.62),h,-b.d*.5+.887,2.71,1.31,low)
    }
    if(i%5===2&&b.w>6.4){
      // The outbound Arrivals patrol crosses the north lip of this roof.
      const setback=b.x===32&&b.z===31 ? 3.98 : 1.58
      antenna(f,-b.w*.5+1.03,h,-b.d*.5+setback,4.46+i%3,low)
    }
    if(i%4===2&&b.d>5.8){
      const bed=dock.frame(b.x,b.z+b.d*.5)
      bed.box(0,h-.65,.35,span,.259,.77,dark,'trim',true)
      bed.box(0,h-.57,.76,span,.187,.073,old,'trim',true)
      fence(bed,span-.26,h-.52,.724,low)
      for(const s of signs){
        const u=s*(span*.5-.337)
        bed.beam([u,h-1.43,.17],[u,h-.793,.668],.081,silver,'trim',4)
      }
      bed.glow(0,h-.656,.801,span*.53,.046,ice,1.7)
    }
  }
}
