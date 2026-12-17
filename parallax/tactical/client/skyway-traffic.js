import * as T from 'three'
import { streetscape } from './metro-kit.js'

const rubber=0x15202a,trim=0x364553,rim=0xafbdc1,ivory=0xf8f4df
const stop=0xff321c,amber=0xffae38,lamp=0xc3f3ff

// The two silhouettes share a wheelbase convention, +Z at the headlamps.
// Loft the quarter panels and wraparound windshield separately so the glass
// can reflect the district's lighting probe without making the tires glossy.
function coachwork(shuttle,low,materials){
  const kit=streetscape(low),f=kit.frame(),end=shuttle?2.93:2.23
  function loft(profile,color,kind='paint'){
    function section([z,w,base,top,shoulder]){
      const b=base+.13*(top-base),t=top-.22*(top-base)
      return [[-w*.86,base], [w*.86,base], [w,b], [w*shoulder,t],
        [w*shoulder*.88,top],[-w*shoulder*.88,top],[-w*shoulder,t],[-w,b]]
        .map(([u,y])=>[u,y,z])
    }
    const sections=profile.map(section)
    for(let j=0;j<sections.length;j++){
      const ring=sections[j],next=sections[j+1]
      for(let i=0;i<8;i++){
        const k=(i+1)%8
        if(next)f.quad(kind,color,ring[i],ring[k],next[k],next[i])
        if(!j||!next){
          const center=[0,(ring[0][1]+ring[4][1])*.5,ring[0][2]]
          f.quad(kind,color,center,ring[next?k:i],ring[next?i:k],ring[next?i:k])
        }
      }
    }
  }
  const belt=shuttle?1.03:.93,top=shuttle?2.28:1.64
  const back=-end+(shuttle?.29:.75),front=end-(shuttle?.93:1.58)
  loft([[-end,.86,.39,belt-.05,.91],[-end+.29,1,.22,belt,1],
    [end-.68,1,.22,belt*.99,.98],[end-.12,.96,.31,belt-.14,.98],[end,.8,.45,belt-.25,.92]],ivory)
  loft([[-end+.12,.91,belt-.12,belt,.96],[back,.958,belt-.074,top,.86],
    [front,.946,belt-.074,top-.012,.85],[end-.52,.922,belt-.124,belt,.87]],0x365973,'glass')
  f.box(0,top-.016,(back+front)/2,1.47,.081,front-back+.04,ivory,'paint')
  f.box(0,.245,0,1.7,.23,end*1.77,rubber,'paint')
  f.box(0,.57,end+.003,1.51,.224,.036,rubber,'paint')
  f.box(0,.67,-end,1.62,.311,.056,rubber,'paint')
  f.box(0,.79,-end-.031,1.53,.04,.026,stop,'lights')
  const spokeCount=low?8:12
  for(const s of [-1,1]){
    const side=kit.frame(0,0,s,0)
    side.box(0,.384,.981,end*2-.73,.127,.045,trim,'paint')
    side.box(0,belt-.14,.971,end*2-.69,.094,.052,shuttle?trim:rubber,'paint')
    side.box(0,belt-.134,.999,end*2-.79,.04,.042,shuttle?lamp:amber,'lights')
    side.box(-s*(front+.21),belt+.085,1.016,.22,.106,.23,trim,'paint')
    const windows=shuttle?4:2
    for(let j=0;j<=windows;j++){
      const z=back+(front-back)*j/windows
      f.beam(.97*s,belt-.034,.788*s,top-.036,z,.058,.085,trim,'paint')
      if(!low&&j<windows){
        side.box(-s*z,belt*.69,1,.023,belt*.404,.012,trim,'paint')
        side.box(-s*(z+.19),belt-.217,1.018,.237,.045,.033,rim,'paint')
      }
      if(shuttle&&j<windows){
        // Recessed warm passenger bays alternate with the cool cab glass.
        const pane=(along,h)=>side.p(-s*(z+along),belt+h,.994-.17*h)
        if(j!==2){
          const width=(front-back)/windows-.08
          f.quad('lights',j===3?0x53758a:0x8b6849,pane(.08,.21),pane(width,.21),pane(width,.818),pane(.08,.818))
          f.quad('lights',j===3?0x91c2db:0xcc9c65,pane(.08,.82),pane(width,.82),pane(width,.904),pane(.08,.904))
        }
        side.box(-s*(z+.47),top-.17,.863,.721,.068,.039,j%2===0?amber:ivory,'lights')
      }
    }
    if(shuttle)f.box(s*.736,top-.117,back-.021,.161,.075,.064,stop,'lights')
    f.box(s*.633,.645,end+.016,.38,.125,.073,lamp,'lights')
    f.box(s*.884,.69,end-.187,.072,.089,.39,lamp,'lights')
    f.box(s*.659,.706,-end-.034,.345,.172,.063,stop,'lights')
    f.box(s*.914,.734,-end+.158,.06,.146,.29,stop,'lights')
    for(const dir of [-1,1]){
      const z=dir*(end-.758),r=shuttle?.421:.38
      const spoke=(i,d,scale=1)=>{
        const angle=i*Math.PI*2/spokeCount
        return side.p(-s*z+Math.cos(angle)*r*scale,r+Math.sin(angle)*r*scale,d)
      }
      for(let j=0;j<spokeCount;j++){
        const a=spoke(j,1.052),b=spoke(j+1,1.052),c=spoke(j+1,1.055,.56),d=spoke(j,1.055,.56)
        f.quad('paint',rubber,spoke(j,.754),spoke(j+1,.754),b,a)
        f.quad('paint',rubber,a,b,c,d)
        f.quad('paint',j%2?rim:trim,d,c,spoke(j+1,1.074,0),spoke(j+1,1.074,0))
      }
    }
  }
  if(shuttle){
    f.box(0,top+.071,back+.82,1.32,.116,1.47,trim,'paint')
    f.box(0,top+.132,back+.82,1.14,.049,1.31,rim,'paint')
    f.box(0,top-.149,front+.126,1.18,.114,.093,amber,'lights')
  }else{
    f.box(0,top+.071,-.18,.811,.129,.37,rubber,'paint')
    f.box(0,top+.147,-.18,.736,.125,.346,amber,'lights')
  }
  return kit.finish(shuttle?'Skyway / shuttle':'Skyway / taxi',materials)
}

