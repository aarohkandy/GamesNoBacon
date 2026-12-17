import * as THREE from 'three'
import { Parts } from './model-parts.js'
import { setWeatherFinish } from './equipment-surfaces.js'

const rubber = 0x131e22, carbon = 0x2a393c, anodized = 0x47585b
const steel = 0xa2aeb0, frost = 0xd7d7c7, amber = 0xf27c22, enamel = 0xd95113
const tau = Math.PI * 2
const up = new THREE.Vector3(0, 1, 0)

function frame(parts, name, wet) {
  const group = parts.build(name)
  setWeatherFinish(group, wet)
  for (const mesh of group.children) {
    mesh.castShadow = mesh.receiveShadow = mesh.userData.kitFinish !== 'light'
  }
  return group
}

function strut(parts, color, a, b, radius, sides = 6) {
  const start = new THREE.Vector3(...a)
  const end = new THREE.Vector3(...b)
  const midpoint = start.clone().lerp(end, .5)
  const tube = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), sides)
  const tilt = new THREE.Quaternion().setFromUnitVectors(up, end.sub(start).normalize())
  parts.add(tube, color, midpoint.x, midpoint.y, midpoint.z, tilt, 'alloy')
}

// Four outriggers share the same pivot and telescoping brace geometry. The
// pads sit on the old footprint, leaving the signal radius and sightline clear.
function outrigger(parts, angle, index) {
  const s = Math.sin(angle), c = Math.cos(angle)
  const at = (r, y, offset = 0) => [s * r + c * offset, y, c * r - s * offset]
  const rotate = [0, angle, 0]
  const plate = (color, w, h, d, r, height, corner = 0, offset = 0) => {
    const [x, y, z] = at(r, height, offset)
    parts.box(color, w, h, d, x, y, z, corner, rotate)
  }
  function pin(radius, height) {
    const [x, y, z] = at(radius, height)
    parts.add(new THREE.CylinderGeometry(.033, .033, .113, 10).rotateZ(Math.PI / 2),
      anodized, x, y, z, rotate, 'alloy')
    for (const side of [-1, 1]) {
      const [bx, by, bz] = at(radius, height, side * .059)
      parts.add(new THREE.CylinderGeometry(.018, .018, .01, 6).rotateZ(Math.PI / 2),
        steel, bx, by, bz, rotate, 'alloy')
    }
  }
  plate(rubber, .145, .034, .125, .401, .018, .011)
  plate(anodized, .129, .024, .117, .401, .046)
  plate(amber, .117, .014, .027, .444, .062)
  for (const side of [-1, 1]) {
    const f = side * .037
    parts.bridge(steel, at(.222, .272, f), at(.401, .079, f), .019, .057, 0, 'alloy')
    plate(carbon, .024, .053, .061, .407, .076, 0, side * .049)
  }
  pin(.4, .086)
  pin(.23, .265)
  strut(parts, rubber, at(.197, .092), at(.338, .155), .025)
  strut(parts, steel, at(.281, .128), at(.348, .159), .016)
  parts.bridge(index % 2 ? amber : frost, at(.254, .251), at(.369, .125), .059, .039)
  plate(anodized, .094, .357, .052, .214, .441, .01)
  plate(steel, .067, .036, .057, .232, .582)
  // Strain-relieved data lead from a shoulder jack to the lower coupler.
  const path = [[.20,.617,-.039],[.254,.574,-.063],[.26,.385,-.105],
    [.302,.238,-.081],[.289,.153,-.066],[.2,.17,-.047]]
  const points = path.map(([r, y, side]) => new THREE.Vector3(...at(r, y, side)))
  const curve = new THREE.CatmullRomCurve3(points)
  parts.add(new THREE.TubeGeometry(curve, 14, .0095, 5, false), index % 2 ? enamel : rubber)
  strut(parts, steel, at(.212, .609, -.045), at(.244, .592, -.056), .015)
}

