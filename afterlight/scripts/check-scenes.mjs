// Every scene of the story, checked without playing and without rendering.
//   node scripts/check-scenes.mjs            faults and doubtful lines
//   node scripts/check-scenes.mjs --paths    also one shortest path of choices per ending
//   node scripts/check-scenes.mjs --json F   write the set/light/water/cast combinations (shot-scenes.mjs does this)
// FAULT is wrong. DOUBT needs a person to read the line and judge. Exit code 1 if any FAULT.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { nodes, summaries } from '../src/story/index.js';
import { setFor, castFor, shotFor, daylight, tide } from '../src/film/shots.js';
import { endings as rows, framings } from '../src/film/endings.js';
import { moves, moveFor } from '../src/film/moves.js';
import { makeProp } from '../src/film/props.js';
import { voiceCatalog } from '../src/voice-catalog.js';
import { dialogueId } from '../src/dialogue-id.js';
import { exploreStory } from '../tests/paths.mjs';
import { inFrame } from '../src/film/state.js';

const root = resolve(import.meta.dirname, '..');
const has = file => existsSync(resolve(root, file));
const source = file => readFileSync(resolve(root, file), 'utf8');
const byId = new Map(nodes.map(n => [n.id, n]));
const faults = new Map(), doubts = new Map();
const fault = (scene, what, where) => faults.set(scene + '|' + what, `FAULT | ${scene} | ${what} | ${where}`);
const doubt = (rank, scene, what, where) => doubts.set(scene + '|' + what, [rank, `DOUBT | ${scene} | ${what} | ${where}`]);
const read = (value, state) => typeof value === 'function' ? value(state) : value;

