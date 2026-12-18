import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const white=0xffffff,cream=0xffe7c3, brass=0xc68949,cedar=0x995e36,walnut=0x4b281b
const china=0xefe4da, iron=0x242324, slate=0x505b63, ink=0x10161b
const ruby=0xc02a16, jade=0x246054,indigo=0x243452,ice=0xd5feff
const glow=new T.Color(0xffb762).multiplyScalar(2.22)
const uv=[0,0,1,0,1,1,0,1]

// The open-back window boxes are almost two metres deep. Keep the glass
// translucent so the player can walk past real shelves, hanging lamps and
// stacks of bowls. Drops in the glass run down fixed gravity-aligned streaks.
export function pane(clock) {
  const m=new T.MeshBasicMaterial({color:0x859bb0,transparent:true,opacity:.115,depthWrite:false})
  m.onBeforeCompile=p=>{
    p.uniforms.shopTime=clock
    const varying='varying vec3 shopPoint;varying vec3 shopNormal;\n'
    p.vertexShader=varying+p.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      shopPoint=position;shopNormal=normal;
    `)
    p.fragmentShader=varying+'uniform float shopTime;\n'+p.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(cameraPosition-shopPoint);
      float grazing=1.-max(0.,dot(viewDir,shopNormal));
      vec2 u=vec2(shopPoint.x+shopPoint.z,shopPoint.y)*vec2(12.,4.5);
      float random=fract(sin(floor(u.x)*92.174)*928.3157);
      u.y+=54.*random+shopTime*(.115+.372*random);
      vec2 lane=fract(u)-.5;
      lane.x+=.047*sin(2.7*u.y)+.23*sin(random*53.);
      float streak=smoothstep(.73,.95,random)*(1.-smoothstep(.014,.085,abs(lane.x)));
      float drip=1.-smoothstep(.014,.057,length(lane*vec2(1.,1.85)));
      vec3 r=reflect(-viewDir,shopNormal);
      float rail=1.-smoothstep(.04,.12,abs(r.y-.32));
      float edge=smoothstep(.21,.46,r.y);
      outgoingLight*=.16+.83*edge;
      outgoingLight+=vec3(.32,.19,.09)*rail+vec3(.05,.11,.16)*(drip+streak*.19);
      diffuseColor.a=min(.91,.094+.51*pow(grazing,2.7)+.27*drip+.067*streak);
      #include <opaque_fragment>
    `)
  }
  return m
}

function pendant(f,u,v,c){
  f.pipe(u,2.636,v,.021,.793,ink,'trim',5)
  f.pipe(u,2.225,v,.194,.284,c,'led',8)
  f.pipe(u,2.366,v,.179,.067,brass,'trim',8)
  f.pipe(u,2.077,v,.179,.033,walnut,'trim',8)
  f.face(u,2.185,v+.214,1.61,1.57,c,'haze',uv)
}

function recordRack(f,u,w,i,loc,low){
  f.box(u,.803,-.97,w-.123,.748,.58,cedar,'planks')
  f.box(u,1.207,-.97,w-.059,.097,.643,brass,'planks')
  for(let j=0;j<4;j++){
    const x=u+(j-1.5)*(w-.12)/4
    f.box(x,1.44,-1.01,.395,.363,.422,j%2?ink:slate)
    f.face(x,1.444,-.783,.362,.353,white,'silk',loc['record'+((j*2+i)%12)])
    if(!low){
      for(let k=0;k<6;k++)f.box(x,1.618,-1.18+.052*k,.377,.033,.019,k%2?brass:cream)
    }
  }
  for(let y=0;y<4;y++){
    f.box(u,1.02+.471*y,-1.673,w,.041,.18,walnut,'planks')
    for(let j=0;j<5;j++)f.face(u+(j-2)*w*.197,1.25+.471*y,-1.659,w*.18,.394,cream,'silk',loc['record'+((i+y+j)%12)])
  }
  f.face(u,.881,-.667,w*.56,.418,white,'silk',loc.late)
  if(i%2===0)pendant(f,u,-.537,glow)
}

