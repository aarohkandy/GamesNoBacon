// Teo's hand: what the call is played for. A small window onto the pump house, rendered from the real
// things: his own hand and red sleeve (sets/hand.js) reaching for the red sea wheel. It never turns it.
//   const hand = createTeoHand(ctx, .1)   {ready, value, add(d), set(v), reached, show(on), dispose()}
import * as T from 'three';
import { createHand } from '../film/sets/hand.js';

const CSS = `
.night-meter.teo {width:clamp(170px,22vw,300px);gap:6px;top:calc(var(--bar) + 7vh);transition:opacity .4s}
.night-meter.teo canvas {width:100%;aspect-ratio:3/2;scale:1 -1;border-radius:2px;background:radial-gradient(ellipse at 40% 42%,#16201f,#06090a 70%);
  -webkit-mask-image:radial-gradient(ellipse closest-side,#000 68%,transparent 100%);mask-image:radial-gradient(ellipse closest-side,#000 68%,transparent 100%)}
.night-meter.teo .where {font:italic 400 clamp(13px,1vw,17px)/1.3 var(--serif);letter-spacing:.02em;text-transform:none;color:#c9d2cd}
.night-meter.teo[data-near] .where,.night-meter.teo[data-near] .name {color:#ff8a68}
.night-meter.teo::after {transition:none}
.night-meter.teo[hidden] {display:none}
@media(max-height:590px) {
  .night-meter.teo {width:132px;top:48px;gap:3px;font-size:9px}
  .night-meter.teo .where {font-size:11px}
}
`;
const WHERE = v => v >= 1 ? 'On the wheel' : v > .68 ? 'Almost on the wheel' : v > .34 ? 'Coming up to it' : 'Off the wheel';
const W = 420, H = 280;

