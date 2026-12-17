import { groom, seeded } from './person-fibres.js'

const {sin,cos,PI,max,abs,asin} = Math
const sides=[-1,1]
const tau=2*PI
const bump=(a,width)=>Math.exp(-((a/width)**2))

// A continuous hairline over the temple, around the ear and down to the nape.
// The same surface anchors both the undercoat and the loose hair guides.
function scalp(look,angle,t,puff=0) {
  const a=sin(angle), b=cos(angle)
  const u=abs(Math.atan2(a,b))
  const temple=.009*bump(u-1.49,.17)-.012*bump(u-1.16,.105)
  const part=look.bob?.42:look.skipper?.54:look.fitter?.22:-.23
  const recession=.006*bump(angle-part,.32)-.003*bump(angle+.22,.33)
  const peak=recession+.0016*sin(7*angle)+.0013*sin(11*angle)
  const edge=1.586+(look.older?.053:.046)*max(0,b)**1.48-.061*max(0,-b)**.86+temple+peak
  const start=asin((edge-1.604)/.105)
  const p=start+t*(PI/2-start)
  const back=1.004+.035*max(0,-b)
  const lift=(look.fitter?.007:.006)+puff
  const w=max(.001,cos(p))**.78
  const wave=(.0019*sin(7*angle+3*t)+.0014*cos(11*angle-1.8*t))*w
  const width=w*(.0835+lift+wave)
  return [a*width-(look.skipper?.006:.001)*t,
    1.604+(.105+lift)*sin(p)+wave*.41,
    .006+b*w*(.101*back+lift+wave)]
}

// Darker inner layers of the bob sit behind the ears and turn in at the
// collar. Keep the earlobe exposed on the side that is tucked back.
function bobLining(panel,head,look,low) {
  const bands=low?8:14
  for(const s of sides){
    const a0=s<0?1.13:1.69
    const point=(i,t)=>{
      const a=a0+(PI-a0)*i/bands
      const y=[1.643,1.597,1.554,1.512,1.48,1.469][t]
      const hem=t>3?.006*cos(i*3.2)+.014*max(0,cos(a)):0
      const r=[.075,.084,.087,.086,.081,.068][t]
      const sweep=[0,0,.001,.008,.018,.025][t]
      return [s*r*sin(a),y+hem,1.14*r*cos(a)+sweep]
    }
    for(let i=0;i<bands;i++){
      panel(head,look.hair,[0,1,2,3,4,5].map(j=>[
        ...point(i,j),...point(i+1,j),.43+.08*sin(i*3.4+j*.8)]))
    }
  }
}

// Profile of Teo's upper lip measured on his sculpt in millimetres. Sample
// the two curves around the philtrum to lay each hair against the skin.
function moustache(panel,head,look,low) {
  const root=[113.6,113.5,111.9,109.9,107.4,105.1,103,101,99]
  const edge=[113.1,113.3,112.6,111,108.7,106.4,103.2,100.4,98.1]
  const tip=[110.9,110.1,109.1,107.9,106.2,104.5,102.5,100.1,97.4]
  const rng=seeded(9351), count=low?51:107
  for(const s of sides)for(let i=0;i<count;i++){
    const t=(i+rng())/count
    const start=48.9+7*t*t+5.3*rng()+1.7*bump(t,.23)
    const end=57.5+6.4*t*t+3.6*rng()-.75*bump(t-.26,.14)
    const bend=(1+3.1*rng())*sin(t*PI)+2.2*rng()
    const width=(low?.32:.17)*(.55+rng())*(1-.46*t**4)
    const span=(u,r)=>{
      const x=.28+27.4*t+bend*u
      const y=start+(end-start)*u
      const a=Math.floor(x/4), f=x/4-a
      const sample=row=>row[a]*(1-f)+row[a+1]*f
      const d=sample(edge)
      const z=d+(y<60?(sample(root)-d)*(60-y)/6:(sample(tip)-d)*(y-60)/4)
        +.65+sin(PI*u)*.68+.38*rng()
      const h=1.585-y*.001
      return [(s*x-r)*.001,h,z*.001,(s*x+r)*.001,h,z*.001]
    }
    const tone=1.27+1.78*rng()
    panel(head,i%7?look.brow:look.shine,[
      [...span(0,width*.66),tone*.77],[...span(.52,width),tone],[...span(1,0),tone*.84],
    ])
  }
}

