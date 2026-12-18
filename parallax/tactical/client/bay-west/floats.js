// Low pontoons leave two clear swim lanes, one through the centre of
// the basin and one under the rail on the harbour side.
export const floats=[
  [-121,-8.22],[-121.39,7.74],[-131.52,.11],[-120.14,-18.22],
  [-120.91,18.34],[-131.43,-18.47],[-131.94,-8.64],[-131.55,9.41],[-131.93,18.9]
]
export const floatWidth=4.66,floatDepth=5.01

// Local x, z, heading around the upright axis, scale, coat and posture.
// Thinner adolescents lie head-to-tail between larger resting adults.
export const occupants=[
  [[-.48,.62,.25,1.05,0,1],[.85,.38,-.31,.82,2,0],[-1.54,-.25,2.96,.79,1,0]],
  [[.55,-.42,-2.94,.94,1,1],[-.73,-.7,2.71,.8,3,0],[-.23,1.14,1.33,.86,0,0]],
  [[.52,-.85,1.24,.96,2,1],[.29,.39,-1.14,.79,0,0],[-.65,1.37,1.49,.84,1,0]],
  [[.75,.11,1.83,.98,0,1],[-.66,-.78,.57,.87,1,0]],
  [[.69,-.02,-.34,1,2,0],[-.48,.72,.28,.89,3,1]],
  [[-.44,-.71,-2.74,.88,3,1],[.43,.72,1.19,.79,2,0]],
  [[-.68,-.47,-1.29,1.013,1,1],[-.08,.67,1.78,.83,0,0]],
  [[-.63,-.12,-.02,.96,0,0],[.68,.34,.38,.86,2,0]],
  [[-.82,.76,-.67,.97,3,1],[.39,.61,2.9,.78,1,0],[-.14,-1.24,-1.33,.81,0,0]]
]

const timber=[0xa68561,0x957759,0x977957,0xad9176,0xb69576,0x937d60]
const rubber=0x25221f,steel=0x59554d

function timberBox(mesh,x,y,z,w,h,d,tint){
  const {vertex,quad}=mesh
  const left=x-w*.5,right=x+w*.5,front=z+d*.5,rear=z-d*.5
  const bottom=y-h*.5,top=y+h*.5
  const points=[
    [left,bottom,front],[right,bottom,front],[right,bottom,rear],[left,bottom,rear],
    [left,top,front],[right,top,front],[right,top,rear],[left,top,rear]
  ]
  for(const [a,b,c,d] of [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]]){
    const f=i=>vertex(points[i][0],points[i][1],points[i][2],tint,i<4?.62:.98)
    quad(f(a),f(b),f(c),f(d))
  }
}

export function pontoon(mesh,id,low){
  const hw=floatWidth*.5,hd=floatDepth*.5
  const depth=low?11:20
  const gap=floatDepth/depth
  timberBox(mesh,0,-.247,0,floatWidth,.474,floatDepth,0x49382c)
  for(let i=0;i<depth;i++){
    const z=-hd+gap*i
    const color=timber[(i*13+id*7+Math.floor(i*.31))%timber.length]
    const at=(x,v)=>{
      const u=(id%3*256+128+x*248/floatWidth)/1024
      const b=(Math.floor(id/3)*256+128+v*248/floatDepth)/1024
      return mesh.vertex(x,0,v,color,1,0,u,1-b)
    }
    const edge=z+gap-.012
    mesh.quad(at(-hw,z),at(-hw,edge),at(hw,edge),at(hw,z))
  }
  for(const s of [-1,1]){
    timberBox(mesh,(hw+.042)*s,-.164,0,.107,.318,floatDepth,0x7b6042)
    timberBox(mesh,0,-.163,(hd+.046)*s,floatWidth+.19,.311,.116,0x886e4c)
    for(const dir of [-1,1]){
      timberBox(mesh,(hw+.103)*s,-.213,1.68*dir,.117,.394,.42,rubber)
      timberBox(mesh,(hw+.166)*s,-.14,1.68*dir,.016,.056,.063,steel)
      timberBox(mesh,1.84*s,-.181,(hd+.109)*dir,.207,.361,.09,steel)
      if(!low)timberBox(mesh,1.84*s,.02,(hd-.042)*dir,.207,.04,.293,steel)
    }
  }
}

// The swimmer and the near-water surface share this exact path. Sharp
// end turns happen below water and the wake subsides as it dives.
export function swimPath(time,pose) {
  const u=time*.147,s=Math.sin(u),c=Math.cos(u)
  const dive=Math.pow(s,8)
  pose.set(-126.09+1.06*c,17.31*s,-1.385+.096*Math.sin(2.3*time)-.316*dive,Math.atan2(-1.06*s,17.31*c))
  return dive
}
