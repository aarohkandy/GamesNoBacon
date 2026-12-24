import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { icon } from '../ui.js';

const RAD = Math.PI / 180;
const RANGE = 65;
const LAMP_PITCH = Math.atan2(3.9 - 5, RANGE) / RAD;
const HALF_ANGLE = 5.7 * RAD;
const clamp = T.MathUtils.clamp;

import { landingSignals } from '../story/channels.js';
export { landingSignals };

export function landingPoint(bearing, pitch = LAMP_PITCH, out = new T.Vector3()) {
  return out.set(RANGE * Math.sin(bearing * RAD), 5 + RANGE * Math.tan(pitch * RAD), -RANGE * Math.cos(bearing * RAD));
}

// A passing beam must not answer a call. The requested bearing and the physical
// lamp both have to settle, so crossing the middle site never selects it.
export class LandingSweep {
  yaw = -17;
  pitch = -.5;
  target = this.yaw;
  pitchTarget = this.pitch;
  active = -1;
  pending = -1;
  progress = 0;
  heard = new Set();
  paused = false;
  done = false;

  constructor(motion = true) { this.motion = motion; }
  get available() { return !this.done && !this.paused; }

  aim(yaw, pitch, snap = false) {
    if (!this.available) return;
    this.cancel();
    const magnet = snap && landingSignals.find(s => Math.hypot(s.bearing - yaw, pitch - LAMP_PITCH) <= 7.5);
    this.target = magnet ? magnet.bearing : clamp(yaw, -51, 51);
    this.pitchTarget = magnet ? LAMP_PITCH : clamp(pitch, -13, 12);
    if (this.active >= 0 && Math.hypot(this.target - landingSignals[this.active].bearing, this.pitchTarget - LAMP_PITCH) > 4.6) {
      this.active = -1;
      this.progress = 0;
    }
  }

  focus(index) { this.aim(landingSignals[index].bearing, LAMP_PITCH); }

  adjacent(step) {
    if (step !== 1 && step !== -1) throw new RangeError('Direction must be 1 or −1');
    const last = landingSignals.length - 1;
    for (let i = step > 0 ? 0 : last; i >= 0 && i <= last; i += step) {
      if ((landingSignals[i].bearing - this.target) * step > 1) {
        this.focus(i);
        return;
      }
    }
    this.focus(step > 0 ? last : 0);
  }

  next() {
    const first = landingSignals.findIndex((_, i) => !this.heard.has(i));
    this.focus(first < 0 ? 1 : first);
  }

  update(dt) {
    if (!this.available) return -1;
    const ease = this.motion ? 1 - Math.exp(-dt * 8.3) : 1;
    this.yaw += (this.target - this.yaw) * ease;
    this.pitch += (this.pitchTarget - this.pitch) * ease;
    const at = landingSignals.findIndex(s =>
      Math.hypot(s.bearing - this.yaw, this.pitch - LAMP_PITCH) < 4.6 &&
      Math.hypot(s.bearing - this.target, this.pitchTarget - LAMP_PITCH) <= 4.6);
    if (at !== this.active) {
      this.active = at;
      this.progress = 0;
    }
    if (at < 0) return -1;
    if (this.heard.has(at)) {
      this.progress = 1;
      return -1;
    }
    this.progress = Math.min(1, this.progress + dt / .49);
    if (this.progress < 1) return -1;
    this.heard.add(at);
    return at;
  }

  prepare() {
    if (!this.available || this.heard.size < landingSignals.length || this.active < 0) return false;
    this.pending = this.active;
    return true;
  }

  cancel() { this.pending = -1; }

  confirm() {
    if (!this.available || this.pending < 0 || this.pending !== this.active) return null;
    this.done = true;
    return landingSignals[this.active].id;
  }
}

