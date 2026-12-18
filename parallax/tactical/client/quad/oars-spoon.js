import * as T from 'three'

const ink=0x16191f, graphite=0x272b36, gold=0xf1b33c, grip=0xa2643c, alloy=0xd9d2bc

// Z runs along the shaft from the pin. Keep the pressure face and its
// draining edge registered to the water sampler at 2.38 m and +/-109 mm.
export function sweepOar(palette,low){
  const positions=[],colors=[],indices=[]
  const shade=new T.Color()
  const push=(x,y,z,tint,gain=1)=>{
    positions.push(x,y,z)
    shade.set(tint)
    colors.push(shade.r*gain,shade.g*gain,shade.b*gain)
  }
  const quad=(a,b,c,d)=>indices.push(a,b,d,b,c,d)
  function turn(rows,n=low?6:10){
    const start=positions.length/3
    for(let j=0;j<rows.length;j++){
      const [z,r,tint,depth=r]=rows[j]
      for(let i=0;i<n;i++){
        const angle=2*Math.PI*i/n
        push(r*Math.cos(angle),depth*Math.sin(angle),z,tint)
        const a=start+j*n+i,b=start+j*n+(i+1)%n
        if(j)quad(a-n,b-n,b,a)
        if((j===0||j===rows.length-1)&&i&&i<n-1){
          if(j)indices.push(a-i,a,b)
          else indices.push(a-i,b,a)
        }
      }
    }
  }
  // Rounded grip, tapered carbon tube and the flattened spine at the throat.
  turn([
    [-1.177,.016,ink],[-1.172,.022,ink],[-1.166,.023,alloy],[-1.159,.023,grip],
    [-.831,.023,grip],[-.822,.024,ink],[-.803,.027,ink],[-.691,.027,graphite],
    [.439,.026,graphite],[1.98,.019,graphite],[2.096,.019,ink],
    [2.136,.016,palette.blade,.024],[2.218,.013,palette.blade,.022],
    [2.35,.005,palette.blade,.005],
  ])
  turn([
    [-.313,.028,ink],[-.302,.033,gold],[-.285,.033,gold],
    [-.272,.033,alloy],[-.26,.033,gold],[.212,.034,gold],[.226,.028,ink],
  ])
  turn([[-.078,.035,ink],[-.071,.049,graphite],[-.023,.05,ink],[-.014,.035,ink]])
  // Each station describes half-width and paint. Both faces curve
  // across the blade and along it, then meet at a thin rolled lip.
  const rows=[
    [2.086,.013,ink],[2.116,.028,palette.blade],[2.135,.061,palette.blade],
    [2.156,.087,palette.blade],[2.19,.1,palette.blade],[2.313,.106,palette.blade],
    [2.403,.108,palette.blade],[2.405,.108,alloy],[2.412,.108,alloy],
    [2.415,.108,palette.blade],[2.426,.108,palette.blade],[2.429,.108,palette.trim],
    [2.48,.109,palette.trim],[2.482,.109,palette.blade],
    [2.582,.109,palette.blade],[2.606,.105,palette.blade],[2.619,.091,ink],
  ]
  const sections=low?rows.filter((_,i)=>![1,2,5,7,8,9,14].includes(i)):rows
  const n=low?4:8, span=n+1, start=positions.length/3,layer=sections.length*span
  for(let side=0;side<2;side++){
    for(let j=0;j<sections.length;j++){
      const [z,w,tint]=sections[j]
      const arc=Math.sin(Math.PI*(z-2.086)/.533)
      for(let i=0;i<=n;i++){
        const t=i*2/n-1
        const camber=.014*t*t-.008*arc
        const wall=.002+.004*arc*(1-t*t)
        push(camber+(side?-wall:wall),w*t,z,tint,i===n||!i?.71:1)
        const a=start+side*layer+j*span+i
        if(j&&i){
          if(side)quad(a-span-1,a-1,a,a-span)
          else quad(a-span-1,a-span,a,a-1)
        }
        if(!side){
          if(j&&i===0)quad(a-span,a,a+layer,a+layer-span)
          if(j&&i===n)quad(a-span,a+layer-span,a+layer,a)
          if(i&&j===0)quad(a-1,a-1+layer,a+layer,a)
          if(i&&j===sections.length-1)quad(a-1,a,a+layer,a-1+layer)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
