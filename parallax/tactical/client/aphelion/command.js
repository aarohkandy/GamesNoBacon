import * as T from 'three'
import { boxes,sites } from '../../shared/cape.js'
import { bronze,cyan,deep,pearl,slate,tar,zinc,sides } from './palette.js'

// The plan on both sides of the junction follows the actual collision plan.
// A single illuminated layer sweeps across the cyan linework without a new
// canvas upload on every frame.
export function deckPlan(low){
  const canvas=document.createElement('canvas')
  const scale=low?.5:1
  canvas.width=1024*scale
  canvas.height=512*scale
  const ctx=canvas.getContext('2d')
  ctx.scale(scale,scale)
  function rect(x,y,w,h,col) {
    ctx.fillStyle=col
    ctx.fillRect(x,y,w,h)
  }
  function type(str,x,y,size,col='#d4f5eb') {
    ctx.fillStyle=col
    ctx.font='bold '+size+'px "Arial", sans-serif'
    ctx.fillText(str,x,y)
  }
  const gold='#f8b251',aqua='#76c7cf',ink='#071722',line='#204553'
  rect(0,0,1024,512,ink)
  for(let i=0;i<=50;i++)rect(12+20*i,9,1,493,line)
  for(let j=0;j<=24;j++)rect(12,16+20*j,1000,1,line)
  rect(24,27,447,69,'#133545')
  type('APHELION',41,79,49)
  type('01  /  FWD',311,77,25,gold)
  type('PRESSURE CIRCUIT',31,142,25,aqua)
  type('101.32',27,222,87)
  type('kPa',321,214,38,gold)
  for(let i=0;i<48;i++)rect(32+i*9,241,6,14,i>38?line:i>34?gold:aqua)
  for(let j=0;j<3;j++){
    const y=293+j*65
    rect(31,y-14,11,47,[gold,aqua,'#76c699'][j])
    type(['TURBINE','ARRAY','TRANSFER'][j],56,y+17,29)
    type(['13.8 kV','9.1 MW','SEALED'][j],323,y+16,21,[gold,aqua,'#76c699'][j])
    for(let k=0;k<6;k++)rect(237+k*11,y+18,7,-16-13*Math.sin(1.46*k+1.8*j),aqua)
    rect(32,y+41,411,1,line)
  }
  const ox=744,oy=258,step=5.61
  type('FWD',722,34,18,aqua)
  type('DECK  01',863,494,16,aqua)
  for(const b of boxes){
    if(b.y>0)continue
    const x=ox+(b.x-b.w/2)*step,y=oy+(b.z-b.d/2)*step,w=b.w*step,h=b.d*step
    const col=b.kind==='house'?'#265061':'#467580'
    rect(x,y,w,h,aqua)
    rect(x+1,y+1,w-2,h-2,col)
  }
  for(const site of sites){
    const x=ox+step*site.x,y=oy+step*site.z
    ctx.fillStyle=site.id==='A'?gold:aqua
    ctx.beginPath();ctx.arc(x,y,site.r*step,0,Math.PI*2);ctx.fill()
    type(site.id,x-12,y+11,32,ink)
  }
  const y=oy-22.5*step
  for(const s of sides)rect(ox+41*s-1,y-7,3,14,gold)
  rect(ox-32,y-6,57,12,gold)
  type('01',ox-9,y+5,14,ink)
  for(let i=0;i<8;i++)rect(ox-2,y+18+10*i,4,6,'#addbe5')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:4
  const material=new T.MeshBasicMaterial({map,vertexColors:true})
  const clock={value:0}
  material.onBeforeCompile=p=>{
    p.uniforms.chartClock=clock
    p.fragmentShader='uniform float chartClock;\n'+p.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float band = abs(vMapUv.x-(.34+.91*fract(chartClock*.247)));
      float line = smoothstep(.49,.51,vMapUv.x)*(1.-smoothstep(0.,.081,band));
      diffuseColor.rgb += line*(.655*diffuseColor.rgb+vec3(.007,.044,.033));
    `)
  }
  return {clock,material}
}

export function junctionBoard(f) {
  f.plate(0,1.09,.124,2.72,1.363,.061,.09,deep)
  f.plate(0,1.09,.184,2.538,1.257,.045,.095,tar)
  f.panel(0,1.09,.233,2.332,1.144,0xffffff,'telemetry',.884,[0,0,1,0,1,1,0,1])
  for(const s of sides){
    f.box(s*1.269,1.106,.219,.076,.681,.079,slate,'trim')
    f.glow(s*1.269,1.321,.26,.032,.188,cyan,1.94)
    const x=s*1.471
    f.beam([x,.211,.132],[x,2.696,.132],.058,s<0?tar:bronze,'trim',7)
    for(const h of [.416,1.77,2.516])f.beam([x,h,.132],[x,h+.081,.132],.085,slate,'trim',7,true)
    for(let i=0;i<6;i++)f.box(s*(.38+i*.132),.347,.176,.088,.053,.022,i%2?slate:tar,'trim')
  }
}

function blade(f,low){
  const n=low?9:15
  for(let i=0;i<n;i++){
    const start=Math.PI*2*i/n
    const at=(u,v,d)=>{
      const a=start+.345*u*u+v*(.433-.145*u)
      const r=.127+.694*u
      return [Math.cos(a)*r,Math.sin(a)*r,d]
    }
    const count=low?2:4
    for(let j=0;j<count;j++){
      const a=j/count,b=(j+1)/count
      f.surface([at(a,0,0),at(b,0,0),at(b,.83,.014),at(a,.83,.014)],zinc)
      f.surface([at(a,.83,.014),at(b,.83,.014),at(b,1,.009),at(a,1,.009)],pearl)
    }
  }
}

// A pressure fan sits behind thin fixed louvres, flush with the wall.
// Reverse winding on the opposing face keeps the intakes in counterrotation.
export function intake(scene,dock,f,index,north,c) {
  const u=index*2.949,y=1.47
  f.plate(u,1.455,.12,2.253,2.279,.059,.175,deep)
  f.panel(u,y,.182,1.908,1.875,tar)
  const n=dock.low?14:28
  function p(r,t,z){ return [u+r*Math.cos(t*2*Math.PI),y+r*Math.sin(t*2*Math.PI),z] }
  for(let i=0;i<n;i++){
    const a=i/n,b=(i+1)/n
    f.surface([p(.814,a,.193),p(.907,a,.241),p(.907,b,.241),p(.814,b,.193)],slate)
    f.surface([p(.783,a,.191),p(.821,a,.194),p(.821,b,.194),p(.783,b,.191)],c,'light',2.36)
    if(i%2)f.surface([p(.875,a,.231),p(.892,a,.24),p(.892,b,.24),p(.875,b,.231)],c,'light',1.026)
  }
  // Backlit narrow slots are visible as each blade crosses the pressure ring.
  for(let k=0;k<8;k++){
    const a=k/8+.011,b=(k+1)/8-.014
    f.surface([p(.461,a,.185),p(.62,a,.185),p(.62,b,.185),p(.461,b,.185)],c,'light',.284)
  }
  const fan=dock.mechanism(scene,'Intake / '+(north?'fore':'aft')+' '+(index<0?'L':'R'),g=>blade(g,dock.low))
  fan.position.set(...f.p(u,y,.2))
  fan.rotation.y=north?Math.PI:0
  f.beam([u,y,.202],[u,y,.224],.214,tar,'trim',n,true)
  f.beam([u,y,.221],[u,y,.228],.149,zinc,'trim',n,true)
  f.beam([u,y,.225],[u,y,.234],.103,c,'light',n,true)
  if(!dock.low)f.halo(u,y,.264,.661,c,.11)
  for(let j=0;j<10;j++){
    const h=.566+j*.196
    f.surface([[u-.93,h,.274],[u+.93,h,.274],[u+.93,h+.036,.243],[u-.93,h+.036,.243]],slate)
    if(!dock.low)f.panel(u,h,.276,1.86,.009,zinc,'trim')
  }
  for(const s of sides)f.box(u+.628*s,1.47,.267,.044,1.901,.032,deep,'trim')
  if(!dock.low)f.decal('chart'+(index<0?1:2),u-.62*index,.431,.184,.54,.129)
  const spin=index*(north?-.639:.893)
  return time=>{fan.rotation.z=spin*time}
}
