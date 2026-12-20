import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { signalHeight } from './expedition.js'

// A brass instrument with a six-blade shutter. The reticle changes colour on
// the same ray test as the shot. The glow belongs to its lens in world space.
function makeRecorder() {
  const shell = [], lights = []
  function part(geometry, color, light=false) {
    const source=geometry.index?geometry.toNonIndexed():geometry
    const tint=new T.Color(color)
    const data=new Float32Array(source.attributes.position.count*3)
    for(let i=0;i<data.length;i+=3)tint.toArray(data,i)
    source.setAttribute('color',new T.BufferAttribute(data,3))
    ;(light?lights:shell).push(source)
  }
  const brass=0xe8a44d, black=0x16212b, bone=0xe3ded0, steel=0x8997a1
  const ring=(radius,tube,z,c,lit=false)=>part(new T.TorusGeometry(radius,tube,6,40).translate(0,0,z),c,lit)
  const disc=(r,h,z,c,lit=false)=>part(new T.CylinderGeometry(r,r,h,32).rotateX(Math.PI/2).translate(0,0,z),c,lit)
  disc(.252,.084,0,black)
  ring(.255,.021,0,steel)
  ring(.206,.016,.045,brass)
  ring(.181,.009,.05,0x8ffffb,true)
  ring(.114,.022,.054,black)
  disc(.092,.021,.065,0x96ffef,true)
  disc(.052,.011,.083,0x153249)
  ring(.038,.009,.093,bone,true)
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6
    const plate=(w,h,d,r,z,c,lit=false)=>part(new T.BoxGeometry(w,h,d).translate(0,r,z).rotateZ(a),c,lit)
    plate(.044,.033,.014,.234,.049,i%3===0?bone:steel)
    plate(.031,.045,.02,.145,.05,brass)
    if(i%3!==0)continue
    plate(.106,.133,.068,.28,.013,black)
    plate(.083,.09,.024,.299,.052,brass)
    plate(.042,.015,.014,.312,.066,0xffc473,true)
    plate(.11,.028,.07,.358,0,bone)
  }
  const frame = new T.Mesh(mergeGeometries(shell),new T.MeshStandardMaterial({
    vertexColors:true, roughness:.38, metalness:.56
  }))
  const lamp = new T.Mesh(mergeGeometries(lights),new T.MeshBasicMaterial({ vertexColors:true, toneMapped:false }))
  frame.add(lamp)
  return frame
}

export function deployRecorders(scene,session) {
  const root=new T.Group()
  root.name='Survey recorders'
  root.userData.skipDeckReflection=true
  const model=makeRecorder()
  const stations=session.route.stops.map(stop=>{
    const mesh=model.clone()
    const base=new T.Mesh(new T.RingGeometry(.23,.295,40).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0xffca72,transparent:true,opacity:.55,depthWrite:false}))
    base.position.set(stop.x,stop.y+.025,stop.z)
    root.add(mesh,base)
    return {stop,mesh,base,hitAt:stop.found?-100:null}
  })
  scene.add(root)
  return {
    update(camera) {
      const time=session.game.time
      root.visible=!session.riding
      for(const row of stations) {
        const {stop,mesh,base}=row
        if(!stop.found)row.hitAt=null
        else row.hitAt??=time
        const age=row.hitAt===null ? 0 : Math.min(1,(time-row.hitAt)*2.4)
        const visible=age<1 && Math.hypot(camera.position.x-stop.x,camera.position.z-stop.z)<55
        mesh.visible=base.visible=visible
        if(!visible)continue
        mesh.position.set(stop.x,signalHeight(stop,time)+age*1.03,stop.z)
        mesh.lookAt(camera.position)
        mesh.rotateZ(.18*Math.sin(time+stop.index)+age*3.2)
        mesh.scale.setScalar(Math.max(.002,1-age*age))
        base.scale.setScalar(1+.18*Math.sin(2*time+stop.index)+age*4)
        base.material.opacity=.58*(1-age)
      }
    },
    dispose() {
      root.removeFromParent()
      const resources=new Set()
      root.traverse(node=>{ if(node instanceof T.Mesh){resources.add(node.geometry);resources.add(node.material)} })
      for(const item of resources)item.dispose()
    }
  }
}
