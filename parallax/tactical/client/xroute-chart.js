import * as T from 'three'
import * as carrier from '../shared/cape.js'
import * as district from '../shared/ridge.js'
import { extensions } from '../shared/extensions.js'

// Fixed emergency directories. Draw directly from the authored floor plan so
// a changed doorway never leaves stale wayfinding. No live positions or radar.
export function directory(city,low,terminal) {
  const { boxes, sites } = city ? district : carrier
  const canvas = document.createElement('canvas')
  const scale = low ? .5 : 1
  canvas.width=768*scale
  canvas.height=544*scale
  const c=canvas.getContext('2d')
  c.scale(scale,scale)
  const signal=city?'#ff7187':'#ffbe68', cold=city?'#6dffe0':'#9deaff'
  function box(x,y,w,h,color) {
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
  function label(text,x,y,size,color,width) {
    c.fillStyle=color
    c.textAlign='left'
    c.font='700 '+size+'px monospace'
    c.fillText(text,x,y,width)
  }
  function ring(x,y,r,color,weight) {
    c.strokeStyle=color
    c.lineWidth=weight
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.stroke()
  }
  box(0,0,768,544,'#071525')
  box(3,3,762,538,'#183747')
  box(6,6,756,532,'#081625')
  const px=x=>265+x*6.58, pz=z=>272+z*6.58
  for(let i=-6;i<=6;i++){
    box(px(6*i),35,1,474,'#164056')
    box(28,pz(6*i),474,1,'#164056')
  }
  // Cold solids, translucent canopies and amber access tracks.
  for(const b of [...boxes].sort((a,b)=>b.y-a.y)) {
    const x=px(b.x-b.w/2),z=pz(b.z-b.d/2)
    box(x,z,b.w*6.58,b.d*6.58,b.y>0?'#153849':b.h<1.7?'#345666':'#588094')
    box(x,z,b.w*6.58,1.7,b.y>0?'#2c5263':'#aac7c7')
  }
  for(const b of extensions[city?'ridge':'cape']) {
    if(!b.step && b.role!=='deck')continue
    box(px(b.x-b.w/2),pz(b.z-b.d/2),b.w*6.58,b.d*6.58,b.step?signal:cold)
  }
  for(const s of sites) {
    const x=px(s.x),y=pz(s.z)
    ring(x,y,s.r*6.58,cold,3.5)
    box(x-14,y-16,28,32,'#031423')
    label(s.id,x-10,y+11,32,cold,21)
  }
  const x=px(terminal.x+(city?-.52:.52)),y=pz(terminal.z)
  ring(x,y,20,signal,3)
  ring(x,y,10,'#fff6df',7)
  box(522,22,2,500,'#345869')
  label(city?'RD / 02':'AP / 07',543,64,37,cold,190)
  label('DIRECTORY',544,101,28,'#efffff',197)
  box(544,122,194,2,cold)
  label('A',543,169,39,cold,30)
  label(city?'FOUNDRY':'TURBINE',581,164,25,'#ebf2ff',154)
  label('B',543,214,39,cold,30)
  label(city?'CONCOURSE':'ARRAY',581,209,25,'#ebf2ff',154)
  box(543,245,194,2,'#345869')
  label('YOU ARE HERE',542,292,21,signal,192)
  label(city?'RELAY':'HULL',542,344,46,'#eefaff',190)
  label(city?'CLUB':'RAIL',542,390,46,'#eefaff',190)
  box(544,424,194,2,'#345869')
  label('NORTH  ↑',542,465,26,cold,190)
  for(let i=0;i<19;i++)box(544+i*10,490,4+(i%4),18,i<13?cold:signal)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:4
  return new T.MeshBasicMaterial({map,vertexColors:true,toneMapped:false})
}

export function kiosk(kit,city,terminal) {
  const sign=city?-1:1
  const f=kit.frame(terminal.x-sign*terminal.w/2,terminal.z,sign,0)
  const y=terminal.y+terminal.h/2,w=1.63,h=w*544/768
  const color=city?0x4ef1cf:0xffb65a
  f.box(0,y,.088,w+.146,h+.18,.142,0x253647,'shell')
  f.box(0,y,.168,w+.063,h+.066,.039,0x091321,'trim')
  f.face(0,y,.19,w,h,0xffffff,'directory',[0,0,1,0,1,1,0,1])
  for (const s of [-1,1]) {
    f.box(s*(w/2+.042),y,.198,.022,h*.78,.022,color,'pulse')
    f.box(s*.55,y-h/2-.102,.106,.234,.041,.162,0x96afb6,'trim')
    for(let i=0;i<4;i++)f.box(s*(.42+i*.084),y+h/2+.058,.176,.05,.022,.024,color,'led')
  }
  f.box(0,y+h/2+.099,.129,w+.165,.043,.203,0x5e7780,'trim')
}
