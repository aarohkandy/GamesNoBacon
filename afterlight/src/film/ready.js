// Shaders built before anything is drawn with them. Anything that draws a new scene, or a known one under new
// lights, awaits ready() first: a program left to its first draw stops the page until the graphics process has
// linked it, one program at a time.
import * as T from 'three';

// every render target gives the same programs (linear output, no tone mapping), so one of 1x1 serves them all
const offscreen = new T.WebGLRenderTarget(1, 1, {type:T.HalfFloatType});

// AbortSignal's timer also runs under a test clock, which freezes frames and setTimeout alike
// (tests build sets under node, which has no frames to wait for)
export const nextFrame = () => new Promise(done => { if (!globalThis.requestAnimationFrame) return done(); requestAnimationFrame(done); AbortSignal.timeout(100).addEventListener('abort', done); });

/** Waits, without stopping the page, until the card has done all it was given. A first draw builds its pipeline there,
    and more handed over before that is done piles up into seconds in which nothing on screen moves. */
export async function settled(renderer, most = 10000) {
  const gl = renderer.getContext(), sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  gl.flush();
  const since = performance.now();
  do await nextFrame();
  while (!gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - since < most);
  gl.deleteSync(sync);
}

/**
 * A few objects per frame, so the picture that is up keeps moving, then wait until every program is linked.
 * setup: puts the scene in the state it will be drawn in and returns the undo; both happen inside one slice.
 * (compileAsync is not enough: it asks only after the last program of each material, and a material shared by
 * skinned, instanced and plain meshes has several. It also builds nothing for the shadow pass.)
 * target: what the scene will be drawn into; null for a renderer that draws straight to its canvas.
 */
// how long a build may keep the frame; film.js says (longer while nothing on screen moves)
let most = () => 8;
export const paced = fn => { most = fn; };

export async function ready(renderer, scene, camera, setup, target = offscreen) {
  // a view closed while this waits has no context left, and a lost one never says a program is linked
  const gone = () => renderer.getContext().isContextLost();
  // compile() takes lights, fog and sky light from the target; the shadow pass has neither fog nor sky light
  const bare = Object.create(scene, {fog:{value:null}, environment:{value:null}});
  // compile() walks the whole scene for its lamps, and so did stand-ins.js before it, once for every part of a set:
  // seconds of one place. Both are done once per slice, and compile() is handed the lamps alone.
  let lamps = null;
  const lit = Object.create(scene, {traverseVisible:{value:fn => lamps.forEach(fn)}});
  const count = () => {
    scene.onBeforeRender(renderer, scene, camera); // compile() counts lamps without calling it (stand-ins.js)
    lamps = [];
    scene.traverseVisible(o => { if (o.isLight) lamps.push(o); });
  };
  const run = fn => {
    const before = renderer.getRenderTarget(), undo = setup?.();
    if (!lamps) count();
    renderer.setRenderTarget(target);
    fn();
    renderer.setRenderTarget(before);
    undo?.();
  };
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since > most()) { await nextFrame(); since = performance.now(); lamps = null; }
  };
  const parts = [];
  scene.traverse(o => { if (o.material) parts.push(o); });
  for (const part of parts) {
    if (gone()) return;
    // alone, without its children: compile() would count a light under it a second time, on top of the scene's
    run(() => renderer.compile(Object.create(part, {children:{value:[]}}), camera, lit));
    const glass = [].concat(part.material).filter(m => m.transmission > 0 && m.side === T.DoubleSide);
    if (glass.length) run(() => {
      const turn = side => { for (const m of glass) { m.side = side; m.needsUpdate = true; } };
      turn(T.BackSide);
      renderer.compile(Object.create(part, {children:{value:[]}}), camera, lit);
      turn(T.DoubleSide);
    });
    await breathe();
  }
  for (const [object, material, side, map, alphaMap, alphaTest] of gone() ? [] : shadowCasts()) {
    if (gone()) return;
    run(() => {
      Object.assign(material, {side, map, alphaMap, alphaTest});
      renderer.compile(Object.create(object, {material:{value:material}, children:{value:[]}}), camera, bare);
    });
    await breathe();
  }
  while (!gone() && renderer.info.programs.some(program => !program.isReady())) await nextFrame();

  /** What the shadow map would draw here, people not yet placed included: asked in a render that draws nothing. */
  function shadowCasts() {
    const casts = new Map();
    run(() => {
      const draw = renderer.renderBufferDirect, put = [], lamps = [];
      scene.traverse(o => {
        const hidden = !o.visible && !o.isLight;
        // shown for the dry run, but the lights under it stay out: the count must be the one it will be drawn with
        if (hidden) o.traverse(lamp => { if (lamp.isLight) { put.push([lamp, lamp.visible, lamp.frustumCulled]); lamp.visible = false; } });
        if (hidden || o.isMesh && o.frustumCulled) put.push([o, o.visible, o.frustumCulled]);
        if (hidden) o.visible = true;
        if (o.isMesh) o.frustumCulled = false;
        if (o.isLight && o.shadow) { lamps.push([o.shadow, o.shadow.autoUpdate]); o.shadow.autoUpdate = true; }
      });
      renderer.renderBufferDirect = (view, from, geometry, material, object) => {
        if (from === null && object) casts.set(object.uuid + material.uuid + material.side,
          [object, material, material.side, material.map, material.alphaMap, material.alphaTest]);
      };
      renderer.shadowMap.needsUpdate = true;
      try { renderer.render(scene, camera); }
      finally {
        renderer.renderBufferDirect = draw;
        for (const [o, visible, culled] of put.reverse()) { o.visible = visible; o.frustumCulled = culled; }
        // the maps were cleared and nothing drawn into them: every lamp draws again on the next frame
        for (const [shadow, auto] of lamps) { shadow.autoUpdate = auto; shadow.needsUpdate = true; }
      }
    });
    return casts.values();
  }
}
