// The hill stairs seen from the market: one hard white flood at the stair head, the rain in its
// beam, and the line of people climbing into it.
import * as T from 'three';
import * as L from '../lib.js';

const COLD = 0xcfe0ff;

/** head: where the flood hangs; aim: a point down the flight. */
export function createFlight(kit, group, { head, aim, time }) {
  const from = new T.Vector3(...head), to = new T.Vector3(...aim);
  const dir = to.clone().sub(from).normalize();
  const lamp = new T.SpotLight(COLD, 60, 14, .5, .35, 2);
  lamp.position.copy(from);
  lamp.target.position.copy(to);
  group.add(lamp, lamp.target);

  // the fitting itself, on an arm: a black drum with a white-hot face
  const fitting = new T.Group();
  fitting.position.copy(from).addScaledVector(dir, -.12);
  fitting.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir);
  const iron = kit.own(new T.MeshStandardMaterial({ color: 0x14120f, roughness: .5, metalness: .6 }));
  const drum = new T.Mesh(kit.own(new T.CylinderGeometry(.23, .15, .26, 20, 1, true).rotateX(Math.PI / 2)), iron);
  iron.side = T.DoubleSide;
  const face = new T.Mesh(kit.own(new T.CircleGeometry(.19, 24)),
    kit.own(new T.MeshBasicMaterial({ color: new T.Color(COLD).multiplyScalar(14), fog: false })));
  face.position.z = .09;
  const post = new T.Mesh(kit.own(new T.BoxGeometry(.07, .9, .07)), iron);
  post.position.set(0, .45, -.14);
  fitting.add(drum, face, post);
  group.add(fitting);

  // the beam: a soft ribbon down the axis, turned to the eye, so it has no edge anywhere
  const SPAN = 5.8;
  const air = kit.own(new T.ShaderMaterial({
    name: 'beam', transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { time, tone: { value: new T.Color(COLD) }, head: { value: from }, axis: { value: dir }, span: { value: SPAN } },
    vertexShader: `uniform vec3 head, axis; uniform float span; varying float vAcross, vAlong; varying vec3 vAt;
      void main(){
        vAlong = uv.y; vAcross = uv.x * 2. - 1.;
        vec3 p = head + axis * (uv.y * span - .15);
        vec3 side = cross(axis, normalize(cameraPosition - p));
        p += side / max(length(side), .2) * vAcross * (.2 + uv.y * span * .42);
        vAt = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying float vAcross, vAlong; varying vec3 vAt; uniform float time; uniform vec3 tone;
      void main(){
        float core = exp(-vAcross * vAcross * 5.);
        float fade = pow(max(1. - vAlong, 0.), 1.5) * smoothstep(0., .05, vAlong); // MSAA can carry vAlong past 1: NaN, drawn black
        float drift = .8 + .2 * sin(vAt.x * 5. + vAt.y * 3. - time * .9) * sin(vAt.z * 4. + vAt.x * 2. + time * .6);
        gl_FragColor = vec4(tone * core * fade * drift * .17, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  const beam = new T.Mesh(kit.own(new T.PlaneGeometry(1, 1, 1, 24)), air);
  beam.frustumCulled = false;
  group.add(beam);

  // rain blown in under the roof, seen only where the beam has it
  const DROPS = 420, r = L.rng(5);
  const seeds = new Float32Array(DROPS * 12);
  const side = new T.Vector3(1, 0, 0), up = new T.Vector3().crossVectors(dir, side).normalize();
  for (let i = 0; i < DROPS; i++) {
    const along = .2 + r() * 4.6, spread = Math.tan(.36) * along * Math.sqrt(r()), a = r() * Math.PI * 2;
    const p = from.clone().addScaledVector(dir, along).addScaledVector(side, Math.cos(a) * spread).addScaledVector(up, Math.sin(a) * spread);
    const bright = Math.max(0, 1 - along / 4.4), phase = r();
    seeds.set([p.x, p.y, p.z, phase, bright, 0, p.x, p.y, p.z, phase, bright, 1], i * 12);
  }
  const drops = kit.own(new T.BufferGeometry());
  const buffer = new T.InterleavedBuffer(seeds, 6);
  drops.setAttribute('position', new T.InterleavedBufferAttribute(buffer, 3, 0));
  drops.setAttribute('seed', new T.InterleavedBufferAttribute(buffer, 3, 3));
  const rain = new T.LineSegments(drops, kit.own(new T.ShaderMaterial({
    name: 'beamrain', transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { time, tone: { value: new T.Color(COLD) } },
    vertexShader: `attribute vec3 seed; uniform float time; varying float vGlow;
      void main(){ float fall = fract(seed.x + time * 1.5);
        vec3 p = position + vec3(-.05, -1.1, .1) * (fall - .5) + vec3(.008, .13, -.012) * seed.z;
        vGlow = seed.y * sin(fall * 3.14159) * (1. - seed.z * .7);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `varying float vGlow; uniform vec3 tone;
      void main(){ gl_FragColor = vec4(tone * vGlow * .28, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })));
  rain.frustumCulled = false;
  group.add(rain);
  for (const o of [drum, face, post, beam, rain]) o.raycast = () => {};
  const parts = [lamp, fitting, beam, rain];
  return { lamp, show(on) { parts.forEach(o => { o.visible = on; }); } };
}
