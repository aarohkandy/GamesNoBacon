import * as THREE from 'three'
import { powerSites, POWER_DURATION, POWER_HOLD } from '../shared/power.js'
import { streetscape } from './metro-kit.js'

const black = 0x101b23, gunmetal = 0x374753, nickel = 0x879aa6, copper = 0xba7045
const white = 0xffffff, sides = [-1, 1]

// Local +Z points out of the cabinet. Keep its relief within the existing
// player-to-wall clearance, including the feed pipes and fasteners.
function cabinet(site, display, lamps) {
  const kit = streetscape(false)
  const f = kit.frame()
  const {x, y, z, yaw} = site.console
  const lift = site.effect === 'lift'
  const enamel = lift ? 0xbdc9c9 : 0x674963
  f.box(0, .95, -.101, 1.16, 1.9, .17, black)
  f.box(0, 1.02, -.024, 1.105, 1.7, .03, gunmetal)
  f.box(0, y, -.008, 1.04, .58, .014, black)
  f.face(0, y, 0, .96, .48, white, 'screen', [0,0,1,0,1,1,0,1])
  f.box(0, 1.84, .002, 1.04, .087, .044, enamel)
  f.box(0, 1.734, -.004, .78, .052, .025, black)
  for (let i = -4; i <= 4; i++) f.face(i*.084, 1.734, .01, .072, .024, white, 'lit')
  for (const s of sides) {
    f.beam(s*.618, 1.72, s*.49, 1.868, 0, .073, .042, nickel)
    f.box(s*.583, 1.326, -.015, .104, .764, .071, enamel)
    f.box(s*.583, 1.36, .022, .038, .418, .004, black)
    f.face(s*.583, 1.36, .025, .018, .397, white, 'lit')
    f.box(s*.51, .564, -.061, .101, .782, .109, black)
    f.pipe(s*.51, .572, -.026, .04, .797, copper, 'steel')
    for (const h of [.244, .805, .877]) f.box(s*.51, h, -.02, .118, .04, .087, nickel)
    for (const h of [1.035, 1.65, 1.838]) {
      f.face(s*.488, h, .026, .027, .027, black)
      f.face(s*.488, h, .027, .016, .015, nickel)
    }
  }
  f.box(0, .114, -.078, 1.18, .215, .19, gunmetal)
  for (let i = -8; i <= 8; i++) f.face(i*.063, .115, .019, .036, .116, black)
  f.box(0, 1.04, -.012, .95, .086, .047, enamel)
  for (let i = -3; i <= 3; i++) f.beam(i*.053-.014, 1.018, i*.053+.014, 1.062, .014, .025, .005, black)
  f.face(0, .6, -.007, .86, .734, black)
  if (lift) {
    // Magnetic stator with copper windings around a recessed lens.
    const point = (r,a,v) => [r*Math.cos(a), .604+r*Math.sin(a), v]
    for (let i = 0; i < 36; i++) {
      const a = i*Math.PI/18, b = a + Math.PI/18
      const annulus = (r, inner, v, tint, surface, gap) => {
        f.quad(surface, tint, point(r,a,v), point(r,b-gap,v), point(inner,b-gap,v), point(inner,a,v))
      }
      annulus(.346, .306, .009, i%3 ? nickel : gunmetal, 'steel', .004)
      annulus(.288, .212, .014, i%6 ? copper : black, 'steel', .024)
      annulus(.199, .166, .017, white, 'lit', .014)
      annulus(.146, .114, .008, gunmetal, 'steel', 0)
    }
    for (const s of sides) for (const h of [.556, .631]) {
      f.beam(0, h+.033, s*.073, h-.018, .012, .028, .009, white, 'lit')
    }
  } else {
    // Ceramic end caps and exposed bus bars on the capacitor bank.
    for (let i = -2; i <= 2; i++) {
      const u = i*.157
      f.pipe(u, .602, -.025, .049, .58, copper, 'steel', 12)
      for (const h of [.323, .89]) f.box(u, h, -.002, .132, .078, .056, nickel)
      f.box(u, .601, .019, .078, .44, .015, black)
      for (let j = 0; j < 7; j++) f.face(u, .429+j*.057, .027, .05, .043, white, 'lit')
    }
  }
  const rig = kit.finish(site.name, {
    steel: new THREE.MeshStandardMaterial({vertexColors:true, roughness:.39, metalness:.6}),
    lit: lamps,
    screen: new THREE.MeshBasicMaterial({map:display, toneMapped:false})
  })
  rig.position.set(x, 0, z)
  rig.rotation.y = yaw
  return rig
}

