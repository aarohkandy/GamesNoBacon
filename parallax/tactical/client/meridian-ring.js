// Aphelion, standing in the sea behind Port Meridian. Black until the great lamp finds the Morrow,
// then it answers: ninety segments light from the sea up to its crown. Coordinates are the harbour's.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE } from './meridian-stone.js'

export const RING = 230, RING_AT = Object.freeze([-85, 6, -420])

// How far up the arch a point is (0 at the sea, 1 at the crown), in 45 steps a side, and whether it is lit.
export const ARCH = `
float archStep(vec2 q){ float a=atan(q.y,q.x); return floor(clamp(1.-abs(a-1.5708)/1.5708, 0., .999)*45.)/45.; }`

function lattice() {
  const parts = [], from = -.3, to = Math.PI + .3
  const arc = (radius, tube, z, sides = 6) => parts.push(new THREE.TorusGeometry(radius, tube, sides, 240, to - from).rotateZ(from).translate(0, 0, z))
  arc(RING, 2.6, 0, 8)
  arc(RING - 17, 1.3, 0)
  arc(RING - 8.5, .5, 4, 4)
  const bar = (a, b, thick) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    parts.push(new THREE.BoxGeometry(thick, Math.hypot(dx, dy), thick).rotateZ(Math.atan2(-dx, dy)).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0))
  }
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]
  for (let i = -8; i <= 98; i++) {
    const a = i / 90 * Math.PI, b = (i + 1) / 90 * Math.PI
    bar(at(a, RING - 17), at(a, RING), 1.1)
    bar(at(a, RING - 17), at(b, RING), .6)
    // A housing every fifth bay, so the circle has a rhythm and a scale.
    if (i % 5 === 0) parts.push(new THREE.BoxGeometry(8, 7, 9).rotateZ(a).translate(Math.cos(a) * (RING + 1), Math.sin(a) * (RING + 1), 0))
  }
  const merged = mergeGeometries(parts.map(g => g.toNonIndexed()), false)
  for (const g of parts) g.dispose()
  return merged
}

/** @param {{dawn:{value:number},clock:{value:number},haze:{value:THREE.Color},flash:{value:number}}} shared */
export function createRing(shared) {
  const uniforms = { dawn: shared.dawn, clock: shared.clock, haze: shared.haze, flash: shared.flash, ringLit: { value: 0 } }
  const body = new THREE.Mesh(lattice(), new THREE.ShaderMaterial({
    uniforms, fog: false,
    vertexShader: 'varying vec3 p, n; void main(){ p=position; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float dawn, clock, ringLit, flash; uniform vec3 haze; varying vec3 p, n;
      ${NOISE}
      ${ARCH}
      void main(){
        float a=atan(p.y,p.x), out_=length(p.xy);
        vec3 radial=vec3(p.xy/out_,0.), m=normalize(n);
        // Unlit it is a black shape with a thin cold edge where the sky catches its back.
        vec3 c=mix(haze*.55, vec3(.012,.008,.014), dawn) + vec3(.022,.032,.055)*pow(max(dot(m,radial),0.),3.)*(1.-dawn*.6);
        float order=archStep(p.xy);
        float on=smoothstep(order, order+.015, ringLit*1.04-.012);
        float front=exp(-pow((ringLit*1.04-.02-order)*28.,2.))*step(.001,ringLit)*step(ringLit,.999);
        float bay=fract(a/3.14159*90.);
        float pane=step(.22,bay)*step(bay,.8)*step(.3,mHash(vec2(floor(a*520.), floor(out_*.45))));
        float own=.6+.4*mHash(vec2(floor(a/3.14159*90.), floor(out_/8.)));
        float face=max(m.z,0.);
        vec3 gold=vec3(1.,.55,.18)*own*(mix(.34,.6,dawn)+face*.3+pane*mix(2.4,.7,dawn)) + vec3(1.,.82,.5)*front*3.;
        c += gold*on*mix(1.,.65,dawn);
        // A throw runs round the whole circle, lit or not.
        c += vec3(1.,.55,.2)*flash*(.22 + .5*pane + .6*pow(max(dot(m,radial),0.),2.));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  body.name = 'Meridian / ring'
  // The air round it: a soft warmth that only the lit segments have.
  const halo = new THREE.Mesh(new THREE.RingGeometry(RING - 62, RING + 45, 180, 6, -.3, Math.PI + .6), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform float dawn, ringLit; varying vec3 p;
      ${ARCH}
      void main(){
        float d=length(p.xy)-${(RING - 6).toFixed(1)};
        float on=smoothstep(-.03,.05, ringLit-archStep(p.xy));
        float glow=(exp(-d*d/160.)*.2+exp(-d*d/1400.)*.055)*smoothstep(45.,20.,d)*smoothstep(-56.,-30.,d);
        gl_FragColor=vec4(vec3(1.,.5,.2)*glow*on*mix(1.,.35,dawn),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  halo.name = 'Meridian / ring halo'
  const group = new THREE.Group()
  group.name = 'Meridian / aphelion'
  group.position.set(RING_AT[0], RING_AT[1], RING_AT[2])
  body.frustumCulled = halo.frustumCulled = false
  group.add(body, halo)
  return { group, lit: uniforms.ringLit }
}