// A cast brass and enamel signal lamp. All static parts sharing a finish are
// batched, including the retaining clips, knurled focuser and pressure screws.
function patina(size) {
  const bytes = new Uint8Array(size * size * 4);
  let seed = 59701;
  const noise = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) >>> 8) / 16777216;
  for (let y = 0; y < size; y++) {
    const turned = noise() * 15;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const u = x / size * Math.PI * 2;
      const v = y / size * Math.PI * 2;
      const oxidized = Math.max(0, Math.sin(4 * u + Math.sin(v * 8)) * Math.cos(5 * v + Math.cos(u * 9)) + noise() * .48 - .59);
      const brass = 199 + turned + noise() * 40 - (noise() < .018 ? 101 : 0);
      bytes[i] = brass - 148 * oxidized;
      bytes[i + 1] = brass * .731 - 62 * oxidized;
      bytes[i + 2] = brass * .422 + 16 * oxidized;
      bytes[i + 3] = 255;
    }
  }
  for (let j = 0; j < size; j++) {
    const x = Math.floor(noise() * size), y = Math.floor(noise() * size);
    const n = 1 + Math.floor(noise() ** 3 * size * .2);
    const slope = noise() - .5;
    for (let k = 0; k <= n; k++) {
      const i = ((Math.round(y + k * slope + size) % size) * size + (x + k) % size) * 4;
      bytes[i] = 249; bytes[i + 1] = 201; bytes[i + 2] = 133;
    }
  }
  const texture = new T.DataTexture(bytes, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.colorSpace = T.SRGBColorSpace;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function compassFace() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const c = canvas.getContext('2d');
  c.translate(192, 192);
  const paper = c.createRadialGradient(0, 0, 24, 0, 0, 196);
  paper.addColorStop(0, '#fed991');
  paper.addColorStop(.78, '#d48e3f');
  paper.addColorStop(1, '#653619');
  c.fillStyle = paper;
  c.fillRect(-192, -192, 384, 384);
  c.fillStyle = '#271c13';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let step = -26; step <= 26; step++) {
    c.save();
    c.rotate(step * Math.PI / 36);
    c.fillRect(-1.8, -173, 3.6, step % 5 ? 11 : 24);
    if (step % 10 === 0) {
      c.font = 'bold 29px Georgia';
      c.fillText(step === 0 ? 'N' : String(Math.abs(step * 2)), 0, -119);
    }
    c.restore();
  }
  c.font = 'bold 29px Georgia';
  c.fillText('QUINCE', 0, 73);
  c.font = '19px monospace';
  c.fillText('No. 09', 0, 104);
  c.strokeStyle = '#78441d';
  c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, 178, 0, Math.PI * 2); c.stroke();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function lantern(high, resources) {
  const body = new T.Group();
  const segments = high ? 64 : 40;
  const worn = patina(high ? 256 : 128);
  const dial = compassFace();
  resources.push(worn, dial);
  const brass = new T.MeshStandardMaterial({ map:worn, bumpMap:worn, bumpScale:.00021,
    metalness:.74, roughness:.33, envMapIntensity:1.3 });
  const enamel = new T.MeshStandardMaterial({ color:0x193437, metalness:.61, roughness:.38,
    bumpMap:worn, bumpScale:.00023 });
  const trim = new T.MeshStandardMaterial({ color:0xd39243, metalness:.89, roughness:.23, envMapIntensity:1.45 });
  const black = new T.MeshStandardMaterial({ color:0x100f0b, metalness:.34, roughness:.67 });
  const hot = new T.MeshBasicMaterial({ color:0xffca69, toneMapped:false });
  const batches = new Map();
  function add(material, geometry, x = 0, y = 0, z = 0) {
    if (!batches.has(material)) batches.set(material, []);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    batches.get(material).push(g.translate(x, y, z));
    if (g !== geometry) geometry.dispose();
  }
  const disc = (material, r, d, z, x = 0, y = 0, n = segments) =>
    add(material, new T.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2), x, y, z);
  const rim = (material, r, thickness, z) =>
    add(material, new T.TorusGeometry(r, thickness, 7, segments), 0, 0, z);
  const box = (material, w, h, d, x, y, z, roll = 0) =>
    add(material, new T.BoxGeometry(w,h,d).rotateZ(roll), x,y,z);
  // The flared nose and the domed rear of the drum are spun on the same axis.
  const profile = [[.196,-.252],[.2,-.23],[.197,-.195],[.17,-.126],[.166,-.11],
    [.166,.122],[.168,.142],[.159,.166],[.142,.188],[.105,.207],[.01,.211]];
  add(enamel, new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), segments).rotateX(Math.PI/2));
  for (const [r, z, d] of [[.204,-.248,.022],[.195,-.20,.018],[.174,-.11,.032],[.174,.124,.034],[.159,.164,.015]]) {
    disc(brass, r, d, z);
    rim(trim, r, .0034, z + d/2);
  }
  disc(hot, .186, .005, -.261);
  rim(hot, .199, .0031, -.231);
  for (let k = 0; k < 6; k++) {
    rim(k % 2 ? brass : black, .166, .0044, -.046 + k * .016);
  }
  // Brass doors, yoke bosses and a thick baked-enamel carrying handle.
  for (const sign of [-1,1]) {
    box(brass, .035,.081,.071,.175 * sign,0,.012);
    add(trim, new T.CylinderGeometry(.047,.047,.073,24).rotateZ(Math.PI/2),.201*sign,0,.012);
    box(enamel,.025,.27,.052,.218*sign,-.117,.011);
    box(brass,.028,.214,.028,.218*sign,-.127,.032);
    add(black,new T.CylinderGeometry(.033,.033,.032,21).rotateZ(Math.PI/2),.251*sign,0,.012);
    add(trim,new T.CylinderGeometry(.022,.022,.011,12).rotateZ(Math.PI/2),.271*sign,0,.012);
    box(brass,.04,.021,.032,0,.173,.117*sign);
  }
  add(brass,new T.CylinderGeometry(.053,.06,.36,24),0,-.43,.015);
  box(enamel,.45,.05,.057,0,-.255,.012);
  const handle = new T.CatmullRomCurve3([
    new T.Vector3(0,.172,.118), new T.Vector3(0,.216,.097), new T.Vector3(0,.218,0),
    new T.Vector3(0,.216,-.097), new T.Vector3(0,.172,-.118),
  ]);
  add(trim, new T.TubeGeometry(handle,24,.011,8,false));
  add(black,new T.CylinderGeometry(.016,.016,.13,14).rotateX(Math.PI/2),0,.218,0);
  for (let k = 0; k < 12; k++) {
    const a = (k + .5) * Math.PI / 6;
    const x = Math.cos(a), y = Math.sin(a);
    box(brass,.018,.024,.058,.166*x,.166*y,.137,a);
    disc(trim,.006,.013,.171,.164*x,.164*y,6);
    disc(brass,.008,.01,.194,.133*x,.133*y,8);
    box(black,.011,.0016,.003,.133*x,.133*y,.2,a+.42);
  }
  for (let side = 0; side < 2; side++) {
    for (let k = 0; k < 6; k++) {
      const x = side ? .101 : -.101;
      box(black,.027,.006,.009,x,.041 - k*.016,.201);
      box(trim,.03,.002,.011,x,.045 - k*.016,.201);
    }
  }
  disc(brass,.086,.034,.216);
  rim(black,.076,.005,.234);
  rim(trim,.081,.004,.235);
  const face = new T.MeshBasicMaterial({ map:dial, color:0xe4cfaf, toneMapped:false });
  add(face,new T.CircleGeometry(.074,segments),0,0,.236);
  disc(trim,.010,.008,.247);
  for (const [material, geometries] of batches) {
    const geo = mergeGeometries(geometries);
    for (const g of geometries) g.dispose();
    resources.push(geo,material);
    body.add(new T.Mesh(geo,material));
  }
  const needleMat = new T.MeshBasicMaterial({ color:0x902109, toneMapped:false });
  const needleGeo = new T.ConeGeometry(.0054,.084,4).translate(0,.022,0);
  const needle = new T.Mesh(needleGeo,needleMat);
  needle.position.z = .242;
  body.add(needle);
  resources.push(needleGeo,needleMat);
  return {body,needle};
}

