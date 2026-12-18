import * as T from 'three'

// Three ridges drawn from the distance in. Elevations sampled along a radial
// grid give the skyline a broken, shallow profile, with steep folds on the
// near faces and lower saddles on the southern side of the sound.
export function olympics(scene,low,uniforms) {
  const divisions=low?204:408
  const xyz=[],terrain=[],index=[]
  const noise=(i,seed)=>{
    const a=Math.sin(i*437.711+seed*19.716)*132.78
    return a-Math.floor(a)
  }
  function heights(layer,i) {
    const a=(i/divisions-.5)*Math.PI,t=a+layer*3.976
    const boulder=Math.abs(.54*Math.sin(33*t)+.24*Math.cos(46*t)+.16*Math.sin(74*t))
    const ridge=.45+.19*Math.cos(8*t)+.13*Math.sin(23*t)+.11*Math.sin(13*t)
    const chip=.036*Math.cos(103*t)+.025*Math.sin(169*t)+.038*noise(i,layer)
    const local=layer===0?.22*Math.exp(-Math.pow((a+.38)*8,2)):0
    const rainShadow=1-.42*Math.exp(-Math.pow((a+.16)*8,2))
    const lift=(ridge+.15*boulder+chip+local)*rainShadow
    return Math.max(.09,lift)*[115,62,21][layer]
  }
  for(let layer=0;layer<3;layer++){
    const steps=layer===0?11:layer===1?7:3
    const radius=[653,501,367][layer]
    const depth=[123,102,65][layer]
    const start=xyz.length/3
    for(let r=0;r<=steps;r++){
      const v=r/steps
      for(let i=0;i<=divisions;i++){
        const a=(i/divisions-1)*Math.PI,t=a+layer*3.976
        const left=heights(layer,i-1), center=heights(layer,i),right=heights(layer,i+1)
        const sharp=heights(layer,i+4)
        const drift=2.5*v*Math.sin(38*t)+1.95*v*v*Math.cos(23*t)
        const fold=Math.cos(67*t-2.7*v+.47*Math.sin(33*t+2*v))
        const edge=Math.sin(91*t+v*.61)+.44*Math.sin(272*t-v*3)
        const flank=center+v*.42*(sharp-center)
        const reach=radius-v*depth+Math.sin(t*12+v*.54)*19+Math.sin(t*37+v)*7
        const distance=reach+5*fold+edge*2.3+noise(i,r)*2
        const chisel=(fold*6+edge*1.77+noise(i*3,r)*2.6)*(layer===2?.24:1)
        const y=r===steps?-8:flank*(1-v*.91)+chisel*Math.sin(Math.PI*v)-1
        const theta=a+drift/divisions*Math.PI
        xyz.push(Math.sin(theta)*distance,y,Math.cos(theta)*distance)
        terrain.push(layer,v,(right-left)*.1,heights(layer,i+2)/115)
        if(i&&r) {
          const q=start+r*(divisions+1)+i
          index.push(q,q-1,q-divisions-1,q-divisions-1,q-1,q-divisions-2)
        }
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('terrain',new T.Float32BufferAttribute(terrain,4))
  g.setIndex(index)
  const shader=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms,
    vertexShader:`
      varying vec4 climate;
      varying vec3 world;
      attribute vec4 terrain;
      void main(){
        climate=terrain;
        world=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 climate;
      varying vec3 world;
      uniform sampler2D field;
      uniform float flash;
      void main(){
        vec3 d=normalize(world-cameraPosition);
        vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
        float layer=climate.x;
        vec2 st=vec2(world.z+world.x*.44+world.y*climate.z*.27,world.y);
        vec2 erosion=texture2D(field,st*vec2(.15,.08)/256.).rg;
        vec2 veins=texture2D(field,(st*vec2(.49,.21)+erosion*4.)/256.).rg;
        float flakes=texture2D(field,st*vec2(2.4,.69)/256.).r;
        float granite=erosion.y*.42+veins.y*.39+flakes*.19;
        float lit=clamp(.47+dot(normal,normalize(vec3(.11,.34,-.85)))*.45+.13*climate.z,.04,.98);
        float peak=pow(max(dot(normalize(vec2(-1.,-.17)),d.xz),.0),20.);
        float sun=peak*(1.-smoothstep(.0,.21,d.y));
        float snow=smoothstep(38.,64.,world.y+21.*(granite-.36)+12.*lit-8.*climate.w-24.*layer);
        vec3 stone=mix(vec3(.031,.041,.084),vec3(.108,.093,.123),lit);
        vec3 crest=mix(vec3(.113,.173,.259),vec3(.59,.39,.27),lit);
        vec3 color=mix(stone,crest,snow*(.52+.48*lit))*(.74+.5*granite);
        color=mix(color,vec3(.013,.031,.049)*(.79+.71*granite),smoothstep(1.,2.,layer));
        float mist=.36+.23*climate.y-.125*layer+.086*(veins.x-.5);
        vec3 haze=mix(vec3(.18,.22,.301),vec3(.69,.28,.141),peak);
        color=mix(color,haze,clamp(mist,.06,.84));
        color+=sun*vec3(.32,.112,.041)*(1.-.37*layer);
        if(layer>1.5 && world.y<3.2) {
          float windows=texture2D(field,(floor(st*vec2(.6,.87))+.5)/256.).r;
          color+=step(.94,windows)*vec3(.64,.274,.117);
        }
        gl_FragColor=vec4(color+vec3(.061,.082,.13)*flash,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const range=new T.Mesh(g,shader)
  range.name='Seattle / Olympic shoreline'
  scene.add(range)
}