function transceiver() {
  const p = new Parts()
  const ring = (color, radius, y, height, finish = 'alloy', sides = 16) =>
    p.rod(color, radius, height, 0, y, 0, 'y', sides, finish)
  ring(rubber, .188, .095, .121, 'shell')
  ring(steel, .218, .131, .017)
  ring(carbon, .234, .176, .074, 'shell')
  ring(enamel, .236, .163, .016, 'shell')
  ring(steel, .212, .221, .039)
  ring(anodized, .21, .408, .36, 'shell', 12)
  for (const y of [.246, .276, .306, .51, .54, .57]) ring(carbon, .233, y, .014)
  for (let i = 0; i < 4; i++) outrigger(p, (i + .5) * tau / 4, i)
  // A stepped shoulder, a vented cap and a locking collar support the mast.
  ring(steel, .249, .603, .038)
  ring(rubber, .255, .63, .022, 'shell')
  ring(amber, .238, .652, .028, 'shell')
  p.add(new THREE.CylinderGeometry(.147, .222, .052, 16), anodized, 0, .688, 0, null, 'alloy')
  ring(rubber, .148, .724, .021)
  ring(steel, .126, .738, .014)
  ring(carbon, .087, .766, .045)
  ring(amber, .079, .79, .015, 'shell')
  ring(steel, .041, .875, .167)
  for (let i = 0; i < 12; i++) {
    const yaw = i * tau / 12, x = Math.sin(yaw), z = Math.cos(yaw)
    p.box(steel, .021, .033, .022, x * .238, .637, z * .238, 0, [0, yaw, 0], 'alloy')
    p.box(rubber, .034, .011, .058, x * .179, .696, z * .179, 0, [.59, yaw, 0, 'YXZ'])
    p.box(0x66fff1, .038, .012, .016, x * .233, .194, z * .233, 0, [0, yaw, 0], 'light')
  }
  for (const side of [-1, 1]) {
    const a = [side * .198, .651, -.036]
    const b = [side * .31, .748, -.05]
    const c = [side * .367, .824, -.072]
    const tip = [side * .406, side > 0 ? 1.057 : .977, -.073]
    strut(p, carbon, a, b, .027, 8)
    strut(p, steel, b, c, .016)
    strut(p, rubber, c, tip, .01, 8)
    p.rod(amber, .012, .026, tip[0], tip[1], tip[2], 'y', 8, 'shell')
  }
  ring(anodized, .068, .973, .057)
  ring(steel, .076, .996, .009)
  ring(steel, .075, 1.096, .01)
  ring(carbon, .074, 1.111, .026)
  ring(anodized, .055, 1.131, .015)
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6
    p.rod(carbon, .005, .109, Math.sin(a) * .068, 1.047, Math.cos(a) * .068, 'y', 5)
  }
  return p
}

function anemometer() {
  const p = new Parts()
  p.rod(anodized, .062, .066, 0, .887, 0, 'y', 12)
  p.rod(amber, .0625, .012, 0, .907, 0, 'y', 12)
  // Revolve a thin shell including its return lip. The cups are open at
  // their trailing edges, so their curved interiors catch the skyline too.
  const profile = [[.002,-.052],[.023,-.046],[.043,-.03],[.053,-.008],
    [.056,.008],[.05,.008],[.049,-.007],[.041,-.027],[.022,-.042],[.002,-.048]]
    .map(([r, y]) => new THREE.Vector2(r, y))
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3
    const s = Math.sin(a), c = Math.cos(a)
    strut(p, steel, [.042 * s, .885, .042 * c], [.246 * s, .885, .246 * c], .01)
    const cup = new THREE.LatheGeometry(profile, 12).rotateZ(-Math.PI / 2).rotateY(a)
    p.add(cup, frost, s * .27, .885, c * .27, null, 'alloy')
  }
  return p
}

function terminal() {
  const p = new Parts()
  p.fairing(carbon, [[-.075,.483,.228,0,.037],[-.034,.695,.323,0,.024],
    [.035,.695,.323,0,.024],[.052,.671,.297,0,.021]])
  p.box(rubber, .638, .254, .016, 0, 0, .055, .007)
  for (const side of [-1, 1]) {
    p.rod(anodized, .041, .044, side * .329, 0, -.009, 'x', 12)
    p.rod(steel, .029, .012, side * .349, 0, -.009, 'x', 8)
    p.box(steel, .574, .009, .009, 0, side * .143, .055, 0, null, 'alloy')
    for (const end of [-1,1]) {
      p.rod(steel, .009, .012, side * .317, end * .129, .051, 'z', 6)
      p.box(amber, .067, .017, .031, side * .263, end * .155, .036)
    }
    for (let i = 0; i < 6; i++) {
      p.box(rubber, .022, .006, .049, side * (.087 + i * .023), .163, .005)
    }
  }
  return p
}

export function buildRelay(sensor, wet) {
  const base = frame(transceiver(), 'Uplink chassis', wet)
  const rotor = frame(anemometer(), 'Uplink rotor', wet)
  const face = frame(terminal(), 'Uplink console', wet)
  sensor.add(base, rotor, face)
  return { rotor, face }
}