function terminal(site) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const lift = site.effect === 'lift'
  const line = (text, x, y, size, color) => {
    ctx.font = 'bold '+size+'px Arial, sans-serif'
    ctx.fillStyle = color
    ctx.fillText(text, x, y, 468)
  }
  function paint(active, used, seconds, tint) {
    ctx.fillStyle = '#07121a'
    ctx.fillRect(0, 0, 512, 256)
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, 512, 7)
    line(lift ? 'APHELION   /   07' : site === powerSites.quad ? 'PAVILION   /   04' : site === powerSites.bay ? 'PIER 43   /   03' : 'RELAY CLUB   /   09', 20, 38, 21, tint)
    line(active ? 'LIVE' : used ? 'OFFLINE' : 'READY', 395, 38, 21, tint)
    line(site.name.toUpperCase(), 18, 96, 50, '#f1faff')
    line(lift ? 'HIGH JUMP   /   GO WEST' : '2X RELOAD   /   RESUPPLY', 20, 136, 29, tint)
    ctx.fillStyle = tint
    ctx.fillRect(17, 153, 478, 55)
    line(active ? 'FIELD ON     '+seconds+' s' : used ? 'CELL SPENT' : 'HOLD  E     '+POWER_HOLD+' s', 35, 193, 38, '#091824')
    line(active ? 'OPEN TO BOTH TEAMS' : used ? 'RESETS NEXT ROUND' : 'FREE HAND TO OPPOSITE SHOULDER', 20, 239, 21, '#dae7ec')
    if (active) {
      ctx.fillStyle = tint
      ctx.fillRect(0, 249, 512 * seconds / POWER_DURATION, 7)
    }
    texture.needsUpdate = true
  }
  return {texture, paint}
}

// The projection lets wet paving and deck reflections show through. Its outer
// radius is the host's actual field, while the central symbol marks safe footing.
function projector(site, uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms: {...uniforms, radius:{value:site.radius}, lift:{value:site.effect === 'lift'}},
    transparent:true, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 diagram;
      void main() {
        diagram = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader:`
      uniform float clock, radius, strength;
      uniform bool lift;
      uniform vec3 tint;
      varying vec2 diagram;
      float stripe(float delta, float width, float aa) {
        return 1. - smoothstep(width-aa, width+aa, abs(delta));
      }
      void main() {
        vec2 p = diagram;
        float r = length(p);
        float aa = clamp(fwidth(r), .004, .06);
        if (r > radius) discard;
        float bearing = atan(p.y, p.x + .00001);
        float sector = fract(bearing * 1.90986 + .5);
        float ticks = step(.1, sector);
        float dial = stripe(r - .788, .024, aa) * ticks;
        dial += stripe(r - .875, .037, aa) * step(.77, fract(sector * 4.));
        if (lift) {
          // The upper landing is due west of the pad.
          float v = p.x - abs(p.y)*.70;
          dial += (stripe(v+.4,.061,aa) + stripe(v+.10,.061,aa)) * (1.-smoothstep(.31,.35,abs(p.y)));
        } else {
          float v = p.x - .51 * p.y;
          dial += stripe(v + .105 * sign(p.y), .111, aa) * (1.-smoothstep(.41,.45,abs(p.y)));
        }
        float outer = stripe(r - radius + .062, .043, aa) * ticks;
        float wave = fract(r / radius - clock * .56);
        float energy = .22 * exp(-r * 1.3) + .09 * exp(-abs(r-.8)*7.);
        energy += .63 * dial + outer * mix(.19,.79,strength);
        energy += strength * (.25 * smoothstep(.79,1.,wave) + .21 * exp(-abs(radius-r)*2.));
        gl_FragColor = vec4(tint, min(1.,energy));
        #include <colorspace_fragment>
      }`
  })
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(site.radius*2, site.radius*2), material)
  ring.name = site.name + ' / field'
  ring.rotation.x = -Math.PI/2
  ring.position.set(site.x, .016, site.z)
  ring.userData.skipDeckReflection = true
  return ring
}

