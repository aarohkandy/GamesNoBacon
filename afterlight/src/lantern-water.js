import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createLantern } from './lantern-model.js';
import { ready } from './film/ready.js';

// The choice over her mother's lantern: the lantern lit, black water under it, nothing else.
// It covers the film while she decides and clears when she has (film.css), so the face comes through.
const LINE = .36; // the waterline, from the bottom of the frame

const water = {
  uniforms:{map:{value:null}, time:{value:0}, aspect:{value:2.39}, lamp:{value:new T.Vector2(.5, .6)}, power:{value:1}},
  vertexShader:'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader:`
    varying vec2 vUv;
    uniform sampler2D map;
    uniform float time, aspect, power;
    uniform vec2 lamp;
    float halo(vec2 p, vec2 at, vec2 size) { vec2 d = (p - at) * vec2(aspect, 1.) / size; return exp(-dot(d, d)); }
    void main() {
      vec2 p = vUv;
      float d = ${LINE} - p.y;
      vec3 color;
      if (d < 0.) {
        color = texture2D(map, p).rgb;
        color += vec3(1., .42, .09) * power * (.016 * halo(p, lamp, vec2(.34)) + .05 * halo(p, lamp, vec2(.11)));
      } else {
        // slow swell, finer chop further down the picture (nearer the eye)
        float near = smoothstep(0., .34, d);
        float swell = sin(d * 62. - time * 1.3 + 2. * sin(p.x * 11. + time * .4));
        float chop = sin(d * 190. - time * 2.4 + 3. * sin(p.x * 37. - time * .6 + d * 40.));
        float shift = (swell * .007 + chop * .0028) * (.12 + near * 1.5);
        vec2 q = vec2(p.x + shift, ${LINE} + d * .94 + shift * .5);
        color = texture2D(map, q).rgb * mix(.5, .2, near);
        color += vec3(1., .42, .09) * power * .012 * halo(q, lamp, vec2(.22, .3));
        // the flame broken into strokes on the surface
        float column = halo(vec2(p.x + shift * 2., .5), vec2(lamp.x, .5), vec2(.035 + d * .34, 1.));
        float stroke = pow(max(0., sin(d * 420. / (1. + d * 5.) - time * 1.8 + 2.4 * sin(p.x * 46. + d * 23. + time * .5))), 14.);
        color += vec3(1.1, .5, .13) * power * column * stroke * exp(-d * 6.) * .34;
      }
      vec2 v = (p - vec2(.5, .55)) * vec2(1.25, 1.1);
      color *= 1. - smoothstep(.24, .7, length(v));
      gl_FragColor = vec4(color, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 190.;
    }`,
};

export function mountLanternWater(screen, /** @type {{quality?:string, motion?:any, held?:() => number}} */ {quality = 'high', motion = true, held = () => 0} = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'lantern-water';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'});
  } catch (error) {
    console.warn('Afterlight lantern water unavailable', error); // the film behind still carries the choice
    return {destroy() {}, setPaused() {}};
  }
  screen.prepend(canvas);
  renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 1);
  const scene = new T.Scene();
  const room = new RoomEnvironment();
  let sky;
  scene.environmentIntensity = .07;
  const lantern = createLantern({quality});
  // the metal and glass only: the flame's halo sprites reach below the base
  const box = new T.Box3();
  lantern.group.updateMatrixWorld(true);
  lantern.group.traverse((/** @type {any} */ o) => { if (o.isMesh && o.name !== 'Living flame') box.expandByObject(o); });
  const size = box.getSize(new T.Vector3());
  const scale = 1 / size.y;
  lantern.group.scale.setScalar(scale);
  lantern.group.position.y = -box.min.y * scale + .012;
  scene.add(lantern.group);
  // its own flame spilling on the brass from one side, and a little cold sky on the other edge
  const spill = new T.PointLight(0xffa452, 1.1, 2.4, 2);
  spill.position.set(-.52, .5, .42);
  const night = new T.DirectionalLight(0x3a5a78, 1.5);
  night.position.set(2.5, 1.4, -1.6);
  scene.add(spill, night);

  const camera = new T.PerspectiveCamera(14, 2.39, .1, 40);
  const height = 1.96, middle = height * (.5 - LINE);
  camera.position.set(0, middle, height / 2 / Math.tan(T.MathUtils.degToRad(7)));
  const target = new T.WebGLRenderTarget(2, 2, {type:T.HalfFloatType, samples:4});
  const material = new T.ShaderMaterial({...water, uniforms:T.UniformsUtils.clone(water.uniforms)});
  material.uniforms.map.value = target.texture;
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const flat = new T.Scene();
  flat.add(quad);
  const wick = new T.Vector3(0, -.549, 0), at = new T.Vector3();

  let frame = 0, last = 0, time = 0, paused = false, closed = false, width = 0, tall = 0;
  function draw(now) {
    if (closed) return;
    frame = requestAnimationFrame(draw);
    if (last && now - last < 32) return;
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    if (!paused && motion && !canvas.closest('[inert]')) time += dt;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== tall) {
      width = w;
      tall = h;
      const k = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1);
      renderer.setSize(Math.round(w * k), Math.round(h * k), false);
      target.setSize(Math.round(w * k), Math.round(h * k));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      material.uniforms.aspect.value = w / h;
    }
    lantern.update(time);
    // a finger on a choice and the flame stands up
    const up = held();
    const power = (1 + .05 * Math.sin(time * 9.2) + .03 * Math.sin(time * 5.9)) * (1 + .3 * up);
    spill.intensity = 1.1 * power;
    lantern.group.rotation.y = .42 + Math.sin(time * .33) * .03;
    lantern.group.rotation.z = Math.sin(time * .71) * .008;
    lantern.group.updateMatrixWorld();
    lantern.group.localToWorld(at.copy(wick)).project(camera);
    material.uniforms.lamp.value.set((at.x + 1) / 2, (at.y + 1) / 2);
    material.uniforms.time.value = time;
    material.uniforms.power.value = power;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(flat, camera);
    if (!canvas.dataset.ready) canvas.style.animationName = canvas.style.opacity = '';
    canvas.dataset.ready = 'true';
  }
  // Its programs are linked before anything is drawn: the film behind carries the choice until then. Unseen
  // until its first frame, or its fade-in would bring a black rectangle over that film.
  canvas.style.animationName = 'none';
  canvas.style.opacity = '0';
  (async () => {
    await ready(renderer, room, camera);
    if (closed) return;
    const pmrem = new T.PMREMGenerator(renderer);
    sky = pmrem.fromScene(room, .04);
    pmrem.dispose();
    room.dispose();
    scene.environment = sky.texture;
    await ready(renderer, scene, camera);
    await ready(renderer, flat, camera, null, null);
    if (!closed) frame = requestAnimationFrame(draw);
  })().catch(error => console.warn('Afterlight lantern water', error));

  return {
    setPaused(value) { paused = value; },
    destroy() {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(frame);
      lantern.dispose();
      sky?.dispose();
      target.dispose();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