export function hair({profile,panel,strand,rig:{head},low},look) {
  if(look.fitter)moustache(panel,head,look,low)
  const rows=low?8:12
  profile(head,look.hair,Array.from({length:rows},()=>[0,1,1]),low?26:40,1,(p,a,b,row)=>{
    // Tuck the opaque rim behind the skin, leaving the tapered fibres
    // to define the first centimetre of the visible hairline.
    const angle=Math.atan2(a,b), u=row/(rows-1)
    const t=.989*u+(.04+.061*max(0,b))*(1-u)
    const [x,y,z]=scalp(look,angle,t,row===0?-.021:row===1?-.006:0)
    p[0]=x
    p[1]=y
    p[2]=z
    p[3]=.43+.21*t+.081*sin(angle*14-3*t)
  },false)
  if(look.bob)bobLining(panel,head,look,low)
  if(look.bob)for(const s of sides) {
    const hoop=Array.from({length:15},(_,i)=>{
      const a=i*tau/14
      return [s*(.077+.004*sin(a)),1.535+.011*cos(a),.008+.009*sin(a),.00105]
    })
    strand(head,0xc28c3b,hoop,5,false)
    strand(head,0xb98436,[[s*.076,1.548,.006,.0018],[s*.077,1.544,.01,.0016]],5)
  }
}

function roots({lock,low,rng},look) {
  const count=look.older?(low?22:32):low?27:43
  for(let i=0;i<count;i++){
    const angle=(i+.23*rng())*tau/count, front=cos(angle)
    const offset=(look.skipper?.58:.22)*front-.24
    const sweep=look.fitter?Math.sign(sin(angle))*.46:look.skipper?-.62:.31
    const path=[]
    const width=low?.019:.014
    const length=.991+.093*rng()+(front<-.2?.024:0)
    const volume=(.002+.003*rng())*(look.skipper&&sin(angle)>.5?.44:1)
    for(let j=0;j<7;j++){
      const u=j/6, v=sin(u*PI)
      const t=.979-u*length
      const a=angle+(1-u)*offset+sweep*v*.46+.047*sin(7*u+angle*2.2)
      path.push([...scalp(look,a,t,volume*(.38+v)),width*(.52+.74*v)])
    }
    lock(path,0,low?7:10,.98,.077)
  }
}

// Lifted copper waves swept to the left, with one clipped temple. A few
// shorter ends catch above the cheek after the long sweep breaks into curls.
function skipperCut({lock,low,rng}) {
  const count=low?18:32
  for(let i=0;i<count;i++){
    const t=(i+.43*rng())/count, k=1-t
    const phase=t*21, rise=.008*sin(phase)+.006*rng()
    const width=(low?.019:.014)*(.68+.5*rng())
    const v=.007*cos(phase)
    lock([
      [.051-.024*t,1.659+.011*t,-.052+.12*t,width*.52],
      [.049-.017*t,1.693+rise*.41,-.046+.11*t,width],
      [.021+v,1.714+rise,-.061+.13*t,width*1.06],
      [-.021+v,1.718+rise*.4,-.052+.146*t,width],
      [-.053+.022*t+v,1.692+rise,-.056+.166*t,width*.93],
      [-.076+.036*t+v,1.666+rise,-.047+.162*t,width*.86],
      [-.093+.032*t+v,1.634+.029*t+rise,-.058+.159*t,width*.68],
      [-.089+.056*t-.012*sin(phase),1.603+.019*t-.017*k*rng(),-.058+.174*t,width*.34],
    ],i%4===2?1:0,low?10:17,1.02,.32)
  }
  // A low side part with a shallow fringe turning across the brow.
  for(let i=0;i<(low?7:16);i++){
    const t=rng(), w=.007+.004*rng()
    lock([[.041,1.688,.048,w],[.034,1.68,.086,w],
      [.027-.036*t,1.66+.008*t,.106,w],[-.008-.03*t,1.643,.113-.008*t,w],
      [-.019-.044*t,1.629+.006*t,.114-.02*t,w*.73],
      [-.017-.049*t,1.607+.013*rng(),.115-.023*t,.002]],
      i%3?1:0,low?9:16,1.02,.12)
  }
  // Rain leaves several separate strands hanging over the left temple.
  for(let i=0;i<(low?5:11);i++){
    const t=rng(), x=-.046-.023*t, z=.111-.038*t
    lock([[-.026,1.69,.079,.005],[x+.011,1.666,z+.002,.007],
      [x-.007,1.633,z+.004,.005],[x,1.604,z+.003,.0037],
      [x-.005,1.573,z,.003],[x+.007,1.522+.054*rng(),z+.002,.001]],
    i%3===0?1:2,low?9:17,1.05,.24)
  }
}

