import * as T from 'three';
import { ready } from './film/ready.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const cap = (width,height,high) => Math.min(
  high ? 1.45 : 1, window.devicePixelRatio || 1, Math.sqrt((high ? 2_250_000 : 880_000)/(width*height)),
);

// Samples include the time skipped by the frame limiter. The economy thresholds
// are loose: only a machine that cannot hold 30 gives up resolution.
export function nextRenderScale(scale, average, high) {
  if (average > .046) return Math.max(.62,scale-.13);
  if (average < (high ? .021 : .037)) return Math.min(1,scale+.04);
  return scale;
}

// Report every release failure, then keep freeing independent resources. The
// error that triggered a scene fallback must survive a second error here.
export function releaseGraphics(...steps) {
  for (const release of steps) {
    try { release(); }
    catch (error) { console.error('Afterlight graphics cleanup failed',error); }
  }
}

// Each scene owns its render targets. Only one context exists at a time.
// Releasing the context on exit matters on integrated GPUs with shared RAM.
export function mountWorld(container, build, options) {
  let context, renderer, camera, scene, sky, world, paused = false, closed = false, previous = 0, elapsed = 0;
  let tick = 0, draws = 0, viewport, sample = 0, sampleCount = 0, scale = 1;
  const {quality, motion, onError, kind} = options;
  const high = quality === 'high';
  const root = document.createElement('div');
  root.className = 'live-world ' + kind + '-world';
  const canvas = document.createElement('canvas');
  canvas.className = 'viewfinder';
  canvas.setAttribute('aria-hidden','true');
  root.append(canvas);
  container.append(root);
  const events = new AbortController();
  function resize() {
    if (closed || !renderer) return;
    const width = Math.max(1, root.clientWidth), height = Math.max(1,root.clientHeight);
    const dpr = cap(width,height,high) * scale;
    renderer.setSize(Math.round(width*dpr),Math.round(height*dpr),false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    world?.resize?.(width,height);
  }
  function destroy() {
    if (closed) return;
    closed = true;
    releaseGraphics(
      () => events.abort(),
      () => cancelAnimationFrame(tick),
      () => viewport?.disconnect(),
      () => world?.dispose(),
      () => sky?.dispose(),
      () => scene?.clear(),
      () => renderer?.dispose(),
      () => {
        if (renderer) renderer.forceContextLoss();
        else context?.getExtension('WEBGL_lose_context')?.loseContext();
      },
      () => root.remove(),
    );
  }
  function fail(error) {
    if (closed) return;
    try { destroy(); }
    finally { onError(error); }
  }
  function draw(now) {
    if (closed || paused) return;
    const diff = previous ? Math.max(0, (now-previous) * .001) : 0;
    if (previous && diff < 1 / 62) { // the M5 has the headroom for 60 on Medium too
      tick = requestAnimationFrame(draw);
      return;
    }
    const dt = Math.min(.09,diff);
    previous = now;
    elapsed += dt;
    try {
      world.update(elapsed, dt);
      if (closed) return;
      renderer.render(scene,camera);
      if (++draws === 2) root.classList.add('ready');
      if (draws > 25 && diff > 0 && diff < .5) {
        sample += diff;
        if (++sampleCount === 64) {
          const avg = sample / sampleCount;
          const next = nextRenderScale(scale,avg,high);
          sample = sampleCount = 0;
          if (Math.abs(next-scale) > .001) { scale=next; resize(); }
        }
      }
    } catch (error) { fail(error); return; }
    tick = requestAnimationFrame(draw);
  }
  let built = false;
  function setPaused(value) {
    if (closed || paused === value) return;
    paused = value;
    world?.setPaused?.(paused);
    cancelAnimationFrame(tick);
    previous = 0;
    if (!paused && built) tick=requestAnimationFrame(draw);
  }
  try {
    context = canvas.getContext('webgl2',{alpha:false, antialias:high, powerPreference:'high-performance'});
    if (!context) throw new Error('WebGL 2 is unavailable in this browser.');
    renderer = new T.WebGLRenderer({canvas,context,antialias:high,alpha:false});
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = high && kind === 'lantern';
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.debug.onShaderError = (gl, prog, vertex, fragment) => {
      const log = [gl.getProgramInfoLog(prog),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment)].filter(Boolean).join(' ');
      queueMicrotask(() => fail(new Error('Unable to draw this scene. ' + log)));
    };
    scene = new T.Scene();
    scene.background = new T.Color(0x07161a);
    const env = new RoomEnvironment();
    let pmrem;
    try {
      pmrem = new T.PMREMGenerator(renderer);
      sky = pmrem.fromScene(env,.045);
      scene.environment = sky.texture;
      scene.environmentIntensity = kind === 'lantern' ? .36 : kind === 'harbor' ? .14 : .23;
    } finally {
      releaseGraphics(() => env.dispose(), () => pmrem?.dispose());
    }
    camera = new T.PerspectiveCamera(54,1,.05,kind === 'harbor' ? 520 : 110);
    resize();
    world = build(scene,{...options,container:root,renderer,camera,quality,motion});
    viewport = new ResizeObserver(() => {
      try { resize(); }
      catch (error) { fail(error); }
    });
    viewport.observe(root);
    resize();
    canvas.addEventListener('webglcontextlost', () => fail(new Error('Graphics context lost.')), {signal:events.signal});
    // all the programs side by side, and only then a frame: the page is not held while they link
    ready(renderer, scene, camera, null, null).catch(error => console.warn('Afterlight walk shaders', error)).then(() => {
      built = true;
      if (!closed && !paused) { previous = 0; tick = requestAnimationFrame(draw); }
    });
  } catch (error) {
    destroy();
    throw error;
  }
  return {setPaused,destroy,key(event) { if (!paused) world?.key?.(event); }};
}

