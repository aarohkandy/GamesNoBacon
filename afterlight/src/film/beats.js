// Silences after a line, the pressure of a timed choice, and who knocks back.
// Director wiring (main.js):
//  beatAfter(node.id, game.line): when that line's voice ends (or its reading time, voice off), before
//    auto-advance: sound.music(false); if (beat.knocks) sound.knock(beat.knocks, {soft:!beat.flame});
//    on each knock (0.45 s apart) raise the lantern flame by beat.flame; wait beat.seconds, then
//    sound.music(true). Input still skips; restore the music in clearView() too. An ending's last line
//    holds 4 s before the title.
//  pressure(1 - clock.remaining / seconds) each timer tick: film creeps in .push metres (0 if reduced
//    motion), scales the flame by .flame, and sound.heartbeat(.heartbeatHz). Timers off: never call.
//  Knock back: offer only if game.history.some(e => e.id === 'truth'). After three player knocks
//    (sound.knock(1) each) wait 2.5 s; if knockAnswers(game.state, endingRow) sound.knock(3, {soft:true}).
//    endingRow is the ending's row in endings.js, which must carry teoAlive. Otherwise only rain.
import { nodes } from '../story/index.js';

// scene -> 0-based line -> silence
const BEATS = {
  returns: {2: {seconds:3, knocks:3, flame:.2}},
  recording: {4: {seconds:4}},
  little: {2: {seconds:3}},
  truth: {1: {seconds:3, knocks:3}},
  number: {2: {seconds:3}},
  name: {2: {seconds:3}},
  sealed: {1: {seconds:2.5}},
  home: {1: {seconds:3}},
};
// and the quiet the staging notes ask for by name
for (const node of nodes) for (const text of node.stage ?? []) {
  const when = text.split(' | ')[0], quiet = /\b(?:silence|hold) (\d+) s\b/.exec(text);
  if (quiet && /^\d+$/.test(when)) (BEATS[node.id] ??= {})[when] ??= {seconds:Math.max(2, +quiet[1])};
}
for (const node of nodes) {
  if (node.ending) BEATS[node.id] = {[node.lines.length - 1]: {seconds:4}};
}

/** @returns {{seconds:number, knocks?:number, flame?:number}|null} */
export function beatAfter(nodeId, lineIndex) {
  return BEATS[nodeId]?.[lineIndex] ?? null;
}

/** p: share of the timer already spent, 0 to 1. The heart starts at half and stays under 3 Hz. */
export function pressure(p) {
  const spent = Math.min(1, Math.max(0, p)) || 0;
  return {push:.3 * spent, flame:1 - .65 * spent, heartbeatHz:spent < .5 ? 0 : 1 + 2.4 * (spent - .5)};
}

export function knockAnswers(state, ending) {
  return Boolean(ending?.teoAlive && state?.bonds?.teo >= 1);
}
