// Turns the staging notes on each scene into data the 3D staging can act on.
// One note reads:  when | shot:subject | actor: hands, feel, >look ; actor: ... | note
//   when  'open', a line number (starts with that line) or 'choice'
//   A part that is not about an actor is a note: what the picture does, or what
//   the player can do there.
//   shot  crane, wide, long, medium, two, ots, pov, cu, insert, low, underwater
//         or dawn, then what it is on
// Clips, cues and feelings are the names in round2/PEOPLE-API.md and kit/people.

const feelings = ['neutral', 'worry', 'grief', 'anger', 'fear', 'warm', 'tired'];
// words used in the notes that are cues in the people kit, not feelings
const cueOnly = { nervous: 'fear', think: 'neutral', wait: 'neutral' };
export const actors = ['mara', 'sil', 'teo', 'voss', 'mum', 'oda', 'oldman', 'porter', 'woman', 'girl', 'boy', 'clerk', 'keeper', 'magistrate', 'nurse', 'watchman', 'bride', 'trader', 'attendant', 'courier', 'gatekeeper', 'operator', 'townsfolk', 'guests', 'families', 'householders', 'mayor'];
/** speaker name or stage actor -> the id in kit/people/cast.json */
export const castId = name => ({ voss: 'ines', mum: 'oda', oldman: 'old_man', 'old man': 'old_man' })[name.toLowerCase()] ?? name.toLowerCase();

// First match wins. A note that matches none is prop work: reach() and hold().
/** @type {[RegExp, string][]} */
const clipFor = [
  [/^sit/, 'sit_1'], [/kneel|crouch/, 'crouch'], [/knock/, 'door_knock'],
  [/^(offer|hand-over|hand-her|hand-him|give|slide|hold-out|hand-back|hand-tree)/, 'docs_give'],
  [/^(take-(envelope|mug|lantern|her|red|it|groceries)|lift-.*from)/, 'docs_take'],
  [/^read/, 'docs_read'], [/^(point|finger)/, 'point_right'], [/^carry/, 'carry'],
  [/^walk/, 'walk'], [/^(wave|salute)/, 'wave_1'], [/^shrug/, 'shrug'], [/^lean/, 'lean_rail'],
  [/wipe|hand-over-mouth|close-eyes/, 'touch_face'], [/^(pick|scrape)/, 'pick_up'],
  [/(wheel|winch|valve|crank|unscrew|unclip|tap|wind|mend)/, 'work_mid'], [/^(sew|sign|write|chalk)/, 'work_table'],
  [/^wait/, 'wait_1'],
];

const isActor = new RegExp(`^(${actors.join('|')}): (.*)$`);

function actor(clause) {
  const [, who, rest] = isActor.exec(clause);
  const out = { who, do: '', clip: null, feel: 'neutral', cue: null, look: null };
  for (const part of rest.split(', ')) {
    if (part.startsWith('>')) out.look = part.slice(1);
    else if (feelings.includes(part)) out.feel = part;
    else if (Object.hasOwn(cueOnly, part)) { out.cue = part; out.feel = cueOnly[part]; }
    else out.do = out.do ? out.do + ', ' + part : part;
  }
  out.clip = clipFor.find(([pattern]) => pattern.test(out.do))?.[1] ?? null;
  return out;
}

export function parseBeat(text) {
  const [when, shot, ...rest] = text.split(' | ');
  const [kind, on = ''] = shot.split(':');
  const people = [], notes = [];
  for (const part of rest) {
    for (const clause of part.split(' ; ')) {
      if (isActor.test(clause)) people.push(actor(clause));
      else notes.push(clause.replace(/^(cut|on): /, ''));
    }
  }
  return {
    when: /^\d+$/.test(when) ? +when : when, kind, on, people, note: notes.join(' '),
    // cut when the hands move or the eyes do, never just because a line ended
    cut: people.some(p => p.do) ? 'action' : 'look',
  };
}

export const stageFor = node => (node.stage ?? []).map(parseBeat);

/** The captured-acting cue for someone who has no business of their own. */
export function cueFor(feel, speaking) {
  if (speaking) return feel === 'grief' ? 'talk-sad' : feel === 'anger' ? 'talk-firm' : 'talk';
  return feel === 'grief' ? 'listen-sad' : 'listen';
}
