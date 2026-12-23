// What you kept: five faces you were looking at when you chose, in order. Pure.
// WIRING (main.js, before an ending's title, any input skips): for (const s of montage(game.history, nodes)), 4 s each:
//   film.show(s)                        // stages the scene that choice was made in
//   film.consider(s.face)               // the face and its expression (or the lantern)
//   film.js, when s.pov: camera at actors.mara.head(), looking at actors[s.face.on].head() (lantern: the flame),
//     fov 52 so no face passes a fifth of the frame, keep the handheld sway, warm vignette; hide s.hide.
//   voice.start(s.speaker, s.text)      // faint, under the rain
//   then three knocks, black, title.
import {considerFor} from './moves.js';
import {castFor, setFor} from './shots.js';

const read = (value, state) => typeof value === 'function' ? value(state) : value;

export function montage(history, nodes) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  let state = {flags:{}, bonds:{sil:0, teo:0, ines:0}};
  const faces = [], rest = [];
  for (const entry of history) {
    const node = byId.get(entry.id);
    const choice = node?.choices?.find(c => c.id === entry.choice);
    if (!choice) continue;
    if (node.choices.length > 1) {
      const line = node.lines.length - 1, last = node.lines[line];
      const art = read(last[2] || node.art, state) || '';
      const want = considerFor(node, choice, state);
      const others = castFor(setFor(node, art), art, node.lines.map(l => l[0])).filter(who => who !== 'mara');
      const on = others.includes(want.on) ? want.on : want.on === 'lantern' ? 'lantern' : others[0] ?? 'lantern';
      (on === 'lantern' ? rest : faces).push({at:faces.length + rest.length, spec:{node, art, line, speaker:last[0],
        text:read(last[1], state), mood:node.mood, choosing:true, face:{...want, on}, pov:true, hide:['mara']}});
    }
    const bonds = {...state.bonds};
    for (const [who, delta] of Object.entries(choice.bond ?? {})) bonds[who] += delta;
    state = {flags:{...state.flags, ...choice.set}, bonds};
  }
  // faces first; lanterns only fill the gaps of a lonely run
  const pool = [...faces, ...rest.slice(0, Math.max(0, 5 - faces.length))].sort((a, b) => a.at - b.at);
  const n = Math.min(5, pool.length);
  return Array.from({length:n}, (_, i) => pool[n < 2 ? 0 : Math.round(i * (pool.length - 1) / (n - 1))].spec);
}