// Rasterize the cone's near wall, then integrate scattering only over the
// part of the view ray inside the cone. Short rays at the edges stay faint.
// The actual surface illumination is provided by the matching spot below.
function hazeBeam(high, resources) {
  const radius = .18, slope = Math.tan(HALF_ANGLE);
  const geometry = new T.CylinderGeometry(radius + slope * RANGE, radius, RANGE, 48, 1, false)
    .translate(0,RANGE * .5,0).rotateX(-Math.PI * .5);
  const uniforms = {
    drift: { value: 0 },
    slope: { value: slope },
    lengthM: { value: RANGE },
    aperture: { value: radius },
  };
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, toneMapped:false,
    uniforms, defines:{ STEPS:high ? 11 : 7 },
    vertexShader:`
      varying vec3 entry, eye;
      void main(){
        entry = position;
        // Derive local eye position on each draw. The sea's reflection pass
        // uses a different camera on the other side of the waterline.
        eye = (cameraPosition-modelMatrix[3].xyz) * mat3(modelMatrix);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 entry, eye;
      uniform float drift, slope, lengthM, aperture;
      void main(){
        vec3 ray = normalize(entry - eye);
        if (ray.z >= -.0001) discard;
        float r = aperture - slope * entry.z;
        float k = slope * ray.z;
        float a = dot(ray.xy,ray.xy) - k*k;
        float b = dot(ray.xy,entry.xy) + r*k;
        float c = dot(entry.xy,entry.xy) - r*r;
        float dist = max(0., (lengthM + entry.z) / -ray.z);
        if(a > .00001) dist = min(dist, max(0.,(-b+sqrt(max(0.,b*b-a*c)))/a));
        float energy = 0.;
        float stepSize = 1./float(STEPS);
        for (int i = 0; i < STEPS; i++) {
          float t = (float(i) + .5) * stepSize;
          vec3 p = entry + ray * (t*t*dist);
          float wide = max(.05, aperture - p.z*slope);
          float density = max(0.,1. - dot(p.xy,p.xy)/(wide*wide));
          float mist = .93 + .07 * sin(dot(p,vec3(2.3,1.76,.31)) + drift);
          energy += density * density * mist * 2. * t / (1. - p.z*.198);
        }
        float amount = 1. - exp(-energy*dist*stepSize*.245);
        gl_FragColor = vec4(vec3(1.,.821,.505),amount*.41);
      }`,
  });
  const mesh = new T.Mesh(geometry,material);
  mesh.renderOrder = 5;
  resources.push(geometry,material);
  return {mesh, uniforms};
}

function flareTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const bloom = ctx.createRadialGradient(64,64,0,64,64,64);
  for (const [radius,a] of [[0,1],[.048,.97],[.108,.62],[.23,.3],[.57,.062],[1,0]]) {
    bloom.addColorStop(radius,'rgba(255,255,255,' + a + ')');
  }
  ctx.fillStyle = bloom;
  ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

function distressLights(group, resources) {
  const map = flareTexture();
  const frame = new T.MeshStandardMaterial({color:0x6f4931, metalness:.63, roughness:.5});
  const glass = new T.MeshBasicMaterial({color:0xfff4ce, fog:false, toneMapped:false});
  const lens = new T.CylinderGeometry(.135,.135,.42,12);
  const cap = new T.CylinderGeometry(.11,.244,.143,12);
  const base = new T.CylinderGeometry(.21,.135,.21,12);
  resources.push(map,frame,glass,lens,cap,base);
  return landingSignals.map(({bearing}, index) => {
    const origin = landingPoint(bearing);
    const device = new T.Group();
    device.position.copy(origin);
    device.rotation.y = -bearing * RAD;
    group.add(device);
    const hat = new T.Mesh(cap,frame);
    hat.position.y = .28;
    const foot = new T.Mesh(base,frame);
    foot.position.y = -.315;
    device.add(hat,foot,new T.Mesh(lens,glass));
    function sprite() {
      const material = new T.SpriteMaterial({color:0xff8027, map, transparent:true,
        fog:false, toneMapped:false, depthWrite:false, blending:T.AdditiveBlending});
      resources.push(material);
      const glow = new T.Sprite(material);
      glow.renderOrder = 6;
      glow.position.z = .23;
      device.add(glow);
      return glow;
    }
    const bloom = sprite(), streak = sprite();
    const projected = new T.Vector3();
    return {
      projected,
      update(t, camera, heard, reduced) {
        projected.copy(origin).project(camera);
        // A double flash, offset by berth. The return signal is steady.
        const cycle = (t * .56 + index * .286) % 1;
        const flash = reduced ? .78 : Math.max(0, Math.cos((cycle-.19)*Math.PI*2.45)) ** 8;
        const pulse = heard ? .54 : .49 + .51 * flash;
        bloom.scale.setScalar(4 + 3.4 * pulse);
        streak.scale.set(10 * pulse,.31 * pulse,1);
        bloom.material.opacity = pulse;
        streak.material.opacity = .78 * pulse;
        bloom.material.color.setHex(heard ? 0xffc779 : 0xff641b);
        streak.material.color.setHex(heard ? 0xffdd99 : 0xff9238);
      },
    };
  });
}

