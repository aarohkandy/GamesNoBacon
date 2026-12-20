import * as THREE from 'three'
import { District } from './scenery-mesh.js'

const { sin, cos, exp, PI } = Math
const { smoothstep, lerp } = THREE.MathUtils
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const pearl = 0xfffdf5, silver = 0x9baab9, ink = 0x26313f, saffron = 0xf3ad21
const perches = [-2.94, -1.62, 1.77]
const ledge = 3.82
const firstBeat = [.085, .27, .47]
const roost = 21.99
const distant = 7

// Two projecting limestone sills follow the existing course either side of the
// keystone. They sit well above the portal, clear of the opening and signs.
function cornices(stone) {
  for (const s of [-1, 1]) {
    stone.box(s * 2.15, ledge - .071, 21.79, 3.02, .142, .62, 0xead7b9)
    stone.box(s * 2.15, ledge - .036, 21.8, 3.06, .072, .665, 0xfff0d6)
    for (const u of [1.19, 3.12]) {
      stone.box(s * u, ledge - .193, 21.68, .205, .104, .37, 0xcfba9a)
      stone.box(s * u, ledge - .16, 21.735, .252, .085, .47, 0xe2ccab)
    }
  }
}

// Local +Z points through the bill. Build the anatomy once, then transform
// contiguous ranges of the batch for the head, body and trailing feet.
function bird(batch, near, egg, tiny) {
  const mark = () => batch.positions.length / 3
  const start = mark()
  function oval(x,y,z,rx,ry,rz,paint) {
    batch.shape(near && rx > .03 ? egg : tiny, paint, v(x,y,z), v(rx,ry,rz))
  }
  oval(0,0,0,.107,.109,.22,pearl)
  oval(0,.056,.004,.098,.067,.172,silver)
  for (const s of [-1,1]) {
    batch.triangle(v(0,.025,-.11),v(0,.009,-.333),v(.088*s,.02,-.299),pearl)
    batch.triangle(v(0,.025,-.11),v(.088*s,.02,-.299),v(.084*s,.023,-.107),0xdbe3ee)
  }
  const feet = mark()
  if (near) for (const s of [-1,1]) {
    const ankle = v(s*.046,-.178,.006)
    batch.span(v(s*.046,-.064,-.025),ankle,.011,0xe89b1d)
    batch.triangle(ankle,v(s*.046-.031,-.19,.079),v(s*.046+.031,-.19,.079),saffron)
  }
  const head = mark()
  if (near) {
    oval(0,.012,0,.079,.088,.086,pearl)
    oval(0,-.052,-.021,.079,.082,.082,pearl)
    for (const s of [-1, 1]) {
      oval(s*.071,.023,.026,.011,.016,.015,0xd87a20)
      oval(s*.077,.023,.026,.012,.012,.011,0x141e24)
    }
    oval(0,-.001,.105,.023,.02,.053,saffron)
    oval(0,-.01,.145,.018,.018,.016,0xeb5822)
  } else oval(0,0,0,.067,.068,.085,pearl)
  const wings = mark()
  // Four rows across the chord give each section a curved leading edge,
  // raised coverts, flight feathers and a narrow pale trailing margin.
  const sections = near ? 7 : 4
  for (let side=0; side<2; side++) {
    const base = mark()
    for (let j=0; j<=sections; j++) {
      for (let k=0; k<4; k++) {
        const tip = j === sections, outer = j >= sections-1
        const tone = tip && (k===0 || k===3) ? pearl :
          outer ? ink : k===3 ? pearl : k===2 ? 0x758697 : silver
        batch.positions.push(0,0,0)
        batch.normals.push(0,1,0)
        batch.colors.push(...new THREE.Color(tone).toArray())
        if (!j || !k) continue
        const i = base + j*4+k
        batch.indices.push(i-5,i-4,i, i-5,i,i-1)
      }
    }
  }
  return {start, feet, head, wings, sections}
}

// A short push off the sill, a turn over the open quay, then a long glide
// down the strait. The flight line never depends on a shooter's position.
export function takeoff(i, elapsed) {
  const t = Math.max(0, elapsed-firstBeat[i])
  const push = smoothstep(t,0,.19)
  const air = Math.max(0,t-.115)
  const q = Math.max(0,air-.54)
  const speed = 9.4 - i*.35
  const lane = 5.75 + i*1.37
  const turn = 1-exp(-1.82*q)
  const arc = exp(-.86*air*air)
  const flap = (1-smoothstep(air,1.55+i*.28,2.65+i*.36)) +
    .42*smoothstep(air,3.1,3.5)*Math.max(0,sin(air*1.97+i))**3
  const beat = 2*PI*((3.42+i*.135)*air - .49*(air-1+exp(-air)))
  const tailwind = smoothstep(air,1.6,3)
  const climb = (7.2+i*1.04)*(1-exp(-.51*air)) + 11*smoothstep(air,6,14)
  // Jump out past the sign and the two lantern brackets before the bank.
  const hop = .32*(1-exp(-9*air))
  return {
    x: perches[i]-speed*(q-turn/1.82),
    y: ledge+.19-.047*sin(push*PI)+climb+.046*flap*sin(beat)+tailwind*.44*sin(air*1.56+i),
    z: roost+hop+lane*(1-arc)+tailwind*1.13*sin(air*.92+i),
    yaw: lerp(i===0 ? 1.22 : -1.18,0,push) - Math.atan2(speed*turn,1.72*lane*air*arc+.001),
    bank: .52*sin(turn*PI)+tailwind*.135*sin(air*1.25+i),
    pitch: -.27*smoothstep(air,0,.25)*(1-turn)-.043*flap*sin(beat),
    spread: smoothstep(t,.055,.32), beat, flap, push
  }
}

