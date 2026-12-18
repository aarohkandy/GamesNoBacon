// Running surfaces follow the exact curve used by the train and cab.
// The wide concrete bed underneath carries the two emergency walkways.
const dark=0x172028,iron=0x364451,steel=0x77858b,boron=0xcdd4cd
const paint=0xb28130, rust=0x6b4338, green=0x20ddaa, amber=0xffbd62
const sides=[-1,1]

export function guideway(world,kit,curve,at,n,low) {
  for(let i=-Math.round(n*.095);i<n;i++) {
    const a=i/n,b=(i+1)/n
    function strip(u,y,v,z,tone,material='steel') {
      const pts=[at(a,v,z),at(b,v,z),at(b,u,y),at(a,u,y)]
      if(v<u||(u===v&&u<0))pts.reverse()
      world.quad(material,tone,...pts)
    }
    strip(-.438,.032,.438,.032,steel,'trim')
    for(const s of sides) {
      strip(s*.42,.028,s*.52,-.12,iron)
      strip(.55*s,-.124,1.39*s,-.124,dark)
      strip(1.41*s,-.052,2.43*s,-.052,iron)
      strip(1.41*s,-.122,1.41*s,-.052,steel)
      strip(1.53*s,-.043,1.62*s,-.043,i%6===0?iron:paint)
      strip(.23*s,.035,.37*s,.035,boron,'trim')
      strip(.62*s,-.051,.74*s,-.051,rust)
      strip(.75*s,-.05,.79*s,-.05,steel,'trim')
      strip(.87*s,-.057,.96*s,-.057,iron)
      const edge=2.41*s
      for(const y of [.19,.568]) {
        strip(edge,y,(2.36)*s,y+.041,steel)
        strip(2.36*s,y+.041,2.41*s,y+.087,boron,'trim')
      }
      strip(2.42*s,-.082,2.42*s,.068,dark)
      if(!low) {
        strip(.93*s,-.054,1.22*s,-.054,dark)
        strip(.957*s,-.043,1.019*s,-.043,steel,'trim')
        strip(1.11*s,-.04,1.165*s,-.04,steel)
      }
    }
  }
  const count=low?54:91
  for(let k=0;k<count;k++) {
    const t=k/count, q=curve.getPointAt(t), d=curve.getTangentAt(t)
    const p=kit.frame(q.x,q.z,-d.z,d.x)
    const y=q.y
    p.box(0,y-.149,0,.19,.13,2.91,iron)
    if(k%9===0){
      p.box(0,y+.031,0,.042,.014,.865,dark,'trim')
      p.box(.09,y+.031,0,.063,.012,.865,boron,'trim')
    }
    for(const s of sides) {
      p.box(0,y-.058,.54*s,.21,.165,.146,iron)
      p.box(0,y-.056,1.29*s,.21,.153,.18,rust)
      p.box(0,y-.054,1.98*s,.049,.014,.87,dark,'trim')
      if(!low) {
        p.box(0,y-.036,1.41*s,.082,.13,.17,steel)
        p.box(0,y+.034,1.41*s,.062,.059,.071,boron,'trim')
        p.box(0,y+.029,.54*s,.076,.071,.082,steel,'trim')
      }
      if(k%5===2){
        p.box(0,y+.32,2.25*s,.24,.67,.18,steel)
        p.box(0,y+.58,2.23*s,.29,.29,.32,dark)
        p.box(0,y+.78,2.23*s,.24,.137,.25,k%3?amber:green,'led')
        p.box(0,y+.87,2.23*s,.268,.065,.29,dark)
      }
    }
  }
}
