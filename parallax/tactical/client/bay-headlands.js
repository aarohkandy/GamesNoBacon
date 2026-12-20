import * as T from 'three'
import { cypress } from './bay-cypress.js'
import { seeded } from './bay-surfaces.js'

const { smoothstep, lerp } = T.MathUtils
const square = x=>x*x
const noise=(()=>{
  const r=seeded(628396), data=Float32Array.from({length:128*128},()=>r()*2-1)
  const at=(x,y)=>data[(x&127)+(y&127)*128]
  return (x,y)=>{
    const i=Math.floor(x),j=Math.floor(y)
    const a=smoothstep(x-i,0,1),b=smoothstep(y-j,0,1)
    return lerp(lerp(at(i,j),at(i+1,j),a),lerp(at(i,j+1),at(i+1,j+1),a),b)
  }
})()

// The channel bends away from the city behind the bridge. Basalt ledges
// break the sand line, then soften into the scrub slopes of the headlands.
function ground(x,z) {
  const bank = Math.abs(x)+13*noise(x*.028,z*.041)+5*noise(x*.105,z*.13)
  const coast = z+250+14*Math.cos(.07*x)-9*Math.sin(.045*x)+6*noise(x*.12,z*.09)
  const shore=smoothstep(bank,156,223)*smoothstep(-z,87,165)
  const gap=smoothstep(Math.abs(x+8+.106*(z+228))+9*noise(x*.07,z*.033),19,121)
  const far=smoothstep(-coast,-3,64)*Math.pow(gap,.761)
  const inland=1-(1-shore)*(1-far)
  const grain=noise(x*.061+z*.016,z*.064)
  const strata=noise(x*.145+z*.09,z*.127)
  const bluff=4.1*smoothstep(inland,.062,.15)+1.7*smoothstep(inland,.157,.19)
  const ridge = 20+11*Math.sin(x*.04+z*.026)+6.2*Math.sin(x*.067+z*.059)+
    27*smoothstep(-z,253,404)-11*Math.exp(-square(x/67))+
    6*noise(x*.034,z*.02)+4.1*grain+2.3*strata
  return (Math.max(0,ridge)*inland+bluff+
    2.65*(1-Math.min(1,Math.abs(inland-.21)*2))*strata)*(1-smoothstep(-z,402,444))-3.85
}

function landscape(low) {
  const loader=new T.TextureLoader()
  function tile(path,diffuse=true){
    const t=loader.load('/bay/'+path+'_1k.jpg')
    if(diffuse)t.colorSpace=T.SRGBColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=low?1:2
    return t
  }
  const rock=tile('cliff_side_diff')
  const material=new T.MeshStandardMaterial({
    map:tile('aerial_grass_rock_diff'),
    normalMap:low?null:tile('aerial_grass_rock_nor_gl',false),
    normalScale:new T.Vector2(1.32,1.32),
    vertexColors:true,roughness:.98
  })
  material.addEventListener('dispose',()=>rock.dispose())
  material.onBeforeCompile=shader=>{
    shader.uniforms.strata={value:rock}
    const vary='varying vec3 cliff; varying vec3 slope;\n'
    shader.vertexShader=vary+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ncliff=position; slope=normal;')
    shader.fragmentShader=vary+'uniform sampler2D strata;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 cover=texture2D(map,vMapUv).rgb;
        vec3 scrub=texture2D(map,vec2(vMapUv.y,-vMapUv.x)*.363).rgb;
        vec3 grass=mix(vec3(.151,.126,.057),vec3(.052,.073,.033),
          smoothstep(-.004,.031,scrub.g-scrub.r));
        grass*=clamp((.18+cover.g*4.5)*(.6+2.8*scrub.g),.23,1.89);
        float tilt=1.-abs(normalize(slope).y);
        float stone=1.-smoothstep(2.1,5.9,cliff.y+cover.r*5.);
        stone=max(stone,smoothstep(.106,.52,tilt+1.26*(cover.r-scrub.g)));
        vec2 wall=vec2(.6*cliff.x-.81*cliff.z,cliff.y-.14*cliff.x);
        vec3 rock=texture2D(strata,wall*.049).rgb;
        vec3 tint=mix(vec3(.073,.067,.061),rock*vec3(.82,.87,.91),.69);
        tint*=clamp(.34+3.78*cover.r,.36,1.93);
        diffuseColor.rgb*=mix(grass,tint,stone);
      `)
      .replace('#include <fog_fragment>',`
        #include <fog_fragment>
        float salt = exp(-abs(cliff.y)*.141);
        float air = smoothstep(97.,321.,length(cliff.xz-cameraPosition.xz));
        gl_FragColor.rgb = mix(gl_FragColor.rgb,vec3(.59,.593,.57),(.108+.35*air)*salt);
      `)
  }
  return material
}

function groves(f,tiles,low) {
  const r=seeded(716338)
  for(let i=0;i<(low?64:114);i++){
    const x0=(r()<.5?1:-1)*(77+r()*201),z0=-121-r()*206
    if(ground(x0,z0)<5.4)continue
    const h=2.23+r()*3.75,n=4+r()*(low?4:10)
    for(let k=0;k<n;k++){
      const x=x0+r()*21,z=z0+r()*8
      const y=ground(x,z)
      if(y<3.1||Math.abs(ground(x-1.5,z)-ground(x+1.5,z))>2.4||Math.abs(ground(x,z-1.5)-ground(x,z+1.5))>2.4)continue
      cypress(f,tiles,x,y-1.96,z,h*(.35+r()*.48),h*(.84+r()*.51),r)
    }
  }
}

export function headlands(scene,low,f,tiles) {
  const pos=[],indices=[],color=[],uv=[]
  const columns=low?145:229,rows=low?62:98
  const stride=columns+1
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const x=(i/columns-.5)*804, z=-82-j/rows*362
    const y=ground(x,z)
    pos.push(x,y,z)
    const value=1+.21*noise(x*.08,z*.07)+.12*noise(x*.217,z*.164)
    color.push(value,value,value)
    uv.push((x+.346*z+1.4*noise(x*.036,z*.051))/39,(.278*x-z-.22*y)/39)
    if(!i||!j)continue
    const p=j*stride+i
    if([p,p-1,p-stride,p-1-stride].every(k=>pos[k*3+1]<-1.2))continue
    if((i+j)%2===0)indices.push(p-stride-1,p-stride,p,p-stride-1,p,p-1)
    else indices.push(p-stride-1,p-stride,p-1,p-stride,p,p-1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const hills=new T.Mesh(g,landscape(low))
  hills.name='Marin / Headlands'
  scene.add(hills)
  groves(f,tiles,low)

  // Bilinearly sampled by the water material. Smooth a one-cell strip
  // over each sandbar to keep ripples climbing the same rocks at any LOD.
  const coast=new Uint8Array(stride*(rows+1))
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const k=j*stride+i
    let e=0
    for(const d of [0,0,-1,1,-stride,stride]){
      e+=smoothstep(pos[(k+d)*3+1]??-4,-3.43,-1.08)
    }
    coast[k]=255*e/6
  }
  const map=new T.DataTexture(coast,stride,rows+1,T.RedFormat)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
