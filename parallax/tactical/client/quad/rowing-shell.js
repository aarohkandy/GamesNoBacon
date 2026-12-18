// Racing eight. Z runs along the keel with the bow at +Z. The submerged
// section rounds up into a flared gunwale, then a narrow painted return.
const dark=0x251f25, silver=0xd3d7d1, gold=0xffce57
const station=1.395
export const thwarts=Array.from({length:8},(_,i)=>({z:(i-3.5)*station,side:i%2===0?-1:1}))
export const landing=-.49
export const rigger=.793
export const pinHeight=.367

function section(t){
  const width=.343*(1-.27*t*t-.704*t**8)
  return {width,height:.213+.105*t**8,z:t*8.38}
}

export function hull(f,color,low,trim=gold) {
  const n=low?32:66
  for(let j=0;j<n;j++){
    const a=section(j*2/n-1),b=section((j+1)*2/n-1)
    const p=(s,u,v)=>f.p(s.width*u,s.height+v,s.z)
    for(const sign of [-1,1]){
      const cross=(u,v,u1,v1,col)=>{
        const pts=[p(a,u*sign,v),p(a,u1*sign,v1),p(b,u1*sign,v1),p(b,u*sign,v)]
        if(sign<0)pts.reverse()
        f.quad('enamel',col,...pts)
      }
      cross(0,-.33,.53,-.293,dark)
      cross(.53,-.293,.82,-.229,0x554e4f)
      cross(.82,-.229,.938,-.164,color)
      cross(.938,-.164,.991,-.072,color)
      cross(.991,-.072,1,-.052,trim)
      cross(1,-.052,1,0,color)
      cross(1,0,.90,0,0xf2dfc5)
      cross(.9,0,.869,-.122,dark)
      cross(.869,-.122,0,-.122,0x6c462e)
    }
    if(a.z>5.94||b.z< -5.84){
      const nose=Math.abs(a.z)
      f.quad('enamel',nose>7.49&&nose<7.96?trim:color,p(a,-.94,0),p(b,-.94,0),p(b,.94,0),p(a,.94,0))
      f.quad('enamel',0xf4ece0,p(a,-.061,.003),p(b,-.061,.003),p(b,.061,.003),p(a,.061,.003))
    }
  }
  for(const {z,side} of thwarts){
    for(const s of [-1,1]){
      f.box(s*.087,.13,z+.213,.021,.028,.867,silver,'enamel')
      if(!low)f.box(s*.092,.145,z-.298,.126,.046,.27,0x262736,'enamel')
      // Swept riggers brace the rotating oarlock from both directions.
      const r=s===1?.565:-.256
      const pts=[[side*.286,.202,r-.023],[side*.286,.219,r+.023],
        [side*rigger,.335,.023],[side*rigger,.335,-.023]].map(([x,y,t])=>f.p(x,y,z+t))
      f.quad('enamel',silver,...pts)
    }
    f.pipe(side*rigger,.343,z,.021,.134,silver,'enamel',6)
    f.pipe(side*rigger,pinHeight,z,.042,.051,0x292e31,'enamel',6)
    if(!low){
      f.pipe(side*rigger,.409,z,.042,.017,trim,'enamel',6)
      f.box(0,.165,z-.48,.523,.139,.021,0x322826,'enamel')
    }
  }
}

export function moorings(kit,low) {
  const fleet=[0x522a71,0xf7e0b9,0xaa4439,0xe8b637,0x254464,0xebe3cf]
  for(const [index,x] of [-15,-9,9,15,20,26].entries()){
    const f=kit.frame(x,x>18?-91:-119)
    const shift={
      box:(u,y,v,...args)=>f.box(u,y+landing,v,...args),
      pipe:(u,y,v,...args)=>f.pipe(u,y+landing,v,...args),
      quad:f.quad,p:(u,y,v)=>f.p(u,y+landing,v)
    }
    hull(shift,fleet[index],low,index%2?0x462758:gold)
    for(const {z,side} of thwarts){
      shift.box(0,.175,z+.37,.304,.068,.219,0x171a21,'enamel')
      shift.box(0,.217,z+.37,.223,.036,.171,0x39282a,'enamel')
      // Oars are strapped lengthwise while the shells are moored.
      if(!low){
        shift.box(side*.243,.247,z,.034,.034,1.39,silver,'enamel')
        shift.box(side*.243,.253,z+.61,.084,.046,.11,0x22222b,'enamel')
      }
    }
    for(const s of [-1,1]){
      shift.pipe(0,.219,s*6.28,.133,.035,0x21262d,'enamel',12)
      shift.pipe(0,.24,s*6.28,.109,.012,0x4f484e,'enamel',12)
    }
  }
}