// Teo's long, wet fringe parts high and off centre, with side waves around
// the ears. Let several finer wisps peel off and fall between the brows.
function fitterCut({lock,low,rng}) {
  const count=low?12:22
  for(const s of sides){
    for(let i=0;i<count;i++){
      const t=(i+.57*rng())/count
      const rise=.005*sin(i*2.9+s)+.005*rng()-.003
      const bend=.014*cos(14*t+s), a=sin(t*1.45), b=cos(t*1.45)
      const fringe=.013*b**2+.006*sin(9*t+s)
      const width=(low?.012:.009)*(.8+.44*rng())
      const phase=.007*cos(t*15)
      lock([
        [.018+s*.004,1.692,-.056+.065*b,width*.64],
        [.012+s*(.019+.012*a),1.715+rise,-.067+.098*b,width],
        [s*(.036+.023*a)+phase,1.708+rise,-.063+.138*b,width*1.15],
        [s*(.027+.05*a)+phase,1.685+rise,-.025+.127*b,width],
        [s*(.013+.079*a+phase),1.66+rise,.112*b+.008,width*.91],
        [s*(.019+.064*a+bend*.71),1.632+rise,.111*b+.01,width*.84],
        [s*(.029+.06*a+phase),1.611-.019*a+rise+fringe*.64,.11*b+.008,width*.49],
        [s*(.023+.064*a+bend*.58),1.595-.027*a+rise+fringe,.111*b+.011,width*.18],
      ],i%3?0:1,low?10:16,1,.27)
    }
    for(let i=0;i<(low?2:4);i++){
      const x=s*(.007+.018*rng()), z=.119+.005*rng()
      lock([[.016*s+.012,1.683,.078,.004],[.019*s,1.654,z-.01,.004],
        [x-.006,1.634,z,.0038],[x,1.614,z+.002,.0018],
        [x+.005,1.599,z,.0018],[x-.004,1.588+.012*rng(),z-.001,.0006]],
      2,low?10:20,1,.14)
    }
  }
}

function bobCut({lock,low,rng}) {
  const count=low?16:32
  for(const s of sides)for(let i=0;i<count;i++){
    const a0=s>0?1.39:.964
    const a=a0+(i+.52*rng())*(PI-a0)/count
    const x=s*sin(a), z=cos(a), k=max(0,z)
    const wave=.011*cos(i*1.015+s), t=.009*rng()
    const w=(low?.022:.016)*(.68+.41*rng())
    lock([
      [.026,1.684,z*.049,w*.47],
      [.012+x*.044,1.709+t*.33,z*.065,w*.81],
      [x*.078,1.686+t,z*.11,w*1.11],
      [x*(.095+wave),1.644+t,z*.112,w],
      [x*(.099+wave),1.597,z*.119+(s<0?.016:0),w],
      [x*(.096-wave*.5),1.539+wave,z*.114+.006,w],
      [x*(.103-wave),1.493+t,z*.103+.022,w*.93],
      [x*.082+wave,1.447+.031*rng()+k*.03,z*.084+.044,w*.42],
    ],i%4===0?1:0,low?10:17,1.08,.16)
  }
  for(let i=0;i<(low?9:17);i++){
    const t=rng(), x=-.079+.048*t, w=.009+.009*rng()
    lock([[.029,1.685,.051,w],[.017,1.704,.068,w],
      [-.03+.023*t,1.686,.095,w],[x+.012,1.652,.081+.041*t,w],
      [x,1.614,.074+.043*t,w*.68],[x-.017,1.57+.02*t,.064+.04*t,.004],
      [x+.008,1.52+.04*rng(),.076+.026*t,.001]],i%3===0?2:1,low?8:13,1.07,.32)
  }
}

