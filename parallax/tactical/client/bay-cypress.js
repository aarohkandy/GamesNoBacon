// The foliage cards occupy the last three cells of the house sheet. Draw
// sprays of needles around the ends of branching stems, leaving pockets
// of sky between the clumps and warmer sunlit rims along the upper side.
export function sprays(c,rand,kind) {
  const ink=(x,y,u,v,w,tint)=>{
    c.strokeStyle=tint
    c.lineWidth=w
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(u,v)
    c.stroke()
  }
  const clumps=[]
  function stem(x,y,length,angle,depth){
    const bend=rand()*.4-.2
    const nx=x+length*Math.sin(angle+bend),ny=y-length*Math.cos(angle+bend)
    const width=depth*depth*.63+1.2
    ink(x,y,nx,ny,width,'#403432')
    ink(x-width*.27,y,nx-width*.28,ny,width*.16,'#9b8b6b')
    if(depth===0){clumps.push([nx,ny]);return}
    const n=depth===4?6:3
    const span=depth===4?2.4:1.37
    for(let i=0;i<n;i++){
      const t=.74+rand()*.29
      const a=angle*.61+span*(i/(n-1)-.5)+rand()*.36-.18
      const d=depth===4?(43+rand()*16):length*(.65+rand()*.2)
      stem(x+(nx-x)*t,y+(ny-y)*t,d,a,depth-1)
    }
  }
  stem(144,257,82+kind*8,-.12,4)
  const colors=['#293023','#373720','#3c4228','#46502f','#565835','#5f623c','#6f723b','#84804a','#999454']
  for(const [x,y] of clumps.sort((a,b)=>b[1]-a[1])){
    for(let i=0;i<22;i++){
      const a=2*Math.PI*rand(),dist=rand()
      const offsetY=dist*11*Math.sin(a)
      const px=x+dist*(19+kind)*Math.cos(a),py=y+offsetY
      const radius=2+rand()*5
      const k=Math.min(8,Math.max(0,Math.round(2.3+rand()*1.76-offsetY*.285+(90-y)*.018)))
      c.fillStyle=colors[k]
      c.beginPath()
      c.arc(px,py,radius,0,Math.PI*2)
      c.fill()
      for(let j=0;j<5;j++){
        c.fillStyle=colors[Math.min(8,Math.max(0,k+((rand()*6)|0)-2))]
        c.fillRect(px+(rand()-.5)*14,py+(rand()-.5)*14,1+rand()*2,1+rand()*2)
      }
    }
  }
}

export function cypress(f,tiles,x,y,z,w,h,r) {
  const a=r()*Math.PI
  const tint=[0xb6c2bf,0xd8dbc7,0xf6e7cc,0xa9b2a3][(r()*4)|0]
  for(let k=0;k<3;k++){
    const b=a+Math.PI*k/3
    const dx=Math.cos(b)*w,dz=Math.sin(b)*w
    const at=(s,t)=>f.p(x+s*dx,y+t*h,z+s*dz)
    f.quad('terrace',tint,at(-1,0),at(1,0),at(1,1),at(-1,1),tiles[13+k])
  }
}
