import * as T from 'three'
import { sweep } from './sweep.js'
import { thwarts } from './rowing-shell.js'

const ink=0x201e29, bone=0xfff3d9, gold=0xffbd41
const skins=[0xad6547,0x714037,0xf3b787,0x9f5340,0xd38562,0x5d3830,0xd29571,0xf6b594]
const v=(x,y,z)=>new T.Vector3(x,y,z)
const up=v(0,1,0),along=v(0,0,1)
const offset=(a,x,y,z)=>a.clone().add(v(x,y,z))

function batch(group,geo,n,material){
  const mesh=new T.InstancedMesh(geo,material,n)
  mesh.boundingSphere=new T.Sphere(v(0,.7,0),9.1)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const color=new T.Color(), m=new T.Matrix4(), unit=new T.Quaternion()
  let count=0,paint=true
  group.add(mesh)
  return {
    add(point,x,y,z,tint,q=unit){
      m.compose(point,q,v(x,y,z))
      mesh.setMatrixAt(count,m)
      if(paint)mesh.setColorAt(count,color.setHex(tint))
      count++
    },
    flush(){
      mesh.count=count
      mesh.instanceMatrix.needsUpdate=true
      paint=false
      count=0
    }
  }
}

export function crew(group,palette,low){
  const cloth=new T.MeshStandardMaterial({roughness:.844})
  const lacquer=new T.MeshStandardMaterial({metalness:.22,roughness:.32})
  const soft=batch(group,new T.SphereGeometry(1,low?7:10,low?5:8),315,cloth)
  const rods=batch(group,new T.CylinderGeometry(1,1,1,low?5:9),72,lacquer)
  const flat=batch(group,new T.BoxGeometry(),64,lacquer)
  const delta=v(),pivot=v(),q=new T.Quaternion()
  const segment=(layer,a,b,x,r,color,overlap=0)=>{
    const length=delta.copy(b).sub(a).length()
    pivot.copy(a).lerp(b,.5)
    q.setFromUnitVectors(up,delta.normalize())
    layer.add(pivot,x,layer===soft?(length*.5+overlap):length,r,color,q)
  }
  function athlete(i,p){
    const {hips,chest,head}=p
    const skin=skins[i]
    soft.add(hips,.176,.114,.139,ink)
    flat.add(offset(hips,0,-.066,0),.27,.042,.208,0x22232a)
    segment(soft,hips,chest,.156,.116,palette.top,.017)
    const ribs=chest.clone().lerp(hips,.16)
    soft.add(ribs,.203,.151,.133,palette.top)
    soft.add(chest,.201,.068,.104,palette.trim)
    for(const side of [-1,1]){
      segment(soft,offset(ribs,side*.146,0,0),offset(hips,side*.119,0,0),.027,.047,palette.trim,.012)
    }
    segment(soft,chest,head,.067,.067,skin,.018)
    soft.add(head,.092,.116,.106,skin)
    soft.add(offset(head,0,.038,.024),.099,.096,.088,ink)
    soft.add(offset(head,0,.083,-.003),.106,.069,.11,i%3===0?palette.top:bone)
    soft.add(offset(head,0,.055,-.093),.097,.012,.079,i%3===0?gold:bone)
    soft.add(offset(head,0,.017,-.07),.094,.021,.043,0x29374b)
    if(i%3===1)soft.add(offset(head,0,.023,.103),.055,.051,.055,0x382317)
    for(const {kneeBase,knee,foot,shoulder,elbow,hand} of p.limbs){
      segment(soft,kneeBase,knee,.08,.081,ink,.041)
      soft.add(knee,.066,.072,.074,skin)
      segment(soft,knee,foot,.057,.059,skin,.013)
      soft.add(foot,.058,.068,.122,bone)
      soft.add(shoulder,.069,.069,.071,skin)
      segment(soft,shoulder,elbow,.058,.059,skin,.025)
      soft.add(elbow,.046,.046,.046,skin)
      segment(soft,elbow,hand,.044,.047,skin,.016)
      soft.add(hand,.043,.044,.047,skin)
    }
  }
  function blade(p){
    const {pin,oar,feather}=p
    const at=distance=>pin.clone().addScaledVector(oar,distance)
    segment(rods,at(-1.166),at(-.836),.024,.024,0xa25e31)
    segment(rods,at(-.84),at(2.176),.025,.025,0x272832)
    segment(rods,at(-.313),at(.227),.035,.035,0xeeae35)
    segment(rods,at(-.069),at(-.015),.049,.049,0x1c2331)
    q.setFromUnitVectors(along,oar)
    q.premultiply(new T.Quaternion().setFromAxisAngle(oar,feather))
    flat.add(at(2.28),.027,.19,.342,palette.blade,q)
    flat.add(at(2.45),.029,.208,.064,palette.trim,q)
    flat.add(at(2.553),.026,.218,.175,palette.blade,q)
  }
  return phase=>{
    for(const [i,{z,side}] of thwarts.entries()){
      const p=sweep(phase+.004*Math.sin(i*1.2)+1,z,side)
      athlete(i,p)
      blade(p)
    }
    for(const set of [rods,soft,flat])set.flush()
  }
}
