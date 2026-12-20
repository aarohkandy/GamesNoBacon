import { partitions,center,height as y } from '../../shared/cupola.js'
import { amber,blue,slate,zinc,cyan,deep,bronze,gilt,shell,tar,sides,ice,red,teal,pearl } from './palette.js'
import { label } from './panels.js'

// White pressure panels and black trim. Flanges and acoustic pads bring the
// ceiling down to a more intimate scale in each of the four service rooms.
function panelling(f,w,tint,low){
  const n=Math.max(1,Math.round(w/2.377)),dx=w/n
  f.box(0,y+.356,.056,w,.702,.117,deep,'trim')
  f.box(0,y+.697,.123,w,.043,.074,zinc,'trim')
  f.box(0,y+5.295,.052,w,.892,.11,slate,'trim')
  f.box(0,y+4.802,.092,w,.136,.14,deep,'trim')
  for(let i=0;i<n;i++){
    const x=(i+.5)*dx-w*.5
    f.plate(x,y+2.76,.018,dx-.059,3.997,.102,.143,tint)
    f.plate(x,y+4.329,.119,dx*.773,.38,.032,.079,deep,'trim')
    f.panel(x,y+4.329,.153,dx*.659,.245,slate,'trim')
    f.glow(x,y+.64,.129,dx*.62,.023,amber,.81)
    if(!low){
      f.panel(x,y+.987,.123,dx*.796,.041,bronze,'trim')
      f.box(x,y+2.235,.125,dx*.807,.009,.012,zinc,'trim')
      f.glow(x+dx*.314,y+4.323,.163,.091,.039,cyan,.89)
    }
  }
}
function jamb(f,key,width,wide) {
  const y0=y+3.182
  const edge=.5*width
  for(const side of sides) {
    const x=side*(edge+.064)
    f.box(x,y+1.739,-.183,.19,3.523,.68,deep,'hull',true)
    f.box(x,y+1.739,.177,.143,3.391,.071,zinc,'trim',true)
    f.box(x-side*.142,y+1.926,.045,.056,2.384,.154,wide?gilt:slate,'trim',true)
    f.box(x,y+.63,.16,.213,1.15,.107,blue,'trim',true)
    f.box(x,y+1.651,.226,.049,.682,.029,wide?ice:amber,'light',true)
    f.beam([x,y0-.55,-.011],[x-side*.593,y0+.023,-.011],.124,slate,'hull',7,true)
    f.beam([x,y0-.55,.141],[x-side*.593,y0+.023,.141],.047,bronze,'trim',5,true)
  }
  f.box(0,y+4.447,-.222,width+.06,2.673,.45,slate,'hull',true)
  f.box(0,y0,-.221,width+.413,.213,.701,deep,'trim',true)
  f.box(0,y0-.121,-.206,width-.986,.067,.221,ice,'light',true)
  f.plate(0,y0+.693,.023,width*.908,1.002,.162,.112,deep)
  label(f,key,0,y0+.702,.201,Math.min(width*.781,3.862),.723,1.09)
  for(const side of sides) f.glow(side*(edge-.321),y0+.702,.194,.037,.644,cyan,1.22)
}

function ceiling(f,low) {
  f.box(0,y+5.97,7.54,31.116,.421,25.15,slate,'hull',true)
  for(const side of sides) {
    const x=side*3.971
    f.box(x,y+5.52,7.47,1.136,.452,24.91,deep,'trim',true)
    for(let i=0;i<6;i++){
      const z=-2.687+i*4.002
      f.box(x,y+5.23,z,.594,.21,3.504,slate,'hull',true)
      f.box(x,y+5.112,z,.431,.04,3.38,ice,'light',true)
      for(const k of sides){
        f.box(x+k*.38,y+5.22,z,.061,.07,3.78,zinc,'trim',true)
        if(!low)f.box(x+k*.79,y+5.493,z,.092,.376,3.913,bronze,'trim',true)
      }
    }
    for(let i=0;i<4;i++){
      const x=side*(.701+.696*i)
      f.box(x,y+5.63,7.32,.622,.239,24.96,shell,'hull',true)
    }
    const color=side>0?cyan:amber
    for(let i=0;i<6;i++){
      const z=-2.632+i*3.966
      const u=side*11.17
      f.box(u,y+5.11,z,7.51,.697,3.722,slate,'hull',true)
      f.box(u,y+4.724,z,6.807,.214,2.91,deep,'hull',true)
      f.box(u,y+4.584,z,5.616,.089,.233,color,'light',true)
      f.box(u,y+4.584,z-.611,4.313,.089,.132,ice,'light',true)
      if(!low)for(let j=-2;j<=2;j++)f.box(u+j*1.214,y+4.67,z+.899,.935,.111,.573,zinc,'trim',true)
    }
  }
  for(let i=0;i<7;i++){
    const z=-4.532+i*3.956
    f.box(0,y+5.367,z,14.119,.65,.213,deep,'hull',true)
    f.box(0,y+4.997,z,12.625,.107,.121,slate,'trim',true)
    for(const s of sides){
      f.beam([s*6.96,y+3.523,z],[s*5.311,y+5.181,z],.214,slate,'hull',8,true)
      f.beam([s*6.76,y+3.552,z],[s*5.174,y+5.14,z],.079,zinc,'trim',6,true)
    }
  }
}

