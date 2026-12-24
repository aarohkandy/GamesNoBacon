import * as T from 'three';
import { createHand } from './film/hand.js';
import { ready } from './film/ready.js';

// The bell: her two hands on the wet rope, full frame, one bare bulb from the upper left.
// The market stays behind, soft and dark (objects.css). `pulled` is 0..1.
const FOV = 22, AWAY = .78;

function rope() {
  const group = new T.Group();
  const hemp = new T.MeshStandardMaterial({color:0x6e5436, roughness:.78, metalness:0});
  // three laid strands, each with its fibres
  const fibre = document.createElement('canvas');
  fibre.width = fibre.height = 256;
  const c = fibre.getContext('2d');
  c.fillStyle = '#b9b9b9';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 97.13) % 256, y = (i * 53.77) % 256, v = 90 + (i * 31) % 165;
    c.strokeStyle = `rgb(${v},${v},${v})`;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 22, y + 3 + (i % 5));
    c.stroke();
  }
  const map = new T.CanvasTexture(fibre);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(26, 1);
  map.colorSpace = T.SRGBColorSpace;
  hemp.map = map;
  hemp.bumpMap = map;
  hemp.bumpScale = 1.4;
  const strands = [];
  for (let k = 0; k < 3; k++) {
    const points = [];
    for (let i = 0; i <= 240; i++) {
      const y = -.55 + i / 240 * 1.1, a = y * 150 + k * T.MathUtils.degToRad(120);
      points.push(new T.Vector3(Math.cos(a) * .0085, y, Math.sin(a) * .0085));
    }
    const mesh = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 480, .0096, 12), hemp);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    strands.push(mesh.geometry);
  }
  group.userData.dispose = () => { strands.forEach(g => g.dispose()); hemp.dispose(); map.dispose(); };
  return group;
}

export function mountBellRope(root, pulled) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bell-hands';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'high-performance'});
  } catch (error) {
    console.warn('Afterlight bell hands unavailable', error); // the film behind still carries the choice
    return () => {};
  }
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  root.prepend(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 16 / 9, .05, 10);
  camera.position.set(0, 0, AWAY);
  // the bulb over the gate, and the sea's cold on the far edge: no fill
  const bulb = new T.SpotLight(0xffb066, 3.4, 4, .62, .9, 2);
  bulb.position.set(-.62, .48, .42);
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(1024, 1024);
  bulb.shadow.camera.near = .1;
  bulb.shadow.bias = -.0005;
  bulb.shadow.normalBias = .004;
  const night = new T.DirectionalLight(0x3a5a78, 2.2);
  night.position.set(1.4, .2, -1);
  scene.add(bulb, bulb.target, night);
  const moved = new T.Group(), mirror = new T.Group(), line = rope();
  mirror.scale.x = -1;
  moved.add(line, mirror);
  scene.add(moved);

  let closed = false, frame = 0, hands = [], width = 0, height = 0, shown = 0, last = 0, x = 0;
  Promise.all([createHand(renderer), createHand(renderer)]).then(made => {
    if (closed) { made.forEach(h => h.dispose()); return; }
    hands = made;
    moved.add(made[0].root);
    mirror.add(made[1].root);
    for (const h of made) {
      h.root.visible = true;
      h.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    }
  }).catch(error => console.warn('Afterlight bell hands unavailable', error))
    // programs are linked before the first draw; until then the market shows through the empty canvas
    .then(() => /** @type {any} */ (closed || ready(renderer, scene, camera, null, null)))
    .then(() => { if (!closed) frame = requestAnimationFrame(draw); })
    .catch(error => console.warn('Afterlight bell hands', error));

  function place() {
    // the rope hangs where the loop the player drags is (48.5% across)
    const tall = 2 * AWAY * Math.tan(T.MathUtils.degToRad(FOV / 2));
    x = -.015 * tall * camera.aspect;
    line.position.x = x;
    moved.position.y = 0;
    if (!hands.length) return;
    moved.updateMatrixWorld(true);
    // poses are worked out with the groups at rest, the left one in the mirror
    hands[0].pose(camera, new T.Vector3(x, .072, .004), {grip:'fist', curl:.92, from:[1.5, -.75]});
    mirror.updateMatrixWorld(true);
    const point = new T.Vector3(-x, .004, .006);
    hands[1].pose(camera, point, {grip:'fist', curl:.92, from:[1.5, -1.05]});
  }
  function draw(now) {
    if (closed) return;
    frame = requestAnimationFrame(draw);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || now - last < 32) return;
    last = now;
    const pull = Math.min(1, Math.max(0, pulled()));
    shown += (pull - shown) * .45;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      const k = Math.min(window.devicePixelRatio || 1, 1.5);
      renderer.setSize(Math.round(w * k), Math.round(h * k), false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      place();
    }
    // the rope gives under her weight and creeps as it hangs
    moved.position.y = -.05 * shown + Math.sin(now * .0011) * .0012;
    renderer.render(scene, camera);
    canvas.dataset.ready = String(hands.length === 2);
  }

  return () => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(frame);
    hands.forEach(h => h.dispose());
    line.userData.dispose();
    bulb.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