// Both fleets use the same virtual clock and the same spacing per direction.
// The return to the first station is hidden inside the two tunnel mouths.
export function skywayTraffic(group,path,low,materials){
  const perLane=low?6:9,cars=[]
  const bend=path.station(14.5,7.8),wavelength=path.length/(Math.PI*2)
  const fleets=[false,true].map(shuttle=>{
    const template=coachwork(shuttle,low,materials)
    const meshes=template.children.map(part=>{
      if(!(part instanceof T.Mesh))throw new TypeError('Expected a batched Skyway vehicle mesh')
      const mesh=new T.InstancedMesh(part.geometry,part.material,perLane*2)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.name=part.name
      // The usual first-frame bounds for moving instances would be stale.
      mesh.boundingSphere=path.bounds
      mesh.userData.skipDeckReflection=true
      group.add(mesh)
      return mesh
    })
    return {meshes,count:0,sparse:0}
  })
  const paint=[0xe8b353,0xbac8ca,0xe16945,0x617b9b,0xe8b353]
  // Put every other vehicle from both directions at the front of each
  // instance buffer. A lighter frame never swaps colors, lamps or lanes.
  for(const parity of [0,1])for(const dir of [-1,1]){
    for(let i=parity;i<perLane;i+=2){
      const shuttle=(i+(dir===1?1:0))%3===1
      const fleet=fleets[Number(shuttle)],index=fleet.count++
      if(parity===0)fleet.sparse++
      for(const mesh of fleet.meshes)if(mesh.name.endsWith('paint')){
        mesh.setColorAt(index,new T.Color(shuttle?0x99c2ce:paint[(i+(dir===1?3:0))%paint.length]))
      }
      const phase=(i+.137*Math.sin(5*i+dir)+(dir>0?.69:.32))/perLane
      cars.push({fleet,index,dir,phase})
    }
  }
  const pose=new T.Matrix4(),right=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3(),pos=new T.Vector3()
  return (time,reduced=false)=>{
    for(const {dir,phase,index,fleet} of cars){
      if(reduced&&index>=fleet.sparse)break
      // Ease through the 13 m bend and accelerate on the long approaches.
      // An integrated cosine speed curve keeps velocity continuous at wrap
      // and lets us seek directly to any clock time without motion history.
      const d=phase*path.length+time*(dir>0?9.75:-10.3)
      const distance=T.MathUtils.euclideanModulo(d-.35*wavelength*Math.sin((d-bend)/wavelength),path.length)
      path.sample(distance,pos,forward)
      right.set(forward.z,0,-forward.x).normalize()
      pos.addScaledVector(right,-dir*1.91)
      up.crossVectors(forward,right)
      pose.makeBasis(right.multiplyScalar(dir),up,forward.multiplyScalar(dir)).setPosition(pos)
      for(const mesh of fleet.meshes)mesh.setMatrixAt(index,pose)
    }
    for(const fleet of fleets)for(const mesh of fleet.meshes){
      mesh.count=reduced?fleet.sparse:fleet.count
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}