function ramen(f,u,w,i,loc,low){
  const rand=seeded(717+i)
  const bottle=[0x3d4f36,0x665231,0x273e28,0x683623,0x626f77]
  const sauces=[ruby,brass,jade,walnut,cream]
  const linen=[cream,0xe8b789,0xc75329]
  const c=i%2?0x995740:0x85452e
  for(let k=0;k<2;k++){
    const h=1.3+.654*k
    f.box(u,h,-1.674,w,.084,.31,c,'planks')
    if(i%3===1)f.face(u,1.838,-1.611,1.062,1.382,white,'silk',loc.menu)
    else for(let j=0;j<(low?3:7);j++){
      const x=u+(rand()-.5)*(w-.291)
      const size=.192+.174*rand()
      f.pipe(x,h+.038+size/2,-1.586,.068,size,bottle[(i+j)%5],'trim',6)
      f.pipe(x,h+.105+size,-1.586,.032,.145,bottle[(i+j)%5],'trim',5)
      f.face(x,h+.185,-1.511,.092,.119,linen[j%3],'led')
    }
  }
  f.box(u,.695,-.911,w,.677,.47,cedar,'planks')
  f.box(u,1.031,-.896,w+.016,.073,.681,brass,'planks')
  f.face(u,.958,-.672,w-.084,.033,glow,'led')
  f.face(u,1.059,-.59,w*1.21,.845,0xff8e4a,'haze',uv)
  for(const s of [-1,1]){
    const x=u+s*w*.231
    f.pipe(x,.54,-.377,.184,.11,walnut,'planks',9)
    f.pipe(x,.287,-.377,.058,.483,iron,'trim',7)
    f.pipe(x,.621,-.377,.182,.061,ruby,'trim',9)
    f.pipe(x,1.138,-.871,.119,.14,china,'trim',9)
    f.pipe(x,1.197,-.871,.154,.064,china,'trim',9)
    f.pipe(x,1.224,-.871,.124,.015,0xaa5426,'led',9)
    f.beam(x,1.226,x+.174,1.426,-.816,.019,.019,brass,'planks')
    f.beam(x,1.235,x+.119,1.459,-.839,.017,.017,brass,'planks')
    f.pipe(x+.254,1.163,-.756,.059,.182,sauces[(i+3)%5],'trim',7)
  }
  pendant(f,u+(i%2?.364:-.546),-.576,glow)
  if(i===3)f.face(u,1.84,-.217,w*.847,.317,white,'silk',loc.bulbs)
}

function laundry(f,u,w,i,loc,low){
  f.face(u,2.39,-1.36,w,.523,0x356477,'led')
  for(let j=0;j<2;j++){
    const x=u+(j-.5)*w*.493
    for(let k=0;k<2;k++){
      const y=.873+k*1.07
      f.box(x,y,-1.07,w*.474,1.054,.744,china,'trim')
      f.face(x,y-.066,-.692,.785,.785,ice,'silk',loc.drum)
      f.face(x,y+.418,-.685,w*.438,.158,slate)
      f.face(x-.118,y+.418,-.681,.226,.084,0x2bc3c9,'led')
      if(!low)for(let p=0;p<3;p++)f.face(x+.134+.088*p,y+.417,-.679,.053,.053,p===i%3?0xff7848:ice,'led')
    }
  }
  f.face(u,2.618,-.822,1.4,.083,ice,'led')
  if(i===2)f.face(u,1.768,.092,.933,.312,white,'silk',loc.onair)
}

function lobby(f,u,w,i,loc,cinema){
  f.box(u,.709,-.816,w,.826,.592,walnut,'planks')
  f.box(u,1.129,-.826,w,.102,.618,brass)
  f.face(u,1.059,-.508,w,.037,glow,'led')
  if(cinema){
    f.face(u,1.797,-1.33,1.19,1.475,white,'silk',loc.playbill)
    for(const s of [-1,1])f.box(u+.664*s,1.806,-1.23,.068,1.539,.057,glow,'led')
  }else{
    f.box(u,1.86,-1.738,w*.82,1.12,.2,walnut,'planks')
    for(let j=0;j<7;j++)for(let k=0;k<4;k++){
      const x=u+(j-3)*w*.107,h=1.512+k*.238
      f.face(x,h,-1.628,w*.096,.19,ink)
      if((k*7+j+i)%5<2)f.face(x,h,-1.622,w*.087,.128,cream,'led')
    }
    f.pipe(u,1.221,-.82,.145,.086,brass)
    f.pipe(u,1.277,-.82,.098,.054,brass)
    pendant(f,u-.424,-.642,glow)
  }
}

export function windowBox(f,u,w,i,role,loc,low){
  const color=role==='laundry'?slate:role==='vinyl'?jade:role==='noodles'?walnut:indigo
  f.box(u,.185,-.84,w,.37,1.754,color)
  f.box(u,2.871,-.84,w,.201,1.754,iron)
  for(const s of [-1,1])f.box(u+w*.498*s,1.592,-.87,.084,2.67,1.765,color)
  f.face(u,1.581,-1.777,w,2.512,role==='laundry'?0x416e86:0x59351b,'led')
  if(role==='noodles')ramen(f,u,w,i,loc,low)
  else if(role==='vinyl')recordRack(f,u,w,i,loc,low)
  else if(role==='laundry')laundry(f,u,w,i,loc,low)
  else lobby(f,u,w,i,loc,role==='cinema')
  f.face(u,1.53,.029,w-.02,2.446,white,'pane')
  f.box(u,.35,.055,w,.121,.215,brass,'planks')
  f.box(u,2.47,.05,w,.062,.141,color)
  for(const s of [-1,1]){
    f.box(u+s*w*.493,1.485,.061,.089,2.966,.181,color)
    f.face(u+s*w*.493,1.641,.156,.021,2.19,brass,'trim')
  }
  const lamp=role==='laundry'?ice:role==='cinema'?ruby:glow
  f.face(u,2.732,-.182,w*.813,.046,lamp,'led')
  f.face(u,2.652,.071,w,1.105,lamp,'haze',uv)
}
