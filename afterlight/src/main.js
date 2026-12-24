import './film/lamp-loop.js'; // first: it rewrites three's light code before anything copies it
import { mergeProgress } from './story/merge.js';
import { upgradeProgress, completedSummary } from './story/progress.js';
import { enterWorld, isWorld } from './worlds.js';
import { mountLanternWater } from './lantern-water.js';
import { nodes, chapters, summaries } from './story/index.js';
import { Game } from './engine.js';
import { loadGame, saveGame, clearGame } from './storage.js';
import { Soundscape } from './audio.js';
import { DialogueTrack, createReplay } from './dialogue.js';
import { voiceCatalog } from './voice-catalog.js';
import { createFilm } from './film/film.js';
import { STREET } from './film/street-on.js';
import { consequence, costOf, hintFor } from './prices.js';
import { beatAfter, knockAnswers, pressure } from './film/beats.js';
import { bindHold, mountAct, MOMENTS } from './film/hold.js';
import { montage } from './film/kept.js';
import { createNight } from './night/play.js';
import { endings as stagings } from './film/endings.js';
import { lossFor } from './film/loss.js';
import { mountChart } from './chart.js';
import { mountTuner } from './tuner.js';
import { mountSwitchboard } from './switchboard.js';
import { mountPatch, patchBoard } from './patch.js';
import { mountNotes } from './notes.js';
import { mountBell, mountSatchel } from './objects.js';
import { clockCard, endingEyebrow, openingCard } from './clock-card.js';
import { firstStart } from './prepare.js';
import { forgetRadio, radioQuiet } from './clock-radio.js';
import { bindPad, choiceForKey, dynamic, icon, layoutChoices, lineSeconds, mark, num, offered, speakerColour,
  storyDefault, timeLimit, tool } from './ui.js';
import { dialogueId } from './dialogue-id.js';

const $ = id => document.getElementById(id);
const app = $('game'), surface = $('surface'), screen = $('screen'), hud = $('hud');
const overlay = $('overlay'), stage = $('stage'), echo = $('echo');
const modal = /** @type {HTMLDialogElement} */ ($('confirm'));
const sound = new Soundscape();
const voice = new DialogueTrack(voiceCatalog,{
  create(url) {
    const audio = new Audio(url);
    film.listen(audio,url);
    return audio;
  },
  wire:audio => sound.voiceLine(audio),
  onActivity:active => sound.setSpeaking(active),
  onError(error) {
    console.warn('Afterlight speech', error); // the subtitle already carries the line
    $('screen').setAttribute('data-unvoiced',''); // even for a player who keeps subtitles off
  },
});
const voiced = voice.available;
const replayAudio = createReplay(voiceCatalog,{
  wire:audio => sound.voiceLine(audio),
  onActivity:active => sound.setSpeaking(active),
  onError(error) { console.warn('Afterlight replay', error); }, // the transcript is on screen already
});
const endings = nodes.filter(n => n.chapter === 7);
const byId = new Map(nodes.map(n => [n.id, n]));
const SETTINGS_KEY = 'afterlight.settings.v1';
const defaults = {volume:72, muted:false, voices:true, quality:'high', timers:'normal', text:'normal',
  motion:!window.matchMedia('(prefers-reduced-motion: reduce)').matches, effects:true, subtitles:true,
  ambienceVolume:100, musicVolume:100, voiceVolume:100, effectsVolume:100};
let prefs = {...defaults};
let game = new Game(nodes);
let hasStory = false, invalidSave = false, unsaved = false;
let panelInvoker = null;
let baseline = null, lastStored = 'null';
let view = 'title', panel = '', lastPanel = '', cleanup = null, interaction = null;
let audioReady = false, hideWarning = 0, eventTimer = 0;
let frame = 0, reminder = '', walked = false;
let clock = null, committing = 0, weighTimer = 0;
let auto = false, nextLine = 0, renderCount = 0, endTimer = 0;
// playing inside the picture: the thing being done, and how long since the player last did anything
let act = null, acted = 0, actTimer = 0, playing = false;
let beaten = false, held = false, holds = [], keeping = null, keptTimer = 0, knocks = 0, knockTimer = 0;
const reduced = () => !prefs.motion;
const suspended = () => Boolean(panel || modal.open || document.hidden);
// a place still being built: nothing moves the story on until the player can see it
const covered = () => Boolean(document.querySelector('.world-loading.cover'));
const atChoices = () => game.line === game.node.lines.length && !game.ended;
const isLinear = () => game.choices.length === 1 && !game.node.interaction && !game.node.seconds;

function warn(message, error = null) {
  if (error) console.error(error);
  const notice = $('notice');
  clearTimeout(hideWarning);
  notice.hidden = false;
  notice.textContent = message;
  hideWarning = window.setTimeout(() => { notice.hidden = true; }, 6000);
}
try {
  const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  if (stored) {
    for (const key of Object.keys(defaults)) {
      if (typeof stored[key] === typeof defaults[key]) prefs[key] = stored[key];
    }
    if (!['high','low','off'].includes(prefs.quality)) prefs.quality = defaults.quality;
    if (!['normal','long','off'].includes(prefs.timers)) prefs.timers = defaults.timers;
    if (!['normal','large','larger'].includes(prefs.text)) prefs.text = defaults.text;
    for (const key of ['volume','ambienceVolume','musicVolume','voiceVolume','effectsVolume']) prefs[key] = Math.max(0, Math.min(100, prefs[key]));
  }
} catch (error) {
  warn('Could not read your preferences. Using standard settings.', error);
}
try {
  const stored = loadGame();
  if (stored) {
    game = new Game(nodes, upgradeProgress(stored));
    hasStory = true;
    baseline = game.serialize();
    lastStored = JSON.stringify(stored);
  }
} catch (error) {
  invalidSave = true;
  console.error(error);
}
const film = createFilm(stage,{quality:prefs.quality === 'high' ? 'high' : 'low'});
// a change of place: the film calls this while it builds (clock-card.js)
// while her face is up (startNew) it is the only card: what is built behind it is waited for, not covered again
let facing = false, behind = null;
film.card = until => {
  if (facing) return behind = until();
  const history = game.history;
  if (!history.length) forgetRadio();
  const level = prefs.muted || !prefs.voices ? 0 : prefs.volume / 100 * prefs.voiceVolume / 100 * .5;
  // at the end of the story nothing may hold the player behind a card: 2.5 s at most, a press goes on (what you kept
  // is skipped), and the picture comes when it can
  const short = game.ended && {most:2500, press:() => keeping?.()};
  return clockCard({...short,time:game.node.time, place:game.node.place, scene:game.node.id, order:nodes.map(node => node.id),
    until, visited:history.map(step => step.id),
    radio:!short && sound.context && {context:sound.context, level,
      onStart:() => sound.setSpeaking(level > 0), onEnd:() => sound.setSpeaking(voice.speaking)},
    // what she has done, newest first, for a long wait
    did:history.reverse().flatMap(({id, choice}) => {
      const node = byId.get(id), made = node.choices.find(c => c.id === choice);
      return made && consequence(node, made) || [];
    })});
};
// the night's pieces, which run between the story's lines (src/night)
const night = createNight({game:() => game, film, voice, sound, catalog:voiceCatalog, voiced, prefs, screen, app,
  volume:() => prefs.muted ? 0 : prefs.volume / 100 * prefs.voiceVolume / 100,
  show:() => { // the node's own picture for the line that is next, nobody speaking yet
    const {node, line} = game;
    changeScene(node.mood,{art:artFor(node.lines[Math.min(line,node.lines.length-1)]), line, choosing:atChoices(), speaker:'', text:''});
    return film.loading;
  }});
