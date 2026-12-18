import * as T from 'three'
import { Hull } from '../void-hull.js'

// A pair of pressurized recovery tanks and a hinged rescue basket distinguish
// the returning tender from the regular traffic on the rail above Arrivals.
function attachments(craft,paint,lights) {
  const h=new Hull()
  const zinc=0xb7c1c4,coal=0x0f1f2a,tan=0xd3762f,amber=0xff9342,ice=0x87ddff
  for(const side of [-1,1]){
    const x=side*1.894
    h.tube([x,.981,-.72],[x,.981,1.68],.414,zinc)
    h.tube([x,.981,-.744],[x,.981,-.89],.408,coal,.71)
    h.tube([x,.981,1.68],[x,.981,1.939],.399,tan,.512)
    for(let j=0;j<3;j++) {
      const z=-.521+j*.852
      h.tube([x,.981,z],[x,.981,z+.11],.427,j===0?tan:coal)
      h.beam([x*.61,.333,z],[x,.98,z],.143,.146,coal)
    }
    h.beam([side*.94,-.323,1.55],[side*1.571,-.891,2.416],.119,.19,tan)
    h.beam([side*1.571,-.891,2.416],[side*1.313,-.914,3.31],.193,.165,coal)
    const u=side*.602
    h.beam([u,.453,3.09],[u,.366,3.38],.34,.241,coal)
    h.box(u,.37,3.39,.253,.139,.048,side<0?amber:ice,2.96)
    h.flare(u,.37,3.431,side<0?amber:ice,1.379)
    for(let j=0;j<4;j++){
      const z=-4.373+j*.441
      h.beam([side*(.349+j*.077),.511+j*.091,z],[side*(.413+j*.076),.428+j*.091,z+.233],
        .194,.082,ice,1.18)
    }
  }
  h.box(0,-.929,2.935,2.52,.128,1.223,tan)
  h.box(0,-.756,3.421,2.23,.387,.111,coal)
  for(let i=-5;i<=5;i++)h.box(i*.196,-.74,3.491,.067,.241,.044,zinc)
  h.build(craft,paint,lights,'Recovery tender / reserve oxygen')
}

export function arrivalPath() {
  return new T.CatmullRomCurve3([
    [-79.2,-15.6,-32.6],[-79.5,-4.3,-35.17],[-80.5,8.04,-40.6],
    [-84.25,12.6,-45.58],[-90.16,13.3,-55.19],[-96.31,14.9,-71.3],
    [-101.16,20.94,-100.2],[-117.22,26.2,-159.3],[-172.66,28.21,-263],
    [-380.21,24.1,-436.8],[-651.06,10.27,-586.53]
  ].map(([x,y,z])=>new T.Vector3(x,y,z)))
}

export function recoveryApproach(scene,prototype,paint,lights) {
  const track=arrivalPath()
  const from=new T.Vector3(),to=new T.Vector3()
  let tender,first=0,last=-Infinity
  return function update(time,camera) {
    const p=camera?.position
    const visible=p&&p.x< -69&&p.x> -99&&p.z< -2.88&&p.z> -20&&p.y<16
    if(!visible){
      if(tender)tender.visible=false
      return
    }
    if(!tender){
      tender=prototype.clone()
      tender.name='Aphelion / returning tender'
      attachments(tender,paint,lights)
      scene.add(tender)
    }
    if(time<last||time-last>2.33)first=time
    last=time
    const t=(time-first)%28
    tender.visible=t<16
    if(!tender.visible)return
    const f=t/16
    track.getPoint(f,tender.position)
    track.getPoint(Math.max(0,f-.002),from)
    track.getPoint(Math.min(1,f+.002),to)
    const d=to.sub(from).normalize()
    const yaw=Math.atan2(-d.x,-d.z)
    const pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
    tender.rotation.set(pitch,yaw,.214*Math.sin(t*1.446)-.167,'YXZ')
    tender.scale.setScalar(1.369)
  }
}
