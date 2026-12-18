import * as T from 'three'

// Preserve the original glowing hand mesh and two draw calls. Only the
// needle, navigation arc and meter vertices change, all in cuff bone space.
export function compass(mesh) {
  const { position, color, skinIndex } = mesh.geometry.attributes
  const needle = [], guide = []
  const cx = Math.cos(.4), sx = Math.sin(.4)
  const center = new T.Vector3(), xAxis = new T.Vector3(), yAxis = new T.Vector3()
  let first = position.count, last = -1
  for (let i=0; i<position.count; i++) {
    if (skinIndex.getX(i) !== 0) continue
    const x = position.getX(i), y = position.getY(i)+44, z = position.getZ(i)
    const radius = Math.hypot(x,y)
    const a = x*cx-y*sx, b = y*cx+x*sx
    if (Math.abs(Math.abs(a)-1.5)<.001 && Math.abs(Math.abs(b)-14)<.001) {
      needle.push({ i, x:a*(b>0?.46:1.35), y:b>0?17:-10, z })
    } else if (z===52 && radius>14 && radius<17.5) {
      // Draw the existing inner arc into a bright chevron. Its folded
      // profile still faces the eye after the whole left rig is reflected.
      const t = (Math.atan2(y,x)-1.635)/1.205
      const outer = radius>16
      guide.push({ i, x:-t*7.4, y:21.2-5.5*Math.abs(t)-(outer?0:5.3), z:53.85, outer })
    } else continue
    first = Math.min(i,first)
    last = Math.max(i,last)
  }
  position.setUsage(T.DynamicDrawUsage)
  let shown = false, previous = NaN, destination = NaN

  function repaint() {
    for (const {i,y} of needle) {
      if(y>0) color.setXYZ(i,1.4,2.7,2.9)
      else color.setXYZ(i,.18,.6,.72)
    }
    for (const {i,outer} of guide) {
      if (!shown) color.setXYZ(i,0,0,0)
      else if (outer) color.setXYZ(i,3.8,1.83,.23)
      else color.setXYZ(i,2.44,.74,.074)
    }
    color.needsUpdate = true
  }
  function aim(points, radians, visible) {
    const c = Math.cos(radians), s = Math.sin(radians)
    for (const {i,x,y,z} of points) {
      position.setXYZ(i,c*x+s*y,c*y-s*x-44,visible?z:48)
    }
  }
  function update(state, frame, cuff) {
    const sign = state.mirror ? -1 : 1
    const show = Number.isFinite(state.objectiveBearing)
    if(show!==shown) {
      shown = show
      repaint()
    }
    // Invert the projected unit axes of the physical dial. The screen
    // direction remains exact as the player lifts or rolls their wrist.
    center.set(0,-.044,.053).applyQuaternion(cuff.quaternion)
    center.x = sign*(frame.position.x-center.x)
    center.y += frame.position.y
    center.z += frame.position.z
    xAxis.set(1,0,0).applyQuaternion(cuff.quaternion)
    yAxis.set(0,1,0).applyQuaternion(cuff.quaternion)
    const xx = -sign*xAxis.x - center.x*xAxis.z/center.z
    const xy = xAxis.y - center.y*xAxis.z/center.z
    const yx = -sign*yAxis.x - center.x*yAxis.z/center.z
    const yy = yAxis.y - center.y*yAxis.z/center.z
    const handed = xx*yy-xy*yx < 0 ? -1 : 1
    function local(angle) {
      const dx = handed*Math.sin(angle), dy = handed*Math.cos(angle)
      return Math.atan2(yy*dx-yx*dy,xx*dy-xy*dx)
    }
    const north = local(Number.isFinite(state.heading)?state.heading:0)
    const arrow = shown ? local(state.objectiveBearing) : 10
    if (Math.abs(previous-north)<.0004 && Math.abs(destination-arrow)<.0004) return
    previous = north
    destination = arrow
    aim(needle,north,true)
    aim(guide,arrow,shown)
    position.clearUpdateRanges()
    position.addUpdateRange(first*3,(last-first+1)*3)
    position.needsUpdate = true
  }
  return { repaint, update }
}

export function lamps(mesh) {
  const { position, color, skinIndex } = mesh.geometry.attributes
  const points = []
  for (let i=0; i<position.count; i++) {
    const x = position.getX(i), y = position.getY(i)
    if (skinIndex.getX(i)===0 && Math.abs(x)<19 && Math.abs(y+46)<8) {
      points.push({ i, slot:1+Math.round(x/13), r:0,g:0,b:0 })
    } else if (skinIndex.getX(i)===5) {
      points.push({ i, slot:-1, r:0,g:0,b:0 })
    }
  }
  let active = -1, armed = false
  function repaint() {
    active = -1
    for (const p of points) {
      p.r = color.getX(p.i)
      p.g = color.getY(p.i)
      p.b = color.getZ(p.i)
    }
  }
  function update(state) {
    const count = Math.ceil(T.MathUtils.clamp(state.charge??1,0,1)*3)
    const ready = count>0 && state.triggerReady!==false
    if (count===active && ready===armed) return
    active = count
    armed = ready
    for (const {i,slot,r,g,b} of points) {
      const gain = slot===-1 ? ready?1.62:.08 : slot<count?1:.043
      color.setXYZ(i,r*gain,g*gain,b*gain)
    }
    color.needsUpdate = true
  }
  return { repaint, update }
}