function save() {
  // A blocked write must never make an active story disappear from the menu.
  hasStory = true;
  invalidSave = false;
  try {
    // Advancing this window moves the cursor. A parallel window may also
    // have completed a route that was unknown at our previous save.
    const latest = loadGame();
    let snapshot = game.serialize();
    if (latest && JSON.stringify(latest) !== lastStored) {
      const incoming = new Game(nodes,upgradeProgress(latest));
      snapshot = mergeProgress(baseline,snapshot,incoming.serialize());
      game = new Game(nodes,snapshot);
    }
    const record = {...snapshot,edition:2};
    saveGame(record);
    baseline = snapshot;
    lastStored = JSON.stringify(record);
    unsaved = false;
  } catch (error) {
    if (!unsaved) warn('Autosave unavailable. Keep this window open to continue your story.', error);
    unsaved = true;
  }
}
function applyOptions(store = false) {
  const volume = prefs.muted ? 0 : prefs.volume / 100;
  sound.setVolume(volume);
  for (const bus of ['ambience','music','effects']) sound.setLevel(bus, prefs[bus + 'Volume'] / 100);
  voice.setVolume(volume * prefs.voiceVolume / 100);
  replayAudio.setVolume(volume * prefs.voiceVolume / 100);
  if (!prefs.voices) voice.stop();
  film.motion = prefs.motion;
  app.classList.toggle('still', !prefs.motion);
  app.dataset.text = prefs.text;
  app.dataset.subtitles = prefs.subtitles ? 'on' : 'off';
  if (store) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs)); }
    catch (error) { warn('Changes will only apply in this window.', error); }
  }
}
async function unlock() {
  if (audioReady) return;
  audioReady = await sound.start();
  if (!audioReady && !document.hidden) warn('Sound is unavailable. Check this browser’s audio permissions.');
}
// Music follows the mood; the picture is staged in 3D, or cuts to black
// where the story has no set.
function changeScene(mood, spec) {
  if (spec.title) sound.scene(mood); else sound.story(game.node, game.line);
  app.dataset.film = film.show({node:game.node, state:game.state, ...spec, mood}) ? 'set' : 'black';
  sound.place({lane:'quay', stairs:'quay', kitchen:'wheelhouse'}[film.place] ?? film.place);
}
function screenMode(mode) { view = mode; app.dataset.view = mode; }
function clearView() {
  clearTimeout(endTimer);
  clearTimeout(committing);
  clearTimeout(weighTimer);
  committing = 0;
  voice.stop();
  clearTimeout(nextLine);
  clearTimeout(knockTimer);
  clearTimeout(keptTimer);
  beaten = held = false;
  knocks = 0;
  keeping = null;
  holds.splice(0).forEach(h => h.dispose());
  clearTimeout(actTimer);
  dropAct();
  endStreet();
  cancelAnimationFrame(frame);
  interaction?.destroy();
  interaction = null;
  clock = null;
  film.pins(null);
  screen.replaceChildren();
  screen.removeAttribute('class');
  screen.removeAttribute('data-side');
  screen.removeAttribute('data-scene');
  screen.removeAttribute('data-line');
  renderCount++;
  delete app.dataset.staging;
}
function dropAct() {
  act?.ui?.dispose();
  act?.world.end();
  act = null;
  playing = false;
}
// what an action sounds like as things happen to it (hold.js onEvent)
function actSound(kind, name) {
  if (name === 'press') sound.cue(kind === 'hold' || kind === 'let' ? 'brass' : 'rotate');
  else if (name === 'release') sound.cue('close');
  else if (name === 'throw') sound.cue('rotate');
  else if (name === 'knock' || name === 'lost') sound.knock(1,{soft:name === 'lost'});
  else if (name === 'miss') sound.cue('splash');
  else if (name === 'slip') { sound.cue('splash'); sound.knock(1,{soft:true}); }
  else if (name === 'slam') { sound.knock(1); sound.cue('brass'); }
  else if (name === 'help') sound.cue('brass');
}
// The things done in the picture at this line, one after another; the story waits for them.
function play(list, i = 0) {
  const want = list[i], world = want && film.act(want, () => sound.cue(want.prop === 'sheet' || want.paper ? 'ink' : want.kind === 'turn' ? 'rotate' : 'close'));
  if (!world) return;
  // only shown: her hand does it while the line is said, and nothing waits for it
  if (want.auto) { act = {ui:null, world}; return; }
  const token = renderCount;
  clearTimeout(nextLine);
  let turned = 0;
  const street = STREET && want.street ? streetAct() : null; // the gate wheel with our street beyond it
  const ui = mountAct(screen, {...want, reducedMotion:reduced(),
    onProgress:(p, done, state) => {
      world.progress(p, done, state);
      if (!done) street?.progress(p, state.down);
      sound.voyage(state.down && !done && !street?.dry && want.kind !== 'knock' && want.kind !== 'catch' ? .15 + .85 * p : null);
      // a wheel creaks as it goes round
      if ((want.kind === 'turn' || want.kind === 'heavy') && Math.floor(p * 6) !== turned) { turned = Math.floor(p * 6); sound.cue('rotate'); }
    },
    onEvent:name => { world.event(name); street?.event(name); actSound(want.kind, name); },
    onDone:({by, slips}) => {
      acted = performance.now();
      sound.voyage(null);
      if (!street) sound.cue(want.world === 'bell' ? 'bell' : want.kind === 'catch' ? 'splash' : want.kind === 'turn' || want.kind === 'heavy' ? 'rotate' : 'select');
      const told = by === 'story' ? want.without : slips ? want.hurt : '';
      if (told) feedback(told);
      const after = () => {
        if (token !== renderCount) return;
        playing = false;
        if (street) endStreet();
        if (i + 1 < list.length) { dropAct(); play(list, i + 1); return; }
        act?.ui?.dispose();
        act = null; // the picture keeps what was done until the next shot
        scheduleAuto();
      };
      // the gate wheel: the water takes the picture next, and nothing moves on until it has
      if (want.world === 'together' && film.drowning) {
        playing = true;
        const drown = () => {
          if (street) { sound.hush(0); sound.music(true); } // the drowning is heard as ever
          world.free();
          Promise.race([film.drowning(), new Promise(done => setTimeout(done, 40000))]).then(after, after);
        };
        if (street) lightWindow(token, drown); else drown();
      // a breath to see what it did
      } else actTimer = window.setTimeout(after, by === 'story' || slips ? 2200 : 900);
    },
  });
  act = {ui, world};
}
const busy = () => Boolean(act?.ui && !act.ui.done) || playing || performance.now() - acted < 700;
// The night street (recording:3, film/street-on.js). Past the first fifth the ring and the words leave the picture
// (film.css), a nudge brings them back; the music goes with the first lamp, the rain with the last.
function streetAct() {
  let nudged = false, quiet = false, open = false, gone = 0, breathed = 0;
  return {
    dry:false, // only iron from here: no rain, no rush
    progress(p, down) {
      if (p > .03 && !open) { open = true; sound.hush(-1); } // the street is open to you: its rain comes forward
      // let go and it waits: rain, and somebody breathing
      const now = performance.now();
      if (down) breathed = now - 3000;
      else if (p > .03 && now - breathed > 4300) { breathed = now; sound.breath(); }
      app.dataset.street = p > .2 && !nudged ? 'deep' : 'near';
      const out = film.street?.()?.lamps ?? 0; // how many of her three lamps the water has put out
      if (out > gone) { gone = out; sound.fizz(); } // each lamp is heard going under
      if (!quiet && out > 0) { quiet = true; sound.music(false, {hold:false}); }
      if (!this.dry && out > 2) { this.dry = true; sound.hush(1); }
    },
    event(name) { if (name === 'nudge' || name === 'press') nudged = name === 'nudge'; },
  };
}
// The water is at her sill and the wheel has stopped. The picture is clean from here: the eye goes out to her
// window (acts.js, 2.2 s), and as it arrives a bell, the window lit, two soft knocks. It is held, with nothing else on
// screen, until three seconds after the knocks (four after the eye arrived). Then the drowning, as ever. A paused game
// holds it.
function lightWindow(token, done) {
  const steps = [[1.8, () => { app.dataset.street = 'wake'; sound.cue('bell'); film.wake?.(); }],
    [1, () => sound.knock(2,{soft:true})],
    [3.6, () => { app.dataset.street = 'deep'; done(); }]];
  let i = 0, left = steps[0][0];
  const tick = () => {
    if (token !== renderCount) return;
    if (!suspended()) left -= .1;
    if (left <= 0) {
      steps[i][1]();
      if (++i === steps.length) return;
      left = steps[i][0];
    }
    actTimer = window.setTimeout(tick,100);
  };
  app.dataset.street = 'still';
  sound.music(false, {hold:false}); // a wheel turned at one press (calm) never passed the lamps
  sound.hush(1);
  actTimer = window.setTimeout(tick,100);
}
// the music, the rain and the words as they were
function endStreet() {
  delete app.dataset.street;
  sound.hush(0);
  sound.music(true);
}
function feedback(text, glyph = 'lantern') {
  if (!prefs.effects || !text) return;
  clearTimeout(eventTimer);
  echo.innerHTML = `${icon(glyph)}<span>${text}</span>`;
  echo.classList.remove('visible');
  void echo.offsetWidth;
  echo.classList.add('visible');
  eventTimer = window.setTimeout(() => echo.classList.remove('visible'), 3400);
}
// the two choices made with the story's own buttons: the lantern's is one of them
const deciding = () => view === 'choices' || view === 'lantern';
function weigh(id) {
  clearTimeout(weighTimer);
  if (!deciding() || committing || suspended() || game.node.patch) return; // the plug shows who (patch.js)
  const choice = game.choices.find(c => c.id === id);
  // the camera turns to what this one costs; the words stay where they are (ui.js)
  if (!choice) return;
  // marked at once, so a pointer still moving over it does not keep putting the look off
  screen.querySelector('.dilemma')?.setAttribute('data-weighing', id);
  weighTimer = window.setTimeout(() => film.consider(costOf(game.node,choice,game.state)),220);
}
let stamped = {key:'', at:0}, aim = {text:'', at:0}, touched = '';
function header() {
  const {node} = game;
  if (view === 'title' || view === 'chapter' || view === 'flood') { hud.innerHTML = ''; return; }
  const seconds = at => (performance.now() - at) / 1000;
  // where: said once as the place changes. When: always there.
  const key = node.place + node.time;
  if (key !== stamped.key) stamped = {key, at:performance.now()};
  // what she is trying to do, quieter after the player's first move in a scene; new words light up
  // (the walk on the quay says its own)
  const goal = !game.ended && view !== 'walk' && view !== 'kept' && (node.later && game.line >= node.later[0] ? node.later[1] : node.goal) || '';
  if (goal && goal !== aim.text) aim = {text:goal, at:performance.now()};
  const age = seconds(stamped.at), fresh = seconds(aim.at);
  // the ending's own heading gives its place and hour
  hud.innerHTML = `<div class="where"${view === 'end' ? ' hidden' : ''}>
      <p class="stamp"><time>${node.time}</time>${age < 7 ? `<span style="animation-delay:-${age.toFixed(2)}s">${node.place}</span>` : ''}</p>
      ${goal ? `<p class="goal${touched === node.id ? ' gone' : fresh < 2.6 ? ' new' : ''}" style="animation-delay:-${fresh.toFixed(2)}s">${goal}</p>` : ''}
    </div>
    <button class="pause-mark" data-do="pause" title="Pause (Esc)" aria-label="Pause (Esc)"><i></i><i></i></button>`;
}
// Everything a chapter can still show from here, nearest first.
function chapterFrom(node) {
  const list = [node], seen = new Set([node.id]);
  for (let i = 0; i < list.length; i++) for (const {to} of list[i].choices ?? []) {
    const next = byId.get(to);
    if (next && next.chapter === node.chapter && !seen.has(to)) { seen.add(to); list.push(next); }
  }
  return list;
}
// A chapter is asked for as soon as one of its pictures is: what of it is not built comes under the card (film.js).
let asked = 0;
function askChapter(node) {
  if (node.chapter === asked) return;
  asked = node.chapter;
  film.preload?.(film.places?.(chapterFrom(node)) ?? []);
}
// The night's branching so far, at the end of a chapter: what was taken, what was not, and a way back.
function chapterEnd(finished) {
  clearView();
  screenMode('chapter');
  header();
  echo.classList.remove('visible');
  film.setPaused(true);
  // the game stands at the next chapter already: its first place is built while the chart is read
  film.preload?.(film.places?.(chapterFrom(game.node)) ?? [game.node]);
  sound.cue('open');
  const token = renderCount;
  const onward = () => { if (token === renderCount) render(true); };
  const dispose = mountChart(screen, {nodes, chapters, sound, finished, history:game.history, discoveries:game.discoveries,
    completedDecisions:game.completedDecisions, summaryForNode:id => completedSummary(game,id),
    onClose:onward, onReturnToStory:onward, onReplay:replay});
  interaction = {destroy:dispose, setPaused() {}, key() {}};
}
function menuItem(id, text, caption = '') {
  return `<button class="menu-item" data-do="${id}"><span class="selector"></span><span>${text}${caption ? `<small>${caption}</small>` : ''}</span></button>`;
}
let warming = null, placesBuilt = 0, warmingMax = 1;
function warmedBefore() {
  try { return Boolean(localStorage.getItem('afterlight.warmed')); } catch { return false; }
}
/** Begin and Continue work at once; the line under them only says what is still being built. */
function gate() {
  if (!warming) screen.querySelector('.warming')?.remove();
}
function menu() {
  clearView();
  auto = false;
  screenMode('title');
  changeScene('title',{title:true, art:'title'});
  film.setPaused(false);
  film.setActive(true);
  // the opening's places are built behind the title, so nothing has to be while they play
  if (warming === null) {
    warming = true;
    const onTitle = () => Boolean(screen.querySelector('.title-block'));
    // Only the title's quay and the first place needed stand between the player and Begin; a finished
    // story needs just the quay, and its ending is built while the title is up.
    const continues = hasStory && !game.ended, ended = hasStory && game.ended;
    const needed = ended ? ['quay'] : [...film.places?.(chapterFrom(continues ? game.node : byId.get('returns'))) ?? [], 'quay'];
    warmingMax = needed.length;
    Promise.race([film.preload?.(needed, done => {
      const bar = /** @type {HTMLProgressElement|null} */ (screen.querySelector('.warming progress'));
      placesBuilt = done;
      if (bar) bar.value = done;
    }, () => true, !ended), new Promise(done => setTimeout(done, 90000))]).then(() => {
      warming = false;
      gate();
      try { localStorage.setItem('afterlight.warmed', '1'); } catch { /* the sentence just shows again */ }
      if (ended) film.preload?.([game.node], null, onTitle);
    });
    // the first start of a new build: every place is prepared once before Begin (prepare.js)
    queueMicrotask(() => firstStart(app, film, nodes, new Set(needed.map(one => one.place ?? one))));
  }
  header();
  echo.classList.remove('visible');
  hud.classList.remove('compact');
  const caption = game.ended ? game.node.title : `${num(game.node.chapter)} &nbsp; ${chapters[game.node.chapter]}`;
  screen.innerHTML = `<div class="title-block">
    <div class="wordmark"><div class="badge">${mark}</div><h1>Afterlight</h1>
       <div class="rule"><i></i></div>
       <p class="premise">One night in a flooding city. You are Mara Venn, who carries the last memories of the dead.</p></div>
    <nav aria-label="Main menu">
    ${hasStory ? menuItem('resume',game.ended ? 'View ending' : 'Continue', caption) : ''}
    ${menuItem('new',hasStory || invalidSave ? 'New story' : 'Begin story')}
    ${menuItem('chart','Story chart')}
    ${menuItem('settings','Settings')}
    ${menuItem('credits','Credits')}
    </nav>
    ${warming ? `<p class="warming" role="status"><i></i>Getting the harbor ready.${warmedBefore() ? '' : ' First start takes a little longer.'}<progress max="${warmingMax}" value="${placesBuilt}" aria-label="Places ready"></progress></p>` : ''}</div>
    ${invalidSave ? '<div class="bad-save">This save can’t be read. Choose New story to reset it.</div>' : ''}
    ${unsaved ? '<div class="bad-save">Autosave unavailable. Continue in this window before closing it.</div>' : ''}`;
  gate();
}
function startNew() {
  if (invalidSave) {
    try { clearGame(); } catch (error) { warn('This device is blocking local saves.',error); }
  }
  game.restart();
  night.reset();
  // the opening plays as one film; A takes the pace back
  auto = true;
  walked = false;
  save();
  if (!film.ok) { render(true); return; }
  facing = true;
  behind = null;
  unlock().then(() => { if (facing) { sound.place('quay'); sound.hush(-1); } });
  openingCard(() => { render(true); return behind; }).finally(() => { facing = false; sound.hush(0); });
}
function begin() {
  if (!hasStory && !invalidSave) { startNew(); return; }
  confirmAction('Start a new story?', invalidSave ? 'The unreadable local save will be removed.' :
    'This replaces your current autosave. Your discovered scenes and endings stay on the story chart.', 'Start over', startNew);
}
function take(choiceId) {
  // what a hand has done (the bag, the rope) is said once: behind a loading picture it waits, it is not dropped
  if (covered() && (view !== 'choices' || game.node.patch)) { // the plug's hold is spent once: never drop it
    const token = renderCount;
    setTimeout(() => { if (token === renderCount) take(choiceId); }, 200);
    return;
  }
  if (suspended() || covered() || committing || !atChoices()) return;
  const choice = game.choices.find(c => c.id === choiceId);
  if (!choice) return;
  sound.cue(choice.timeout ? 'timeout' : 'select');
  if (view === 'bell' && choice.id === 'pull') sound.cue('bell');
  if (choice.timeout) feedback('The moment passed','clock');
  const commit = () => {
    if (suspended()) { committing = window.setTimeout(commit,200); return; }
    committing = 0;
    const chapter = game.node.chapter, did = consequence(game.node,choice);
    const piece = !choice.timeout && !choice.hold && night.due('commit');
    if (piece) { nightPiece(piece, 'commit', () => decided(chapter, did), choice); return; }
    decided(chapter, did);
  };
  const decided = (chapter, did) => {
    const water = game.node.id === 'spire-shutters' && choiceId.startsWith('arcade-');
    game.choose([choiceId, ...night.marks()].join('+'));
    save();
    // the last chapter runs straight into its ending, which has its own way back
    if (game.node.chapter > chapter && chapter < 6) { chapterEnd(chapter); return; }
    const on = () => { render(true); feedback(did); };
    if (!water || !flooded(on)) on();
  };
  // Decided. Stay on their face, in silence, before the film moves on.
  if (view === 'choices' && !choice.timeout && app.dataset.film === 'set') {
    clearTimeout(weighTimer);
    voice.stop();
    cancelAnimationFrame(frame);
    clock = null;
    if (!game.node.patch) film.consider(costOf(game.node,choice,game.state)); // the caller stays on screen
    screen.querySelector('.dilemma')?.classList.add('decided');
    screen.querySelector(`[data-choice="${choice.id}"]`)?.classList.add('chosen');
    committing = window.setTimeout(commit,1200);
  } else commit();
}
// "Send the water through the market": what she sent, seen before the ending says anything (film/flood.js), and no
// word or button on it. False (not ready, or reduced motion): the story cuts as it always did.
function flooded(then) {
  const playing = !reduced() && film.flood?.play({sound, paused:suspended,
    volume:() => prefs.muted ? 0 : prefs.volume / 100 * prefs.effectsVolume / 100});
  if (!playing) return false;
  clearView();
  screenMode('flood');
  screen.innerHTML = hud.innerHTML = echo.innerHTML = '';
  echo.classList.remove('visible');
  sound.music(false,{hold:false}); // a far roar, then only water
  sound.hush(1);
  sound.setLevel('ambience',0);
  syncPause();
  const token = renderCount;
  playing.then(() => {
    sound.setLevel('ambience',prefs.ambienceVolume / 100);
    sound.hush(0);
    sound.music(true);
    if (token === renderCount) then();
  });
  return true;
}
// A key or a press skips it, after three seconds.
for (const type of ['keydown','pointerdown']) window.addEventListener(type, event => {
  const key = /** @type {KeyboardEvent} */ (event).key;
  if (view !== 'flood' || suspended() || event.metaKey || event.ctrlKey || event.altKey || key === 'Escape' || key === 'Tab') return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (film.flood.age > 3) film.flood.skip();
},true);
function advance() {
  if (suspended() || covered() || view !== 'line' || busy()) return;
  const previousChapter = game.node.chapter;
  const firstEnding = game.node.ending && game.line + 1 === game.node.lines.length &&
    !game.endings.includes(game.node.id);
  game.advance();
  if (atChoices() && isLinear() && !night.due(game.line)) { take(game.choices[0].id); return; }
  sound.cue('advance');
  save();
  render(previousChapter !== game.node.chapter,firstEnding,game.ended);
}
function textFor(line) { return dynamic(line[1],game.state); }
function artFor(line) { return dynamic(line?.[2] || game.node.art,game.state); }
function readLine() {
  if (!voiced || !prefs.voices || view !== 'line') return;
  const line = game.node.lines[game.line];
  voice.setPaused(suspended());
  voice.start(line[0],textFor(line));
}
// After the voice (or the time it takes to read): the written silence, if the line has one, then auto-play.
function scheduleAuto() {
  clearTimeout(nextLine);
  if (view !== 'line' || suspended() || app.dataset.staging !== undefined || (act?.ui && !act.ui.done)) return;
  const beat = !beaten && beatAfter(game.node.id, game.line);
  if (!auto && !beat) return;
  const words = textFor(game.node.lines[game.line]).split(/\s+/).length;
  const reading = Math.max(3050, 1000 + words * 365);
  const voiceTime = voice.speaking ? voice.remaining * 1000 + 480 : 0;
  const finish = () => {
    if (voice.speaking) {
      nextLine = window.setTimeout(finish, Math.max(260,voice.remaining * 1000 + 260));
    } else if (beat) hush(beat);
    else advance();
  };
  nextLine = window.setTimeout(finish, Math.max(beaten ? 0 : reading,voiceTime));
}
// Music out, rain stays. Input still skips.
function hush(beat) {
  beaten = true;
  sound.music(false);
  if (beat.knocks) {
    sound.knock(beat.knocks,{soft:!beat.flame});
    if (beat.flame) film.flare(beat.flame,beat.knocks);
  }
  nextLine = window.setTimeout(() => {
    sound.music(true);
    if (auto) advance();
  }, beat.seconds * 1000);
}
// who each speaker is to her, said with the name: a newcomer has nobody else to ask
const WHO = {Mara:'you', 'Old man':'her husband', Sil:'your ex, a boat pilot', Teo:'your brother', Mum:'your mother', Voss:'runs the city'};
const nameTag = name => `<span class="speaker" style="color:${speakerColour(name)}">${name}${WHO[name] ? `<span class="role"> · ${WHO[name]}</span>` : ''}</span>`;
function dialogue() {
  const {node,line} = game;
  const [speaker] = node.lines[line];
  let label = node.id === 'returns' && line === 0 ? 'Click or press Space' : 'Continue';
  if (line === node.lines.length - 1) {
    if (node.ending) label = 'View ending';
    else if (isLinear()) label = game.choices[0].label;
    else label = ({satchel:'Inspect the bag', tuner:'Tune the radio', bell:'Reach for the rope', stations:'Route power', lantern:'Decide', harbor:'Take the helm', vault:'Search the vault',
      authority:'Read the key tag', manifold:'Work the valves', broadcast:'Take the microphone', searchlight:'Aim the searchlight'})[node.interaction] || 'Decide';
  }
  const text = textFor(node.lines[line]);
  const recorded = voiceCatalog[dialogueId(speaker,text)] || 0;
  // with no voice to hear, the words are shown even to a player who keeps subtitles off
  screen.toggleAttribute('data-unvoiced', !(speaker && recorded && prefs.voices && !prefs.muted && prefs.volume && prefs.voiceVolume));
  screen.innerHTML = `<button class="dialogue" data-do="advance" aria-label="${label}" style="--over:${lineSeconds(text,recorded)}s">
    <span class="subtitle" aria-live="polite">
      ${speaker ? nameTag(speaker) : ''}
      <span class="spoken">${text}</span>
    </span>
    <span class="next${label === 'Continue' && node.id !== 'returns' ? ' rest' : ''}">${node.id !== 'returns' ? auto ? 'Auto' : label :
      auto ? 'Plays on by itself · Space: next · Esc: pause' : label} ${icon('chevron')}</span>
  </button>`;
  scheduleAuto();
}
// which keys and which gesture choose: a held or tapped choice does nothing to a click
function howToChoose(choices) {
  const keys = choices.map((c,i) => i+1).join(' or '), held = choices.filter(c => c.hold);
  if (!held.length) return `Click a choice, or press ${keys}`;
  if (held.length < choices.length) return `Click or press ${keys} · one choice must be ${held[0].hold.mode === 'taps' ? 'tapped several times' : 'held down'}`;
  return `Press and hold a choice, or hold key ${keys}`;
}
function decision(art) {
  const {node} = game;
  const choices = offered(game.choices).map(c => node.interaction === 'lantern' ? {hold:{mode:'keep', seconds:1.2}, ...c} : c);
  const last = node.lines.at(-1);
  const who = node.prompt ? '' : last[0];
  screen.dataset.art = art;
  if (node.id === 'spire-shutters') film.flood?.prepare(); // the water, and the morning after it, made ready while chosen
  screen.innerHTML = `<section class="dilemma${node.patch ? ' patch' : ''}" aria-label="Decide">
    <p class="decision-line">${who ? nameTag(who) : ''}<span class="spoken">${node.prompt || textFor(last)}</span></p>
    <p class="choice-how">${node.patch ? `Drag the plug into a jack and hold it, or hold ${choices.map((c,i) => i+1).join(', ').replace(/, (\d)$/,' or $1')}` : howToChoose(choices)}</p>
    ${node.patch ? patchBoard(choices, c => hintFor(node,c)) : `<div class="answers">${choices.map((c,i) => `<button class="answer" data-choice="${c.id}">
      <span class="number">${i+1}</span>
      <span class="option"><strong>${c.label}</strong>${hintFor(node,c) ? `<small>${hintFor(node,c)}</small>` : ''}</span></button>`).join('')}</div>`}</section>`;
  if (node.patch) {
    holds.push(mountPatch(screen.querySelector('.dilemma'), choices, {
      node, film, reducedMotion:reduced(), onCommit:take,
      // whoever the plug is in is the one we see, where they are
      onPlug(c) {
        const [on, line] = c.caller.see;
        sound.cue('select');
        // shot as their own line is, so the camera keeps their face clear
        changeScene(node.mood, {art:artFor(node.lines[line]), line, speaker:node.lines[line][0], text:'', peek:[on, line]});
      },
      onProgress(p, down) {
        held = down;
        film.pressure(p ? {push:.2 * p, flame:1} : null);
        sound.voyage(down ? p : null);
      },
    }));
    return;
  }
  // Some choices are held, let go or tapped (hold.js). The clock waits while a hand is on one.
  for (const c of choices.filter(c => c.hold)) {
    holds.push(bindHold(screen.querySelector(`[data-choice="${c.id}"]`), c, {
      reducedMotion:reduced(), onCommit:() => take(c.id),
      onProgress:(p, down) => {
        held = down;
        /** @type {HTMLElement} */ (screen.querySelector(`[data-choice="${c.id}"]`))?.style.setProperty('--held', String(p));
        film.pressure(p ? {push:.25 * p, flame:1} : null);
        if (c.hold.mode === 'keep') sound.voyage(down ? p : null);
        else if (p) sound.cue('rotate');
      },
    }));
  }
  // her mother's lantern is chosen over black water, not over whatever room it lay in
  if (node.interaction === 'lantern' && film.ok) {
    const water = mountLanternWater(screen, {quality:prefs.quality === 'low' ? 'low' : 'high', motion:prefs.motion,
      held:() => Math.max(0, ...[...screen.querySelectorAll('.answer')].map((/** @type {any} */ el) => +el.style.getPropertyValue('--held') || 0))});
    holds.push({dispose:water.destroy});
  }
  // clear of the people: odd numbers to their left, even to their right
  layoutChoices(screen.querySelector('.dilemma'), film);
}
function revealEnding(focus = false) {
  clearTimeout(endTimer);
  const intro = screen.querySelector('.reveal-ending');
  if (!intro || suspended()) return;
  const finale = screen.querySelector('.finale');
  const before = finale.getBoundingClientRect().top;
  const keyboard = focus || intro === document.activeElement;
  intro.remove();
  finale.classList.remove('first-light');
  const content = /** @type {HTMLElement} */ (finale.querySelector('.ending-details'));
  content.hidden = false;
  if (!reduced()) {
    const offset = before - finale.getBoundingClientRect().top;
    finale.animate([{translate:'0 ' + offset + 'px'},{translate:'0 0'}],{duration:450,easing:'ease-out'});
  }
  if (keyboard) content.querySelector('button').focus({preventScroll:true});
}
function scheduleEnding() {
  clearTimeout(endTimer);
  if (!suspended() && !reduced() && screen.querySelector('.reveal-ending')) {
    endTimer = window.setTimeout(revealEnding,6500);
  }
}
function summary(firstEnding) {
  const {node} = game;
  const last = game.history.at(-2);
  const choice = byId.get(last.id).choices.find(c => c.id === last.choice);
  screen.innerHTML = `${firstEnding ? '<button class="reveal-ending" data-do="reveal" aria-label="Continue to ending controls"><span class="next">Continue ' + icon('chevron') + '</span></button>' : ''}
    <section class="finale${firstEnding ? ' first-light' : ''}">
    <div class="eyebrow">${endingEyebrow(node)}</div>
    <h1>${node.title}</h1>
    <div class="rule"><i></i></div><p>${dynamic(summaries[node.id],game.state)}</p>
    <div class="ending-details" ${firstEnding ? 'hidden' : ''}>
    <div class="ending-progress">${num(game.endings.length)} / ${endings.length} endings &nbsp; · &nbsp; ${choice.label}</div>
    <nav aria-label="Story complete">${menuItem('chart','Explore story chart')}${menuItem('after','Read the last delivery')}${menuItem('retry','Revisit last decision')}${menuItem('home','Main menu')}</nav>
    ${game.history.some(e => e.id === 'truth') ? '<button class="text-link knock" data-do="knock"><kbd>K</kbd> Knock</button>' : ''}
    </div></section>`;
  scheduleEnding();
}
// Knock back: three from the player, then 2.5 s of rain. Whether anyone answers is never said.
function knock() {
  if (view !== 'end' || suspended() || knocks >= 3 || !screen.querySelector('.knock')) return;
  knocks++;
  sound.knock(1);
  film.flare(.2,1);
  if (knocks < 3) return;
  sound.music(false);
  knockTimer = window.setTimeout(() => {
    if (knockAnswers(game.state,stagings[game.node.id])) { sound.knock(3,{soft:true}); film.flare(.15,3); }
    knockTimer = window.setTimeout(() => sound.music(true),2500);
  },2500);
}
// What you kept: the faces you were looking at when you chose, before the ending's title.
function remember(shots, done) {
  screenMode('kept');
  header();
  auto = false;
  sound.music(false);
  screen.innerHTML = `<button class="kept" data-do="skip-kept" aria-label="Skip"><span class="next">Skip ${icon('chevron')}</span></button>`;
  let i = 0;
  const finish = () => { if (keeping) { keeping = null; done(); } };
  const step = () => {
    if (suspended()) { keptTimer = window.setTimeout(step,300); return; }
    if (i === shots.length) {
      film.black();
      app.dataset.film = 'black';
      screen.replaceChildren();
      sound.knock(3);
      keptTimer = window.setTimeout(finish,1900);
      return;
    }
    const s = shots[i++];
    app.dataset.film = film.show({...s, state:game.state}) ? 'set' : 'black';
    voice.stop();
    if (voiced && prefs.voices) voice.start(s.speaker,s.text);
    keptTimer = window.setTimeout(step,4000);
  };
  keeping = finish;
  step();
}
// Who it took (film/loss.js), in three held pictures where the title card stood: their place empty, what passed
// between them, Mara seeing it. A press goes to the next picture.
function mourn(done, failed) {
  const who = lossFor(game.node, game.state.flags, stagings[game.node.id].teoAlive);
  if (!who) { failed(); return; } // everybody lived: the end as it was
  // a skipped "what you kept" still has its next face waiting: it would take the picture back
  clearTimeout(keptTimer);
  voice.stop();
  film.black();
  // a picture skipped while it was still being built leaves its black cover up: it must not stand over these
  $('stage').querySelector(':scope > .world-loading.cover')?.remove();
  screenMode('kept');
  header();
  auto = false;
  sound.music(false);
  // the pictures may still have to be built, under a card and then black: a press goes on to the end without them
  screen.innerHTML = `<button class="kept" data-do="skip-kept" aria-label="Skip"><span class="next">Skip ${icon('chevron')}</span></button>`;
  app.dataset.film = 'set';
  const token = renderCount;
  keeping = () => { keeping = null; $('stage').querySelector(':scope > .world-loading.cover')?.remove(); failed(); };
  film.mourn(who,game.state.flags.light === 'played',game.node.id).then(pictures => {
    if (token !== renderCount) { pictures.end(); return; }
    let i = -1;
    const next = () => {
      if (token !== renderCount) return;
      clearTimeout(keptTimer);
      voice.stop();
      if (++i === pictures.count) { keeping = null; pictures.end(); done(); return; }
      pictures.show(i);
      const [speaker,text] = pictures.line(i) ?? ['',''];
      const recorded = voiceCatalog[dialogueId(speaker,text)] || 0;
      screen.toggleAttribute('data-unvoiced', !(recorded && prefs.voices && !prefs.muted && prefs.volume && prefs.voiceVolume));
      screen.innerHTML = `<button class="dialogue mourn" data-do="skip-kept" aria-label="Continue">
        ${text ? `<span class="subtitle" aria-live="polite"><span class="spoken">${text}</span></span>` : ''}
        <span class="next rest">Continue ${icon('chevron')}</span></button>`;
      // Mara is heard over the picture; anybody else said it in the picture, and mouths it
      film.speak(...speaker === 'Mara' ? ['',''] : [speaker,text]);
      if (text && voiced && prefs.voices) voice.start(speaker,text);
      // held: the words, then quiet. A paused game holds it too.
      let left = recorded ? Math.max(recorded + 3.5, 6) : pictures.seconds(i);
      const tick = () => {
        if (!suspended()) left -= .25;
        if (left <= 0) next(); else keptTimer = window.setTimeout(tick,250);
      };
      tick();
    };
    keeping = next;
    next();
  }).catch(error => {
    console.warn('Afterlight mourning pictures', error);
    if (token === renderCount) failed();
  });
}
// A piece of the night has the screen; the story goes on when it is done.
function nightPiece(piece, line, done, choice) {
  clearView();
  screenMode('night');
  screen.dataset.scene = game.node.id;
  screen.dataset.line = String(game.line);
  header();
  echo.classList.remove('visible');
  auto = auto && line !== 'commit';
  if (line !== 'commit') sound.story(game.node, Math.min(game.line, game.node.lines.length - 1));
  interaction = night.start(piece, {line, choice, done});
  syncPause();
}
function render(cut = false,firstEnding = false,kept = false) {
  clearView();
  const {node, line} = game;
  const art = game.ended ? node.epilogue :
    atChoices() && node.interaction === 'satchel' ? 'light' :
    artFor(node.lines[Math.min(line,node.lines.length-1)]);
  screen.dataset.scene = node.id;
  screen.dataset.line = String(line);
  askChapter(node);
  const at = !game.ended ? line : kept ? 'ending' : null;
  const piece = at === null ? null : night.due(at);
  if (piece) {
    nightPiece(piece, at, () => {
      if (atChoices() && isLinear() && !night.due(game.line)) take(game.choices[0].id);
      else render(cut,firstEnding,kept);
    });
    return;
  }
  if (node.id === 'returns' && !line && !walked && film.ok) {
    screenMode('walk');
    header();
    sound.story(node); sound.place('quay');
    if (cut && node.cue) sound.cue(node.cue);
    app.dataset.film = 'set';
    interaction = film.walk(screen,{onStep:(camera,position,dt) => sound.feet(camera,position,dt), onDone:() => { walked = true; render(); }});
    syncPause();
    return;
  }
  if (game.ended && kept && film.ok) {
    const shots = montage(game.history,nodes);
    const after = () => { mourn(() => render(cut),() => render(cut,firstEnding)); syncPause(); };
    if (shots.length) remember(shots,after); else after();
    syncPause();
    return;
  }
  screenMode(game.ended ? 'end' : atChoices() ? node.interaction || 'choices' : 'line');
  header();
  const spoken = !game.ended && line < node.lines.length;
  changeScene(node.mood,{art, line, choosing:atChoices(),
    speaker:spoken ? node.lines[line][0] : '', text:spoken ? textFor(node.lines[line]) : '',
    insert:view === 'satchel' ? 'bag' : view === 'tuner' ? 'radio' : view === 'lantern' ? 'lamp' : undefined});
  if (cut && node.cue && !line) sound.cue(node.cue);
  film.prepare?.(node.choices.map(c => byId.get(c.to)).filter(Boolean));
  if (view === 'end') { echo.classList.remove('visible'); summary(firstEnding); syncPause(); sound.cue('end'); return; }
  if (view === 'line') {
    // the choice at the end of this scene sends water through the market: start on it as soon as the scene stands
    if (node.id === 'spire-shutters') film.flood?.prepare();
    reminder='';
    // no line starts before its set is on screen: subtitle, voice and auto-play wait together
    const token = renderCount;
    app.dataset.staging = '';
    syncPause();
    dialogue();
    // a slow set does not hold the line for ever: the last picture stays and the words go on
    const moment = app.dataset.film === 'set' ? MOMENTS[node.id + ':' + line] : undefined;
    // something to do needs its place on screen, however long that takes
    Promise.race([film.loading, new Promise(done => setTimeout(done, moment || covered() ? 60000 : 2500))]).then(radioQuiet).then(() => {
      if (token !== renderCount) return;
      delete app.dataset.staging;
      readLine();
      if (moment) play(moment);
      scheduleAuto();
    });
    return;
  }
  const seconds = timeLimit(node, prefs.timers);
  // the radio has the same thin line as every other timed choice (startClock), not a dial of its own
  const opts = {sound, seconds:view === 'tuner' ? 0 : seconds, onChoice:take, choices:game.choices};
  // The choice over her mother's lantern is made with the lantern, in the room where it lies.
  if (isWorld(view) && view !== 'lantern') {
    const token = renderCount;
    echo.classList.remove('visible');
    interaction = enterWorld(screen,{...opts,kind:view, state:game.state, card:film.card,
      onVoice(speaker, words) {
        if (renderCount === token && voiced && prefs.voices) voice.start(speaker, words);
      },
      quality:prefs.quality === 'high' ? 'high' : 'low',motion:prefs.motion,
      fallback(error) {
        if (renderCount !== token) return;
        console.warn('Afterlight graphics fallback',error);
        interaction?.destroy();
        interaction = null;
        screenMode('choices');
        decision(art);
        syncPause();
        warn('3D graphics unavailable. You can still choose how this scene unfolds.');
      },
    });
  }
  else if (view === 'tuner') interaction = mountTuner(screen,opts);
  else if (view === 'bell') interaction = mountBell(screen,opts);
  else if (view === 'satchel') {
    interaction = mountSatchel(screen,{...opts, onInspect:shot => changeScene(node.mood,
      {art:'light', insert:shot === 'light' ? 'bag' : shot.replace('inspect-','')})});
    film.pins(screen);
  }
  else if (view === 'stations') interaction = mountSwitchboard(screen,opts);
  else decision(art);
  if (seconds) startClock(seconds);
  syncPause();
}
function startClock(seconds) {
  const fallback = storyDefault(game.choices);
  if (!fallback) return;
  const el = document.createElement('div');
  el.className = 'decision-timer';
  el.setAttribute('role','timer');
  el.setAttribute('aria-label',`${seconds} seconds to decide`);
  el.innerHTML = '<i></i>';
  screen.append(el);
  const bar = el.querySelector('i');
  const token = renderCount;
  clock = {remaining:seconds, now:performance.now(), tick};
  // the limit starts when the player can see the scene, not while its set is still loading
  let seen = false;
  Promise.resolve(film.loading).then(() => { seen = true; });
  function tick(now) {
    if (token !== renderCount || !clock || suspended()) return;
    frame = requestAnimationFrame(tick); // first, so that nothing thrown below stops the clock
    // turned off from the pause menu: the line goes and nothing happens on its own
    if (prefs.timers === 'off') { clock = null; el.remove(); film.pressure(null); sound.heartbeat(0); return; }
    // only time the player could watch counts: a stalled frame never eats the limit
    if (!held && seen) clock.remaining -= Math.min(2,(now - clock.now)/1000);
    clock.now = now;
    if (!held) {
      const squeeze = pressure(1 - clock.remaining / seconds);
      film.pressure({push:reduced() ? 0 : squeeze.push, flame:squeeze.flame});
      sound.heartbeat(squeeze.heartbeatHz);
    }
    if (clock.remaining <= 0) { take(fallback.id); return; }
    bar.style.transform = `scaleX(${clock.remaining / seconds})`;
  }
}
function syncPause() {
  const paused = suspended();
  scheduleEnding();
  if (document.hidden) replayAudio.stop();
  voice.setPaused(paused);
  interaction?.setPaused(paused);
  act?.ui?.setPaused(paused);
  film.setActive(!isWorld(view) || view === 'lantern');
  film.setPaused(paused);
  sound.setPaused(document.hidden);
  cancelAnimationFrame(frame);
  if (clock && !paused) {
    clock.now = performance.now();
    frame = requestAnimationFrame(clock.tick);
  }
  scheduleAuto();
}

