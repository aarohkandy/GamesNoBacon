// Every clip loads, moves no bone to NaN and keeps the feet on the floor.
// node test.mjs out.png 'body=mara' "$(cat check.js)"
(async () => {
  const { Motion, loadMotion } = await import('/motion/motion.js');
  const names = (await (await fetch('/motion/clips/manifest.json')).json()).map(c => c.name);
  const lib = await loadMotion(new URL('/motion/clips/', location.href), names);
  const m = new Motion(model, lib), bad = [], p = new T.Vector3();
  const feet = ['ball_l', 'ball_r'].map(n => model.getObjectByName(n));
  for (const name of names) {
    m.base = {};
    m.play(name, { fade: 0 });
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < lib[name].frames; i += 3) {
      m.update(.1);
      model.updateMatrixWorld(true);
      const y = Math.min(...feet.map(f => f.getWorldPosition(p).y));
      low = Math.min(low, y); high = Math.max(high, y);
    }
    // ball joint sits ~2 cm up; runs, stops and falls leave the floor on purpose
    const airborne = /^(run|stop|fall)/.test(name);
    if (!Number.isFinite(low) || low < -.05 || (!airborne && high > .12)) bad.push(`${name} ${low.toFixed(3)}..${high.toFixed(3)}`);
  }
  return `${names.length} clips; ${bad.length ? 'BAD: ' + bad.join(', ') : 'all ok'}`;
})()
