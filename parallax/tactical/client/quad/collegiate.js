// Collegiate Gothic elevations. Arch halves meet at a point. The jambs,
// glazing, lead grids, mouldings and outer buttresses are at distinct depths.
const cream=0xffebce, stone=0xdac8b3, ochre=0xb6a491, shade=0x776759
const white=0xffffff, iron=0x333033

function arch(f,x,y,w,h,v,cut,ink,depth=.12,steps=9){
  for(const side of [-1,1]){
    let u=x+side*w,b=y
    for(let i=1;i<=steps;i++){
      const t=i/steps
      const nx=x+side*w*(Math.sqrt(4-3*t*t)-1), ny=y+h*t
      f.beam(u,b,nx,ny,v,cut,depth,ink,'trim')
      u=nx
      b=ny
    }
  }
}

function glass(f,x,y,w,h,rise,v,color){
  f.face(x,y+h/2,v,2*w,h,color,'glass')
  let u=w,b=y+h
  for(let i=1;i<=10;i++){
    const t=i/10, a=w*(Math.sqrt(4-3*t*t)-1), top=y+h+rise*t
    f.quad('glass',color,f.p(x-u,b,v),f.p(x+u,b,v),f.p(x+a,top,v),f.p(x-a,top,v))
    b=top
    u=a
  }
}

function rose(f,x,y,r,v,segments=18) {
  for(let k=0;k<segments;k++){
    const a=k*Math.PI*2/segments,b=(k+1)*Math.PI*2/segments
    f.beam(x+Math.cos(a)*r,y+Math.sin(a)*r,x+Math.cos(b)*r,y+Math.sin(b)*r,v,.068,.125,cream,'trim')
  }
}

function lancet(f,x,y,w,h,low) {
  const rise=w*1.4, spring=y+h-rise
  glass(f,x,y,w,spring-y,rise,.061,0x859eaa)
  for(const [margin,v,cut,c] of [[.13,.066,.238,shade],[.095,.2,.136,cream],[-.04,.146,.105,ochre]]){
    arch(f,x,spring,w+margin,rise+margin,v,cut,c,.18)
    for(const s of [-1,1])f.box(x+s*(w+margin),(y+spring)/2,v,cut,spring-y,.18,c,'trim')
  }
  f.box(x,y,.22,2*w+.68,.21,.46,cream,'concrete')
  f.box(x,y-.21,.14,2*w+.5,.2,.32,shade,'trim')
  for(let i=-1;i<=1;i++){
    const u=x+i*w*.5, top=spring+(i===0?rise*.38:.09)
    f.box(u,(y+top)*.5,.14,.096,top-y,.13,stone,'trim')
  }
  for(const t of [.27,.69])f.box(x,y+(spring-y)*t,.13,w*2,.097,.13,stone,'trim')
  if(low)return
  for(let i=-3;i<=3;i+=2) {
    const u=x+w*.25*i
    arch(f,u,spring,w*.25,w*.38,.173,.058,cream,.09,5)
    f.face(u,(spring+y)/2,.084,.025,spring-y,iron,'metal')
  }
  for(let y0=y+.37;y0<spring;y0+=.4)f.face(x,y0,.085,w*2,.025,iron,'metal')
  for(const s of [-1,1]){
    arch(f,x+s*w*.5,spring,w*.5,rise*.49,.16,.072,cream,.11,7)
    rose(f,x+s*w*.5,spring+.424*w,.14*w,.174,12)
  }
  rose(f,x,spring+.763*w,.271*w,.156)
  for(let i=0;i<4;i++)rose(f,x+.159*w*Math.cos(i*Math.PI/2),spring+.763*w+.159*w*Math.sin(i*Math.PI/2),w*.111,.184,10)
}

function spire(f,x,y,v,size){
  f.box(x,y+.5*size,v,.47*size,1.01*size,.49*size,stone,'concrete')
  for(let i=0;i<4;i++){
    const t=1-i*.218
    f.box(x,y+(1.05+.27*i)*size,v,.57*t*size,.31*size,.57*t*size,cream,'trim')
  }
  f.pipe(x,y+2.16*size,v,.064*size,.38*size,cream,'trim',5)
}

function pier(f,x,height,v,large=false){
  const width=large?.82:.56
  f.box(x,height*.5,v,width,height,.76,stone,'concrete')
  f.box(x,1.03,v+.17,width+.29,2.06,.81,ochre,'concrete')
  f.box(x,height*.44,v+.33,width*.53,height*.88,.44,cream,'trim')
  for (const level of [1.98,4.67,height*.8,height-.31]) {
    f.box(x,level,v+.11,width+.21,.24,1.05,cream,'trim')
    f.box(x,level-.183,v+.11,width+.08,.12,1,shade,'trim')
  }
  spire(f,x,height,v,large?1.53:.93)
}