function silverCrop(g,look) {
  const {lock,low,rng}=g
  const bands=low?[14,11,9,7,4]:[23,18,17,16,12,10,6]
  for(let j=0;j<bands.length;j++){
    const count=bands[j]
    for(let i=0;i<count;i++){
      const a=(i+.37*j+.45*rng())*tau/count
      const t=(j+.39+.45*rng())/bands.length
      const r=.005+.006*rng(), phase=rng()*tau, turn=4.8+3.7*rng()
      const path=[]
      for(let k=0;k<=9;k++){
        const u=k/9, arc=phase+u*turn
        const width=(low?.010:.007)*(.31+.66*sin(u*PI))
        const angle=a+(r*cos(arc)+.012*sin(arc*.7)+.026*(u-.5))/max(.032,.085*cos(1.49*t))
        const h=max(-.09,Math.min(.996,t+.068*sin(arc)+.093*(u-.5)))
        path.push([...scalp(look,angle,h,.004+.012*sin(u*PI)),width])
      }
      lock(path,3,low?9:13,.83+.55*rng(),.22)
    }
  }
}

// Short cuts turn under the skull behind each ear. End the denser layer
// just above the nape and let the tips separate as they reach the collar.
function nape({lock,low,rng},look) {
  const count=low?14:27
  for(let i=0;i<count;i++) {
    const a=1.67+(PI-1.67)*2*(i+.58*rng())/count
    const back=-cos(a), wave=.061+.148*rng(), phase=tau*rng()
    const lift=.028*(1-back)+.014*rng()
    const path=[], width=(low?.026:.017)*(.78+.51*rng())
    const fan=[.59,1,1,.93,.82,.68,.21]
    const radii=[.087,.094,.094,.091,.076,.058,.045]
    for(const [j,y] of [1.646,1.609,1.584,1.563,1.544,1.524,1.496].entries()){
      const u=j/6
      const angle=a+wave*sin(phase+5.3*u)+.086*(1-u)
      const r=radii[j]+.009*back+.003*cos(6.6*u+phase)
      path.push([r*sin(angle),y+lift*u*u,r*cos(angle),width*fan[j]])
    }
    lock(path,i%5===0?1:0,low?6:9,.92,look.older?.43:.22)
  }
}

// A few clumps peel away from Teo's wet waves. Group fine tips along
// common arcs, leaving space over the right eyebrow and between the curls.
function rainCurls({lock,low,rng}) {
  for(const [x,bend,y] of [[-.074,.013,1.57],[-.055,.014,1.588],[-.014,-.012,1.587],
    [.004,.008,1.593],[.064,-.012,1.598],[.078,.009,1.571]]){
    const z=.123-.05*(x/.08)**2
    for(let i=0;i<(low?2:4);i++){
      const u=x+.006*(rng()-.5), w=.002+.003*rng()
      const h=y+.018*rng()
      const turn=bend*(.67+.67*rng())
      lock([[u*.49,1.688,.064,w],[u-turn,1.66,z-.012,.005],
        [u+turn,1.63,z+.004,w],[u,1.619,z+.006,w*.87],
        [u-turn*.53,h+.011,z+.003,w*.68],[u+turn*.46,h,z,.0005]],
      i?2:1,low?10:16,.98,.18)
    }
  }
}

export function hairDetail(head,look,low) {
  const g=groom(head,look,low)
  roots(g,look)
  if(look.older)silverCrop(g,look)
  else if(look.fitter)fitterCut(g)
  else if(look.skipper)skipperCut(g)
  else bobCut(g)
  featherline(g,look)
  if(!look.bob)nape(g,look)
  if(look.fitter)rainCurls(g)
  return g.finish()
}

