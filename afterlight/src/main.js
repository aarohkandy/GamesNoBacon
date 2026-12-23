import { mergeProgress } from './story/merge.js';
import { upgradeProgress, completedSummary } from './story/progress.js';
import { enterWorld, isWorld } from './worlds.js';
import { nodes, chapters, summaries } from './story/index.js';
import { Game } from './engine.js';
import { loadGame, saveGame, clearGame } from './storage.js';
import { Soundscape } from './audio.js';
import { DialogueTrack, createReplay } from './dialogue.js';
import { voiceCatalog } from './voice-catalog.js';
import { createFilm } from './film/film.js';
import { considerFor } from './film/moves.js';
import { beatAfter, knockAnswers, pressure } from './film/beats.js';
import { bindHold } from './film/hold.js';
import { montage } from './film/kept.js';
import { endings as stagings } from './film/endings.js';
import { mountChart } from './chart.js';
import { mountTuner } from './tuner.js';
import { mountSwitchboard } from './switchboard.js';
import { mountNotes } from './notes.js';
import { mountBell, mountSatchel } from './objects.js';
import { dynamic, icon, mark, num, tool } from './ui.js';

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
  onActivity:active => sound.setSpeaking(active),
  onError(error) {
    console.warn('Afterlight speech', error); // the subtitle already carries the line
  },
});
const voiced = voice.available;
const replayAudio = createReplay(voiceCatalog,{
  onActivity:active => sound.setSpeaking(active),
  onError(error) { warn('Could not replay this line. The transcript is still available.',error); },
});
const endings = nodes.filter(n => n.chapter === 7);
const byId = new Map(nodes.map(n => [n.id, n]));
const SETTINGS_KEY = 'afterlight.settings.v1';
const defaults = {volume:72, muted:false, voices:true, quality:'high', timers:'normal', text:'normal',
  motion:!window.matchMedia('(prefers-reduced-motion: reduce)').matches, effects:true,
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
let beaten = false, held = false, holds = [], keeping = null, keptTimer = 0, knocks = 0, knockTimer = 0;
const reduced = () => !prefs.motion;
const suspended = () => Boolean(panel || modal.open || document.hidden);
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
  sound.place(film.place);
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
  sound.music(true);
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
function weigh(id) {
  clearTimeout(weighTimer);
  if (view !== 'choices' || committing || suspended()) return;
  const choice = game.choices.find(c => c.id === id);
  if (choice) weighTimer = window.setTimeout(() => film.consider(considerFor(game.node,choice,game.state)),150);
}
function header() {
  const {node} = game;
  if (view === 'title') {
    hud.innerHTML = `<div class="tools">
      ${tool('sound',prefs.muted || !prefs.volume ? 'mute' : 'sound',prefs.muted || !prefs.volume ? 'Enable sound' : 'Mute sound')}
      ${document.fullscreenEnabled ? tool('full',document.fullscreenElement ? 'exit' : 'full',document.fullscreenElement ? 'Exit full screen' : 'Full screen') : ''}
    </div>`;
    return;
  }
  const condensed = ['stations','tuner'].includes(view);
  const place = node.place;
  hud.innerHTML = `<div class="stamp">
    <span class="act">${num(node.chapter)}</span><div class="location">
      <span class="eyebrow">${chapters[node.chapter]}</span><span class="place">${place} <b>·</b> <time>${node.time}</time></span>
    </div></div>
    <div class="tools">
    ${!condensed && view === 'line' ? tool('auto',auto ? 'pause' : 'play',auto ? 'Stop automatic dialogue (A)' : 'Play dialogue automatically (A)') : ''}
    ${voiced && view === 'line' ? tool('voices',prefs.voices ? 'voice' : 'silent',prefs.voices ? 'Mute dialogue (V)' : 'Enable dialogue (V)') : ''}
    ${tool('notes','notes','Field notes (N)')}
    ${tool('chart','map','Story chart (C)')}
    ${tool('pause','pause','Pause (Esc)')}</div>`;
  hud.classList.toggle('compact', condensed);
}
function menuItem(id, text, caption = '') {
  return `<button class="menu-item" data-do="${id}"><span class="selector"></span><span>${text}${caption ? `<small>${caption}</small>` : ''}</span></button>`;
}
function menu() {
  clearView();
  auto = false;
  screenMode('title');
  changeScene('title',{title:true, art:'title'});
  film.setPaused(false);
  film.setActive(true);
  film.preload?.('quay','deck','wheelhouse','memory');
  header();
  echo.classList.remove('visible');
  hud.classList.remove('compact');
  const caption = game.ended ? game.node.title : `${num(game.node.chapter)} &nbsp; ${chapters[game.node.chapter]}`;
  screen.innerHTML = `<div class="title-block">
    <div class="wordmark"><div class="badge">${mark}</div><h1>Afterlight</h1>
       <div class="rule"><i></i></div></div>
    <nav aria-label="Main menu">
    ${hasStory ? menuItem('resume',game.ended ? 'View ending' : 'Continue', caption) : ''}
    ${menuItem('new',hasStory || invalidSave ? 'New story' : 'Begin story')}
    ${menuItem('chart','Story chart')}
    ${menuItem('settings','Settings')}
    ${menuItem('credits','Credits')}
    </nav></div>
    ${invalidSave ? '<div class="bad-save">This save can’t be read. Choose New story to reset it.</div>' : ''}
    ${unsaved ? '<div class="bad-save">Autosave unavailable. Continue in this window before closing it.</div>' : ''}`;
}
function startNew() {
  if (invalidSave) {
    try { clearGame(); } catch (error) { warn('This device is blocking local saves.',error); }
  }
  game.restart();
  // the opening plays as one film; A takes the pace back
  auto = true;
  walked = false;
  save();
  render(true);
}
function begin() {
  if (!hasStory && !invalidSave) { startNew(); return; }
  confirmAction('Start a new story?', invalidSave ? 'The unreadable local save will be removed.' :
    'This replaces your current autosave. Your discovered scenes and endings stay on the story chart.', 'Start over', startNew);
}
function take(choiceId) {
  if (suspended() || committing || !atChoices()) return;
  const choice = game.choices.find(c => c.id === choiceId);
  if (!choice) return;
  sound.cue(choice.timeout ? 'timeout' : 'select');
  if (view === 'bell' && choice.id === 'pull') sound.cue('bell');
  if (choice.timeout) feedback('The moment passed','clock');
  const commit = () => {
    if (suspended()) { committing = window.setTimeout(commit,200); return; }
    committing = 0;
    game.choose(choiceId);
    save();
    render(true);
  };
  // Decided. Stay on their face, in silence, before the film moves on.
  if (view === 'choices' && !choice.timeout && app.dataset.film === 'set') {
    clearTimeout(weighTimer);
    voice.stop();
    cancelAnimationFrame(frame);
    clock = null;
    film.consider(considerFor(game.node,choice,game.state));
    screen.querySelector('.dilemma')?.classList.add('decided');
    screen.querySelector(`[data-choice="${choice.id}"]`)?.classList.add('chosen');
    committing = window.setTimeout(commit,1200);
  } else commit();
}
function advance() {
  if (suspended() || view !== 'line') return;
  const previousChapter = game.node.chapter;
  const firstEnding = game.node.ending && game.line + 1 === game.node.lines.length &&
    !game.endings.includes(game.node.id);
  game.advance();
  if (atChoices() && isLinear()) { take(game.choices[0].id); return; }
  sound.cue('advance');
  save();
  render(previousChapter !== game.node.chapter,firstEnding,game.ended);
}
function textFor(line) { return dynamic(line[1],game.state); }
function artFor(line) { return dynamic(line?.[2] || game.node.art,game.state); }
function readLine() {
  if (!voiced || !prefs.voices || view !== 'line') return;
  const line = game.node.lines[game.line], token = renderCount;
  // no line starts before its set is on screen
  Promise.resolve(film.loading).then(() => {
    if (token !== renderCount || view !== 'line') return;
    voice.setPaused(suspended());
    voice.start(line[0],textFor(line));
    scheduleAuto();
  });
}
// After the voice (or the time it takes to read): the written silence, if the line has one, then auto-play.
function scheduleAuto() {
  clearTimeout(nextLine);
  if (view !== 'line' || suspended()) return;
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
function dialogue() {
  const {node,line} = game;
  const [speaker] = node.lines[line];
  let label = node.id === 'returns' && line === 0 ? 'Click or press Space' : 'Continue';
  if (line === node.lines.length - 1) {
    if (node.ending) label = 'View ending';
    else if (isLinear()) label = game.choices[0].label;
    else label = ({satchel:'Inspect the bag', tuner:'Tune the radio', bell:'Reach for the rope', stations:'Route power', lantern:'Inspect the lantern', harbor:'Take the helm', vault:'Search the vault',
      authority:'Read the key tag', manifold:'Work the valves', broadcast:'Take the microphone', searchlight:'Aim the searchlight'})[node.interaction] || 'Decide';
  }
  screen.innerHTML = `<button class="dialogue" data-do="advance" aria-label="${label}">
    <span class="subtitle" aria-live="polite">
      ${speaker ? `<span class="speaker">${speaker}</span>` : ''}
      <span class="spoken">${textFor(node.lines[line])}</span>
    </span>
    <span class="next">${auto ? 'Auto' : label} ${icon('chevron')}</span>
  </button>`;
  scheduleAuto();
}
function decision(art) {
  const {node} = game;
  const offered = game.choices.filter(c => !c.timeout);
  screen.dataset.side = (art.startsWith('sil') || ['channel','mara-phone'].includes(art)) ? 'right' : 'left';
  const last = node.lines.at(-1);
  const quote = textFor(last);
  screen.innerHTML = `<section class="dilemma" aria-label="Decide">
    <div class="decision-line"><p class="eyebrow">${last[0] || (node.seconds ? 'Act quickly' : 'Your choice')}</p>
    <h2>${node.prompt || quote}</h2></div>
    <div class="answers">${offered.map((c,i) => `<button class="answer" data-choice="${c.id}">
      <span class="number"><span>${i+1}</span></span>
      <span class="option"><strong>${c.label}</strong>${c.hint ? `<small>${c.hint}</small>` : ''}</span>
      ${icon('chevron')}</button>`).join('')}</div></section>`;
  // Some choices are held, let go or tapped (hold.js). The clock waits while a hand is on one.
  for (const c of offered.filter(c => c.hold)) {
    holds.push(bindHold(screen.querySelector(`[data-choice="${c.id}"]`), c, {
      reducedMotion:reduced(), onCommit:() => take(c.id),
      onProgress:(p, down) => {
        held = down;
        film.pressure(p ? {push:.25 * p, flame:1} : null);
        if (c.hold.mode === 'keep') sound.voyage(down ? p : null);
        else if (p) sound.cue('rotate');
      },
    }));
  }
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
  const route = game.history.find(entry => entry.id.endsWith('-entry'));
  const routeLabel = route ? byId.get(route.id).place : node.place;
  screen.innerHTML = `${firstEnding ? '<button class="reveal-ending" data-do="reveal" aria-label="Continue to ending controls"><span class="next">Continue ' + icon('chevron') + '</span></button>' : ''}
    <section class="finale${firstEnding ? ' first-light' : ''}">
    <div class="eyebrow">${routeLabel} &nbsp; · &nbsp; ${node.time}</div>
    <h1>${node.title}</h1>
    <div class="rule"><i></i></div><p>${dynamic(summaries[node.id],game.state)}</p>
    <div class="ending-details" ${firstEnding ? 'hidden' : ''}>
    ${game.history.some(e => e.id === 'truth') ? '<button class="text-link knock" data-do="knock"><kbd>K</kbd> Knock</button>' : ''}
    <div class="ending-progress">${num(game.endings.length)} / ${endings.length} endings &nbsp; · &nbsp; ${choice.label}</div>
    <nav aria-label="Story complete">${menuItem('chart','Explore story chart')}${menuItem('after','Read the last delivery')}${menuItem('retry','Revisit last decision')}${menuItem('home','Main menu')}</nav>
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
function render(cut = false,firstEnding = false,kept = false) {
  clearView();
  const {node, line} = game;
  const art = game.ended ? node.epilogue :
    atChoices() && node.interaction === 'satchel' ? 'light' :
    artFor(node.lines[Math.min(line,node.lines.length-1)]);
  screen.dataset.scene = node.id;
  screen.dataset.line = String(line);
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
    if (shots.length) { remember(shots,() => render(cut,firstEnding)); syncPause(); return; }
  }
  screenMode(game.ended ? 'end' : atChoices() ? node.interaction || 'choices' : 'line');
  header();
  const spoken = !game.ended && line < node.lines.length;
  changeScene(node.mood,{art, line, choosing:atChoices(),
    speaker:spoken ? node.lines[line][0] : '', text:spoken ? textFor(node.lines[line]) : '',
    insert:view === 'satchel' ? 'bag' : view === 'tuner' ? 'radio' : undefined});
  if (cut && node.cue && !line) sound.cue(node.cue);
  if (atChoices() || line >= node.lines.length - 1) film.prepare?.(node.choices.map(c => byId.get(c.to)).filter(Boolean));
  if (view === 'end') { echo.classList.remove('visible'); summary(firstEnding); syncPause(); sound.cue('end'); return; }
  if (view === 'line') {
    reminder='';
    syncPause();
    readLine();
    dialogue();
    return;
  }
  const seconds = prefs.timers === 'off' ? 0 : (node.seconds || 0) * (prefs.timers === 'long' ? 2 : 1);
  const opts = {sound, seconds, onChoice:take, choices:game.choices};
  if (isWorld(view)) {
    const token = renderCount;
    echo.classList.remove('visible');
    interaction = enterWorld(screen,{...opts,kind:view, state:game.state,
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
  if (seconds && view !== 'tuner') startClock(seconds);
  syncPause();
}
function startClock(seconds) {
  const fallback = game.choices.find(c => c.timeout);
  const el = document.createElement('div');
  el.className = 'decision-timer';
  el.setAttribute('role','timer');
  el.innerHTML = `<div class="remaining">${icon('clock')} <span>${seconds}</span></div><div class="time-track"><i></i></div>`;
  screen.append(el);
  const time = el.querySelector('span'), bar = el.querySelector('i');
  const token = renderCount;
  clock = {remaining:seconds, now:performance.now(), last:seconds, tick};
  function tick(now) {
    if (token !== renderCount || !clock || suspended()) return;
    if (!held) clock.remaining -= (now - clock.now)/1000;
    clock.now = now;
    if (!held) {
      const squeeze = pressure(1 - clock.remaining / seconds);
      film.pressure({push:reduced() ? 0 : squeeze.push, flame:squeeze.flame});
      sound.heartbeat(squeeze.heartbeatHz);
    }
    if (clock.remaining <= 0) { take(fallback.id); return; }
    const left = Math.ceil(clock.remaining);
    if (left !== clock.last) {
      clock.last = left;
      time.textContent = String(left);
      if (left <= 4) { el.classList.add('urgent'); sound.cue('warning'); }
    }
    bar.style.transform = `scaleX(${clock.remaining / seconds})`;
    frame = requestAnimationFrame(tick);
  }
}
function syncPause() {
  const paused = suspended();
  scheduleEnding();
  if (document.hidden) replayAudio.stop();
  voice.setPaused(paused);
  interaction?.setPaused(paused);
  film.setActive(!isWorld(view));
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
function options() {
  panelTemplate('Settings', `<div class="preferences">
    <label class="preference volume"><span>Volume</span>
    <div><input aria-label="Volume" type="range" min="0" max="100" value="${prefs.muted ? 0 : prefs.volume}"><output>${prefs.muted ? 0 : prefs.volume}%</output></div></label>
    ${[['ambienceVolume','Ambience'],['musicVolume','Music'],['voiceVolume','Voices'],['effectsVolume','Effects']].map(([key,name]) => `<label class="preference volume"><span>${name}</span>
    <div><input aria-label="${name}" data-level="${key}" type="range" min="0" max="100" value="${prefs[key]}"><output>${prefs[key]}%</output></div></label>`).join('')}
    ${voiced ? segment('voices','Spoken dialogue',{true:'On',false:'Off'},'Synthetic voices · Subtitles always on · V') : ''}
    ${segment('quality','Graphics',{high:'High',low:'Low',off:'Minimal'},'Weather, reflections and 3D detail. Applies on scene entry.')}
    ${segment('motion','Motion',{true:'Full',false:'Reduced'},'Reduced motion stops the weather')}
    ${segment('timers','Timed decisions',{normal:'Standard',long:'Double',off:'Off'},'Applies from the next decision')}
    ${segment('text','Dialogue size',{normal:'Normal',large:'Large',larger:'XL'})}
    ${segment('effects','Consequence cues',{true:'Show',false:'Hide'})}
    <div class="preference"><span>Screen</span><button class="text-link" data-do="full">${document.fullscreenElement ? 'Windowed' : 'Full screen'} ${icon('full')}</button></div>
    </div><div class="key-guide"><span>Space / Click &nbsp; Advance</span><span>Number keys &nbsp; Choose</span><span>Esc &nbsp; Pause</span><span>A &nbsp; Auto-play</span><span>N &nbsp; Notes</span><span>C &nbsp; Chart</span></div>`);
}
function credits() {
  panelTemplate('Credits', `<div class="credits">
    <div class="eyebrow">An original interactive drama</div>
    <p>Bellweather gives its dead one last journey home. The story you take through it belongs to you.</p>
    <h3>Story, direction &amp; game design</h3><p>Afterlight &nbsp; / &nbsp; An original production with Codex</p>
    <h3>Image &amp; sound</h3><p>Every scene is staged live in 3D. Original score played on VSCO 2 CE, VCSL (CC0) and University of Iowa MIS samples. Rain, water and footsteps from CC0 and public-domain recordings.</p>
    ${voiced ? '<h3>Voices</h3><p>Dialogue performed by invented synthetic voices made with Maya1 by Maya Research and Qwen3-TTS by the Qwen team, both Apache 2.0. Available offline. Press V to play with subtitles alone.</p>' : ''}
    <h3>Typography</h3><p>Bodoni Moda, Fraunces, Manrope and IBM Plex Mono, licensed under the SIL Open Font License.</p>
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
  if (name === 'settings') options();
  if (name === 'credits') credits();
  if (name === 'pause') {
    panelTemplate('Paused', `<div class="pause-line"><span class="eyebrow">${num(game.node.chapter)} &nbsp;·&nbsp; ${chapters[game.node.chapter]}</span>
      <p>${game.node.ending && !game.ended ? 'Afterlight' : game.node.title}</p></div>
      <nav>${menuItem('resume','Resume')}${menuItem('notes','Field notes')}${menuItem('chart','Story chart')}
      ${menuItem('settings','Settings')}${menuItem('home','Main menu')}</nav>`);
  }
  const initial = /** @type {HTMLElement} */ (overlay.querySelector('.sheet'));
  initial.tabIndex = -1;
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
    case 'sound':
      if (!prefs.volume) { prefs.volume = 65; prefs.muted = false; }
      else prefs.muted = !prefs.muted;
      applyOptions(true);
      header();
      break;
    case 'notes': case 'chart': case 'credits': case 'settings': case 'pause': openPanel(id); break;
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
  if (panel !== 'settings') return;
  const input = /** @type {HTMLInputElement} */ (e.target);
  if (input.type !== 'range') return;
  const key = input.dataset.level;
  if (key) prefs[key] = Number(input.value);
  else { prefs.volume = Number(input.value); prefs.muted = false; }
  input.nextElementSibling.textContent = input.value + '%';
  applyOptions(true);
  header();
});
for (const type of ['pointerover','focusin']) screen.addEventListener(type, event => {
  const answer = /** @type {HTMLElement} */ (event.target).closest('.answer');
  if (answer instanceof HTMLElement && answer.dataset.choice) weigh(answer.dataset.choice);
});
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
    const action = game.choices.filter(c => !c.timeout)[Number(key)-1];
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
document.addEventListener('fullscreenchange', () => { header(); if (panel === 'settings') options(); });
applyOptions();
menu();