/** Chipped red paint over iron, drawn once. */
function paint() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8c2116';
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < .55 ? `rgba(58,22,10,${.15 + r() * .5})` : r() < .7 ? `rgba(150,82,38,${.1 + r() * .35})` : `rgba(28,24,22,${.2 + r() * .5})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 1 + r() * r() * 11, 1 + r() * r() * 7, r() * 3, 0, 7);
    g.fill();
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 1);
  return map;
}

function wheel(owned) {
  const keep = o => (owned.push(o), o);
  const red = keep(new T.MeshStandardMaterial({map:keep(paint()), roughness:.48, metalness:.35}));
  const worn = keep(new T.MeshStandardMaterial({color:0x574a42, roughness:.34, metalness:.8}));
  const group = new T.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0, turn = 0) => {
    const mesh = new T.Mesh(keep(geometry), material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = turn;
    group.add(mesh);
    return mesh;
  };
  add(new T.TorusGeometry(.3, .022, 20, 120), red);
  add(new T.TorusGeometry(.3, .009, 10, 120), worn, 0, 0, -.022); // the back edge, polished by sixty years of hands
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + .12;
    add(new T.CylinderGeometry(.011, .017, .29, 12), red, Math.cos(a) * .147, Math.sin(a) * .147, -.008, a - Math.PI / 2);
  }
  add(new T.CylinderGeometry(.055, .065, .06, 24), red).rotation.x = Math.PI / 2;
  add(new T.CylinderGeometry(.022, .022, .09, 6), worn).rotation.x = Math.PI / 2;
  return group;
}

/** value 0 (away) to 1 (his hand is on it). */
export function createTeoHand(ctx, value = 0) {
  if (!document.getElementById('night-hand-css')) {
    document.head.append(Object.assign(document.createElement('style'), {id:'night-hand-css', textContent:CSS}));
  }
  const root = document.createElement('div');
  root.className = 'night-meter teo';
  root.setAttribute('role', 'meter');
  root.setAttribute('aria-label', 'Teo’s hand, how near the wheel');
  root.setAttribute('aria-valuemin', '0');
  root.setAttribute('aria-valuemax', '100');
  root.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><span class="name">Teo’s hand</span><span class="where"></span>`;
  ctx.root.append(root);
  const canvas = root.querySelector('canvas'), where = root.querySelector('.where');
  let v = Math.min(1, Math.max(0, value)), shown = v, reached = v >= 1;
  const paintLabel = () => {
    root.style.setProperty('--v', String(v));
    root.toggleAttribute('data-near', v > .68);
    root.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    if (where.textContent !== WHERE(v)) where.textContent = WHERE(v);
  };
  paintLabel();

  // ---- the little picture ----
  const renderer = ctx.renderer;
  if (renderer) {
    const owned = [], scene = new T.Scene(), camera = new T.PerspectiveCamera(27, W / H, .05, 8);
    camera.position.set(.05, .09, 1.12);
    camera.lookAt(.035, .025, 0);
    camera.updateMatrixWorld();
    const iron = wheel(owned);
    iron.position.set(-.2, -.17, 0);
    iron.rotation.y = .22;
    const key = new T.DirectionalLight(0xffa45c, 3.1), rim = new T.DirectionalLight(0x77c9ae, 2.4);
    key.position.set(-1.1, .9, .7);
    rim.position.set(.8, .5, -1);
    scene.add(iron, key, rim, new T.HemisphereLight(0x34464c, 0x120905, .5));
    const target = new T.WebGLRenderTarget(W, H, {samples:4, colorSpace:T.SRGBColorSpace});
    const pixels = new Uint8Array(W * H * 4), image = new ImageData(new Uint8ClampedArray(pixels.buffer), W, H);
    const g = canvas.getContext('2d');
    const grip = new T.Vector3(-.085, .128, .035), away = new T.Vector3(.2, -.07, .11), point = new T.Vector3();
    let rig = null, busy = false, next = 0, gone = false;
    const clear = new T.Color();
    const draw = async time => {
      busy = true;
      const before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      // at the wheel the fingers close over it; near it they will not keep still
      const near = T.MathUtils.smoothstep(shown, .5, 1), shake = v < 1 && !ctx.reducedMotion ? near * .004 : 0;
      point.lerpVectors(away, grip, shown);
      point.x += Math.sin(time * 23) * shake;
      point.y += Math.sin(time * 31) * shake;
      rig.pose(camera, point, .08 + .8 * T.MathUtils.smoothstep(shown, .82, 1), -.25 * near);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      const read = renderer.readRenderTargetPixelsAsync(target, 0, 0, W, H, pixels);
      renderer.setRenderTarget(before);
      renderer.setClearColor(clear, alpha);
      await read;
      if (!gone) g.putImageData(image, 0, 0);
      busy = false;
    };
    // Built, compiled and drawn once before the scene: the first picture must not stall the call.
    const ready = createHand(renderer, 'teo').then(async made => {
      if (gone) { made.dispose(); return; }
      made.root.visible = true;
      scene.add(made.root);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiled = renderer.compileAsync(scene, camera); // the programs depend on the target
      renderer.setRenderTarget(before);
      await compiled;
      if (gone) { made.dispose(); return; }
      rig = made;
      await draw(0);
    }).catch(error => console.warn('Afterlight: Teo’s hand is not drawn', error));
    ctx.frame((dt, time) => {
      shown += (v - shown) * Math.min(1, dt * 7);
      next -= dt;
      if (!rig || busy || root.hidden || next > 0) return;
      next = 1 / 20;
      draw(time).catch(error => { console.warn('Afterlight: Teo’s hand picture failed', error); rig = null; });
    });
    return api(ready, () => { gone = true; rig?.dispose(); rig = null; target.dispose(); owned.forEach(o => o.dispose()); });
  }
  return api(Promise.resolve(), () => {});

  function api(ready, dispose) {
    return {
      /** the first picture is drawn: await it before the scene opens */
      ready,
      get value() { return v; },
      get reached() { return reached; },
      add(d) { this.set(v + d); },
      set(next) {
        v = Math.min(1, Math.max(0, next));
        if (v >= 1) reached = true;
        paintLabel();
      },
      show(on) { root.hidden = !on; },
      dispose,
    };
  }
}
