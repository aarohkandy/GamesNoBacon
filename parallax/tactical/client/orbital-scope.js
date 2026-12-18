import * as T from 'three'

const tar=0x111820,coal=0x23303a,steel=0x627782,zinc=0x9fa8ac,cream=0xe1d7bd
const brass=0xab6b32,orange=0xd06025,blue=0x65cbff,ice=0xe0feff
const sides=[-1,1]

// A real, longer lens reuses the current orbital layer. The optical image
// therefore contains the same moving clouds, traffic, sunlight and beacon.
const vertexShader=/* glsl */`
  varying vec2 at;
  void main(){
    at=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`

const fragmentShader=/* glsl */`
  varying vec2 at;
  uniform sampler2D optics;
  uniform vec3 signal;
  uniform float time;
  uniform float online;
  float line(float d) {
    return 1.-smoothstep(.001,max(.004,fwidth(d)*1.27+.001),abs(d));
  }
  void main(){
    vec3 cyan=vec3(.29,1.37,1.76);
    vec3 gold=vec3(2.38,.81,.16);
    vec2 p=(at-.5)*vec2(1.8,1.);
    vec3 image=texture2D(optics,at).rgb;
    vec3 color=vec3(.008,.042,.054)+image*vec3(1.09,1.33,1.45);
    color*=.88+.12*sin(at.y*236.+time*2.);
    color*=1.-.36*dot(p,p);
    vec2 grid=abs(fract(p*10.+.5)-.5);
    color+=cyan*.07*(1.-smoothstep(.01,.04,min(grid.x,grid.y)));
    vec2 ring=abs(p);
    float compass=line(ring.y)*step(.276,ring.x)+line(ring.x)*step(.27,ring.y);
    float mark=line(min(ring.x,ring.y))*step(max(ring.x,ring.y),.071);
    float crosshair=mark+line(length(p)-.08)+line(length(p)-.26)*.24;
    float ticks=(line(grid.x*.1)*step(.455,ring.y)+line(grid.y*.1)*step(.858,ring.x));
    vec2 target=signal.xy;
    float contact=(1.-step(1.,signal.z))*step(0.,signal.z);
    vec3 aim=mix(cyan,vec3(.07,1.77,.36),step(length(target),.063)*contact);
    color+=aim*(compass*.29+crosshair*.62+ticks*.88);
    vec2 offset=abs(p-clamp(target,vec2(-.814,-.413),vec2(.814,.413)));
    float bracket=line(max(offset.x,offset.y)-.076)*step(.031,min(offset.x,offset.y));
    color+=gold*bracket*contact*(.87+.13*cos(time*6.));
    color+=cyan*line(max(ring.x-.881,ring.y-.476))*.44;
    gl_FragColor=vec4(color*(.36+.64*online),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function controls(dock,b) {
  const {x,z,h}=b
  const f=dock.frame(x,z)
  f.box(.344,h+.03,.116,1.389,.091,.313,coal,'trim',true)
  f.box(.344,h+.409,.168,1.571,.892,.158,tar,'trim',true)
  f.plate(.344,h+.409,.237,1.548,.883,.067,.054,steel,'trim')
  f.plate(.344,h+.409,.302,1.457,.803,.045,.02,coal)
  for(const s of sides){
    f.box(.344+s*.759,h+.414,.267,.042,.701,.09,orange,'trim',true)
    f.glow(.344+s*.752,h+.419,.315,.014,.321,ice)
    for(let j=0;j<5;j++) {
      const u=.344+s*(.106+j*.112)
      f.box(u,h+.022,.378,.091,.059,.096,steel,'trim')
      f.panel(u,h+.024,.428,.067,.016,j%3===1?orange:zinc,'light')
    }
  }
  f.box(-.886,h+.215,.173,.741,.43,.314,coal,'trim',true)
  f.decal('monitor3',-.886,h+.263,.339,.663,.175)
  f.glow(-.886,h+.086,.34,.574,.026,blue)
}

function bearing(f) {
  f.beam([0,-.163,0],[0,.641,0],.143,steel,'trim',10,true)
  for(const side of sides) {
    f.beam([side*.111,.443,0],[side*.261,.726,0],.071,zinc,'trim',6)
    f.beam([side*.241,.631,0],[side*.241,.949,0],.069,steel,'trim',6)
    f.beam([side*.301,.942,0],[side*.119,.942,0],.094,coal,'trim',8,true)
  }
}

function optic(f){
  for(const [a,b,r,col] of [[-.941,.29,.208,cream],[-.992,-.736,.284,coal],[-.932,-.65,.291,orange],
    [-1.014,-.978,.204,blue],[.223,.352,.231,steel],[.354,.421,.18,tar],[.406,.592,.106,coal],[.503,.537,.113,brass]]){
    f.beam([0,0,a],[0,0,b],r,col,'trim',16,true)
  }
}

export function telescopeView(dock,scene,b){
  controls(dock,b)
  const mount=dock.mechanism(scene,'Aphelion / azimuth drive',bearing)
  const tube=dock.mechanism(scene,'Aphelion / survey telescope',optic)
  mount.position.set(b.x-.877,b.h,b.z-.143)
  tube.position.copy(mount.position)
  tube.position.y+=.942
  const sensor=new T.PerspectiveCamera(19,1.8,.29,1100)
  sensor.position.copy(tube.position)
  const target=new T.WebGLRenderTarget(dock.low?288:450,dock.low?160:250)
  target.texture.name='Aphelion / optical feed'
  const uniforms={
    optics:{value:target.texture},time:{value:0},online:{value:0},signal:{value:new T.Vector3(0,0,2)}
  }
  const display=new T.Mesh(new T.PlaneGeometry(1.371,.762),new T.ShaderMaterial({vertexShader,fragmentShader,uniforms}))
  display.name='Aphelion / optical console'
  display.position.set(b.x+.344,b.h+.409,b.z+.35)
  display.userData.skipDeckReflection=true
  display.visible=false
  scene.add(display)
  const release=display.dispose.bind(display)
  display.dispose=()=>{target.dispose();release()}
  const look=new T.Vector3()
  let last=-Infinity,sky=null
  display.onBeforeRender=(renderer,_scene,source)=>{
    const time=uniforms.time.value
    if(!sky || source.name==='Deck reflection'||time-last<(dock.low?.091:.045))return
    const previous=renderer.getRenderTarget()
    const cube=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    const xr=renderer.xr.enabled,shadows=renderer.shadowMap.autoUpdate
    try{
      renderer.xr.enabled=false
      renderer.shadowMap.autoUpdate=false
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(sky,sensor)
      last=time
    }finally{
      renderer.setRenderTarget(previous,cube,level)
      renderer.xr.enabled=xr
      renderer.shadowMap.autoUpdate=shadows
    }
  }
  return (time,camera)=>{
    const range=camera.position.distanceTo(display.position)
    if(range>16){display.visible=false;last=-Infinity;return}
    sky=scene.parent?.getObjectByName('Arena sky')
    display.visible=!!sky
    camera.getWorldDirection(look)
    const active=1-T.MathUtils.smoothstep(range,5.92,8.59)
    const yaw=T.MathUtils.clamp(Math.atan2(-look.x,-look.z),-.84,.84)
    const pitch=T.MathUtils.clamp(Math.asin(look.y)+.19,-.39,.714)
    mount.rotation.y=T.MathUtils.lerp(.331*Math.sin(time*.23),yaw,active)
    tube.rotation.set(T.MathUtils.lerp(.21,pitch,active),mount.rotation.y,0,'YXZ')
    sensor.quaternion.copy(tube.quaternion)
    sensor.updateMatrixWorld()
    uniforms.online.value=active
    uniforms.time.value=time
    const craft=sky?.getObjectByName('Aphelion / recovery capsule')
    const signal=uniforms.signal.value
    if(craft?.visible){
      signal.copy(craft.position).project(sensor)
      signal.x*=.9
      signal.y*=.5
    } else signal.set(0,0,2)
  }
}
