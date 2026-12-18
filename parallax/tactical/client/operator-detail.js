// Sixteen 128 px panels occupy the spare alpha channel of the existing
// albedo. All silhouettes, UVs and joint weights remain shared by the team.
export const trim = {
  plain:0, palm:1, knuckle:2, clasp:3, radio:4, pack:5, shell:6, sling:7,
  flap:8, knee:9, stripe:10, watch:11, headset:12, forearm:13, patch:14, belt:15,
}
const edge = (d,width=1.9) => {
  const a = Math.max(0,1-Math.abs(d)/width)
  return a*a*(3-2*a)
}
const inset = d => -.83*edge(d,3.1)+.39*edge(d-2.8)
const stitch = (d,q) => -.47*edge(d,4) + (q%7<4.6?.97:.13)*edge(d,1.35)
const thread = (d,q) => stitch(d,q)+.71*stitch(d-5,q+1.6)
const rivet = (u,v) => {
  const d = Math.hypot(u,v)
  return -.92*edge(d-4.2,2)+.79*edge(d-3,1.6)-.95*edge(Math.max(Math.abs(u),Math.abs(v)),2.4)
}
const grid = (v,step) => Math.abs((v+step*32)%step-step*.5)

export function detailAtlas(data) {
  for(let j=0;j<128;j++) for(let i=0;i<128;i++) {
    const x=i-63.5, y=j-63.5, u=Math.abs(x), v=Math.abs(y)
    const rim=Math.max(u,v)-48
    const grain=.061*Math.sin(i*78.23+j*92.12)*Math.cos(i*14.32-j*58.1)
    function write(id,amount) {
      const k=4*(i+128*(id%4)+512*(j+128*(id>>2)))+3
      data[k]=Math.min(255,Math.max(0,Math.round(128+amount*127)))
    }
    write(0,0)
    // Compressed leather and traction dots on the inside of the hand.
    const arch=v+.27*u+4*Math.sin(.13*x)-30
    const dots = Math.hypot(grid(x+y*.41,9),grid(y,8))
    write(trim.palm,stitch(arch,j)-.43*edge(arch+4,3)+.35*edge(dots,2.9)+grain)
    // One flexible section per phalanx, with a polished crown and folds
    // gathered into the black material on either side of each joint.
    const flex=grid(y+2.3*Math.cos(.12*x),34)
    const pad=flex>4?.31-.48*edge(grid(x,30)-8,2.7):-.83
    write(trim.knuckle,pad+.44*edge(flex-6,1.75)-.37*edge(v-43,5)+grain)
    const corners=rivet(u-39,v-38)
    const ridges = -.7*edge(grid(x,16),3.6)+.38*edge(grid(x-3,16),1.8)
    write(trim.clasp,inset(rim)+corners+(v<26&&u<32?ridges:0)+grain)
    const channel = -.81*edge(grid(y,10),3.5)+.26*edge(grid(y+3,10),2)
    const bars = x<-4 || x>29 || y<-39 || y>-24 ? 0 : Math.cos(x*1.19)>.1?.64:-.8
    write(trim.radio,corners+inset(rim)+(u<31&&y>-1&&y<34?channel:bars)+grain)
    // The two carrier styles have different closures. The soft pack gets
    // sewn web loops, a central zip and a pull tab below the team tape.
    const ladder=grid(y+4,21)
    const keeper=grid(x,28)
    const tab=Math.max(u-6,Math.abs(y+4)-11)
    const zipper=Math.abs(x)<4?-.57+.81*edge(grid(y+x*.42,3.8),1.7):0
    write(trim.pack,thread(rim+4,j)+(u>9&&u<41?stitch(ladder-6,i)+.79*stitch(keeper-2,j):0)
      +zipper+inset(tab)+.64*edge(tab+2,2)+grain)
    const bevel=Math.max(u-36,v-42,(u+v-67)*.73)
    write(trim.shell,inset(bevel)+inset(bevel+5)*.72+rivet(u-28,v-26)
      +(u<24&&y>1&&y<21?channel:0)+grain)
    write(trim.sling,thread(u-39,j)+stitch(v-42,i)+.18*edge(grid(y,4),1.1)+grain)
    const arc=v+Math.max(0,u-23)*.48-42
    write(trim.flap,thread(arc,i)+stitch(u-44,j)-.49*edge(y-8,4)+.32*edge(y-4,3)+grain)
    const curve=Math.hypot(u,v*.8)
    write(trim.knee,inset(curve-34)+rivet(u-39,v-23)+(curve<25?.7*channel:0)+grain)
    // Reflective tape, recessed charge display and headset grille.
    const stripe=grid(x+y*.28,20)
    write(trim.stripe,stitch(v-41,i)+(stripe<2.5?-.79:0)+.19*edge(u-32)+grain)
    const panel=Math.max(u-33,v-26)
    write(trim.watch,inset(panel)+inset(rim)+corners+
      (panel<0&&y>4?(stripe<2.8?.04:.85):0)+grain)
    write(trim.headset,inset(curve-43)+inset(curve-33)+.38*edge(curve-36,4)
      +(curve<29?channel:rivet(u-28,v-28))+grain)
    const shield=Math.max(u-43,v-42,(u+v-69)*.71)
    write(trim.forearm,inset(shield)+rivet(u-34,v-25)+
      (u<24&&y<14&&y>-26?channel:0)+grain)
    const chevron=grid(y+.64*u,31)
    write(trim.patch,stitch(rim+4,i)+(u<34&&v<32?(chevron<6?.69:-.32):0)+grain)
    write(trim.belt,thread(v-40,i)+inset(keeper-4)+.41*edge(keeper-9,2.5)+grain)
  }
}
