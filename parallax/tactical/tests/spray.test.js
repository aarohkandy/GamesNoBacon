import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { regatta } from '../client/quad/regatta.js'
import { bladePose } from '../client/quad/oars.js'
import { strokeTrace } from '../client/quad/spray-motion.js'
import { wakeUniforms } from '../client/quad/wake-field.js'

function event(low=false) {
  const scene=new T.Scene(),pier=new T.Group(),shells=new T.Group()
  scene.add(pier)
  pier.add(shells)
  const water=wakeUniforms(scene)
  const tick=regatta(shells,low)
  const camera=new T.PerspectiveCamera()
  camera.position.set(0,1.55,-139)
  return {shells,water,camera,tick:t=>tick(t,camera,false)}
}

function lake(boat,u,v) {
  const x=boat.position.x,z=boat.position.z
  const s=Math.sin(boat.rotation.y),c=Math.cos(boat.rotation.y)
  return [x+c*u+s*v,z+c*v-s*u]
}

const near=(a,b)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.00002)

test('The lake tracks every submerged spoon. Feathered blades exert no pressure',()=>{
  const {shells,tick,camera,water}=event(true)
  const elsewhere=wakeUniforms(new T.Scene())
  const {wakeBlades,wakeRun,wakeCourse}=water
  const centre=new T.Vector3(),axis=new T.Vector3(),across=new T.Vector3()
  let submerged=0,clear=0
  for(let i=0;i<=141;i++){
    const time=i/35
    tick(time)
    for(const [lane,boat] of shells.children.entries()){
      const first=lane*4,phase=time*(lane?.523:.512)+lane*.142
      assert.equal(wakeRun.value[first+3],1)
      near(wakeCourse.value.slice(first,first+2),[boat.position.x,boat.position.z])
      for(let seat=0;seat<8;seat++){
        const drive=bladePose(phase,seat,centre,axis,across)
        const o=(32*lane+seat)*4,pressure=wakeBlades.value[o+2]
        near(wakeBlades.value.slice(o,o+2),[centre.x,centre.z])
        if(drive){
          assert.ok(pressure>.84)
          submerged++
        }else if(centre.y>.194){
          assert.equal(pressure,0)
          clear++
        }
      }
    }
  }
  assert.ok(submerged>660&&clear>790)
  assert.ok(elsewhere.wakeRun.value.every(x=>x===0))
  camera.position.z=0
  tick(4.4)
  assert.equal(wakeRun.value[3]+wakeRun.value[7],0)
})

test('Blades and detached drops stay in lake coordinates through surge and course changes',()=>{
  const {shells,tick,water}=event()
  const traces=[strokeTrace(0,4.82),strokeTrace(1,4.68)]
  const previous=[],hits=[]
  let landings=0
  for(let i=0;i<=123;i++){
    const t=i/16
    tick(t)
    for(const [lane,boat] of shells.children.entries()){
      const trace=traces[lane]
      const phase=t*(lane?.523:.512)+lane*.142
      trace.begin(phase,water.wakeRun.value[lane*4+1])
      for(let seat=0;seat<8;seat++){
        const id=8*lane+seat
        if(previous[id]){
          const old=trace.sample(seat,1/16)
          near(lake(boat,old.x,old.z),previous[id])
        }
        const current=trace.sample(seat,0)
        previous[id]=lake(boat,current.x,current.z)
        const [u,v,age]=water.wakeDrops.value.slice(4*id,4*id+3)
        const pos=lake(boat,u,v)
        if(hits[id]&&age>=0&&age<.631){
          near(hits[id],pos)
          landings++
        }
        hits[id]=pos
      }
    }
  }
  assert.ok(landings>500)
})

test('One bounded spray batch per crew covers the catch, exit, runoff and recovery',()=>{
  for(const low of [true,false]){
    const {shells,tick}=event(low)
    let min=Infinity,max=0
    for(let j=0;j<=106;j++){
      tick(j/42)
      for(const boat of shells.children){
        const spray=boat.children.filter(part=>part.name==='UW / racing spray')
        assert.equal(spray.length,1)
        assert.equal(spray[0].userData.skipDeckReflection,true)
        const {instanceCount:n,attributes:{jetOrigin:p,jetVelocity:v}}=spray[0].geometry
        assert.ok(n>0&&n<=p.count&&n<=v.count)
        min=Math.min(min,n);max=Math.max(max,n)
        for(let i=0;i<n;i++){
          assert.ok(Math.abs(p.getX(i))<5&&Math.abs(p.getZ(i))<9)
          assert.ok(p.getY(i)>-.047&&p.getY(i)<.72)
          assert.ok(v.getW(i)>=0&&v.getW(i)<=1)
        }
      }
    }
    assert.ok(max>min*3)
  }
})