export function shellWalls(dock) {
  dock.locate(-83,7)
  const f=dock.frame(center,0)
  // The outer face of the forward wall is the cupola's retractable sun shield.
  for(const b of partitions){
    if(b.z< -18.5)continue
    f.box(b.x-center,y+b.h*.5,b.z,b.w,b.h,b.d,slate,'hull',true)
  }
  f.box(0,y-.634,.5,31.03,1.223,39.26,deep,'hull',true)
  f.box(0,y-2.27,.4,29.64,2.197,37.93,slate,'hull',true)
  for(let j=0;j<5;j++){
    const z=-14.72+j*7.49
    f.box(0,y-3.711,z,26.95,2.15,7.17,deep,'hull',true)
    f.box(0,y-3.771,z,27.34,.22,6.1,j===3?amber:ice,'light',true)
    f.box(0,y-4.828,z,22.426,.541,6.821,slate,'hull',true)
    if(j===1||j===3) {
      f.beam([12.32,y-3.6,z],[28,-7,z],1.773,slate,'hull',8,true)
      f.beam([8.07,y-3.42,z],[28,-5.44,z],.73,bronze,'trim',8,true)
    }
  }
  for(const side of sides){
    for(const [a,b] of [[-4.44,1.57],[4.72,11.34],[14.82,19.52]]){
      panelling(dock.frame(center+side*6.97,(a+b)*.5,-side,0),b-a,side<0?shell:zinc,dock.low)
    }
    const x=center+side*7
    jamb(dock.frame(x,3.145,-side,0),side===1?'oxygen':'bunks',3.15,false)
    jamb(dock.frame(x,13.08,-side,0),side===1?'suits':'mess',3.48,false)
    const wing=center+side*11.15
    for(const [z,n] of [[9.13,-1],[9.47,1],[-4.44,1],[19.52,-1]]){
      panelling(dock.frame(wing,z,0,n),7.48,side===1?teal:shell,true)
    }
    for(const [z,w] of [[-1.53,5.82],[6.92,4.32],[11.06,3.17],[17.21,4.35]]){
      panelling(dock.frame(center+side*7.33,z,side,0),w,z>9?zinc:shell,true)
    }
    const width=4.129
    panelling(dock.frame(center+side*(2.81+width*.5),-4.44),width,deep,dock.low)
    const panel=dock.frame(center+side*4.68,-4.44)
    panel.box(0,y+2.47,.139,2.79,2.683,.132,slate,'trim')
    panel.plate(0,y+2.47,.221,2.54,2.34,.046,.05,tar)
    for(let j=0;j<2;j++){
      label(panel,'data'+(j+(side>0?2:0)),0,y+3.02-j*1.12,.282,2.286,.99,1.12)
    }
  }
  jamb(dock.frame(center,-4.44),'star',5.62,true)
  jamb(dock.frame(-68.41,13.35,-1,0),'exit',3.42,false)
  jamb(dock.frame(-68.04,13.35,1,0),'suits',3.42,true)
  const rear=dock.frame(center,19.52,0,-1)
  panelling(rear,13.95,blue,dock.low)
  rear.plate(0,y+3.78,.125,7.04,2.21,.183,.14,deep)
  label(rear,'orbit',0,y+3.78,.316,6.744,2.004,1.15)
  ceiling(f,dock.low)
  for(const s of sides) {
    const x=s*15.39
    for(let j=0;j<8;j++){
      const z=-17.23+j*4.89
      if(s>0&&z>10&&z<16)continue
      f.box(x,y+2.581,z,.487,5.694,.231,deep,'trim',true)
      f.box(x+s*.31,y+3.69,z,.161,1.98,.267,bronze,'trim',true)
      f.box(x+s*.397,y+3.69,z,.049,.36,.39,j%3?ice:red,'light',true)
    }
    f.box(x,y+.144,.49,.693,.291,39.583,deep,'hull',true)
    f.box(x,y+5.832,.49,.402,.194,39.571,pearl,'trim',true)
  }
}