function portal(f,x,low,open=false){
  if(!open)glass(f,x,.08,1.48,2.46,1.9,.175,0x493e35)
  for(let i=0;i<4;i++){
    const r=1.35+i*.138
    arch(f,x,2.45,r,1.67+i*.146,.192+i*.075,.153,[ochre,cream,shade,stone][i],.16)
    for(const s of [-1,1])f.pipe(x+r*s,1.21,.166+i*.084,.092,2.42,i%2?cream:ochre,'trim')
  }
  if(!open)for(const s of [-1,1]){
    const u=x+s*.607
    f.box(u,1.16,.208,1.18,2.32,.096,0x784530,'wood')
    for(const b of [.51,1.6]) {
      f.box(u,b,.27,.92,b<1?.74:1.13,.053,0x432c25,'wood')
      f.box(u,b,.31,.77,b<1?.62:.984,.04,b<1?0x825640:0x977e59,b<1?'wood':'glass')
    }
    f.pipe(x+s*.17,1.15,.394,.034,.46,0xe0b663,'metal')
    if(!low)for(const t of [-1,0,1])f.box(u+t*.21,1.6,.344,.036,1,.036,iron,'metal')
  }
  rose(f,x,open?3.59:3.08,open?.344:.494,.232)
}

export function library(kit,b,low){
  const f=kit.frame(b.x,b.z+b.d/2)
  // Recess the centre door into a walkable hall. Only its leaf closes in matches.
  f.box(0,16.12,-6,39,2.36,12,white,'shell')
  f.box(0,7.62,-11.81,39,15.24,.38,white,'shell')
  for(const s of [-1,1]){
    f.box(19.31*s,7.62,-6,.38,15.24,12,white,'shell')
    f.box(10.45*s,7.62,-.18,18.1,15.24,.36,white,'shell')
    f.box(8.95*s,4.79,.05,15.1,9.58,.09,stone,'concrete')
    f.box(s*10.45,.419,.12,18.1,.21,.59,cream,'concrete')
  }
  f.box(0,9.15,-.11,2.84,12.27,.36,white,'shell')
  f.box(0,3.02,.14,2.82,.14,.37,shade,'concrete')
  for(const y of [4.92,5.31,15.97,16.28,17.2]){
    f.box(0,y,.12,b.w,.184,.59,cream,'concrete')
    f.box(0,y-.139,.08,b.w,.117,.421,shade,'trim')
  }
  for(let i=-3;i<=3;i++){
    const x=4.64*i
    lancet(f,x,5.7,1.51,9.72,low)
    if(Math.abs(i)<2)portal(f,x,low,i===0)
    else {
      for(const s of [-1,1]) {
        const u=x+s*.7
        glass(f,u,1.24,.58,1.84,.9,.119,0x5a626b)
        arch(f,u,3.08,.58,.91,.167,.141,cream,.112,7)
        f.box(u,2.18,.186,.05,1.95,.132,stone,'trim')
      }
      f.box(x,1.15,.134,3.21,.25,.43,cream,'trim')
    }
    for(let k=-2;k<=2;k++){
      f.box(x+k*.782,17.51,.12,.38,.52,.46,cream,'trim')
      f.box(x+k*.782,17.75,.133,.49,.12,.48,ochre,'trim')
    }
  }
  for(let i=0;i<8;i++)pier(f,(i-3.5)*4.64,17.28,.35,i===2||i===5)
  for(const s of [-1,1]){
    for (const i of [0,1,2]) {
      const u=s*(2.32+4.64*i)
      f.pipe(u,8.85,.964,.17,2.5,ochre,'trim')
      f.pipe(u,10.21,.94,.211,.42,stone,'trim')
      f.box(u,7.57,.846,.643,.19,.73,cream,'trim')
      spire(f,u,10.47,.85,.59)
    }
  }
  roof(f,b.w,b.d,b.h,3.7)
  const back=kit.frame(b.x,b.z-b.d/2,0,-1)
  for(let k=-4;k<=4;k++) {
    lancet(back,k*4.1,5.73,1.15,9.3,true)
    standardWindow(back,k*4.1,2.42,2.1,2.87,low,k)
  }
  for(const y of [.56,4.86,16.11,17.43])back.box(0,y,.117,b.w,.32,.51,stone,'concrete')
}