function confirmAction(title, body, action, proceed) {
  if (modal.open) return;
  modal.innerHTML = `<form method="dialog"><div class="eyebrow">Afterlight</div>
    <h2>${title}</h2><p>${body}</p><div class="confirm-actions">
    <button class="text-link" value="cancel" autofocus>Cancel</button>
    <button class="action" value="ok">${action} ${icon('arrow')}</button></div></form>`;
  modal.returnValue = '';
  modal.onclose = () => {
    if (modal.returnValue === 'ok') { closePanel(false,true); proceed(); }
    syncPause();
  };
  modal.showModal();
  syncPause();
}
function replay(id) {
  const node = byId.get(id);
  const question = node.chapter === 7 && !game.endings.includes(id)
    ? 'Revisit this unfinished ending?' : 'Revisit “' + node.title + '”?';
  confirmAction(question, 'This replaces your current autosave with the start of this scene. All discovered paths and endings stay on your chart.', 'Revisit scene', () => {
    game.replay(id);
    night.reset();
    save();
    auto = false;
    walked = false;
    render(true);
  });
}
function closePanel(returnToPrevious = true, switching = false) {
  if (modal.open || !panel) return;
  const back = lastPanel;
  cleanup?.();
  cleanup = null;
  panel = '';
  lastPanel = '';
  overlay.replaceChildren();
  overlay.hidden = true;
  overlay.className = '';
  surface.inert = false;
  // During a panel switch keep the underlying speech, clocks and 3D set
  // suspended until the destination has taken over.
  if (switching) return;
  if (returnToPrevious && back) { openPanel(back,0,true); return; }
  syncPause();
  if (panelInvoker?.isConnected) panelInvoker.focus({preventScroll:true});
  panelInvoker = null;
}
function panelTemplate(title, body) {
  overlay.className = 'veil';
  overlay.innerHTML = `<section class="sheet" aria-label="${title}" role="dialog" aria-modal="true">
    <header class="sheet-head"><h2>${title}</h2>${tool('back','close','Back (Esc)')}</header>
    ${body}</section>`;
}
function segment(id, label, labels, note = '') {
  return `<div class="preference"><div><span>${label}</span>${note ? `<small>${note}</small>` : ''}</div><div class="segments" role="group" aria-label="${label}">
    ${Object.entries(labels).map(([key,name]) => `<button data-pref="${id}" data-val="${key}" aria-pressed="${key === String(prefs[id])}">${name}</button>`).join('')}
    </div></div>`;
}
function options(section = 'settings') {
  const slider = (key, name) => `<label class="preference volume"><span>${name}</span>
    <div><input aria-label="${name}" data-level="${key}" type="range" min="0" max="100" value="${prefs[key]}"><output>${prefs[key]}%</output></div></label>`;
  const audio = `<label class="preference volume"><span>Volume</span>
    <div><input aria-label="Volume" type="range" min="0" max="100" value="${prefs.muted ? 0 : prefs.volume}"><output>${prefs.muted ? 0 : prefs.volume}%</output></div></label>
    ${slider('ambienceVolume','Ambience')}${slider('musicVolume','Music')}${slider('voiceVolume','Voices')}${slider('effectsVolume','Effects')}
    ${voiced ? segment('voices','Spoken dialogue',{true:'On',false:'Off'},'Synthetic voices · V') : ''}`;
  const subtitles = `${segment('subtitles','Subtitles',{true:'On',false:'Off'},'A line with no voice is always written')}
    ${segment('text','Size',{normal:'Normal',large:'Large',larger:'XL'})}`;
  const controls = `${segment('timers','Time limits',{normal:'On',long:'Double',off:'Off'},'How long a timed choice waits for you')}
    ${segment('quality','Graphics',{high:'High',low:'Low',off:'Minimal'},'Applies on the next scene')}
    ${segment('motion','Motion',{true:'Full',false:'Reduced'},'Reduced motion stops the weather')}
    ${segment('effects','Consequence cues',{true:'Show',false:'Hide'})}
    <div class="preference"><span>Screen</span><button class="text-link" data-do="full">${document.fullscreenElement ? 'Windowed' : 'Full screen'}</button></div>`;
  const keys = [['Continue','Space or click','A'],['Choose','1 to 9, or arrows and Enter','Stick, then A'],['Pause','Esc','Start'],
    ['Play by itself','A',''],['Voices','V',''],['Field notes','N',''],['Chapters','C',''],['Full screen','F',''],['On the quay','W A S D, E','Stick, A']];
  const guide = `<table class="key-guide"><tr><th></th><th>Keyboard and mouse</th><th>Controller</th></tr>
    ${keys.map(([what,key,pad]) => `<tr><th>${what}</th><td>${key}</td><td>${pad}</td></tr>`).join('')}</table>`;
  const [title, body] = {audio:['Sound',audio], subtitles:['Subtitles',subtitles], controls:['Controls',controls + guide],
    settings:['Settings',audio + subtitles + controls + guide]}[section];
  panelTemplate(title, `<div class="preferences">${body}</div>`);
}
function pauseMenu(focus = 'resume') {
  const limits = {normal:'On', long:'Double', off:'Off'}[prefs.timers];
  panelTemplate('Paused', `<div class="pause-line"><p>${game.node.ending && !game.ended ? 'Afterlight' : game.node.title}</p>
    <span>${chapters[game.node.chapter]} · ${game.node.place} · ${game.node.time}</span>
    ${game.node.goal && !game.ended ? `<strong>${game.node.later && game.line >= game.node.later[0] ? game.node.later[1] : game.node.goal}</strong>` : ''}</div>
    <nav>${menuItem('resume','Resume')}${menuItem('save','Save',unsaved ? 'This device is blocking saves' : 'Also saved after every line')}
    ${menuItem('chart','Chapters')}${menuItem('notes','Field notes')}${menuItem('audio','Sound')}${menuItem('subtitles','Subtitles')}
    ${menuItem('limits','Time limits: ' + limits)}${menuItem('controls','Controls')}${menuItem('home','Main menu')}</nav>`);
  // one mark, on the entry that has focus: the pointer moves it too
  overlay.querySelector('nav').addEventListener('pointermove', e => // a mouse left lying there does not take it
    /** @type {HTMLElement} */ (/** @type {Element} */ (e.target).closest('.menu-item'))?.focus({preventScroll:true}));
  /** @type {HTMLElement} */ (overlay.querySelector(`[data-do="${focus}"]`))?.focus({preventScroll:true});
}
function credits() {
  panelTemplate('Credits', `<div class="credits">
    <div class="eyebrow">An original interactive drama</div>
    <p>Bellweather gives its dead one last journey home. The story you take through it belongs to you.</p>
    <h3>Story, direction &amp; game design</h3><p>Afterlight &nbsp; / &nbsp; An original production with Codex</p>
    <h3>Image &amp; sound</h3><p>Every scene is staged live in 3D. Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples. Rain, water and footsteps from CC0 and public-domain recordings.</p>
    ${voiced ? '<h3>Voices</h3><p>Dialogue performed by invented synthetic voices made with Maya1 by Maya Research and Qwen3-TTS by the Qwen team, both Apache 2.0. Available offline. Press V to play with subtitles alone.</p>' : ''}
    <h3>Typography</h3><p>Bodoni Moda, Fraunces, Manrope and IBM Plex Mono, licensed under the SIL Open Font License.</p>
    <h3>Movement, faces &amp; places</h3><p>Characters and movement from the Microsoft Rocketbox avatar library (MIT, © Microsoft Corporation). Basis Universal transcoder by Binomial LLC (Apache 2.0). The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Textures and props from Poly Haven (CC0). Rendered with three.js (MIT).</p>
    <h3>On this device</h3><p>All artwork, music and decisions stay local. Your place is saved after every line.</p>
    </div>`);
}
function openPanel(name, initialSection = 0, returning = false) {
  const prior = panel;
  if (prior) closePanel(false,true);
  else if (!returning) panelInvoker = surface.contains(document.activeElement) ? document.activeElement : null;
  panel = name;
  lastPanel = prior === 'pause' ? 'pause' : '';
  overlay.hidden = false;
  surface.inert = true;
  syncPause();
  sound.cue('open');
  const common = {nodes, chapters, sound, onClose:() => closePanel()};
  if (name === 'chart') {
    cleanup = mountChart(overlay,{...common, history:game.history, discoveries:game.discoveries, onReplay:replay,
      completedDecisions:game.completedDecisions, summaryForNode:id=>completedSummary(game,id),
      onReturnToStory:() => {
        closePanel(false);
        if (view === 'title') {
          if (!hasStory) begin();
          else render(true);
        }
      }});
    return;
  }
  if (name === 'notes') {
    const replay = voiced && prefs.voices && !prefs.muted && prefs.volume ? replayAudio : null;
    cleanup = mountNotes(overlay,{...common,game,replay,initialSection});
    return;
  }
  if (['settings','audio','subtitles','controls'].includes(name)) options(name);
  if (name === 'credits') credits();
  if (name === 'pause') pauseMenu();
  const initial = /** @type {HTMLElement} */ (overlay.querySelector(name === 'pause' ? '[data-do=resume]' : '.sheet'));
  if (name !== 'pause') initial.tabIndex = -1;
  initial.focus({preventScroll:true});
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) { warn('Full screen is unavailable in this window.', error); }
}
function toggleAuto() {
  auto = !auto;
  header();
  scheduleAuto();
  const next = screen.querySelector('.next');
  if (next) {
    if (auto) { reminder = next.innerHTML; next.innerHTML = 'Auto ' + icon('play'); }
    else if (reminder) next.innerHTML = reminder;
    else dialogue();
  }
}
function command(id) {
  if (id !== 'advance') sound.cue(id === 'back' ? 'close' : 'select');
  switch (id) {
    case 'advance': advance(); break;
    case 'knock': knock(); break;
    case 'skip-kept': keeping?.(); break;
    case 'reveal': revealEnding(); break;
    case 'after': openPanel('notes',1); break;
    case 'auto': toggleAuto(); break;
    case 'new': begin(); break;
    case 'resume':
      if (panel) closePanel(false);
      else render(true);
      break;
    case 'retry': replay(game.history.at(-2).id); break;
    case 'home': closePanel(false,true); menu(); break;
    case 'back': closePanel(); break;
    case 'full': fullscreen(); break;
    case 'voices':
      if (!voiced) return;
      prefs.voices = !prefs.voices;
      applyOptions(true);
      if (prefs.voices) readLine();
      scheduleAuto();
      header();
      break;
    case 'save':
      save();
      pauseMenu('save');
      overlay.querySelector('[data-do=save] small').textContent = unsaved ? 'This device is blocking saves' : 'Saved';
      break;
    case 'limits':
      prefs.timers = {normal:'long', long:'off', off:'normal'}[prefs.timers];
      applyOptions(true);
      pauseMenu('limits');
      break;
    case 'notes': case 'chart': case 'credits': case 'settings': case 'audio': case 'subtitles': case 'controls':
    case 'pause': openPanel(id); break;
  }
}
function navigateButtons(event) {
  const list = [.../** @type {NodeListOf<HTMLButtonElement>} */ ((panel ? overlay : screen).querySelectorAll('.menu-item, .answer'))];
  if (!list.length) return;
  const direction = ['ArrowDown','ArrowRight'].includes(event.key) ? 1 : -1;
  const current = list.findIndex(el => el === document.activeElement);
  list[current < 0 ? (direction > 0 ? 0 : list.length - 1) : (current + direction + list.length) % list.length].focus();
  event.preventDefault();
  sound.cue('hover');
}
document.addEventListener('pointerdown',unlock,{once:true});
document.addEventListener('keydown', unlock, {once:true});
document.addEventListener('click', event => {
  const target = /** @type {HTMLElement} */ (event.target);
  const b = target.closest('button');
  if (!b || modal.open || b.disabled || b.closest('[inert]')) return;
  const {do:action, choice, pref, val} = b.dataset;
  if (pref) {
    if (String(prefs[pref]) === val) return;
    prefs[pref] = val === 'true' ? true : val === 'false' ? false : val;
    applyOptions(true);
    if (pref === 'voices') {
      if (prefs.voices) readLine();
      header();
    }
    sound.cue('select');
    for (const option of b.parentElement.children) option.setAttribute('aria-pressed',String(option === b));
    return;
  }
  if (action) command(action);
  else if (choice && view === 'choices') take(choice);
});
overlay.addEventListener('input',e => {
  if (panel !== 'settings' && panel !== 'audio') return;
  const input = /** @type {HTMLInputElement} */ (e.target);
  if (input.type !== 'range') return;
  const key = input.dataset.level;
  if (key) prefs[key] = Number(input.value);
  else { prefs.volume = Number(input.value); prefs.muted = false; }
  input.nextElementSibling.textContent = input.value + '%';
  applyOptions(true);
  header();
});
// A pointer has to move onto a choice: one that appears under a resting mouse turns nothing.
for (const type of ['pointermove','focusin']) screen.addEventListener(type, event => {
  const id = /** @type {HTMLElement} */ (event.target).closest('.answer')?.getAttribute('data-choice');
  if (id && (type === 'focusin' || screen.querySelector('.dilemma')?.getAttribute('data-weighing') !== id)) weigh(id);
});
// The player's first move quiets the goal until the next scene.
for (const type of ['pointerdown','keydown']) window.addEventListener(type, event => {
  if (view === 'title' || view === 'walk' || view === 'chapter' || panel || modal.open ||
      /** @type {Element} */ (event.target).closest?.('#hud') ||
      ['Escape','Tab','Shift','Control','Alt','Meta','n','c','f'].includes(/** @type {KeyboardEvent} */ (event).key)) return;
  touched = game.node.id;
  hud.querySelector('.goal')?.classList.add('gone');
},true);
document.addEventListener('pointerover', event => {
  const target = /** @type {HTMLElement} */ (event.target);
  const b = target.closest('.menu-item,.tool,.answer,.action,.object,.text-link');
  if (b && !b.contains(/** @type {Node} */ (event.relatedTarget))) sound.cue('hover');
});
// Stop chart and instrument shortcuts from leaking into confirmation dialogs.
window.addEventListener('keydown',event => {
  if (modal.open) event.stopImmediatePropagation();
},true);
window.addEventListener('keydown',event => {
  if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey || modal.open) return;
  const key = event.key.toLowerCase();
  const target = /** @type {HTMLElement} */ (event.target);
  if (event.repeat && (!key.startsWith('arrow') || view === 'line')) {
    if (event.code === 'Space') event.preventDefault();
    return;
  }
  if (key === 'escape') {
    event.preventDefault();
    if (panel) closePanel();
    else if (view !== 'title') openPanel('pause');
    return;
  }
  if (panel) {
    if (panel === 'pause' && key.startsWith('arrow')) navigateButtons(event);
    if (panel === 'notes' && key === 'n') closePanel();
    return;
  }
  if (key === 'c') { openPanel('chart'); return; }
  if (key === 'n' && view !== 'title') { openPanel('notes'); return; }
  if (key === 'f') { fullscreen(); return; }
  if (view === 'end' && screen.querySelector('.reveal-ending') &&
      ['enter',' ','arrowright','arrowdown','arrowup','arrowleft'].includes(key) && !target.closest('#hud')) {
    event.preventDefault();
    revealEnding(true);
    return;
  }
  if (keeping) { if (['enter',' ','arrowright'].includes(key)) { event.preventDefault(); keeping(); } return; }
  if (interaction) { interaction.key?.(event); return; }
  if (key === 'k' && view === 'end') { knock(); return; }
  if (key === 'v' && view === 'line') { command('voices'); return; }
  if (key === 'a' && view === 'line') { toggleAuto(); return; }
  if (view === 'choices' && /^[1-9]$/.test(key)) {
    const action = choiceForKey(key,game.choices);
    if (action) take(action.id);
    return;
  }
  if (key.startsWith('arrow') && view !== 'line') { navigateButtons(event); return; }
  if (target.closest('button,input') && !target.closest('.dialogue')) return;
  if (['enter',' ','arrowright'].includes(key)) {
    if (view === 'line') { event.preventDefault(); advance(); }
    else if (view === 'title') { event.preventDefault(); command(hasStory ? 'resume' : 'new'); }
    else if (view === 'end') { event.preventDefault(); command('chart'); }
  }
});
document.addEventListener('visibilitychange',syncPause);
document.addEventListener('fullscreenchange', () => { header(); if (panel === 'settings' || panel === 'controls') options(panel); });
applyOptions();
bindPad();
// local testing only: ?piece=<id>&flags=a,b stands the story where that piece begins (src/night/play.js)
if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
  const jumped = night.jump(location.search, Game, nodes);
  if (jumped) { game = new Game(nodes, jumped); hasStory = true; invalidSave = false; save(); }
}
menu();