const storyFile = id => 'src/story/' + (['pump', 'spire', 'ferry'].find(r => id.startsWith(r + '-')) ?? 'opening') + '.js';
const storyLines = new Map();
function at(node, line) {
  const file = storyFile(node.id);
  if (!storyLines.has(file)) storyLines.set(file, source(file).split('\n'));
  const n = storyLines.get(file).findIndex(l => l.includes(`'${node.id}'`) && /scene\(|end\(|crisis\(|step\w*\(/.test(l));
  return `${file}${n < 0 ? '' : ':' + (n + 1)}${line === undefined ? '' : ' line ' + line}`;
}

// Which set and cast film.js shows: its own statements, run here, so this cannot drift from the game.
const filmSource = source('src/film/film.js');
const statements = pattern => {
  const found = filmSource.match(pattern);
  if (!found) throw new Error('check-scenes: film.js no longer picks the set and cast the way ' + pattern + ' expects');
  return found[0];
};
const filmShot = new Function('spec', 'node', 'art', 'setFor', 'castFor', 'endings', [
  statements(/(?:const early =[\s\S]*?)?const row = !spec\.title[\s\S]*?const set = [^;]+;/),
  statements(/(?:const|let) cast = spec\.title [^;]+;(?:\s*if \(.*?\) cast = [^\n]+)*/),
  // moved: film.js names a different set for this one line
  "return {row, set, cast, moved:typeof moved === 'string'};",
].join('\n'));

const setIndex = new Map([...source('src/film/sets/index.js').matchAll(/^\s*(\w+): \(\) => import\('\.\/([\w-]+)\.js'\)/gm)]
  .map(m => [m[1], m[2]]));
for (const [name, file] of setIndex) if (!has(`src/film/sets/${file}.js`)) fault('-', `set "${name}" has no module`, 'src/film/sets/index.js');
for (const who of ['mara', 'sil', 'teo', 'ines', 'oda', 'spare']) {
  if (!has(`assets/models/humans/${who}.glb`)) fault('-', `no body model for ${who}`, `assets/models/humans/${who}.glb`);
}

// ---- the graph ----
for (const node of nodes) {
  for (const c of node.choices) if (!byId.has(c.to)) fault(node.id, `choice ${c.id} goes to missing scene ${c.to}`, at(node));
  if (!node.ending && !node.choices.length) fault(node.id, 'dead end that is not an ending', at(node));
  if (node.ending && node.choices.length) fault(node.id, 'ending that still has choices', at(node));
}
let explored = {statesByNode:new Map(), pathsByEnding:new Map(), reachableNodes:new Set()};
try { explored = exploreStory(nodes); }
catch (error) { fault('-', 'story walk failed: ' + error.message.slice(0, 300), 'tests/paths.mjs'); }
const {statesByNode, pathsByEnding, reachableNodes} = explored;
for (const node of nodes) {
  if (!reachableNodes.has(node.id)) fault(node.id, 'cannot be reached from the title', at(node));
  else if (node.ending && !pathsByEnding.has(node.id)) fault(node.id, 'ending has no path', at(node));
}
// With timers off (a setting) the timeout choices are gone: can every ending still be reached?
{
  const seen = new Set(), queue = [['returns', {flags:{}, bonds:{sil:0, teo:0, ines:0}}]], found = new Set();
  while (queue.length) {
    const [id, state] = queue.pop();
    const key = id + JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    const node = byId.get(id);
    if (!node) continue;
    if (node.ending) { found.add(id); continue; }
    const offered = node.choices.filter(c => !c.timeout && (!c.when || c.when(state)));
    if (!offered.length) fault(id, 'no button to press once timeout choices are hidden', at(node));
    for (const c of offered) {
      const bonds = {...state.bonds};
      for (const [who, d] of Object.entries(c.bond ?? {})) bonds[who] += d;
      queue.push([c.to, {flags:{...state.flags, ...c.set}, bonds}]);
    }
  }
  for (const node of nodes) if (node.ending && !found.has(node.id) && pathsByEnding.has(node.id)) {
    fault(node.id, 'ending only reachable by letting a timer run out', at(node));
  }
}

// ---- what each moment shows ----
// What the place heading says the picture should be. Independent of the list in shots.js.
const HEADINGS = [
  [/nine years ago/, ['memory']],
  [/wheelhouse|wireless/i, ['wheelhouse']],
  [/Quince · (foredeck|aft deck)/, ['deck']],
  [/hill stairs|[Nn]ight market|[Ff]ish pier|freight slip|Fish stairs/, ['market']],
  [/Signal tower/, ['tower']],
  [/vault|Records hall|bonded|counting room/i, ['vault']],
  [/Office of|intake desk|reception|canteen|holding room|Night court|Customs · (parcel|packing)|pay window|Dock Nine · office/, ['office']],
  [/South Sump|tide house|Wheel pit|Fitter|Starter|Sorting|Rack lift|Pump gallery|Engine house|culvert|service landing|distribution|Intake yard/, ['sump']],
  [/infirmary|sick bay|Fever ward|Palm house$|goods lift|upper floor/i, ['ward']],
  [/chimney|tiled roof|viaduct|The Thread|reservoir|Garden|Mud flats|The hill$|High road|bypass|Palm house roof/i, ['heights']],
];
// Words that place the speaker somewhere. Said on a set not listed, a person reads the line.
const WORDS = [
  [/hill stairs|turnstile|watchman|fishmonger|the stalls?\b|night market/i, ['market']],
  [/(your|her|my) desk|\bdrawer\b|petty cash|the clerk|office printer/i, ['office', 'vault', 'tower']],
  [/returns tunnel|shelf tags|brass (empty )?cases|full vault/i, ['vault']],
  [/on my deck|\bthe deck\b|\bthe rail\b|at the wheel|\bkeel\b|drip tray|the Quince (shudders|swings|backs|settles)/i, ['deck', 'wheelhouse', 'quay']],
  [/the sorter|wheel pit|sluice|\bvalve/i, ['sump']],
  [/switchboard/i, ['sump', 'office', 'tower', 'wheelhouse']],
  [/ward window|the beds?\b/i, ['ward', 'deck', 'quay']],
];
const BOATS = ['deck', 'wheelhouse'];
// Scenes that are deliberately somewhere other than their heading.
const MEANT = {returns:'deck', cables:'deck', 'ferry-baths':'deck', 'ferry-lift':'deck', 'ferry-customs':'quay'};

const combos = new Map(), voiced = new Map(), meant = new Set(), coats = new Map();
let lineCount = 0;
const moments = new Set(); // distinct scene, line and set
// every camera the ray pass (shot-scenes.mjs) has to try: shots alternate, so each carries the shot before it
const cameras = new Map();
let chain = {};
function camera(node, state, line, art, speaker, choosing, set, cast, last, insert) {
  if (chain.node !== node.id || chain.state !== state || line === 0) chain = {node:node.id, state, prev:''};
  // what was carried moves people: one camera for every way they end up standing
  const carried = inFrame(state);
  const apart = ['sil', 'teo', 'ines'].map(who => cast.includes(who) && cast.includes('mara') ? carried[who + 'Dist'] : 0).join();
  const add = (prev, extra) => {
    const key = [node.id, line, set, cast, art, speaker, choosing, prev, extra, apart].join('|');
    if (!cameras.has(key)) cameras.set(key, {node:node.id, line, set, cast, art, speaker, choosing, prev, state, ending:Boolean(last),
      insert:extra, text:read(node.lines[line]?.[1], state) ?? ''});
  };
  const next = prev => /^ferry-(account|forgery|promise)$/.test(node.id) && !line ? 'cu:mara'
    : last ? 'ending' : !choosing && moveFor(node.id, line) ? 'move' : shotFor({set, art, speaker, cast, line, prev, choosing}).key;
  add(chain.prev, insert);
  const key = next(chain.prev);
  // the scene before may have ended on the same setup: then this one opens on the other
  if (!line && next(key) !== key) add(key, insert);
  chain.prev = key;
}

function show(node, state, line, art, speaker, choosing) {
  const spec = {title:false, pov:false, line, state};
  // row is null where film.js stages this line like any other scene, not as the ending's own picture
  const {row, set, cast, moved} = filmShot(spec, node, art, setFor, castFor, rows);
  if (moved || MEANT[node.id] === set) meant.add(node.id + ' ' + line);
  moments.add(node.id + ' ' + line + ' ' + set);
  if (!setIndex.has(set)) { fault(node.id, `set "${set}" is not in the sets index`, 'src/film/shots.js'); return null; }
  const last = row && line >= node.lines.length - 1;
  camera(node, state, line, art, speaker, choosing, set, cast, last);
  if (choosing && node.interaction === 'satchel') for (const thing of ['bag', 'pencil', 'key', 'lamp', 'letters']) camera(node, state, line, art, '', false, set, cast, false, thing);
  if (choosing && node.interaction === 'tuner') camera(node, state, line, art, '', true, set, cast, false, 'radio');
  const water = +(row ? row.water : tide(node.time)).toFixed(2);
  const light = row ? row.light : daylight(node.time);
  // A close-up of a thing: only deck and wheelhouse carry the night bag, so elsewhere film.js aims at a hand
  // and the frame is filled by the coat beside it.
  const shot = !choosing && !last && !moveFor(node.id, line) && shotFor({set, art, speaker, cast, line, choosing});
  const insert = shot && shot.kind === 'insert' ? ' insert:' + shot.on : '';
  const noTable = insert === ' insert:lantern' && !['deck', 'wheelhouse'].includes(set);
  // fixed once film.js frame() turns that close-up into one of the person
  if (noTable && !/want\.on === 'lantern' && !set\.props/.test(filmSource)) {
    if (!coats.has(node.id)) coats.set(node.id, {node, set, lines:new Set()});
    coats.get(node.id).lines.add(line);
  }
  // every ending (object and camera of its own), a line film.js moves by name, each kind of close-up per set,
  // and every scene with a close-up that has nothing of its own to look at (no table lantern; the radio)
  const own = last ? ' ' + node.id + ' ending' : moved ? ' ' + node.id + ':' + line :
    insert + (noTable || insert === ' insert:radio' ? ' ' + node.id : '');
  const combo = [set, light, water, [...cast].sort().join('+')].join(' ') + own;
  if (!combos.has(combo)) {
    combos.set(combo, {combo, set, light, water, cast, node:node.id, line, state, art, speaker, text:read(node.lines[line]?.[1], state) ?? '',
      choosing, ending:Boolean(last), uses:[]});
  }
  const entry = combos.get(combo);
  if (!entry.uses.includes(node.id)) entry.uses.push(node.id);
  return set;
}

for (const node of nodes) {
  lineCount += node.lines.length;
  if (typeof node.place !== 'string' || !node.place) fault(node.id, 'no place heading', at(node));
  const states = statesByNode.get(node.id) ?? [{flags:{}, bonds:{sil:0, teo:0, ines:0}}];
  const shown = [];
  for (const state of states) {
    for (const [i, [speaker, script, own]] of node.lines.entries()) {
      const art = read(own || node.art, state) || '';
      const text = read(script, state);
      if (typeof text !== 'string' || !text.trim()) { fault(node.id, 'empty line', at(node, i)); continue; }
      const set = show(node, state, i, art, speaker, false);
      // a cut to Teo's end of the telephone is meant, not a misplaced scene
      if (set && art !== 'teo-phone') shown.push({i, set, speaker, text});
      if (speaker) voiced.set(dialogueId(speaker, text), {node, i, speaker, text});
    }
    const n = node.lines.length;
    const lastArt = read(node.lines.at(-1)?.[2] || node.art, state) || '';
    if (node.ending) show(node, state, n, read(node.epilogue, state) || '', '', false);
    else if (node.choices.length > 1 || node.interaction) show(node, state, n, node.interaction === 'satchel' ? 'light' : lastArt, '', true);
  }
  const heading = HEADINGS.find(([p]) => p.test(node.place))?.[1];
  const onSets = [...new Set(shown.map(s => s.set))];
  if (!heading && onSets.includes('quay') && !/quay/i.test(node.place)) {
    doubt(2, node.id, `place "${node.place}" matches no rule and plays on the quay`, 'src/film/shots.js rooms');
  }
  for (const set of onSets) {
    if (!heading || heading.includes(set)) continue;
    const lines = shown.filter(s => s.set === set && !meant.has(node.id + ' ' + s.i)).map(s => s.i);
    if (!lines.length) continue;
    const where = rows[node.id] ? 'src/film/endings.js row / film.js early' : 'src/film/shots.js setFor';
    const what = `heading "${node.place}" but lines ${[...new Set(lines)].join(',')} play on ${set}`;
    // words aboard a boat that belong on land are the fault seen in play; other mismatches get read
    const hard = !rows[node.id] && MEANT[node.id] !== set && BOATS.includes(set) && ['market', 'office', 'vault'].some(h => heading.includes(h));
    if (hard) fault(node.id, what, where);
    else doubt(rows[node.id] ? 1 : 3, node.id, what, where);
  }
  for (const {i, set, text} of shown) { // every state variant; the doubt map folds repeats
    for (const [pattern, fits] of WORDS) {
      const word = text.match(pattern)?.[0];
      if (word && !fits.includes(set) && !meant.has(node.id + ' ' + i)) {
        doubt(BOATS.includes(set) ? 0 : 4, node.id, `line ${i} says "${word}" on set ${set}: "${text.slice(0, 90)}"`,
          rows[node.id] ? 'src/film/endings.js row' : at(node, i));
      }
    }
  }
}

for (const {node, set, lines} of coats.values()) {
  fault(node.id, `lines ${[...lines].join(',')}: close-up of a lantern the ${set} set does not have, frame is filled by a coat`,
    'src/film/film.js frame() insert / shots.js shotFor');
}

// ---- voices ----
for (const [id, {node, i, speaker, text}] of voiced) {
  const say = `${speaker}: "${text.slice(0, 60)}"`;
  if (!(id in voiceCatalog)) fault(node.id, `no voice take for ${say}`, at(node, i) + ' / src/voice-catalog.js');
  else if (!has(`assets/voices/${id}.m4a`)) fault(node.id, `catalog lists ${id}.m4a but the file is missing, ${say}`, 'assets/voices');
  else if (!has(`assets/lips/${id}.json`)) fault(node.id, `no lip track ${id}.json (failed request), ${say}`, 'assets/lips');
}

// ---- endings ----
for (const node of nodes.filter(n => n.ending)) {
  const row = rows[node.id];
  if (!summaries[node.id]) fault(node.id, 'ending has no summary text', 'src/story/*-summaries.js');
  if (!row) { fault(node.id, 'ending has no staging row', 'src/film/endings.js'); continue; }
  if (!setIndex.has(row.set)) fault(node.id, `ending set "${row.set}" is not in the sets index`, 'src/film/endings.js');
  if (!framings.includes(row.framing)) fault(node.id, `unknown framing ${row.framing}`, 'src/film/endings.js');
  if (!['night', 'first', 'day'].includes(row.light)) fault(node.id, `unknown light ${row.light}`, 'src/film/endings.js');
  try { makeProp(row.prop.kind, row.prop.color, row.prop.count); }
  catch (error) { fault(node.id, `ending object fails to build: ${error.message.slice(0, 90)}`, 'src/film/props.js'); }
}
for (const id of Object.keys(rows)) if (!byId.get(id)?.ending) fault(id, 'staging row for a scene that is not an ending', 'src/film/endings.js');
for (const [id, byLine] of Object.entries(moves)) for (const line of Object.keys(byLine)) {
  if (!byId.has(id) || +line >= byId.get(id).lines.length) fault(id, `camera move for a line that does not exist (${line})`, 'src/film/moves.js');
}

// ---- report ----
const list = [...faults.values()];
const maybe = [...doubts.values()].sort((a, b) => a[0] - b[0]).map(d => d[1]);
console.log(list.join('\n'));
console.log(maybe.join('\n'));
if (process.argv.includes('--paths')) {
  console.log('\nShortest path to each ending (choice ids from the title, New story):');
  for (const [id, path] of pathsByEnding) console.log(`${id}: ${path.map(s => s.choice).join(' ')}`);
}
const each = process.argv.indexOf('--moments');
if (each > 0) writeFileSync(process.argv[each + 1], JSON.stringify([...cameras.values()]));
const json = process.argv.indexOf('--json');
if (json > 0) writeFileSync(process.argv[json + 1], JSON.stringify([...combos.values()]));
console.log(`\n${nodes.length} scenes, ${lineCount} lines, ${moments.size} scene/line/set moments, ${voiced.size} spoken takes, ` +
  `${nodes.filter(n => n.ending).length} endings (${pathsByEnding.size} reachable), ${combos.size} set/light/water/cast combinations.`);
console.log(`${list.length} FAULT, ${maybe.length} DOUBT.`);
process.exit(list.length ? 1 : 0);