function motes(site, uniforms) {
  // Helical dust in the launch updraft, electrical flecks at the capacitor.
  // The seeds and geometry stay on the GPU throughout a round.
  const geo = new THREE.BufferGeometry()
  const seeds = []
  const lift = site.effect === 'lift'
  for (let i = 0; i < 76; i++) {
    const r = .2 + (i*37%73)/73
    seeds.push(r*Math.cos(i*2.4), i/76, r*Math.sin(i*2.4))
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3))
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.25)
  const material = new THREE.ShaderMaterial({
    uniforms: {...uniforms, lift:{value:lift}},
    transparent:true, depthWrite:false, toneMapped:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float clock;
      uniform bool lift;
      varying float opacity;
      void main() {
        float t = fract(position.y + clock * (lift ? .43 : 1.64));
        float a = t * (lift ? 1.9 : .62);
        vec2 orbit = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xz;
        vec3 p = vec3(orbit.x, lift ? 3.16*t : 1.13-1.08*t*t, orbit.y);
        if (!lift) p.xz = p.xz * (.13 + t*.66) + vec2(1.35 - .72*t, 0.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(20./max(.2,-mv.z), 1.4, 8.);
        opacity = .8 * sin(t*3.14159);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float opacity;
      void main() {
        vec2 d = gl_PointCoord - .5;
        gl_FragColor = vec4(tint, opacity * (1.-smoothstep(.02,.25,dot(d,d))));
        #include <colorspace_fragment>
      }`
  })
  const sparks = new THREE.Points(geo, material)
  sparks.name = site.name + ' / motes'
  sparks.position.set(site.x, 0, site.z)
  sparks.userData.skipDeckReflection = true
  return sparks
}

export function createPowerRig(scene, mapId) {
  const site = powerSites[mapId]
  if (!site) throw new RangeError('Unknown power site '+mapId)
  const display = terminal(site)
  const lamps = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false})
  const uniforms = {clock:{value:0}, strength:{value:0}, tint:{value:new THREE.Color()}}
  const field = projector(site, uniforms)
  const sparks = motes(site, uniforms)
  scene.add(cabinet(site, display.texture, lamps), field, sparks)
  const liveTint = site.effect === 'lift' ? '#69f6ff' : '#fe91f4'
  let previous
  function update(time, power) {
    const active = !!power?.active && power.remaining > 0
    const spent = !active && !!power?.used
    const seconds = active ? Math.ceil(power.remaining) : 0
    const frame = active ? seconds : spent ? -1 : 0
    // A late joiner sees the same countdown as the host. Rasterise just once
    // per displayed second, including the final transition and round reset.
    if (previous !== frame) {
      const tint = active ? liveTint : spent ? '#778892' : '#ffc572'
      display.paint(active, spent, seconds, tint)
      uniforms.tint.value.set(tint)
      field.visible = !spent
      sparks.visible = active
      previous = frame
    }
    uniforms.clock.value = time
    uniforms.strength.value = active ? 1 : 0
    const intensity = spent ? .18 : active && seconds <= 3 ? .8+.6*Math.cos(time*12) : 1+.18*Math.sin(time*3)
    lamps.color.copy(uniforms.tint.value).multiplyScalar(intensity)
  }
  update(0, null)
  return update
}
