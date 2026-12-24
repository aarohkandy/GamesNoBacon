// The last three pictures of an ending, the same whoever it took: Mara's face, her hand giving the paper boat
// from our window to black water and letting go, the boat alone. Stands far under the set with everything else
// put out of sight. No lamp is added or removed (that would build every material again, behind the picture):
// one of the set's own is carried over to be the lantern, and every light is given back after.
import * as T from 'three';
import { createHand } from './hand.js';

const DEEP = -40; // under any set
const WARM = 0xffb873;

/** A sheet of boat paper: creased, and at one corner already wet. `lit` is the light that comes through it. */
function sheet(lit) {
  const c = document.createElement('canvas');
  c.width = 680; c.height = 570;
  const g = c.getContext('2d');
  // the canvas is the boat seen from the side: u across its length, v up from the keel
  const X = x => (x + .34) / .68 * 680, Y = y => 570 - y / .57 * 570;
  const ground = g.createRadialGradient(X(.03), Y(.3), 15, X(0), Y(.26), lit ? 340 : 460);
  ground.addColorStop(0, lit ? '#fff3d6' : '#f3ecd9');
  ground.addColorStop(1, lit ? '#5e482c' : '#cfc4a8');
  g.fillStyle = ground; g.fillRect(0, 0, 680, 570);
  let seed = 11;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) { // fibres
    g.strokeStyle = rand() < .5 ? 'rgba(120,100,70,.10)' : 'rgba(255,250,235,.12)';
    const x = rand() * 680, y = rand() * 570, a = rand() * Math.PI;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke();
  }
  const crease = (x0, y0, x1, y1, weight = 1) => {
    for (const [off, style] of [[0, `rgba(78,60,38,${.68 * weight})`], [4.5, `rgba(255,248,230,${.75 * weight})`]]) {
      g.strokeStyle = style; g.lineWidth = 4.5;
      g.beginPath(); g.moveTo(X(x0) + off, Y(y0)); g.lineTo(X(x1) + off, Y(y1)); g.stroke();
    }
  };
  crease(0, .56, 0, 0); // the middle fold
  crease(0, .56, -.17, .18); crease(0, .56, .17, .18); // the sail's edges
  crease(-.34, .2, .34, .2, .9); // the turned-up brim
  crease(-.34, .2, -.1, 0, .7); crease(.34, .2, .1, 0, .7);
  crease(-.08, .2, .09, .39, .35); // one that was folded wrong first
  if (lit) { // where the sheet lies double, less comes through: the brim, and the flap inside the sail
    g.fillStyle = 'rgba(58,42,26,.34)';
    g.fillRect(0, Y(.215), 680, Y(.168) - Y(.215));
    g.beginPath(); g.moveTo(X(-.17), Y(.17)); g.lineTo(X(.012), Y(.335)); g.lineTo(X(.17), Y(.17)); g.fill();
  }
  // wet: soaked up from the lower left corner, darker, with a tide line at its edge
  g.save();
  const soak = (reach, style, blur) => {
    g.filter = `blur(${blur}px)`;
    g.beginPath();
    g.moveTo(X(-.4), Y(-.05));
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI / 2, r = reach * (1 + .07 * Math.sin(i * .5) + .035 * Math.sin(i * 1.13));
      g.lineTo(X(-.27 + Math.sin(a) * r), Y(Math.cos(a) * r * .95));
    }
    g.fillStyle = style; g.fill();
  };
  soak(.245, lit ? 'rgba(44,31,18,.66)' : 'rgba(106,88,60,.6)', 3); // the tide line, where it is still creeping
  soak(.2, lit ? 'rgba(12,8,4,.9)' : 'rgba(46,38,27,.8)', 8);
  g.restore();
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** The boat in the window (sets/memory.js): that outline, folded out of one sheet instead of turned in one block. */
function paperBoat() {
  const position = [], uv = [];
  const face = (...points) => {
    for (let i = 1; i < points.length - 1; i++) {
      for (const [x, y, z] of [points[0], points[i], points[i + 1]]) {
        position.push(x, y, z);
        uv.push((x + .34) / .68, y / .57);
      }
    }
  };
  for (const s of [1, -1]) {
    // a side of the hull, buckled a little at the middle fold
    const tipL = [-.34, .215, 0], tipR = [.34, .2, 0], mid = [0, .178, .085 * s], keelL = [-.2, 0, .012 * s], keelR = [.2, 0, .012 * s], keel = [0, -.006, .045 * s];
    face(tipL, keelL, keel, mid);
    face(mid, keel, keelR, tipR);
    // the sail: two leaves meeting in a ridge
    const apex = [.006, .56, 0], left = [-.17, .17, .004 * s], right = [.17, .175, .004 * s], ridge = [0, .172, .06 * s];
    face(apex, left, ridge);
    face(apex, ridge, right);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals(); // not shared: each fold stays a fold
  const material = new T.MeshStandardMaterial({map:sheet(false), emissiveMap:sheet(true), emissive:0xffcf9a,
    emissiveIntensity:.5, roughness:.82, side:T.DoubleSide});
  return new T.Mesh(geometry, material);
}

/** Black water with nothing in it but the lantern, somewhere behind the boat. Thin enough to hold a reflection. */
function blackWater() {
  const uniforms = {time:{value:0}, lantern:{value:new T.Vector3()}, hull:{value:new T.Vector2()}};
  const material = new T.ShaderMaterial({
    name:'farewell-water', uniforms, transparent:true, depthWrite:false,
    vertexShader:'varying vec3 wPos; void main(){ wPos = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(wPos,1.); }',
    fragmentShader:`uniform float time; uniform vec3 lantern; uniform vec2 hull; varying vec3 wPos;
      float height(vec2 p){
        float r = length((p - hull) * vec2(1., 1.6));
        return .0022 * sin(dot(p, vec2(9.1, 14.3)) + time * .9) + .0016 * sin(dot(p, vec2(-17.7, 8.9)) - time * 1.2)
          + .0007 * sin(dot(p, vec2(41., 33.)) + time * 1.7) + .0024 * sin(r * 62. - time * 2.6) * exp(-r * 4.5);
      }
      void main(){
        vec2 p = wPos.xz, e = vec2(.004, 0.);
        vec3 n = normalize(vec3(height(p - e.xy) - height(p + e.xy), 2. * e.x, height(p - e.yx) - height(p + e.yx)));
        vec3 back = reflect(-normalize(cameraPosition - wPos), n);
        float d = max(dot(back, normalize(lantern - wPos)), 0.);
        vec3 color = vec3(1., .6, .27) * (pow(d, 420.) * 1.5 + pow(d, 45.) * .035);
        gl_FragColor = vec4(color, .84);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), material);
  return {mesh, uniforms};
}

/**
 * -> {show(i), rest(), undo()}: i = 0 her face, 1 the letting go, 2 the boat alone; show returns the camera.
 * `spot` is where Mara stands for her face: {stand, yaw}.
 */
export async function createFarewell(set, renderer, spot) {
  const v = (x, y, z) => new T.Vector3(x, y, z), scene = set.scene, data = set.data, mara = set.actors.mara;
  const home = v(0, DEEP, 0), at = (x, y, z) => v(home.x + x, home.y + y, home.z + z);
  const water = blackWater(), boat = paperBoat(), mirrored = new T.Mesh(boat.geometry, boat.material);
  water.mesh.position.copy(home);
  water.uniforms.hull.value.set(home.x, home.z);
  water.uniforms.lantern.value.copy(at(-.55, .42, -1.5));
  const SIZE = .55;
  for (const mesh of [boat, mirrored]) mesh.scale.set(SIZE, mesh === boat ? SIZE : -SIZE, SIZE);
  const stage = new T.Group();
  stage.add(water.mesh, boat, mirrored);
  const hand = await createHand(renderer, 'mara', {pencil:false});
  hand.root.visible = true; // seen by the compile under the cover
  scene.add(stage, hand.root);
  stage.visible = true;

  const lights = [];
  scene.traverse(o => { if (o.isLight) lights.push(o); });
  const carried = lights.find(o => o.isPointLight && !o.castShadow) ?? lights.find(o => o.isPointLight);
  const hidden = [];
  let saved = null, shot = -1, t = 0, last = 0;
  const eye = new T.PerspectiveCamera(30, 2.39, .08, 600), point = v(0, 0, 0), down = v(0, 0, 0);
  const smooth = k => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };

  const shots = [null,
    {from:at(.1, .58, 1.04), to:at(.09, .55, .98), look:at(0, .19, 0), fov:29},
    {from:at(.02, .34, 1.02), to:at(.02, .4, 1.24), look:at(0, .1, 0), fov:25},
  ];

  /** Everything as it was: lights, sky, fog, what was put out of sight. */
  function rest() {
    for (const o of hidden.splice(0)) o.visible = true;
    stage.visible = false;
    hand.root.visible = false;
    shot = -1;
    if (!saved) return;
    for (const [light, was] of saved.lights) { light.intensity = was.intensity; light.color.copy(was.color); light.position.copy(was.position); }
    scene.background = saved.background;
    scene.environmentIntensity = saved.environment;
    scene.fog?.color.copy(saved.fog);
    data.exposure = saved.exposure;
    mara.reaction = saved.reaction;
    scene.onBeforeRender = saved.before;
    saved = null;
  }

  function save() {
    saved = {
      lights:lights.map(l => [l, {intensity:l.intensity, color:l.color.clone(), position:l.position.clone()}]),
      background:scene.background, environment:scene.environmentIntensity, fog:scene.fog?.color.clone(),
      exposure:data.exposure, reaction:mara.reaction, before:scene.onBeforeRender,
    };
    scene.onBeforeRender = (...args) => { saved?.before?.apply(scene, args); frame(); };
  }

  const key = v(0, 0, 0);
  /** Each frame, after the set has had its say: the light, the hand, the boat. */
  function frame() {
    // time of drawn frames only: a paused game draws none, and she must not let go unseen
    const now = performance.now(), face = shot === 0;
    t += Math.min(.1, (now - last) / 1000);
    last = now;
    for (const [light, was] of saved.lights) {
      if (light === carried) continue;
      light.intensity = was.intensity * (face ? .22 : 0);
    }
    if (carried) {
      carried.intensity = face ? 1.1 : .42;
      carried.color.set(WARM);
      carried.parent.worldToLocal(carried.position.copy(face ? key : point.copy(home).add(down.set(-.55, .5, .3))));
      // the matrices are already done for this frame when this runs
      carried.updateMatrixWorld(true);
    }
    if (face) {
      mara.update(0, {still:true, mood:'grief', look:down.copy(spot.gaze)});
      mara.root.updateMatrixWorld(true);
      return;
    }
    water.uniforms.time.value = t;
    const drift = shot === 2 ? 1 : smooth((t - 1.6) / 4);
    boat.position.copy(home).y += -.008 + .003 * Math.sin(t * 1.4);
    boat.position.z -= .03 * drift;
    boat.rotation.set(0, -.12 - .08 * drift, .018 * Math.sin(t * 1.1));
    mirrored.position.set(boat.position.x, 2 * home.y - boat.position.y, boat.position.z);
    mirrored.rotation.set(0, boat.rotation.y, -boat.rotation.z);
    stage.updateMatrixWorld(true);
    if (shot !== 1) return;
    // she holds it, opens her fingers, and takes her hand away
    const open = smooth((t - .9) / .8), away = smooth((t - 2.4) / 1.6);
    point.copy(boat.position).add(down.set(.008 + .035 * open + .2 * away, .298 + .075 * open + .3 * away, .012));
    hand.root.visible = away < 1;
    hand.pose(eye, point, {grip:'pinch', curl:.8 - .75 * open, from:[.95, 1.9]});
  }

  return {
    seconds:i => i === 0 ? 2.6 : 6,
    show(i) {
      rest();
      save();
      shot = i;
      t = 0;
      last = performance.now();
      if (i === 0) {
        const ahead = v(Math.sin(spot.yaw), 0, Math.cos(spot.yaw)), side = v(ahead.z, 0, -ahead.x);
        mara.staged?.clear?.();
        mara.staged = null;
        mara.root.visible = true;
        mara.place(spot.stand, spot.yaw);
        mara.reaction = ['grief', .9];
        const head = mara.head(v(0, 0, 0));
        spot.gaze = head.clone().addScaledVector(ahead, .9).add(v(0, -.32, 0));
        key.copy(head).addScaledVector(ahead, .5).addScaledVector(side, -.42).add(v(0, .08, 0));
        const look = head.clone().add(v(0, -.02, 0));
        const from = head.clone().addScaledVector(ahead, .86).addScaledVector(side, .24).add(v(0, -.01, 0));
        const to = head.clone().addScaledVector(ahead, .76).addScaledVector(side, .21).add(v(0, -.01, 0));
        data.exposure = (saved.exposure ?? 1) * 1.15;
        return {from, to, look, fov:21};
      }
      mara.root.visible = false;
      const kept = new Set();
      for (const root of [stage, hand.root]) root.traverse(o => kept.add(o));
      scene.traverse(o => {
        if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.visible && !kept.has(o) && !o.getObjectByProperty('isLight', true)) {
          o.visible = false;
          hidden.push(o);
        }
      });
      stage.visible = true;
      hand.root.visible = i === 1;
      scene.background = new T.Color(0, 0, 0);
      scene.environmentIntensity = .02;
      scene.fog?.color.setRGB(0, 0, 0);
      data.exposure = 1.1;
      const view = shots[i];
      eye.fov = view.fov;
      eye.position.copy(view.from);
      eye.lookAt(view.look);
      eye.updateProjectionMatrix();
      eye.updateMatrixWorld(true);
      return view;
    },
    rest,
    undo() {
      rest();
      hand.dispose();
      stage.removeFromParent();
      water.mesh.geometry.dispose();
      water.mesh.material.dispose();
      boat.geometry.dispose();
      boat.material.map.dispose();
      boat.material.emissiveMap.dispose();
      boat.material.dispose();
    },
  };
}