function createRig(scene, camera, high) {
  const resources = [];
  const group = new T.Group();
  group.name = 'Quince • searchlight';
  scene.add(group);
  const {body, needle} = lantern(high,resources);
  const pin = new T.Object3D();
  const spot = new T.SpotLight(0xffdca1, 31800, 156, HALF_ANGLE, .62, 2);
  spot.position.set(0,0,-.272);
  spot.target = pin;
  body.add(spot);
  const pool = new T.PointLight(0xffb366,.65,1.22,2);
  const fill = new T.PointLight(0x94cee4,.46,1.38,2);
  const beam = hazeBeam(high,resources);
  const beacons = distressLights(group,resources);
  group.add(body,pin,beam.mesh,pool,fill);
  const look = new T.Matrix4();
  const horizon = new T.Vector3(0,1,0);
  const scaled = new T.Vector3();
  const point = new T.Vector3();
  const beamPixel = new T.Vector3();
  return {
    beacons, beamPixel,
    update(t, sweep, reduced) {
      const portrait = camera.aspect < 1.02;
      const roll = reduced ? 0 : Math.sin(t * .87) * .0051 + Math.sin(t * 1.7) * .0017;
      const heave = reduced ? 0 : Math.sin(t * 1.39) * .029 + Math.sin(t * 2.4) * .009;
      const lag = reduced ? 0 : clamp((sweep.target - sweep.yaw) * .15,-5.7,5.7);
      const bearing = sweep.yaw - lag;
      const pitch = sweep.pitch * .75 - (portrait ? 6.4 : 2.8);
      camera.position.set(0,5 + heave,0);
      camera.rotation.set(pitch*RAD - heave*.026, -bearing*RAD, roll, 'YXZ');
      camera.updateMatrixWorld();
      landingPoint(sweep.yaw,sweep.pitch,point);
      beamPixel.copy(point).project(camera);
      pin.position.copy(point);
      const size = portrait ? clamp(camera.aspect * .86,.44,.8) : 1;
      body.scale.setScalar(size);
      scaled.set(Math.min(.64, camera.aspect * .255), portrait ? -.105 : -.303, -1.24);
      body.position.copy(scaled).applyMatrix4(camera.matrixWorld);
      body.quaternion.setFromRotationMatrix(look.lookAt(body.position,point,horizon));
      body.rotateZ(roll);
      needle.rotation.z = -sweep.yaw * RAD * 2.5;
      pool.position.copy(scaled).add(tempWarm).applyMatrix4(camera.matrixWorld);
      fill.position.copy(scaled).add(tempCool).applyMatrix4(camera.matrixWorld);
      spot.intensity = 31800 * (reduced ? 1 : 1 + .018*Math.sin(t*19) + .012*Math.cos(t*27));
      body.updateWorldMatrix(true,true);
      spot.getWorldPosition(beam.mesh.position);
      beam.mesh.quaternion.copy(body.quaternion);
      beam.uniforms.drift.value = reduced ? 0 : t * .58;
      beacons.forEach((beacon,i) => beacon.update(t,camera,sweep.heard.has(i),reduced));
    },
    dispose() {
      group.removeFromParent();
      for (const resource of resources) resource.dispose();
      spot.dispose();
      pool.dispose();
      fill.dispose();
    },
  };
}

