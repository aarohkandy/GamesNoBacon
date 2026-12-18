// The bridge is a forced-perspective silhouette across the marine layer.
// Draw the pair of Art Deco piers as stepped steel ribs. Anchor both
// suspension curves to the saddles, including the shorter back stays.
const red=0xc04724, shaded=0x872718, vermilion=0xe25526
const stone=0x777472, deck=0x4b3b30

function tower(f,x,h) {
  for(const [w,b,t,d,tint] of [
    [8.74,-2,-.84,20.67,0x3b3633],[8.3,-.84,-.17,20.13,0x5a5043],
    [7.57,-.17,.14,19.81,0x6f6154],[6.66,.14,3.67,19.1,stone]
  ])f.box(x,(b+t)*.5,0,w,t-b,d,tint)
  for(const s of [-1,1])for(let k=-3;k<=3;k++){
    f.box(x+s*3.37,1.84,k*2.75,.09,3.48,.27,0x65574a)
  }
  f.box(x,3.88,0,5.81,.68,17.51,0xb4997d)
  for(const s of [-1,1]) {
    const z=6.37*s
    for(let level=0;level<4;level++){
      const y=4+level*(h-4)/4,w=3.92-level*.37
      f.box(x,y+(h-4)/8,z,w,(h-4)/4,3.08,red)
      for(const k of [-1,0,1]) {
        f.box(x+k*w*.358,y+(h-4)/8,z+s*1.59,w*.159,(h-4)/4,.24,vermilion)
      }
      f.box(x,y,z,w+.16,.31,3.44,shaded)
    }
    f.box(x,h+.39,z,2.57,.87,3.22,red)
    f.box(x,h+1.29,z,.109,1.24,.109,shaded)
    f.box(x,h+1.95,z,.241,.243,.241,0xef4111,'light')
  }
  for(const y of [7.7,15.34,24.47,31.47,37.61,h-2.93]){
    f.box(x,y,0,1.97,1.11,11.42,shaded)
    f.box(x,y+.56,0,2.36,.25,11.46,red)
    f.box(x,y-.54,0,2.36,.25,11.46,red)
  }
}

export function goldenGate(f,low) {
  const a=-119,b=102,h=46.65
  tower(f,a,h); tower(f,b,h)
  // At bridge range the under-deck lacing is much narrower than a
  // pixel. One two-sided strip per brace keeps the silhouette crisp.
  function lattice(x,y,u,t,z,w,tint){
    const h=w*.5/Math.hypot(u-x,t-y)
    const a=(t-y)*h,b=(x-u)*h
    f.quad('leaf',tint,f.p(x+a,y+b,z),f.p(u+a,t+b,z),f.p(u-a,t-b,z),f.p(x-a,y-b,z))
  }
  function span(left,right,length,main){
    const road=u=>16.36+(main?.71*Math.sin(Math.PI*u):-3.4*(left<a?1-u:u))
    const cable=u=>main?h-25.35*4*u*(1-u):14.5+(h-14.5)*Math.pow(left<a?u:1-u,2)
    const n=Math.round((right-left)/length)
    for(let j=0;j<n;j++){
      const u=j/n, v=(j+1)/n
      const x=left+(right-left)*u, r=left+(right-left)*v
      const top=cable(u),next=cable(v),y=road(u),y2=road(v)
      f.beam(x,y,r,y2,0,.857,11.97,deck)
      for(const s of [-1,1]){
        lattice(x,y+.43,r,y2+.43,s*5.96,.32,red)
        lattice(x,y-1.92,r,y2-1.92,s*5.55,.26,shaded)
        lattice(x,y-.39,(x+r)*.5,y-1.92,s*5.55,.165,red)
        lattice((x+r)*.5,y-1.92,r,y2-.39,s*5.55,.165,red)
        f.beam(x,top,r,next,6.37*s,.394,.394,red)
        if(j>0)lattice(x,y+.46,x,top,s*6.37,.109,red)
        if(!low&&j%3===0){
          f.box(x,y+1.14,s*5.91,.074,1.48,.074,deck)
          f.box(x,y+1.87,s*5.91,.23,.178,.18,0xffd790,'light')
        }
      }
      if(!main&&j>0&&j%8===0){
        f.box(x,-.95,0,2.68,3.4,12.71,0x796d5a)
        f.box(x,.71,0,2.84,.35,12.94,0xb89c7d)
        for(const sign of [-1,1]){
          f.box(x,(y-.5)*.5,sign*4.81,1.24,y-.91,1.86,red)
          f.box(x,1.26,sign*4.81,1.62,.86,2.37,shaded)
        }
        for(const t of [.42,.73,.91])f.box(x,y*t,0,1.25,.65,10,shaded)
      }
    }
  }
  span(-225,a,4.38,false)
  span(a,b,3.27,true)
  span(b,224,4.38,false)
}
