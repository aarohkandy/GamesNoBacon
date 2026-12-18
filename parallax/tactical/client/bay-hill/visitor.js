import * as T from 'three'
import { hill } from '../../shared/bay-hill.js'
import { cord } from '../bay-lines.js'
import { seeded } from '../bay-surfaces.js'

const brass=0xd0a966, teal=0x2e4d42, dark=0x37343a, ivory=0xffeed2, white=0xffffff
const stories=[
  {
    source:'LOMBARD STREET  /  1926',
    title:'Two fares',
    lines:['Mae left two nickels on the step.','One for her. One for her paper boat.','I told her boats ride free.','She made me punch it a ticket.'],
    by:'Kit, cable car conductor'
  },
  {
    source:'PIONEER PARK  /  1926',
    title:'The girl in red',
    lines:['I held her up to see over the wall.','She counted every lamp on the ferry.','When I put her down, she ran','all the way to the lower slip.'],
    by:'Sol, the night watchman'
  },
  {
    source:'VISITORS’ BOOK  /  1926',
    title:'A spare seat',
    lines:['My brother took the last ferry.','I wrote his name on a paper boat','and tucked it into his coat pocket.','He always saves me a seat.'],
    by:'Mae, age nine'
  },
  {
    source:'VISITORS’ BOOK  /  2026',
    title:'Lost property',
    lines:['A little girl brought us this boat.','She asked for a coat we lost at sea','a hundred years ago. Her ticket','was still warm from the punch.'],
    by:'Jules, visitor desk'
  }
]

function annotations(low,uv){
  const canvas=document.createElement('canvas'),rand=seeded(932)
  canvas.width=canvas.height=low?512:1024
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function disc(x,y,r,tint){
    c.fillStyle=tint;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  function text(s,x,y,font,color){
    c.textAlign='center';c.textBaseline='middle'
    c.font=font;c.fillStyle=color;c.fillText(s,x,y,448)
  }
  stories.forEach(({source,title,lines,by},i)=>{
    const x=i%2*512,y=Math.floor(i/2)*512
    const a=(x+2)/1024,b=(510-y)/1024,w=508/1024
    uv['history'+i]=[a,b,a+w,b,a+w,b+w,a,b+w]
    c.save();c.translate(x,y)
    const cream='#f2dfb2',blue='#193637',paper='#e4cda2',red='#6b3225'
    rect(0,0,512,512,'#ac844b')
    rect(8,8,496,496,i%2?red:blue)
    rect(17,73,478,422,paper)
    rect(18,76,476,4,'#ad8045')
    for(const u of [23,489])for(const v of [23,489]){
      disc(u,v,5,'#40291c');disc(u-1,v-1,3,'#af8554')
    }
    text(source,256,42,'bold 22px Arial',cream)
    text(title,256,133,'bold 50px Georgia',red)
    rect(109,181,294,2,'#af8554')
    for(let k=0;k<lines.length;k++)text(lines[k],256,222+k*44,'29px Georgia',blue)
    text(by,256,413,'italic 29px Georgia',red)
    for(let j=0;j<1808;j++){
      rect(rand()*510,rand()*514,.68+rand()*4,.92+rand()*2,rand()>.5?'#40291123':'#fffff427')
    }
    c.restore()
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:6
  return new T.MeshStandardMaterial({map,vertexColors:true,roughness:.674})
}

function sign(kit,b,uv){
  const {x,y,z,tone}=b
  const f=kit.frame(x,z,0,-1)
  const base=y+(tone?0:.15)
  for(const s of [-1,1]){
    const u=s*1.351
    f.box(u,base+1.718,0,.159,3.481,.174,teal)
    f.box(u,base+.163,0,.304,.37,.298,dark)
    f.box(u,base+3.533,0,.19,.127,.229,brass)
  }
  f.box(0,base+3.037,0,3.469,.953,.254,teal)
  f.face(0,base+3.037,.132,3.384,.868,white,'painted',tone?uv.hillSign2:uv.hillSign0)
  f.box(0,base+3.248,-.214,3.374,.126,.313,brass,'trim')
  f.box(0,base+1.561,0,2.751,1.791,.153,teal,'wood')
  f.box(0,base+1.571,.079,1.674,1.674,.065,brass,'trim')
  f.face(0,base+1.571,.118,1.624,1.624,white,'history',uv['history'+tone])
  for(const s of [-1,1])for(const a of [.81,2.313]){
    f.face(s*1.129,base+a,.097,.119,.124,brass,'trim')
  }
  const back=kit.frame(x,z)
  back.face(0,base+3.037,.132,3.384,.868,white,'painted',tone?uv.hillSign0:uv.hillSign2)
  back.face(0,base+1.561,.091,2.646,1.374,white,'painted',uv.nightRun)
  f.box(0,base+2.563,.165,1.269,.095,.296,dark)
  f.box(0,base+2.497,.21,1.095,.039,.094,0xffd88b,'light')
}

function pole(kit,b,low){
  const {x,y,z}=b
  const f=kit.frame(x,z,0,Math.sign(x))
  f.pipe(0,y+3.593,0,.103,7.22,0xaf9872,'bark',7)
  f.box(0,y+6.896,0,1.729,.119,.148,0x83634a,'wood')
  f.beam(0,y+6.133,.64,y+6.861,0,.077,.089,dark)
  f.beam(0,y+5.713,1.456,y+5.991,0,.061,.071,dark)
  f.beam(0,y+5.225,.823,y+5.879,0,.051,.058,dark)
  f.box(1.509,y+5.99,0,.504,.115,.263,0x4d5357)
  f.box(1.509,y+5.932,0,.477,.043,.223,ivory,'light')
  for(const k of [-1,1]){
    f.pipe(.733*k,y+7.002,0,.061,.242,teal,'trim',5)
    if(b.tone<3) {
      const u=x+Math.sign(x)*k*.733
      cord(f,[u,y+7.076,z],[u,y+12.228,z+25.76],.019,.741,dark,low?4:7)
    }
  }
}

export function visitors(kit,materials,uv,low){
  materials.history=annotations(low,uv)
  for(const b of hill){
    if(b.role==='visitor')sign(kit,b,uv)
    if(b.role==='post')pole(kit,b,low)
    if(b.role==='tower'){
      for(const s of [-1,1]){
        const wall=kit.frame(b.x+s*b.w*.5,b.z,s,0)
        wall.box(0,b.y+1.713,.136,1.871,1.871,.179,teal,'wood')
        wall.face(0,b.y+1.713,.231,1.768,1.768,white,'history',s>0?uv.history2:uv.history3)
      }
    }
  }
}
