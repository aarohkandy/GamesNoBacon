import { height,stairway } from '../../shared/cupola.js'
import { amber,slate,zinc,cyan,deep,bronze,gilt,shell,tar,sides,ice,red } from './palette.js'
import { label } from './panels.js'

function access(dock) {
  const f=dock.frame(0,0)
  f.box(-41.4,-.26,28.05,9.2,.52,3.63,slate,'hull',true)
  f.box(-41.4,-.68,28.05,9.3,.46,3.76,deep,'trim',true)
  f.box(-41.4,-1.71,28.05,8.86,1.94,3.28,slate,'hull',true)
  for(let i=0;i<5;i++){
    const x=-37.26-1.79*i
    f.box(x,.006,28.05,.036,.012,3.39,deep,'trim',true)
    for(const s of sides)f.box(x-.36,.01,28.05+s*1.43,.49,.014,.063,gilt,'trim',true)
  }
  for(const s of sides) {
    const z=28.05+s*1.779
    const x=s===1?-41.03:-38
    const width=s===1?10:4
    f.box(x,.523,z,width,1.07,.265,deep,'hull',true)
    f.box(x,1.105,z,width,.128,.291,slate,'trim',true)
    f.box(x,1.067,z-s*.134,width-.08,.024,.022,amber,'light',true)
    f.box(-38.33,2.18,z,4,.096,.056,zinc,'trim',true)
    f.box(-38.33,1.66,z,4,1.09,.026,ice,'crystal',true)
    for(let i=0;i<3;i++){
      const x=-36.36-1.928*i
      f.box(x,1.38,z,.151,2.76,.226,slate,'hull',true)
      f.box(x,1.089,z,.242,.377,.312,deep,'trim',true)
      f.box(x,1.089,z,.253,.063,.333,amber,'light',true)
    }
  }
  for(const x of [-36.42,-40.32]){
    f.box(x,2.74,28.05,.425,.231,3.96,deep,'hull',true)
    f.box(x,2.586,28.05,.346,.085,2.28,ice,'light',true)
  }
  const front=dock.frame(-36.22,28.05,1,0)
  front.plate(0,3.021,-.269,4.584,1.06,.273,.176,slate)
  front.plate(0,3.022,.01,4.31,.896,.047,.137,tar)
  label(front,'entry',0,3.032,.069,4.01,.805,1.18)
  const turn=dock.frame(-46,28.05,1,0)
  turn.box(0,1.311,-.168,3.81,2.634,.43,deep,'hull',true)
  turn.plate(0,1.482,.025,3.3,1.23,.083,.096,bronze)
  label(turn,'entry',0,1.49,.117,3.16,.94,1.04)
  turn.glow(0,2.243,.07,2.4,.057,ice)
  for(const s of sides){
    turn.box(1.64*s,1.38,.14,.132,2.69,.17,slate,'trim',true)
    turn.box(1.64*s,1.38,.233,.06,1.31,.036,cyan,'light',true)
  }
}

