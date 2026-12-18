// Date palm leaflets taper to a point and bend around a single rib.
// Three age bands droop away from the crownshaft at different angles.
const sides=[-1,1]
const colors=[0x88703c,0x617238,0x566d36,0x5b7132,0x70813d,0x829453]
export function palm(kit,b,rand,low) {
  const f=kit.frame(),{x,z,h,w}=b
  f.box(x,h*.5,z,w,h,w,0xb8ada2,'concrete')
  f.box(x,h-.045,z,w+.08,.09,w+.08,0x70675b)
  f.box(x,h+.001,z,w-.193,.01,w-.193,0x3b3528,'trim')
  const height=4.97+rand()*3.42
  const lathe=low?7:10
  const profile=[[0,.277],[.38,.225],[height*.48,.164],[height-.74,.16],[height,.302]]
  for(let j=1;j<profile.length;j++)for(let k=0;k<lathe;k++){
    const [a,r0]=profile[j-1],[b,r1]=profile[j]
    const bark=(i,y,r)=>f.p(x+Math.sin(i*Math.PI*2/lathe)*r,h+y,z+Math.cos(i*Math.PI*2/lathe)*r)
    const u=k/lathe,v=(k+1)/lathe
    f.quad('bark',0xfff3e1,bark(k,a,r0),bark(k+1,a,r0),bark(k+1,b,r1),bark(k,b,r1),
      [u,a*.57,v,a*.57,v,b*.57,u,b*.57])
  }
  for(let i=0;i<5;i++)f.pipe(x,h+height-i*.136,z,.324-.023*i,.114,0x664c30,'trim',7)
  const top=h+height
  const count=low?15:25, seeds=[]
  for(let i=0;i<count;i++){
    const ray=i/count
    const angle=i*2.3999632
    const dy=ray*4.27-2.91+(rand()-.5)*.83
    const length=(1.47+rand()*1.32)*(1-Math.abs(ray-.5)*.65)
    const shade=ray<.25?0:1+Math.floor(rand()*5)
    seeds.push({angle,dy,length,shade})
  }
  for(const {angle,dy,length,shade} of seeds){
    const cs=Math.cos(angle),sn=Math.sin(angle)
    const tint=colors[shade]
    // Six tapered sections carry all 36 leaflets. Interpolate the arc
    // between the same control points so the blades sit on the rib even
    // when the wind bends the tip.
    const ribs=low?4:6
    function arch(u){
      const p=u*ribs,j=Math.floor(p),a=j/ribs,b=(j+1)/ribs
      return 2.77*(a*(1-a)*(1-p+j)+b*(1-b)*(p-j))
    }
    const vert=(u,v,y)=>[
      x+cs*u*length-sn*v,
      top+dy*u+arch(u)-Math.abs(v)*.44+y,
      z+sn*u*length+cs*v
    ]
    for(let k=0;k<ribs;k++){
      const t=k/ribs,e=(k+1)/ribs
      const a=.015*(1.4-t),b=.015*(1.4-e)
      const flex=[t,0,t,0,e,0,e,0]
      f.quad('frond',tint,vert(t,-a,.01),vert(t,a,.01),vert(e,b,.01),vert(e,-b,.01),flex)
    }
    const n=low?11:18
    for(let k=0;k<n;k++){
      const t=k/n,e=(k+1)/n
      const width=.59*Math.pow(Math.max(.001,Math.sin(t*3.1)),.69)+.03
      for(const s of sides){
        const m=s*width*(1+.25*Math.sin(angle*4.11+k))
        const t1=t+.083+.033*Math.cos(k*1.277)
        const fall=-.18-.15*Math.sin(k*1.319)*s
        const end=vert(e+.019,0,0)
        const weight=[t,0,t1,1,e,0,e,0]
        const hue=(k+Math.floor(angle))%5===0?colors[Math.max(1,shade-1)]:tint
        f.quad('frond',hue,vert(t-.007,0,0),vert(t1+.031,m,fall-.038),end,end,weight)
      }
    }
  }
  const n=low?24:60
  for(let i=0;i<n;i++) {
    const u=x+(rand()-.5)*1.18,v=z+(rand()-.5)*1.18
    const a=rand()*6.28,cs=Math.cos(a),sn=Math.sin(a)
    const w=.037+rand()*.05,d=.16+rand()*.21
    const tip=[u+cs*d,h+rand()*.18+.08,v+sn*d]
    f.quad('leaf',colors[i%6],[u,h,v],[u-sn*w,h+.08,v+cs*w],tip,tip)
  }
}