function offshore(i, time) {
  const a = time*.082+i*.232+.04*sin(time*.33+i)
  const radius = 18+sin(i*4.3)*3
  return {
    x: -78+radius*cos(a), y: 14+cos(i*4)*1.35+1.27*sin(a*2.6+i),
    z: -10+(26+cos(i)*3)*sin(a), yaw: Math.atan2(-radius*sin(a),26*cos(a)),
    bank: .18+.126*cos(a*3+i), pitch: -.057*cos(a*2.6+i),
    spread: 1, beat: time*(14+i*.27)+i, flap: .46*Math.max(0,sin(time*1.65+i))**3, push: 1
  }
}

// An elbow leads the downstroke. The wrist lags it and the black primaries
// trail the wrist. Folding draws the same feathers back along the flanks.
function poseWings(rig, out, world, pose, p) {
  const { spread, beat, flap } = pose
  const elbow = .21 + flap*.77*sin(beat+.47)
  const wrist = -.16 + flap*.92*sin(beat-.46)
  let index = rig.wings
  for (let side=-1; side<=1; side+=2) {
    for (let j=0;j<=rig.sections;j++) {
      const f = j/rig.sections
      const inner = Math.min(.32, f*.73), outer = Math.max(0, f*.73-.32)
      const span = .066+inner*cos(elbow)+outer*cos(wrist)
      const rise = .049+inner*sin(elbow)+outer*sin(wrist)
      const aft = f*f*.191-.105*sin(f*PI)
      const chord = .216*(1-f**2)+.018
      for (let k=0;k<=3;k++) {
        const u = k/3
        const camber = k===1 ? .043 : k===2 ? .029 : 0
        const foldedX = .072+.047*sin(PI*(.08+f*1.2))+.019*sin(PI*u)
        const foldedY = .094-.133*u*(1-f*.75)-f*.104
        const x = lerp(foldedX, span-.042*u*f, spread)
        const y = lerp(foldedY, rise+(camber-.031*u)*(1-f*.8),spread)
        const z = lerp(.108-.454*f-.043*u, (.47-u)*chord-aft,spread)
        p.set(x*side,y,z).applyMatrix4(world)
        out.setXYZ(index++,p.x,p.y,p.z)
      }
    }
  }
}

export function buildGulls(scene, roofs) {
  cornices(roofs)
  const batch = new District()
  const egg = new THREE.SphereGeometry(1,8,5)
  const tiny = new THREE.IcosahedronGeometry(1)
  const birds = Array.from({length:distant},()=>bird(batch,false,egg,tiny))
  const waterOnly = batch.indices.length
  for (let i=0;i<perches.length;i++) birds.push(bird(batch,true,egg,tiny))
  egg.dispose()
  tiny.dispose()
  const mesh = batch.finish(scene,'Gulls above the strait')
  const geometry = mesh.geometry
  const out = geometry.attributes.position
  for (const attr of [out, geometry.attributes.normal]) {
    if (attr instanceof THREE.BufferAttribute) attr.setUsage(THREE.DynamicDrawUsage)
  }
  geometry.boundingSphere = new THREE.Sphere(v(-142,12,0),160)
  const rest = out.clone()
  const world = new THREE.Matrix4(), part = new THREE.Matrix4()
  const rotation = new THREE.Euler(0,0,0,'YXZ')
  const p = v(0,0,0)
  function place(from,to,matrix) {
    for(let k=from;k<to;k++) {
      p.fromBufferAttribute(rest,k).applyMatrix4(matrix)
      out.setXYZ(k,p.x,p.y,p.z)
    }
  }
  let launched = Infinity, lastRound, lastUpdate = -Infinity
  function update(time,phase,round,shot) {
    if ((!phase || phase==='buy' || round!==lastRound) && launched!==Infinity) {
      launched=Infinity
      lastUpdate=-Infinity
    }
    if (phase==='live' && shot && launched===Infinity) launched=time
    lastRound=round
    const elapsed = time-launched
    // The slowest bird is now past even the west seawall's far fog limit.
    const offshoreOnly = elapsed>31
    if ((launched===Infinity || offshoreOnly) && time>=lastUpdate && time-lastUpdate<1/30) return
    lastUpdate=time
    geometry.setDrawRange(0,offshoreOnly ? waterOnly : geometry.index.count)
    for(let i=0;i<(offshoreOnly ? distant : birds.length);i++) {
      const rig = birds[i], near = i>=distant
      const pose = near ? takeoff(i-distant,elapsed) : offshore(i,time)
      const { x,y,z,pitch,yaw,bank,spread,push } = pose
      world.makeRotationFromEuler(rotation.set(pitch,yaw,bank)).setPosition(x,y,z)
      place(rig.start,rig.feet,world)
      if(near) {
        // Bend the legs while the toes are planted, then tuck them aft.
        p.set(1, Math.min(1,(y-ledge)/.19), 1)
        part.makeRotationX(1.35*smoothstep(spread,.4,1)).scale(p).premultiply(world)
        place(rig.feet,rig.head,part)
      }
      const glance = (1-push)*(.38*sin(time*2.1+i*3)+.23*sin(time*1.38+i))
      part.makeRotationY(glance).setPosition(0,.127-.08*spread+.007*sin(2.7*time+i),.132+.052*spread)
        .premultiply(world)
      place(rig.head,rig.wings,part)
      poseWings(rig,out,world,pose,p)
    }
    out.needsUpdate = true
    geometry.computeVertexNormals()
  }
  update(0,undefined,undefined,false)
  return update
}