export function stairHall(dock){
  dock.locate(-42,24)
  access(dock)
  const f=dock.frame(-43,0)
  for(const [i,b] of stairway.entries()){
    f.box(0,b.h-.14,b.z,b.w,.282,b.d+.018,slate,'hull',true)
    f.box(0,b.h-.034,b.z+.167,b.w-.072,.061,.031,deep,'trim',true)
    for(const s of sides){
      f.box(2.548*s,b.h-.023,b.z+.182,.532,.026,.027,ice,'light',true)
      f.box(1.71*s,b.h+.006,b.z+.1,2.38,.012,.049,i%5===3?gilt:deep,'trim',true)
    }
  }
  for(const side of sides){
    const x=3.033*side
    const a=[x,.28,26.25],b=[x,height+.147,15.02]
    f.beam([x,-.381,26.48],[x,height-.451,14.936],.344,deep,'hull',8,true)
    f.beam(a,b,.11,slate,'trim',8,true)
    for(const dy of [.39,1.01,1.102]){
      f.beam([x,a[1]+dy,a[2]],[x,b[1]+dy,b[2]],dy===1.102?.073:.041,dy===1.01?cyan:gilt,dy===1.01?'light':'trim',7,true)
    }
    for(let i=0;i<=7;i++){
      const z=26.19-i*1.597,y=.23+i*.917
      f.box(x,y+.523,z,.115,1.234,.121,slate,'trim',true)
      f.box(x,y+.471,z,.147,.174,.171,bronze,'trim',true)
      if(i===3||i===6){
        f.box(x,(y-3.48)*.5,z,.36,y+3.26,.83,slate,'hull',true)
        f.box(x,.127,z,.466,.73,.962,red,'hull',true)
      }
    }
  }
  for(const x of [-1.63,1.63]){
    f.beam([x,-.714,26.49],[x,height-.737,14.48],.58,slate,'hull',8,true)
  }
  f.box(0,height-.26,13.35,6,.481,3.46,deep,'hull',true)
  f.box(0,height+.591,11.61,6.17,1.3,.179,deep,'hull',true)
  f.box(0,height+.591,11.719,5.51,.049,.046,amber,'light',true)
  f.box(0,height+1.262,11.61,6.17,.065,.224,zinc,'trim',true)
  f.box(3.05,height+.591,13.42,.184,1.301,3.67,deep,'hull',true)
  f.box(3.05,height+1.262,13.42,.236,.061,3.67,zinc,'trim',true)
  label(f,'crew',0,height+.896,11.731,3.264,.603,1.19)
  for(const s of sides)f.beam([-2.096,height+.791,11.744],[-1.866,height+.791+s*.176,11.744],.038,amber,'light')
  f.box(-1.881,height+.791,11.746,.481,.061,.032,amber,'light',true)
}

export function galleryBridge(dock){
  dock.locate(-57,13)
  const f=dock.frame(0,0)
  const y=height
  f.box(-57,y-.37,13.35,22.15,.719,3.627,slate,'hull',true)
  f.box(-57,y-.85,13.35,22.219,.297,3.062,deep,'trim',true)
  for(const side of sides){
    const z=13.35+side*1.771
    f.box(-57,y+.214,z,22.312,.46,.186,deep,'hull',true)
    f.box(-57,y+.415,z,22.314,.06,.246,zinc,'trim',true)
    f.box(-57,y+3.44,z,22.521,.428,.39,slate,'hull',true)
    f.box(-57,y+.953,z,22.41,.037,.058,gilt,'trim',true)
    f.box(-57,y+1.039,z,22.43,.066,.115,zinc,'trim',true)
    f.box(-57,y+.328,z-side*.104,22.189,.029,.042,cyan,'light',true)
    const screen=dock.frame(0,z,0,-side)
    screen.panel(57*side,y+1.816,0,22,2.872,shell,'crystal')
    for(let i=0;i<=11;i++){
      const x=-68+i*2
      f.box(x,y+1.771,z,.111,3.68,.193,deep,'trim',true)
      f.box(x,y+1.884,z,.068,2.73,.231,slate,'trim',true)
      f.box(x,y+.383,z,.214,.59,.283,bronze,'trim',true)
      if(i<11)f.beam([x,y+.11,z+.146*side],[x+2,y-.716,z+.128*side],.077,zinc,'trim')
    }
  }
  for(let i=0;i<=10;i++){
    const x=-68+i*2
    f.box(x,y+3.529,13.35,.178,.293,3.67,deep,'trim',true)
    if(i%2===0) {
      f.box(x,y+3.36,13.35,.283,.067,1.19,ice,'light',true)
      f.box(x,y+3.436,13.35,.426,.12,1.351,slate,'trim',true)
    }
  }
  f.surface([[-68,y+3.591,11.59],[-48,y+3.591,11.59],[-48,y+3.591,15.13],[-68,y+3.591,15.13]],ice,'crystal')
  const head=dock.frame(-48.04,13.35,1,0)
  head.plate(0,y+3.174,0,3.57,.815,.199,.09,slate)
  label(head,'crew',0,y+3.179,.208,3.307,.676,1.28)
}