function roof(f,w,d,y,h){
  const a=w/2+.24,r=d/2,p=f.p
  for(const s of [-1,1]){
    const z=-r+s*(r+.29)
    f.quad('slate',0xbec9d3,p(-s*a,y,z),p(s*a,y,z),p(s*a,y+h,-r),p(-s*a,y+h,-r))
    f.box(0,y,z,2*a,.21,.28,0x625a55,'metal')
    f.quad('shell',white,p(s*a,y,-r+s*r),p(s*a,y,-r-s*r),p(s*a,y+h,-r),p(s*a,y+h,-r))
  }
  f.box(0,y+h,-r,2*a,.25,.22,iron,'metal')
}

function standardWindow(f,u,y,w,h,simple,n) {
  const glassColor=[0x8395aa,0xb9c7cd,0x929b9e,0x71767c,0x625f61,0xa6b3be][Math.abs(n)%6]
  f.face(u,y,.035,w+.36,h+.39,shade,'trim')
  f.face(u,y,.051,w,h,glassColor,'glass')
  f.face(u,y,.079,.087,h,stone,'trim')
  f.face(u,y+.22*h,.077,w,.08,stone,'trim')
  f.box(u,y-h/2-.09,.121,w+.43,.15,.265,stone,'trim')
  if(simple)return
  for(const s of [-1,1]){
    f.box(u+s*(w/2+.058),y,.092,.123,h+.1,.164,stone,'trim')
    f.face(u+s*w/4,y,.062,.027,h,iron,'metal')
    f.face(u,y+s*.22*h,.061,w,.024,iron,'metal')
  }
  f.box(u,y+h/2+.085,.09,w+.33,.21,.19,cream,'trim')
}

export function college(kit,b,low){
  const high=b.kind==='turret', bridge=b.kind==='bridge'
  const {x,z,w,h,d,y}=b,top=y+h
  const root=kit.frame(x,z)
  root.box(0,y+h/2,0,w,h,d,high?stone:[white,0xeadecf,0xe6e4df,0xfff0c9][b.tone],high?'concrete':'shell')
  for(const [nx,nz] of [[0,1],[0,-1],[-1,0],[1,0]]){
    const width=nx?d:w,depth=nx?w:d
    const f=kit.frame(x+depth*nx/2,z+depth*nz/2,nx,nz)
    if(high){
      if(!nx&&nz===1){
        for(const s of [-1,1])pier(f,s*1.18,top,.08,true)
        for(let i=0;i<3;i++)lancet(f,0,2.16+i*5.45,.52,4.1,true)
      }
      continue
    }
    const near=Math.abs(x+nx*depth/2)<45&&Math.abs(z+nz*depth/2)<45
    const tiers=Math.max(1,Math.round(h/4.2))
    const count=Math.max(1,Math.floor(width/3.1))
    const widthUnit=width/count
    f.box(0,y+.46,.08,width+.07,.92,.16,ochre,'concrete')
    if (bridge) f.box(0,y+.15,0,width+.4,.3,.5,stone,'concrete')
    for(const level of [y+.91,top-.12]){
      f.box(0,level,.081,width+.43,.218,.343,cream,'trim')
      f.box(0,level-.17,.072,width+.23,.12,.22,shade,'trim')
    }
    if(bridge&&h<3)continue
    for(let i=0;i<count;i++){
      const u=(i+.5-count/2)*widthUnit
      for(let j=0;j<tiers;j++){
        const level=y+1+(j+.5)*(h-1.3)/tiers
        if(j===0&&!bridge&&near&&width>10&&i===Math.floor(count/2)){
          portal(f,u,true)
        }else standardWindow(f,u,level,Math.min(1.83,widthUnit*.51),Math.min(2.3,(h-1.3)/tiers*.64),!near||low||j>1,i*7+j*3+b.tone)
      }
      if(near&&i%2===0&&!bridge){
        f.box(u-widthUnit/2,top*.5,.065,.44,top,.372,white,'shell')
        for(const v of [1.1,4.5,top-.43])f.box(u-widthUnit/2,v,.125,.54,.218,.417,cream,'trim')
      }
    }
  }
  if(high)return
  if(w>d)roof(kit.frame(x,z+d/2),w,d,top,Math.min(3,d*.42))
  else roof(kit.frame(x+w/2,z,1,0),d,w,top,Math.min(3,w*.42))
  if(!bridge)for(const s of [-1,1]){
    root.box(s*(w/2-.78),top+.81,s*(d/2-1.11),1.04,4,1.14,white,'shell')
    root.box(s*(w/2-.78),top+2.73,s*(d/2-1.11),1.26,.32,1.31,stone,'trim')
  }
}
