import { seeded } from './bay-surfaces.js'

const brass=0xca9750, green=0x233f35, red=0xa83122, black=0x252321
const chalk=0xe7d8b5, paper=0xfff3da, light=0xffdb9a

// Keep the window goods, street signs and blade text tied to the same
// tenant. These details sit in the mullion recess, clear of foot traffic.
export const bladeFor=[3,2,5,0,7,6,4]
const doors=(j,count)=>j===0||j===count-2&&count>=5

function shopBell(f,u,tint) {
  f.box(u,2.045,.239,.161,.291,.079,tint)
  f.box(u,2.14,.314,.052,.051,.175,brass)
  f.pipe(u,2.069,.407,.102,.081,tint,'trim')
  f.pipe(u,1.95,.407,.081,.162,light,'light')
  f.pipe(u,1.864,.407,.092,.034,brass,'trim')
}

function windowPoster(f,u,y,key,uv,wide=false){
  const w=wide?.82:.52,h=wide?.82:.79
  f.face(u,y,.132,w+.043,h+.04,black,'trim')
  f.face(u,y,.135,w,h,paper,wide?'print':'paint',uv[key])
  for(const s of [-1,1])f.face(u+.33*w*s,y+.494*h,.142,.091,.039,0xcfbb90,'trim')
}

function records(f,u,pitch,uv,odd){
  f.box(u,1.08,.156,pitch-.149,.076,.201,0x443329,'trim')
  for(let k=-2;k<=2;k++){
    const x=u+k*.319
    if((k===-2&&odd)||(k===1&&!odd)) {
      f.face(x,1.29,.174,.297,.297,paper,'print',uv.gig)
      continue
    }
    f.face(x,1.284,.141,.315,.316,[0xc89245,red,green,0xb89c84,0x315774][k+2],'trim')
    f.face(x,1.284,.148,.268,.268,paper,'print',uv.lp)
  }
  if(odd){
    for(const s of [-1,1]){
      f.face(u+s*.408,2.06,.158,.009,.545,brass,'trim')
      f.face(u+s*.408,1.801,.162,.649,.649,paper,'print',uv.lp)
    }
  }else windowPoster(f,u,1.873,'gig',uv,true)
}

function books(f,u,pitch,rand){
  const covers=[0x44465a,0x826a41,0xc4b398,0x7d3731,0x608082,0xa9aa80]
  for(let j=0;j<2;j++){
    const y=.772+j*.33
    f.box(u,y,.172,pitch-.164,.052,.181,0x683a1f,'trim')
    for(let x=u-pitch*.44;x<u+pitch*.4;){
      const w=.026+rand()*.093,h=.193+rand()*.099
      const c=covers[Math.floor(rand()*covers.length)]
      f.face(x+w/2,y+h*.5+.019,.16,w-.004,h,c,'trim')
      f.face(x+w/2,y+h-.052,.17,w*.65,.012,chalk,'trim')
      x+=w
    }
  }
}

function breads(f,u,pitch) {
  for(let i=0;i<3;i++){
    f.box(u,.78+i*.293,.15,pitch-.16,.056,.164,0x693c19,'trim')
    for(let j=-2;j<=2;j++){
      const y=.889+i*.293,x=u+j*.297
      f.face(x,y,.153,.261,.135,0xbb732f,'trim')
      f.face(x,y+.075,.154,.213,.038,0xe3a463,'trim')
      for(let j=-1;j<=1;j++)f.face(x+j*.055,y+.046,.158,.026,.052,0xeec278,'trim')
    }
  }
}

function shopWindow(f,j,u,pitch,tone,uv,rand,low){
  const odd=j%2===1
  if(tone===2){
    if(j>3){windowPoster(f,u,1.52,'post1',uv);return}
    records(f,u,pitch,uv,odd&&j!==3)
  }else if(tone===3){
    windowPoster(f,u+.31,1.824,odd?'post0':'post1',uv)
    if(!low)books(f,u,pitch,rand)
  }else if(tone===1){
    if(!low)breads(f,u,pitch)
    if(odd)f.face(u,1.825,.142,.63,.633,paper,'print',uv.roast)
  }else if(tone===4){
    if(!low)books(f,u,pitch,rand)
    if(!odd)f.face(u,1.783,.141,.742,.37,paper,'print',uv.burst)
  }else if(tone===0&&odd){
    for(const s of [-1,1]){
      f.face(u+s*.29,2.094,.166,.012,.526,brass,'trim')
    }
    f.face(u,1.86,.17,.766,.367,paper,'print',uv.rooms)
  }else if(tone===6||j===2){
    f.face(u-.18,1.741,.15,.716,.716,paper,'print',uv.roast)
  }
}

// Brass kick plates, handbill corners and small in-window fixtures.
export function shopFitout(f,w,i,uv,low,tone,count,pitch,inside) {
  const rand=seeded(i*291+tone*23)
  if(!inside||w<4.4)return
  for(let j=0;j<count;j++){
    const u=(j-(count-1)*.5)*pitch
    if(doors(j,count)){
      const label=tone===0?'rooms':'house'
      f.face(u,1.65,.144,.426,.211,paper,'print',uv[label])
      for(const s of [-1,1]){
        f.face(u+s*.15,1.908,.138,.009,.337,brass,'trim')
        f.face(u+s*pitch*.404,1.185,.165,.043,2.249,brass,'trim')
      }
      f.box(u,.094,.158,pitch-.17,.154,.151,black,'trim')
      f.face(u,.222,.211,pitch-.17,.167,brass,'trim')
      if(j>0)f.face(u,.573,.132,pitch-.39,.027,chalk,'trim')
      if(j===0&&!low){
        f.box(u+pitch*.449,1.522,.197,.132,.259,.069,black,'trim')
        f.face(u+pitch*.449,1.588,.235,.099,.052,0x8da794,'light')
        for(let k=0;k<3;k++)f.face(u+pitch*.449,1.469+k*.021,.237,.094,.009,brass,'trim')
      }
    }else if(j===1||j===count-1||(!low&&j%2===1)){
      shopWindow(f,j,u,pitch,tone,uv,rand,low)
    }else if(j===2){
      const coffee=tone===6||tone===1||tone===4
      windowPoster(f,u,1.672,coffee?'menu':'post0',uv,coffee)
    }
  }
  if(!low){
    const end=w*.5-.137
    for(const s of [-1,1])shopBell(f,s*end,tone%2?red:green)
  }
}

const leaves=[0x52652c,0x354721,0x425828,0x73834c]
const blooms=[0xe7d4a2,0xb74432,0xc67657,0xf0c98b]
export function flowerBox(f,u,y,v,w,i) {
  const rand=seeded(i*2369+91)
  f.box(u,y-.096,v,w,.216,.278,0x664332,'trim')
  f.box(u,y+.036,v,w+.046,.061,.33,green,'trim')
  for(let k=0;k<18;k++){
    const x=u+(rand()-.5)*w,h=.105+rand()*.188
    const s=rand()>.5?1:-1
    const t=rand()-.57
    f.quad('leaf',leaves[k%4],f.p(x,y+.043,v),f.p(x+.054,y+.065,v+.012),
      f.p(x+h*t+.062,y+h,v+.12),f.p(x+h*t-.037,y+h*1.2,v+.09))
    if(k%2)f.face(x+s*.043,y+h,v+.112,.071,.08,blooms[(i+k)%4],'trim')
  }
}
