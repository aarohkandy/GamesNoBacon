import * as T from 'three'

// Short lines of light on the walking surface help when the recorder itself
// is behind a wall. Depth testing makes them disappear around each corner.
export function createTrail(scene){
  const vertices=[
    -.23,0,.07, 0,0,-.082, 0,0,.016, -.23,0,.174,
    .23,0,.07, .23,0,.174
  ]
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  shape.setIndex([0,1,2,0,2,3,1,4,5,2,1,5])
  const paint=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,depthWrite:false})
  const marks=new T.InstancedMesh(shape,paint,12)
  marks.name='Explore / trail'
  marks.frustumCulled=false
  marks.userData.skipDeckReflection=true
  scene.add(marks)
  const frame=new T.Matrix4(),color=new T.Color(0x7df7e3)
  function update(game,p){
    const route=game.trail
    marks.visible=!!route && !game.riding && !p.aim
    if(!marks.visible)return
    let a=p,s=1.45,count=0,travel=0
    for(const b of route){
      const dx=b.x-a.x,dz=b.z-a.z
      const length=Math.hypot(dx,dz)
      while(s<length && count<12){
        const f=s/length
        const height=a.y+(b.y-a.y)*f
        const pitch=Math.abs(b.y-a.y)>.24?.21:.056
        const dist=travel+s
        const beat=.62+.36*Math.cos(dist*1.83-game.time*4.4)
        frame.makeRotationY(Math.atan2(-dx,-dz))
        frame.setPosition(a.x+dx*f,height+pitch,a.z+dz*f)
        marks.setMatrixAt(count,frame)
        color.setHex(0x7df7e3).multiplyScalar(beat*1.63)
        marks.setColorAt(count++,color)
        s+=1.32
      }
      if(count>=12)break
      s-=length
      travel+=length
      a=b
    }
    marks.count=count
    paint.opacity=.84*(1-(game.lookout||0))
    marks.instanceMatrix.needsUpdate=true
    if(marks.instanceColor)marks.instanceColor.needsUpdate=true
  }
  return {update,dispose(){
    marks.removeFromParent()
    marks.dispose()
    shape.dispose()
    paint.dispose()
  }}
}