const tempWarm = new T.Vector3(-.29,.22,.42);
const tempCool = new T.Vector3(.39,.29,.06);

const bearingLabel = degrees => String((Math.round(degrees) + 360) % 360).padStart(3,'0') + '°';

function makeOverlay(container) {
  const ui = document.createElement('section');
  ui.className = 'searchlight';
  ui.setAttribute('aria-label','Searchlight on Sil’s boat');
  ui.innerHTML = `
    <nav class="sweep-index" aria-label="Aim the searchlight">
      <div class="sweep-course" aria-hidden="true"><i></i><span></span></div>
      ${landingSignals.map((s,i) => `<button data-signal="${s.id}" aria-label="Aim at signal ${i+1}, bearing ${bearingLabel(s.bearing)}">
        <b>${i+1}</b><span>${bearingLabel(s.bearing)}</span>
      </button>`).join('')}
    </nav>
    <div class="sweep-targets" aria-hidden="true">
      ${landingSignals.map((s,i) => `<button data-flare="${s.id}" tabindex="-1"><span>${i+1}</span><i></i></button>`).join('')}
      <svg class="sweep-ring" viewBox="0 0 68 68" fill="none" stroke="currentColor">
        <path d="M34 2v9M34 57v9M2 34h9M57 34h9"/>
        <circle cx="34" cy="34" r="27" opacity=".43" stroke-dasharray="16 5.2"/>
        <circle cx="34" cy="34" r="27" pathLength="1" transform="rotate(-90 34 34)" stroke-width="2.5" stroke-dasharray="1" stroke-dashoffset="1"/>
      </svg>
    </div>
    <section class="sweep-copy">
      <div role="status" aria-atomic="true">
        <div class="eyebrow"><span class="sweep-count"></span><span class="sweep-caller"></span></div>
        <h2></h2><p></p>
      </div>
      <div class="sweep-actions">
        <button class="action" data-light-action="next"><span>Aim at first flare</span> ${icon('arrow')}</button>
        <button class="action" data-light-action="choose" hidden>Choose this landing ${icon('arrow')}</button>
        <button class="action" data-light-action="confirm" hidden>Set course ${icon('arrow')}</button>
        <button class="text-link" data-light-action="cancel" hidden>Look again</button>
      </div>
      <div class="sweep-help">Drag to aim <i></i> Tap a flare <i></i> ← → or 1 – 3</div>
    </section>`;
  container.append(ui);
  const q = selector => /** @type {HTMLElement} */ (ui.querySelector(selector));
  const scale = q('.sweep-course');
  const bearing = q('.sweep-course span');
  const ring = q('.sweep-ring');
  const arc = q('.sweep-ring circle:last-child');
  const copy = q('.sweep-copy');
  const caller = q('.sweep-caller'), count = q('.sweep-count');
  const title = q('h2'), plea = q('p');
  const controls = ['next','choose','confirm','cancel'].map(name => q('[data-light-action="' + name + '"]'));
  const stations = landingSignals.map(s => q('[data-signal="' + s.id + '"]'));
  const signals = landingSignals.map(s => q('[data-flare="' + s.id + '"]'));
  const captions = stations.map(button => button.querySelector('span'));
  const labels = signals.map(button => button.querySelector('span'));
  let lastState = '', lastBearing = '';
  function text(sweep) {
    const received = sweep.heard.size;
    const read = sweep.heard.has(sweep.active);
    const site = read ? landingSignals[sweep.active] : null;
    const ready = received === 3;
    const confirm = sweep.pending >= 0;
    const state = received + '/' + (site?.id ?? 'turn') + '/' + confirm;
    if (lastState === state) return;
    lastState = state;
    stations.forEach((station,i) => {
      const heard = sweep.heard.has(i);
      const at = sweep.active === i && heard;
      station.setAttribute('aria-pressed', String(at));
      station.classList.toggle('heard',heard);
      captions[i].textContent = heard ? landingSignals[i].name : bearingLabel(landingSignals[i].bearing);
      if (heard) station.setAttribute('aria-label','Aim at ' + landingSignals[i].name);
      signals[i].classList.toggle('heard',heard);
      labels[i].textContent = heard ? '✓' : String(i+1);
    });
    count.textContent = received + ' / 3 calls';
    caller.textContent = confirm ? 'Final bearing' : site ? site.source : 'South channel';
    title.textContent = confirm ? 'Sail to ' + site.name + '?' : site ? site.name : ready ? 'Pick a landing' : 'Find the flares';
    plea.textContent = confirm ? 'You can’t get back to the other two landings before the breakwater goes.'
      : site ? '“' + site.plea + '”'
        : ready ? 'Aim at the people you’ll take aboard. You have time for one stop.'
          : 'Hold the beam on each light to hear the call. You can reach one landing.';
    controls[0].hidden = Boolean(ready && site);
    controls[0].querySelector('span').textContent = ready ? 'Return to the bridge' : received ? 'Find the next signal' : 'Aim at first flare';
    controls[1].hidden = !ready || !site || confirm;
    controls[2].hidden = controls[3].hidden = !confirm;
    copy.classList.toggle('confirming',confirm);
  }

  return {
    ui,
    update(sweep, rig) {
      text(sweep);
      const degrees = bearingLabel(sweep.yaw);
      if (lastBearing !== degrees) {
        bearing.textContent = lastBearing = degrees;
        scale.style.setProperty('--heading', (50 + sweep.yaw / 1.14) + '%');
      }
      const target = rig.beamPixel;
      ring.style.left = (50 + target.x * 50) + '%';
      ring.style.top = (50 - target.y * 50) + '%';
      arc.setAttribute('stroke-dashoffset', String(1-sweep.progress));
      ring.classList.toggle('lit',sweep.active !== -1);
      for (let i = 0; i < signals.length; i++) {
        const pin = signals[i];
        const point = rig.beacons[i].projected;
        const behind = point.z > 1 || point.z < -1;
        const x = behind ? (landingSignals[i].bearing < sweep.yaw ? -2 : 2) : point.x;
        pin.style.left = clamp(50+x*50,7,93) + '%';
        const outside = Math.abs(x) > .86;
        const sameEdge = i !== 1 && rig.beacons[1].projected.x * Math.sign(x) > .86;
        const pinY = outside ? (sameEdge ? 30 : 44) : clamp(50-point.y*50,26,65);
        pin.style.top = pinY + '%';
        pin.classList.toggle('outside',outside);
        pin.classList.toggle('port',x < -.86);
        pin.classList.toggle('near',i === sweep.active);
      }
    },
  };
}

