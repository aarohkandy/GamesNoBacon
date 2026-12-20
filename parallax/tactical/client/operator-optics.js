import { MathUtils, Vector3 } from 'three'

// The black substrate, polished edge and tinted film share the existing
// glass tile. Distances below are texels on the 256 by 128 lens region.
export function laminate(u,v,grain) {
  const rim = Math.min(2*u-10.75,245.25-2*u,2*v-8.32,119.68-2*v)
  if (rim<2.7) return [.198+.08*grain,.71,.49+.04*grain,.06]
  if (rim<4.1) return [.71+.11*grain,.31,.71,.51]
  if (rim<5.1) return [.24,.47,.39,.22]
  const wipe = Math.sin(.076*u+.028*v)*Math.sin(.19*v+.041*u)
  const scuff = MathUtils.smoothstep(Math.abs(grain),.469,.5)*(1-MathUtils.smoothstep(rim,6,24))
  const tint = .21+.22*MathUtils.smoothstep(v,7,55)+.032*wipe
  return [tint+.13*scuff,.114+.014*wipe+.12*scuff,.5-.046*scuff,.72]
}

// Keep the local environment probe. The anti-reflective coating picks up
// a soft sky gradient along the actual reflected ray as the head moves.
export const opticalCoating = `
  vec3 visorRay = reflect(-normalize(vViewPosition), normal) * mat3(viewMatrix);
  float seal = 1. - smoothstep(.26,.63,roughnessFactor);
  float above = smoothstep(-.13,.27,visorRay.y);
  float horizon = exp(-17. * abs(visorRay.y+.032));
  float edge = smoothstep(.08,.86,shellEdge);
  float tint = .75 + .25 * visorRay.z;
  vec3 rimLight = mix(vec3(.038,.09,.11),vec3(.11,.145,.17),edge*edge);
  vec3 coating = (vec3(.021,.028,.039) + .27*vColor.rgb)*above;
  coating += (.017 + vColor.rgb*.21)*horizon*tint;
  coating += edge*rimLight*(.49+.51*above);
  outgoingLight = outgoingLight * (.51 + .49*seal) + coating*seal;
`

// Fold the perimeter back into the carrier. The front normals stay smooth
// across the glass, while this rolled edge catches a separate narrow glint.
export function visorSeal(points, start, faces, add) {
  const edge = []
  for (let i=0;i<20;i++) edge.push(105+i)
  for (let j=5;j>0;j--) edge.push(21*j+20)
  for (let i=20;i>0;i--) edge.push(i)
  for (let j=0;j<5;j++) edge.push(21*j)
  const count = edge.length, origin = points.length/3
  const contour = edge.map(k=>new Vector3().fromArray(points,(start+k)*3))
  const direction = new Vector3(), bevel = new Vector3(), normal = new Vector3()
  for(let i=0;i<=count;i++){
    const a = contour[i%count]
    direction.subVectors(contour[(i+1)%count],contour[(i+count-1)%count])
    bevel.set(-.121*a.x,a.y>.051?-.004:.003,.014+.24*(-.063-a.z))
    normal.crossVectors(bevel,direction).normalize()
    add(a,normal,i/count,0,.93)
    add(bevel.add(a),normal,i/count,1,.47)
    if(i<count){
      const k=origin+i*2
      faces.push(k,k+1,k+3,k,k+3,k+2)
    }
  }
}
