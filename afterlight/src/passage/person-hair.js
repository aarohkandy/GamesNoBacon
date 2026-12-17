import { groom } from './person-fibres.js'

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
  const peak=.002*sin(7*angle)+.001*sin(11*angle)-.004*bump(angle+.09,.16)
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

export function hair({profile,strand,rig:{head},low},look) {
  const rows=low?8:12
  profile(head,look.hair,Array.from({length:rows},()=>[0,1,1]),low?26:40,1,(p,a,b,row)=>{
    const angle=Math.atan2(a,b), t=.989*max(0,row-1)/(rows-2)
    const [x,y,z]=scalp(look,angle,t,row===0?-.012:0)
    p[0]=x
    p[1]=row===0?y-.003:y
    p[2]=z
    p[3]=.43+.21*t+.081*sin(angle*14-3*t)
  })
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
  const count=low?27:43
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
    lock(path,0,low?7:11,.98,.077)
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
      const rise=.005*sin(i*2.9+s)+.005*rng()-.005
      const bend=.014*cos(14*t+s), a=sin(t*1.45), b=cos(t*1.45)
      const width=(low?.012:.009)*(.8+.44*rng())
      const phase=.007*cos(t*15)
      lock([
        [.018+s*.004,1.692,-.056+.065*b,width*.64],
        [.012+s*(.019+.012*a),1.715+rise,-.067+.098*b,width],
        [s*(.036+.023*a)+phase,1.708+rise,-.063+.138*b,width*1.15],
        [s*(.027+.05*a)+phase,1.685+rise,-.025+.127*b,width],
        [s*(.013+.079*a+phase),1.66+rise,.112*b+.008,width*.91],
        [s*(.02+.074*a+bend),1.632+rise,.11*b+.014,width*.87],
        [s*(.037+.06*a+phase),1.611-.019*a+rise,.107*b+.01,width*.54],
        [s*(.022+.069*a+bend),1.595-.027*a+rise,.109*b+.014,width*.23],
      ],i%3?0:1,low?10:16,1,.27)
    }
    for(let i=0;i<(low?3:7);i++){
      const x=s*(.007+.018*rng()), z=.119+.005*rng()
      lock([[.016*s+.012,1.683,.078,.004],[.019*s,1.654,z-.01,.004],
        [x-.006,1.634,z,.0038],[x,1.614,z+.002,.0027],
        [x+.005,1.599,z,.0018],[x-.004,1.588+.012*rng(),z-.001,.0006]],
      i===0?1:2,low?8:12,1,.14)
    }
  }
}

function bobCut({lock,low,rng}) {
  const count=low?16:32
  for(const s of sides)for(let i=0;i<count;i++){
    const a=.95+(i+.52*rng())*2.23/count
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
  const bands=low?[15,12,10,7,4]:[24,21,20,17,14,11,7]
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
      lock(path,3,low?10:16,.83+.55*rng(),.22)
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
  return g.finish()
}
