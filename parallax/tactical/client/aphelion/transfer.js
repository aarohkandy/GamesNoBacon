import { amber,blue,bronze,carbon,copper,cyan,deep,ice,pearl,red,sides,slate,tar,zinc } from './palette.js'

const orange=0xee7829

function hose(f,points,r,tint,low){
  for(let i=1;i<points.length;i++)f.beam(points[i-1],points[i],r,tint,'trim',low?5:8)
}

// The edges of the arch carry the locking assemblies. Keep the entire
// centre lane open for crossfire and keep the top of each drill pod clear.
function jamb(f,s,low){
  const x=3.879*s
  f.box(x,1.89,.247,.197,3.74,.534,deep,'hull',true)
  f.plate(x,1.945,.498,.229,3.34,.108,.054,slate)
  f.plate(x,1.963,.604,.157,2.81,.039,.064,carbon)
  f.beam([x,.418,.649],[x,3.511,.649],.043,s<0?copper:zinc,'trim',low?5:8)
  for(const y of [.26,.518,1.24,2.21,2.819,3.47]){
    const wide=y<.27||y>3.39
    f.plate(x,y,.632,wide?.331:.191,wide?.289:.105,.081,.054,wide?zinc:slate)
    if(!low)for(const d of [-1,1])f.beam([x+.059*d,y,.706],[x+.059*d,y,.727],.012,pearl,'trim',6,true)
  }
  f.plate(x,1.853,.624,.218,.574,.149,.06,carbon)
  f.glow(x,1.916,.778,.039,.321,s<0?amber:cyan,4.31)
  f.glow(x,1.674,.778,.101,.031,ice,2.67)
  f.halo(x,1.906,.795,.493,s<0?amber:cyan,.121)
  f.plate(x,.395,.709,.336,.592,.057,.04,bronze)
  f.decal('warning',x,.544,.771,.284,.089)
  if(!low)for(const k of [-1,0,1])f.box(x,.258+k*.061,.771,.232,.037,.014,deep,'trim')
  // A pair of nested knee braces transfers the suspended load to the jamb.
  const a=[x,2.728,.368],b=[s*3.132,3.616,.368]
  f.beam(a,b,.137,deep,'trim',4,true)
  f.beam([x,2.82,.506],[s*3.22,3.615,.506],.079,zinc,'trim',4)
  f.beam([x,2.99,.558],[s*3.41,3.619,.558],.039,bronze,'trim',6)
  f.beam([x,3.248,.273],[s*3.53,3.618,.273],.071,slate,'trim',6)
  for(const k of [-1,1])f.beam([x,3.31+k*.146,.612],[x,3.31+k*.146,.77],.069,copper,'trim',8,true)
}

function carriage(f,low){
  // An overhead powered traveller is parked against the port-side stop.
  // The brake, two flanged wheels and hose harness travel on the same rail.
  const x=-2.336
  f.box(0,3.612,.311,6.768,.119,.223,slate,'trim',true)
  f.box(0,3.556,.407,6.692,.033,.103,zinc,'trim',true)
  f.box(0,3.524,.274,6.464,.068,.159,carbon,'trim',true)
  for(const s of sides){
    for(let i=1;i<7;i++){
      const u=s*(.172+.448*i)
      f.plate(u,3.596,.42,.069,.117,.034,.009,deep,'trim')
      if(!low)f.beam([u,3.59,.449],[u,3.59,.479],.022,pearl,'trim',6,true)
    }
    f.box(2.937*s,3.534,.357,.236,.231,.503,copper,'hull',true)
    f.box(x+s*.273,3.493,.413,.114,.33,.225,tar,'trim',true)
    f.beam([x+s*.276,3.591,.464],[x+s*.276,3.591,.608],.105,blue,'trim',low?6:10,true)
    f.beam([x+s*.276,3.591,.608],[x+s*.276,3.591,.651],.065,zinc,'trim',6,true)
  }
  f.plate(x,3.335,.159,.858,.411,.43,.079,deep)
  f.plate(x,3.323,.585,.819,.327,.067,.071,orange)
  f.decal('warning',x,3.28,.655,.534,.115)
  f.glow(x,3.408,.66,.447,.039,amber,3.72)
  f.halo(x,3.408,.681,.613,amber,.133)
  f.beam([x-.344,3.124,.396],[x+.344,3.124,.396],.087,slate,'trim',low?6:12,true)
  for(let j=0;j<(low?4:9);j++){
    const a=x-.25+j*(low?.135:.059)
    f.beam([a,3.124,.396],[a+.039,3.124,.396],.094,j%2?tar:bronze,'trim',low?5:10)
  }
  for(const s of sides){
    const p=s*.045
    hose(f,[[-2.701,3.437,.351+p],[-2.83,3.268,.343+p],[-3.08,3.122,.363+p],
      [-3.286,3.098,.377+p],[-3.5,3.163,.412+p],[-3.674,3.371,.528+p],[-3.868,3.443,.644+p]],
    .035,s>0?red:tar,low)
  }
}

function canopy(f,low){
  // Narrow louvres shield the white strips from side spill. Brackets are
  // paired across the lane so their shadows line up with the truss bays.
  for(const s of sides){
    for(const a of [1.61,2.327]){
      f.box(s*a,3.55,-1.98,.069,.115,3.96,blue,'trim',true)
      f.box(s*a,3.476,-1.98,.104,.034,3.97,zinc,'trim',true)
    }
    for(let j=0;j<5;j++){
      const z=-.14-j*.93
      f.box(2.852*s,3.361,z,.798,.096,.089,slate,'trim',true)
      f.beam([s*2.853,3.321,z],[s*2.853,3.423,z],.062,bronze,'trim',6,true)
      if(!low){
        f.box(.951*s,3.536,z,.056,.038,.243,blue,'trim',true)
        f.box(2.06*s,3.547,z,.074,.073,.23,slate,'trim',true)
      }
    }
    for(let k=0;k<4;k++){
      const z=-.606-k*.93
      f.box(2.183*s,3.525,z,.164,.046,.627,carbon,'trim',true)
      f.box(2.183*s,3.497,z,.063,.019,.534,cyan,'light',true)
      if(!low)for(let j=-2;j<=2;j++)f.box(s*.519,3.576,z+j*.144,.975,.078,.031,slate,'trim',true)
    }
  }
}

function windows(f,low){
  f.box(0,6.122,.109,7.82,.062,.127,deep,'trim')
  for(const s of sides){
    f.box(1.943*s,4.82,.11,3.807,.04,.045,zinc,'trim')
    f.box(1.943*s,4.888,.11,3.807,.014,.03,carbon,'trim')
    f.plate(s*2.632,5.383,.091,.129,.69,.052,.037,slate,'trim')
    f.glow(s*2.63,5.608,.152,.043,.141,amber,1.65)
    if(!low){
      for(const y of [4.79,5.916]){
        for(const a of [1.26,2.61,3.86])f.beam([a*s,y,.176],[a*s,y,.245],.029,zinc,'trim',6,true)
      }
      for(let i=0;i<15;i++){
        const x=(.168+i*.152)*s
        f.box(x,4.707,.159,.067,.079,.042,i%3?slate:bronze,'trim')
      }
    }
  }
}

export function fitTransfer(dock){
  const f=dock.frame(0,21.5)
  canopy(f,dock.low)
  carriage(f,dock.low)
  windows(f,dock.low)
  const posts=dock.frame(0,21.375)
  for(const s of sides)jamb(posts,s,dock.low)
}
