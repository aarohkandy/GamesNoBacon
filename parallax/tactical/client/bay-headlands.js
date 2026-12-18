import * as T from 'three'

const { smoothstep } = T.MathUtils
const square = x => x*x

// Distance to the tidal channel. This leaves the two causeways resting in
// the foothills, with a much more distant ridge visible between the towers.
function ground(x,z) {
  const bank = Math.abs(x) + 9*Math.sin(.12*z) + 5*Math.cos(.24*z) +
    2*Math.sin(.48*z+.036*x)
  const coast = z + 254 + 14*Math.cos(.07*x) - 9*Math.sin(.045*x)
  const shore = smoothstep(bank,164,228)*smoothstep(-z,86,176)
  const far = smoothstep(-coast,-5,68)
  const inland = 1 - (1-shore)*(1-far)
  const ridge = 23 + 13*Math.sin(x*.041+z*.026) +
    6.4*Math.sin(x*.067+z*.059) + 4.8*Math.cos(x*.13-z*.08) +
    34*smoothstep(-z,253,404) - 18*Math.exp(-square(x/67))
  const rock = Math.sin(x*.47+z*.13)*.49 + Math.sin(x*.71+z*.31)*.21 +
    Math.cos(x*2.47-z*1.27)*.22 + Math.cos(x*.39-z*.22)*1.4
  return inland*(ridge+rock+3)-3
}

export function headlands(scene,low) {
  const pos=[],indices=[],color=[]
  const columns=low?159:258,rows=low?71:106
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const x=(i/columns-.5)*879, z=-74-j/rows*377
    const y=ground(x,z)
    pos.push(x,y,z)
    const tint=(Math.sin(.61*x-z*.256)+Math.cos(.117*z+.268*x))* .025
    const inland=smoothstep(y,.1,5)
    color.push(.16+inland*.023+tint,.104+inland*.063+tint,.074+inland*.006+tint*.5)
    if(i===columns||j===rows)continue
    const p=j*(columns+1)+i
    indices.push(p,p+1,p+columns+2,p,p+columns+2,p+columns+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.95})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 cliff;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncliff=position;')
    shader.fragmentShader='varying vec3 cliff;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
      #include <fog_fragment>
      float salt = exp(-abs(cliff.y)*.169);
      float air = smoothstep(112.,396.,length(cliff.xz-cameraPosition.xz));
      gl_FragColor.rgb = mix(gl_FragColor.rgb,
        vec3(.66,.67,.645),(.28+.21*air)*salt);
    `)
  }
  const hills=new T.Mesh(g,mat)
  hills.name='Marin / Headlands'
  scene.add(hills)
}