// Smaller, less regular guides grow out across the undercoat. The roots
// overlap the cap by several centimetres before resolving into wisps.
function featherline({lock,low,rng},look) {
  const edge=look.skipper?.54:look.bob?.42:look.older?-.23:.22
  const count=low?24:39
  for(let i=0;i<count;i++){
    const angle=-1.82+3.64*(i+.61*rng())/count
    const s=angle<edge?-1:1
    const part=bump(angle-edge,.26)
    const spread=(look.older?.14:look.skipper&&s>0?.24:.46)*(1-part*.86)
    const phase=rng()*tau
    const reach=look.fitter?.12:look.older?.11:look.skipper&&s===1?.107:.149
    const growth=(reach+.075*rng())*(1-part*.62)
    const width=(low?.021:.014)*(.82+.41*rng())
    const path=[]
    for(let j=0;j<8;j++){
      const u=j/7, a=angle-s*spread*(1-u)+.074*sin(phase+u*4.8)*u
      const t=.487*(1-u)-growth*u
      const h=.002+.009*sin(u*PI)+.0017*cos(10*u+phase)
      const w=width*(.33+.69*sin(PI*u)**.63)
      path.push([...scalp(look,a,t,h),w])
    }
    lock(path,i%4===2?1:0,low?8:13,.95,.15)
  }

  const wisps=low?10:21
  for(let i=0;i<wisps;i++){
    const angle=-1.68+3.36*(i+.7*rng())/wisps
    const s=angle<edge?-1:1
    const curl=look.older||look.skipper&&s<0
    const r=.035+.036*rng()
    const reach=(look.older?.081:look.fitter?.183:.126)+.081*rng()
    const phase=rng()*tau
    const path=[]
    for(let j=0;j<=9;j++){
      const u=j/9, theta=phase+u*(curl?6.4:3.2)
      const a=angle-s*.27*(1-u)+r*sin(theta)
      const t=.27*(1-u)-reach*u+(curl?.094*u*cos(theta):0)
      const depth=.007+.005*sin(u*PI)+.002*cos(theta)
      path.push([...scalp(look,a,t,depth),(.004+.006*sin(u*PI))*(1-.72*u)])
    }
    lock(path,i%3?2:1,low?8:14,1.19,.17)
  }

  if(look.fitter||look.bob) {
    // The outer curtain opens unevenly toward one eyebrow. Stray ends
    // have a weaker tint and a different length from their neighbours.
    const count=low?6:13
    for(let i=0;i<count;i++){
      const a=look.fitter?-.82+1.61*rng():-1.11+.91*rng()
      const h=look.fitter?.15+.081*rng():.119+.123*rng()
      const bend=(a<edge?-1:1)*(.12+.17*rng())
      const phase=rng()*tau, path=[]
      for(let j=0;j<=8;j++){
        const u=j/8
        const angle=a+bend*u+.059*sin(phase+6.3*u)
        const t=.39*(1-u)-h*u
        path.push([...scalp(look,angle,t,.008+.006*sin(u*PI)),.001+.005*(1-u)])
      }
      lock(path,2,low?9:16,1.34,.095)
    }
    return
  }
  const curls=low?8:look.older?19:17
  for(let i=0;i<curls;i++){
    const angle=look.older?-1.44+2.88*(i+.46*rng())/curls:-1.05+.992*rng()
    const h=.063+.125*rng(), phase=rng()*tau
    const sweep=.124+.24*rng(), twist=3.42+3.34*rng()
    const radius=.046+.052*rng(), width=.0039+.0031*rng()
    const wind=look.older&&rng()>.57?1:-1
    const path=[]
    for(let j=0;j<=11;j++){
      const u=j/11, theta=phase+u*twist
      const t=h+radius*cos(theta)-.14*u
      const a=angle+radius*sin(theta)+wind*sweep*u
      path.push([...scalp(look,a,t,.009+.007*sin(u*PI)),.0017+width*sin(u*PI)])
    }
    lock(path,i%4===1?1:3,low?9:15,.91+.51*rng(),.25)
  }
}
