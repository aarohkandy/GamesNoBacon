import { Color } from 'three'

// Tube centre lines on a six by ten inch grid. These are real bent letters
// and return leads, so the sky shows through and the reverse reads correctly.
const strokes = {
  A: ['00 3a 60','14 54'],
  B: ['00 0a 4a 69 67 55 05','55 64 61 50 00'],
  C: ['69 5a 1a 09 01 10 50 61'],
  E: ['6a 0a 00 60','05 55'],
  I: ['30 3a','1a 5a','10 50'],
  K: ['0a 00','6a 04','25 60'],
  L: ['0a 00 60'],
  M: ['00 0a 34 6a 60'],
  N: ['00 0a 60 6a'],
  P: ['00 0a 5a 69 66 55 05'],
  R: ['00 0a 5a 69 66 55 05','35 60'],
  T: ['0a 6a','3a 30'],
  U: ['0a 01 10 50 61 6a']
}

const hot = new Color(0xff1507).multiplyScalar(2.44)
const ruby = new Color(0xfa0803).multiplyScalar(1.18)
const cream = new Color(0xffdda6).multiplyScalar(2.8)
const steel=0x333a40, black=0x291919
const glow=[0,0,1,0,1,1,0,1]

function letters(f,line,y,scale) {
  const spread=scale*.95
  const x0=-(line.length-1)*spread*.5-.3*scale
  for(let i=0;i<line.length;i++) {
    const x=x0+spread*i
    for(const path of strokes[line[i]]) {
      let prev
      for(const p of path.split(' ')) {
        const u=x+scale*parseInt(p[0],16)/10
        const v=y+scale*parseInt(p[1],16)/10
        if(prev) {
          f.beam(prev[0],prev[1],u,v,.064,.128,.125,black)
          f.beam(prev[0],prev[1],u,v,.133,.092,.02,ruby,'led')
          f.beam(prev[0],prev[1],u,v,.149,.05,.018,hot,'led')
        }
        prev=[u,v]
      }
    }
    f.face(x+.3*scale,y+scale*.5,.175,1.61,1.93,0xfa2106,'haze',glow)
  }
}

// Ship clock face, factory-painted grille and four copper-tipped outriggers.
function clock(f,cx,cy) {
  const point=(a,r)=>[cx+Math.sin(a)*r,cy+Math.cos(a)*r]
  const ring=(r,tint,width,depth,surface)=>{
    for(let i=0;i<48;i++) {
      const a=point(i*Math.PI/24,r),b=point((i+1)*Math.PI/24,r)
      f.beam(a[0],a[1],b[0],b[1],depth,width,.041,tint,surface)
    }
  }
  ring(1.5,steel,.174,.045,'steel')
  ring(1.5,ruby,.094,.092,'led')
  ring(1.39,cream,.038,.1,'led')
  for(let i=0;i<60;i++) {
    const a=i*Math.PI/30, r=i%5===0?.99:1.19
    const p=point(a,r),q=point(a,1.284)
    f.beam(p[0],p[1],q[0],q[1],.105,i%5===0?.073:.03,.036,i%5===0?hot:cream,'led')
  }
  for(const [angle,length] of [[-.375,.73],[1.78,1.17]]) {
    const p=point(angle,-.16),q=point(angle,length)
    f.beam(p[0],p[1],q[0],q[1],.172,.097,.054,cream,'led')
  }
  f.face(cx,cy,.22,4.98,4.98,0xff4822,'haze',glow)
}

export function marketSign(kit) {
  const f=kit.frame(-.04,8.28)
  for (const x of [-4.93,-2.88,-1.97,.04,2.05]) {
    f.box(x,6.66,-.26,.095,3.99,.13,steel)
    f.box(x,4.91,-.54,.158,.149,.93,steel)
    f.box(x,6.75,-.54,.158,.128,.93,steel)
  }
  for (let k=0;k<8;k++) {
    const z=k%2?-.042:-.101
    f.box(-1.733,5.05+k*.447,z,8.32,.058,.081,steel)
  }
  for(let i=0;i<6;i++){
    const x=-5.79+i*1.34,y=i%2?8.21:5.06
    f.beam(x,y,x+1.34,13.27-y,-.163,.054,.077,steel)
  }
  letters(f,'PUBLIC',7.34,.84)
  letters(f,'MARKET',6.09,.94)
  letters(f,'CENTER',5.02,.76)
  clock(f,-4.4,6.65)
}
