import * as T from 'three';
import { nextFrame, ready } from './film/ready.js';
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
      () => offscreen.dispose(),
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
  const offscreen = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType});
  // What `draw` would draw is linked first, side by side and unwaited for: left to the draw, the page stops for each.
  async function prelink(draw) {
    const casts = [], real = renderer.renderBufferDirect;
    renderer.renderBufferDirect = (view, from, geometry, material, object) => casts.push([view, from, material, object]);
    try { draw(); } finally { renderer.renderBufferDirect = real; }
    let since = performance.now();
    for (const [view, from, material, object] of casts) {
      if (closed) return;
      renderer.setRenderTarget(offscreen);
      renderer.compile(Object.create(object,{material:{value:material},children:{value:[]}}), view, from?.traverseVisible ? from : null);
      renderer.setRenderTarget(null);
      if (performance.now() - since > 8) { await nextFrame(); since = performance.now(); }
    }
    while (!closed && renderer.info.programs.some(program => !program.isReady())) await nextFrame();
  }
  async function prepare() {
    await nextFrame();
    if (closed) return;
    const env = new RoomEnvironment(), pmrem = new T.PMREMGenerator(renderer);
    try {
      await prelink(() => pmrem.fromScene(env,.045).dispose());
      if (closed) return;
      sky = pmrem.fromScene(env,.045);
      scene.environment = sky.texture;
      scene.environmentIntensity = kind === 'lantern' ? .36 : kind === 'harbor' ? .14 : .23;
    } finally {
      releaseGraphics(() => env.dispose(), () => pmrem.dispose());
    }
    await nextFrame();
    if (closed) return;
    world = build(scene,{...options,container:root,renderer,camera,quality,motion});
    if (paused) world.setPaused?.(true);
    viewport = new ResizeObserver(() => {
      try { resize(); }
      catch (error) { fail(error); }
    });
    viewport.observe(root);
    resize();
    await nextFrame();
    if (closed) return;
    // all the programs side by side, and only then a frame: the page is not held while they link
    await ready(renderer, scene, camera, null, null).catch(error => console.warn('Afterlight walk shaders', error));
    if (closed) return;
    await prelink(() => world.update(0, 0)); // and what the set draws for itself, its reflections
    // pictures to the card one per frame, once they have all arrived
    const maps = new Set();
    scene.traverse(o => {
      for (const material of [o.material].flat()) if (material) {
        for (const value of Object.values(material)) if (value?.isTexture) maps.add(value);
        for (const u of Object.values(material.uniforms ?? {})) if (u?.value?.isTexture) maps.add(u.value);
      }
    });
    const late = performance.now() + 5000;
    const coming = map => !map.isRenderTargetTexture && (!map.image || map.image.complete === false);
    while (!closed && [...maps].some(coming) && performance.now() < late) await nextFrame();
    for (const map of maps) {
      if (closed) return;
      if (map.isRenderTargetTexture || !map.version || coming(map)) continue;
      renderer.initTexture(map);
      await nextFrame();
    }
    // then a few meshes per frame: each one's buffers and pipeline are made at its first draw
    const meshes = [], lamps = [], eye = camera.clone();
    eye.layers.set(30); // only what is named is drawn; a layer, unlike visible, is not passed on to children
    scene.traverseVisible(o => {
      if (o.isLight) { if (o.layers.mask & 1) { o.layers.enable(30); lamps.push(o); } }
      else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) meshes.push(o);
    });
    for (let i = 0; i < meshes.length; i += 6) {
      if (closed) return;
      const group = meshes.slice(i, i + 6), was = group.map(o => [o.layers.mask, o.frustumCulled]);
      for (const o of group) { o.layers.enable(30); o.frustumCulled = false; }
      renderer.render(scene, eye);
      group.forEach((o, k) => { [o.layers.mask, o.frustumCulled] = was[k]; });
      await nextFrame();
    }
    for (const lamp of lamps) lamp.layers.disable(30);
    built = true;
    if (!closed && !paused) { previous = 0; tick = requestAnimationFrame(draw); }
  }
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
    renderer.debug.checkShaderErrors = false; // asking for the logs stops the page until each program has linked
    scene = new T.Scene();
    scene.background = new T.Color(0x07161a);
    camera = new T.PerspectiveCamera(54,1,.05,kind === 'harbor' ? 520 : 110);
    resize();
    canvas.addEventListener('webglcontextlost', () => fail(new Error('Graphics context lost.')), {signal:events.signal});
    // in steps, a frame between them: built and drawn in one go, the radio desk stopped the page for over a second
    prepare().catch(fail);
  } catch (error) {
    destroy();
    throw error;
  }
  return {setPaused,destroy,key(event) { if (!paused) world?.key?.(event); }};
}

