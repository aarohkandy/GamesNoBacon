// The ferry pieces' few controls, in the night's own classes (night.css): one button held, or a choice
// between things in the picture and buttons under it.
const STYLE = `
.night-row{position:absolute;left:0;right:0;bottom:calc(var(--bar) + 2.4vh);display:flex;justify-content:center;gap:clamp(8px,3vw,56px);pointer-events:none}
.night .night-row .night-btn{position:relative;left:auto;bottom:auto;translate:none;pointer-events:auto}
.night:has(.night-row) .night-said{bottom:calc(var(--bar) + 2.4vh + 84px)}
.night-ring span{position:absolute;left:50%;top:calc(100% + 6px);translate:-50% 0;white-space:nowrap;font:420 clamp(13px,1vw,18px)/1.3 var(--serif);color:#f3e9d2;text-shadow:0 1px 3px #000,0 0 12px #000}
@media(max-height:590px){.night-row{bottom:8px}.night:has(.night-row) .night-said{bottom:calc(var(--bar) + 56px)}}`;

function style() {
  if (document.getElementById('night-ferry')) return;
  const el = document.createElement('style');
  el.id = 'night-ferry';
  el.textContent = STYLE;
  document.head.append(el);
}

function make(className, label, into) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = label;
  into.append(el);
  return el;
}

/** Every frame until tick(dt) says true. Rejects when the piece is stopped, so a caller's finally runs. */
export function until(ctx, tick) {
  return new Promise((resolve, reject) => {
    const stopped = () => reject(new DOMException('The piece was stopped', 'AbortError'));
    if (ctx.signal.aborted) { stopped(); return; }
    ctx.signal.addEventListener('abort', stopped, {once:true});
    const off = ctx.frame(dt => {
      if (!tick(dt)) return;
      off();
      ctx.signal.removeEventListener('abort', stopped);
      resolve();
    });
  });
}

/** One verb held. It does itself after 14 idle seconds (ctx.hold). */
export async function holdOn(ctx, label, opts) {
  const el = make('night-btn', label, ctx.root);
  el.focus({preventScroll:true});
  await ctx.hold(el, opts);
  el.remove();
}

/**
 * rings: things in the picture [{id, label, point}]; buttons: [{id, label, hold?: seconds}].
 * Resolves with the id taken. After `idle` seconds with nothing pressed or moved, `fallback`.
 */
export function choose(ctx, {rings = [], buttons = [], idle = 14, fallback = buttons[0]?.id}) {
  style();
  return new Promise((resolve, reject) => {
    const made = [], offs = [];
    let age = 0, done = false;
    const end = id => {
      if (done) return;
      done = true;
      for (const off of offs) off();
      for (const el of made) el.remove();
      resolve(id);
    };
    const press = id => { if (!ctx.paused) { ctx.cue('select'); end(id); } };
    ctx.signal.addEventListener('abort', () => { done = true; reject(new DOMException('The piece was stopped', 'AbortError')); }, {once:true});
    for (const ring of rings) {
      const el = make('night-ring', '', ctx.root);
      el.setAttribute('aria-label', ring.label);
      const caption = el.appendChild(document.createElement('span'));
      caption.textContent = ring.label;
      caption.setAttribute('aria-hidden', 'true');
      el.addEventListener('click', () => press(ring.id));
      made.push(el);
      offs.push(ctx.frame(() => {
        const at = ctx.screen(ring.point);
        el.hidden = !at?.seen;
        // whole pixels: a ring that trembles is hard to press
        const place = at && `${Math.round(at.x)}px ${Math.round(at.y)}px`;
        if (place && el.style.translate !== place) el.style.translate = place;
      }));
    }
    const row = document.createElement('div');
    row.className = 'night-row';
    ctx.root.append(row);
    made.push(row);
    for (const button of buttons) {
      const el = make('night-btn', button.label, row);
      if (button.hold) ctx.hold(el, {seconds:button.hold, idle:0}).then(() => end(button.id), () => {});
      else el.addEventListener('click', () => press(button.id));
    }
    offs.push(ctx.listen(window, 'keydown', e => {
      age = 0;
      if (e.key.toLowerCase() === 'e' && !e.repeat && made.includes(document.activeElement)) press(rings.find(r => r.label === document.activeElement.getAttribute('aria-label'))?.id ?? fallback);
    }));
    offs.push(ctx.listen(window, 'pointermove', () => { age = 0; }));
    if (idle) offs.push(ctx.frame(dt => { age += dt; if (age >= idle) end(fallback); }));
  });
}
