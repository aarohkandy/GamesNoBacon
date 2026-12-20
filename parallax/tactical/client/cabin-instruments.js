import * as T from 'three'

// One long strip of enamel lettering between the pilot and co-pilot consoles.
export function instruments(id,y) {
  const tex=document.createElement('canvas')
  tex.width=1536
  tex.height=172
  const c=tex.getContext('2d')
  const rail=id==='ridge',view=id==='cape'
  const tint=rail?'#ffae4a':view?'#89dbff':'#f1d9ae'
  c.fillStyle='#080f13'
  c.fillRect(0,0,tex.width,tex.height)
  const write=(s,x,y,w,h,color)=>{
    c.fillStyle=color
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold '+h+'px Menlo, monospace'
    c.fillText(s,x,y,w)
  }
  const label=rail?'ELLIOTT BAY':view?'KESTREL':'BAY AIR'
  write(rail?'01':view?'K2':'S7',104,85,137,98,tint)
  write(label,429,66,463,72,'#dfebd9')
  write(rail?'IN SERVICE':view?'PRESSURISED':'ALT HOLD',429,131,447,36,tint)
  for(let n=0;n<62;n++){
    c.fillStyle=n%5?'#5b8190':tint
    c.fillRect(718+n*8,44,4,n%5?11:24)
  }
  for(let i=0;i<4;i++)write(['N','E','S','W'][i],730+i*145,103,65,47,'#dbe4ec')
  write('▼',951,32,41,38,tint)
  c.fillStyle='#8ac2af'
  for(let i=0;i<4;i++)c.fillRect(1286,32+i*29,179-i*6,14)
  const map=new T.CanvasTexture(tex)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mesh=new T.Mesh(new T.PlaneGeometry(.728,.074),
    new T.MeshBasicMaterial({map,fog:false,toneMapped:false}))
  mesh.position.set(0,y,-.863)
  mesh.name='Cabin / route indicator'
  return mesh
}

const vertex=/* glsl */`
  varying vec2 glass;
  void main() {
    glass=uv*2.-1.;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`

const fragment=/* glsl */`
  uniform float clock;
  varying vec2 glass;
  // Drops collect behind the gasket at the edges of the swept field. A
  // specular rim and a tiny dark meniscus let the actual world show through.
  vec2 meniscus(vec2 uv, float rate){
    vec2 cell=floor(uv);
    vec3 h=fract(vec3(cell.xyx)*vec3(.173,.133,.127));
    h+=dot(h,h.yzx+31.438);
    h=fract((h.xxy+h.yzz)*h.zyx);
    float t=fract(clock*.17*rate+73.1*h.x);
    float wet=smoothstep(.0,.19,t)*(1.-smoothstep(.69,.92,t));
    float drip=step(.84,h.y)*t*t;
    vec2 p=fract(uv)-.25-h.xy*.5+vec2(.0,.162*drip);
    p*=vec2(1.,1.-.26*drip);
    float r=length(p)/(.036+.133*h.z*h.z);
    float disc=(1.-smoothstep(.71,1.12,r))*wet;
    float glint=disc*smoothstep(.21,.98,r)*smoothstep(-.028,.021,p.y);
    return vec2(disc,glint);
  }
  void main() {
    float edge=smoothstep(.46,1.,max(.99*abs(glass.x),abs(glass.y)));
    vec3 tint=vec3(.105,.231,.326);
    float opacity=edge*.068;
    #ifdef RAIN
      vec2 layer=meniscus(glass*vec2(51.,27.),.84)+meniscus(glass*vec2(20.,11.),1.27);
      tint=mix(tint,vec3(.015,.029,.035),layer.x);
      tint+=vec3(1.,1.22,1.41)*layer.y*1.93;
      opacity+=(.068+edge*.27)*layer.x;
      opacity+=.055*edge*smoothstep(.4,.97,glass.y);
    #endif
    if(opacity<.002)discard;
    gl_FragColor=vec4(tint,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function windshield(id) {
  const material=new T.ShaderMaterial({
    uniforms:{clock:{value:0}},defines:id==='ridge'?{RAIN:1}:{},
    vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:false
  })
  const panel=new T.Mesh(new T.PlaneGeometry(2.41,1.38),material)
  panel.position.z=-.934
  panel.name='Cabin / windscreen'
  panel.renderOrder=17
  return panel
}