export function createSearchlight(scene, { renderer, camera, quality, container, sound, motion, onChoice, onVoice, choices }) {
  if (!landingSignals.every(site => choices.some(c => c.id === site.id))) {
    throw new Error('The searchlight requires all three ferry landings');
  }
  camera.fov = 48;
  camera.far = Math.max(320, camera.far);
  camera.updateProjectionMatrix();
  const events = new AbortController();
  const canvas = renderer.domElement;
  canvas.tabIndex = -1;
  const sweep = new LandingSweep(motion);
  const rig = createRig(scene,camera,quality === 'high');
  const overlay = makeOverlay(container);
  const ui = overlay.ui;
  const ray = new T.Vector3();
  let gesture = null, closed = false;
  const listen = (el,type,action) => el.addEventListener(type, action, {signal:events.signal});
  function reset() {
    gesture = null;
    canvas.classList.remove('aiming');
  }
  function focus(index) {
    if (!sweep.available) return;
    canvas.focus({preventScroll:true});
    sweep.focus(index);
    sound.cue('rotate');
  }
  function act(action) {
    if (!sweep.available) return;
    canvas.focus({preventScroll:true});
    if (action === 'next') {
      sweep.next();
      sound.cue('rotate');
    } else if (action === 'choose') {
      if (sweep.prepare()) sound.cue('brass');
    } else if (action === 'cancel') {
      sweep.cancel();
      sound.cue('close');
    } else if (action === 'confirm') {
      const id = sweep.confirm();
      if (id) {
        sound.cue('horn');
        onChoice(id);
      }
    }
  }
  listen(ui,'click', event => {
    const button = event.target.closest('button');
    if (!button || !sweep.available) return;
    const target = button.dataset.signal || button.dataset.flare;
    if (target) focus(landingSignals.findIndex(site => site.id === target));
    else act(button.dataset.lightAction);
  });

  listen(canvas,'pointerdown', e => {
    if (!sweep.available || gesture || e.button !== 0) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(e.pointerId);
    gesture = { id:e.pointerId, x:e.clientX, y:e.clientY, yaw:sweep.target, pitch:sweep.pitchTarget,
      box:canvas.getBoundingClientRect(), moved:false };
    canvas.classList.add('aiming');
  });
  listen(canvas,'pointermove', e => {
    if (!sweep.available || !gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(dx,dy) < 4) return;
    if (!gesture.moved) sound.cue('rotate');
    gesture.moved = true;
    sweep.aim(gesture.yaw + dx * 96 / gesture.box.width, gesture.pitch - dy * 39 / gesture.box.height);
  });
  listen(canvas,'pointerup', e => {
    if (!sweep.available || !gesture || gesture.id !== e.pointerId) return;
    if (gesture.moved) {
      sweep.aim(sweep.target, sweep.pitchTarget, true);
    } else if (sweep.pending >= 0) {
      act('cancel');
    } else {
      const box = gesture.box;
      ray.set((e.clientX-box.left) * 2/box.width - 1,1-(e.clientY-box.top) * 2/box.height,.6)
        .unproject(camera).sub(camera.position).normalize();
      sweep.aim(Math.atan2(ray.x,-ray.z) / RAD, Math.asin(ray.y) / RAD, true);
      sound.cue('rotate');
    }
    reset();
  });
  listen(canvas,'pointercancel',reset);
  listen(canvas,'lostpointercapture',reset);
  listen(window,'blur',reset);

  function key(event) {
    if (!sweep.available || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.key.toLowerCase();
    if (key === 'enter' || key === ' ') {
      if (event.target?.closest?.('button,input')) return;
      event.preventDefault();
      if (!event.repeat) {
        act(sweep.pending >= 0 ? 'confirm' : sweep.heard.size === 3 && sweep.active >= 0 ? 'choose' : 'next');
      }
      return;
    }
    if (key === 'backspace' && sweep.pending >= 0) {
      event.preventDefault();
      act('cancel');
      return;
    }
    if (/^[123]$/.test(key)) {
      event.preventDefault();
      focus(Number(key)-1);
      return;
    }
    if (!['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s'].includes(key)) return;
    event.preventDefault();
    canvas.focus({preventScroll:true});
    if (['arrowleft','arrowright','a','d'].includes(key)) {
      if (event.repeat) return;
      sweep.adjacent(key === 'arrowleft' || key === 'a' ? -1 : 1);
    } else {
      const delta = key === 'arrowup' || key === 'w' ? 2.6 : -2.6;
      sweep.aim(sweep.target, sweep.pitchTarget + delta);
    }
    sound.cue('rotate');
  }
  function update(t,dt) {
    if (closed || !sweep.available) return;
    const received = sweep.update(dt);
    if (received !== -1) {
      sound.cue('bell');
      const call = landingSignals[received];
      onVoice?.(call.source,call.plea);
    }
    rig.update(t, sweep, !motion);
    overlay.update(sweep,rig);
  }
  update(0,0);
  return {
    key, update,
    setPaused(value) { sweep.paused = value; reset(); },
    dispose() {
      if (closed) return;
      closed = true;
      sweep.done = true;
      events.abort();
      reset();
      rig.dispose();
      ui.remove();
    },
  };
}
