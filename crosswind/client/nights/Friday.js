// Friday, "Bonded Stores" (cape): the company's tram hanging from the dock crane against a copper dusk,
// dry and windy, leaflets blowing over the quay.
// Owner: cape. PLACES.md section 7 has the plan. Nothing here is within reach: the only thing inside the
// walls is a lantern over the bonded store's door, above head height.
import * as THREE from 'three'
import { District } from '../scenery-mesh.js'
import { crane } from '../scenery-harbour.js'
import { softPuff } from '../scenery-steamer.js'
import { setSky } from '../scenery-sky.js'
import { Coachwork } from '../wrecks-mesh.js'
import { buildTram } from '../wrecks-tram.js'

export const row = { fog: [0x8a5a50, 45, 200], sky: [0x34456a, 0xe08c52], key: [0xff9455, 2.6, [-46, 17, 22]], probe: [.55, 0xc89088], rain: 0 }

// The crane stands off the north wall and its jib ends over (2, -42); the tram hangs under the tip.
const CRANE = { x: 18, z: -50, height: 34, swing: 3.606, reach: 17.9 }
const TIP = new THREE.Vector3(CRANE.x + Math.cos(CRANE.swing) * CRANE.reach, -4.2 + CRANE.height, CRANE.z - Math.sin(CRANE.swing) * CRANE.reach)
const HANGS = new THREE.Vector3(1.6, 17.6, -40.5)
const DOOR = new THREE.Vector3(-22.2, 3.5, 4.98) // on the upper floor: the plug below can burn away
const rad = THREE.MathUtils.degToRad

/** ctx: { scene, map, quality, b: { ground(x, z), find(name) }, lights: { spot1, spot2, point }, row, night, card(), cone() } */
export function build(ctx) {
  const group = new THREE.Group()

  // The dock crane on its stone footing, as the harbour's other cranes are built.
  const iron = new District()
  crane(iron, CRANE.x, CRANE.z, CRANE.height, CRANE.swing, CRANE.reach, true)
  iron.box(CRANE.x, -5.6, CRANE.z, 7.6, 2.8, 7.6, 0x57585a)
  iron.box(CRANE.x, -4.25, CRANE.z, 8, .2, 8, 0x807d75)
  iron.finish(group, 'Night / dock crane', false, 0xc4c8ca)

  // Everything that swings does so about the jib's tip.
  const pivot = new THREE.Group()
  pivot.position.copy(TIP)
  group.add(pivot)

  // The tram: Blackwater's car, nose down and heeled over, nearly broadside to the quay.
  const coach = new Coachwork(ctx.quality)
  buildTram(coach, { x: 0, z: 0, y: 0, yaw: 0, w: 2.66, d: 10.6, h: 3.35, kind: 'tram' })
  const tram = new THREE.Group()
  const body = coach.build(tram)
  body.position.sub(new THREE.Box3().setFromObject(body).getCenter(new THREE.Vector3()))
  tram.position.copy(HANGS).sub(TIP)
  tram.rotation.set(rad(9), rad(106), rad(16), 'YXZ')
  tram.updateMatrix()
  pivot.add(tram)

  // Four cables from the tip to the roof, and the two spreader bars they pull on.
  const rigging = new District(), none = new THREE.Vector3()
  const roof = (x, z) => new THREE.Vector3(x, 1.45, z).applyMatrix4(tram.matrix)
  for (const x of [-1.25, 1.25]) for (const z of [-4.3, 4.3]) rigging.span(none, roof(x, z), .07, 0x17181a, 5)
  for (const z of [-4.3, 4.3]) rigging.span(roof(-1.45, z), roof(1.45, z), .11, 0x2b3033, 6)
  rigging.box(0, -.35, 0, .5, .75, .5, 0x5c3420)
  rigging.finish(pivot, 'Night / tram slings', false, 0xc4c8ca)

  // Sixty of the strikers' leaflets on the wind.
  const paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(.2, .28), new THREE.MeshLambertMaterial({ color: 0xd8cfb8, side: THREE.DoubleSide }), 60)
  paper.name = 'Night / leaflets'
  paper.frustumCulled = false
  group.add(paper)
  const seed = Array.from({ length: 60 }, (_, i) => {
    const r = k => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s) }
    return { x: r(1) * 60 - 30, z: r(2) * 60 - 30, y: r(3), speed: .7 + r(4) * .8, spin: r(5) * 6.3 }
  })
  const at = new THREE.Object3D()
  const wrap = (v, half) => ((v + half) % (half * 2) + half * 2) % (half * 2) - half

  // A lantern over the bonded store's south door: the ember light the night plan asks for.
  const lantern = new District(), panes = new District()
  lantern.box(DOOR.x, DOOR.y + .2, DOOR.z, .28, .08, .28, 0x1c1f22)
  lantern.box(DOOR.x, DOOR.y - .2, DOOR.z, .2, .05, .2, 0x1c1f22)
  lantern.box(DOOR.x, DOOR.y + .26, DOOR.z - .14, .05, .05, .34, 0x1c1f22)
  panes.box(DOOR.x, DOOR.y, DOOR.z, .18, .34, .18, 0xffffff)
  lantern.finish(group, 'Night / bonded door lantern')
  const flame = panes.finish(group, 'Night / bonded door flame')
  ;/** @type {THREE.Material} */ (flame.material).dispose()
  flame.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1e).multiplyScalar(6) })
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softPuff(), color: new THREE.Color(0xff6a1e), opacity: .45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  halo.position.copy(DOOR)
  halo.scale.setScalar(1.3)
  group.add(halo)

  const trader = ctx.b.find('Solis / north basin trader')
  let fresh = false, on = false

  function update(time) {
    if (fresh) {
      fresh = false
      on = true
      setSky(ctx.scene, { zenith: 0x34456a, horizon: 0xe08c52, cloud: [0x3d3248, 0xffa45c], glow: 1.5, wind: 9, seaLight: .9 })
      // She lies where the crane stands.
      if (trader) trader.visible = false
    }
    pivot.rotation.set(rad(.7) * Math.sin(time * .68), 0, rad(2) * Math.sin(time * Math.PI * 2 / 7))
    body.userData.tick?.(time)
    for (const [i, leaf] of seed.entries()) {
      // Most of them scrape along the ground; every third is up and tumbling.
      const up = i % 3 === 0, gust = time * leaf.speed + .8 * Math.sin(time * .9 + leaf.spin)
      const y = up ? .3 + leaf.y * 6 + Math.sin(time * 1.3 + leaf.spin) * .5 : .03 + .12 * Math.max(0, Math.sin(time * 2.7 + leaf.spin * 3)) ** 8
      at.position.set(wrap(leaf.x + gust * 1.6, 30), y, wrap(leaf.z + gust * .5, 30))
      if (up) at.rotation.set(time * 2.1 * leaf.speed + leaf.spin, time * 1.3 + leaf.spin, time * .7)
      else at.rotation.set(-Math.PI / 2 + .12 * Math.sin(time * 5 + leaf.spin), 0, leaf.spin + Math.sin(time + leaf.spin))
      at.updateMatrix()
      paper.setMatrixAt(i, at.matrix)
    }
    paper.instanceMatrix.needsUpdate = true
    const lamp = ctx.lights.point
    lamp.position.set(DOOR.x, DOOR.y - .2, DOOR.z + .45)
    lamp.color.set(0xff6a1e)
    Object.assign(lamp, { intensity: 30 * (1 + .08 * Math.sin(time * 9) * Math.sin(time * 23)), distance: 7, decay: 2 })
  }

  function shown(show) {
    if (show) { fresh = true; return }
    if (!on) return
    on = false
    setSky(ctx.scene)
    if (trader) trader.visible = true
  }
  return { group, update, shown }
}
