import { archiveBeat } from './story/archive.js';
import { Game } from './engine.js';
import { artURL, dynamic, icon, mark, num } from './ui.js';

// Replaying the active route against an isolated engine is important. A line
// originally spoken before a decision must not inherit the decision's effects.
export function readShift(game, nodes) {
  const reader = new Game(nodes);
  const path = game.history;
  return path.map(({ id, choice }, i) => {
    const node = reader.node;
    if (node.id !== id) throw new Error('Unexpected scene in the night ledger');
    const limit = i === path.length - 1 ? game.line + 1 : node.lines.length;
    const lines = node.lines.slice(0, limit).map(([speaker, text]) => [speaker, dynamic(text, reader.state)]);
    const action = choice === null ? null : reader.choices.find(c => c.id === choice);
    if (action) {
      for (let j = 0; j < node.lines.length; j++) reader.advance();
      reader.choose(action.id);
    }
    const title = node.ending && !game.endings.includes(id) ? 'Ending in progress' : node.title;
    return { id, chapter: node.chapter, place: node.place, time: node.time, title, lines, action };
  });
}

const names = ['People', 'Field record', 'Transcript'];

function profiles(entries, state) {
  const reached = (id, count = 1) => entries.some(e => e.id === id && e.lines.length >= count);
  const { flags } = state;
  const cast = [{
    key: 'mara', name: 'Mara Venn', role: 'Night courier', crop: '90%', caption: 'Office of Returns',
    bio: 'I know which doors to knock on and which ones want me to leave the parcel on the step.',
    note: reached('rent', 3)
      ? 'How much of that storage money have I taken with my own hands?'
      : reached('wick') ? 'I’ve carried hundreds of families home. Tonight it’s mine.'
      : 'For once, the name on the bag is my own.',
  }];
  if (reached('returns', 2)) cast.push({
    key: 'sil', name: 'Sil Ader', role: 'Ferry skipper', crop: '18%', caption: 'The Quince',
    bio: reached('home', 3)
      ? 'We used to share a bed. She still gets my post. I’m the one who puts it through her door.'
      : 'Nine years on the last crossing. I can tell how rough it is by how much of my name she uses.',
    note: reached('ferry-promise') && flags.ferryPromise
      ? flags.ferryPromise === 'go' ? 'I told her to keep going, even for me.' : 'I told her I’d turn the boat around for her.'
      : reached('cables', 2) && reached('answer') ? 'When I caught the wire, Sil turned all six boats back. She wouldn’t risk their crews.'
      : reached('cables', 3) ? 'I caught a tram cable. Sil walked the screw back until the Quince came free.'
      : reached('mooring', 2) && reached('answer') ? 'Six lights in our wake. She counted them all the way to the pier.'
      : reached('home') ? 'I called Low Bell home. For once I let her take me there.'
      : reached('uniform') ? 'I handed her a Works requisition. It put a desk between us.'
      : 'Some people know the harbor by the lights. I know it by her voice.',
  });
  if (reached('wick')) cast.push({
    key: 'oda', name: 'Oda Venn', role: 'My mother', crop: '77%', art: 'light', caption: 'Return to family',
    bio: reached('recording', 3)
      ? 'I heard her tell Voss we lived below the gate. Voss knew our names.'
      : reached('notebook', 2) ? 'She had orders to open Low Bell. On the paper, her name is beside the director’s.'
      : reached('rent', 5) ? 'Voss let me see the order to open Low Bell. Then she locked the carbon copy away.'
        : 'Every light holds the last ninety seconds of a life. How long will it take to give her back?',
    note: reached('backhand', 4) ? 'Voss voided a receipt I never signed. For eight years they said I’d already taken Mum home.'
      : flags.light === 'sealed' ? 'On the Quince I kept my promise to Teo. I left her light sealed.'
      : flags.light === 'played' ? 'I broke the seal on the Quince. That first play spent the charge.'
      : 'The city was allowed one year. It has been nine.',
  });
  if (reached('little')) cast.push({
    key: 'teo', name: 'Teo Venn', role: 'My younger brother', crop: '46%', caption: 'South Sump',
    bio: reached('truth', 2) ? 'We had seven years on opposite sides of the same wall. Neither of us thought to knock.'
      : 'He was eighteen when we lost Mum. We agreed we’d listen to her light together.',
    note: flags.teoCarries === true ? 'I put her light in his hands. He’s carried enough of the rest by himself.'
      : flags.teoCarries === false ? 'I kept her close. I’m still making decisions for both of us.'
      : reached('advance-tag', 4) ? 'I signed the back of his tag. For once it was his choice whether to stay at the pumps.'
      : reached('advance-tag') ? 'His name was on an intake hook. I’d just been speaking to him.'
      : reached('truth') ? 'It took me nine years to tell him I’d had my doubts about Mum.'
      : reached('silence') ? 'He wanted an answer. I gave him his shift back.'
      : 'Some nights I can barely hear him over the water.',
  });
  if (reached('archive', 2) || reached('rent', 2)) cast.push({
    key: 'ines', name: 'Ines Voss', role: 'Director of Works', crop: '98%', caption: 'Office of Works',
    bio: reached('number', 3) ? 'She can name the number we lost. Six hundred and eleven. She says the plaque is wrong.'
      : reached('name', 3) ? 'Mum used to sleep on her sofa after a double shift. I never knew.'
      : reached('rent', 4) ? 'She signed both orders. Every light in this room is running something she can name.'
      : reached('rent', 2) ? 'She knows exactly what these lights are worth to the city.'
      : 'She saw me from the office window before I could see her.',
    note: flags.key === true ? 'I signed for her authority key. My name belongs beside hers now.'
      : flags.key === false ? 'I left the key with her. This time she can keep the responsibility, too.'
      : reached('sixpence', 4) ? 'She found ten pounds for Nell in the petty cash drawer. It took eight years to open it.'
      : reached('backhand', 4) ? 'She voided my receipt. A whole drawer of pink slips was waiting behind it.'
      : reached('advance-tag', 2) ? 'She had tags ready for the men she expected to lose tonight.'
      : reached('rent', 2) ? 'She looks at a row of names and sees a ward full of children.'
      : 'She told me to come straight to her office.',
  });
  return cast;
}

function fieldRecord(entries, flags) {
  const records = [];
  // The answer is a past event. The live fleet flag can be cleared at the pier.
  const answered = entries.some(entry => entry.id === 'answer');
  for (const entry of entries) {
    const { id, action, lines } = entry;
    const add = (title, text) => records.push({ entry, title, text });
    if (id === 'returns') add('Night bag', 'One parcel addressed to the courier. Collected on the last ferry.');
    if (id === 'notebook') add('Shift ledger', lines.length >= 2
      ? 'The order to open Low Bell carries two signatures. Ines Voss and Oda Venn.'
      : 'Mum’s little book was tucked into the lining beside her red pencil.');
    if (id === 'postage' && lines.length >= 2) add('Storage notice', 'The city sent a bill for eight years with Mum’s light.');
    if (id === 'wick' && action) add('Oda’s afterlight', flags.light === 'played'
      ? 'Seal broken in the wheelhouse. The first play used up most of the charge.'
      : 'Seal intact. I kept the full charge and my promise to Teo.');
    if (id === 'recording' && lines.length >= 3) add('The voice on the light', 'Voss gave the order. Mum told her we were down there.');
    if (id === 'wake' && lines.length >= 3) add('Harbor warning', 'The breakwater is expected to give way at 02:13.');
    if (id === 'answer' && lines.length >= 2) add('Volunteer band', 'Six boats answered on 6420. A woman with a bathtub offered to help.');
    if (id === 'quiet') add('Volunteer band', 'I didn’t ask the crews to put their families at risk.');
    if (id === 'static') add('Lost signal', 'The bridge cut the call short. I didn’t get a name.');
    if (id === 'passage') add('Pillar Bridge', lines.length >= 2
      ? 'Sil gave me the wheel. I had to steer between the amber lights, clear of the old tram cables.'
      : 'Sil gave me the wheel. Keep one amber light on each side.');
    if (id === 'mooring') add('Fish pier', lines.length < 2 ? 'Through the markers cleanly. A boy caught our line.'
      : answered ? 'All six volunteer boats followed us safely through the markers.'
      : 'The Quince came in alone. A boy caught our line on the first throw.');
    if (id === 'cables') add('Wire in the channel', lines.length < 2 ? 'The keel hit a tram cable. The Quince stopped dead.'
      : answered ? 'Sil turned the six boats back. The Quince was on her own.'
      : lines.length >= 3 ? 'Sil backed us off the cable. I could feel the rope in my palms all the way to the market.'
      : 'Sil told me to pull the line tight. There was wire under the keel.');
    if (id === 'rush' && lines.length >= 3) add('Market cleared', 'The bell opened the turnstiles. Everyone made it to the stairs.');
    if ((id === 'line' && lines.length >= 2) || (id === 'undertow' && lines.length >= 3)) {
      add('Market stranded', 'The turnstiles stayed blocked. People had to climb to the roof.');
    }
    if (id === 'archive') add('Returns tunnel', action?.id === 'empty'
      ? 'I went straight to the office. The shelf tags stayed where they were.'
      : lines.length >= 3 ? 'A few minutes among the shelves before I had to face the director.'
      : 'My post key opened the service door. The air inside smelled of hot pennies.');
    if (id === 'advance-tag') add('Teo’s intake tag', lines.length >= 4
      ? 'I signed all twelve tags. The fitters had permission to leave the pumps.'
      : lines.length >= 2 ? 'Works had already made tags for the men it expected to lose tonight.'
      : 'My brother’s name was on the hook. I’d just heard his voice on the telephone.');
    if (id === 'sixpence') add('Nell Ward’s account', lines.length >= 4
      ? 'Ten pounds in an envelope for Nell. Voss promised the balance on Monday.'
      : lines.length >= 3 ? 'Voss offered ten pounds now and the rest on Monday.'
      : 'Nell has fed the staff every Friday for eight years to get her husband’s light back.');
    if (id === 'backhand') add('Forged receipt', lines.length >= 4
      ? 'Voss wrote “void” across the slip. The drawer was full of others just like it.'
      : lines.length >= 2 ? 'The last courier signed my name. Each light he couldn’t deliver came out of his wages.'
      : 'My name on a receipt from eight years ago. I never signed for Mum’s light.');
    if (id === 'rent') add('Municipal vault', lines.length >= 5 && !flags.ledger
      ? 'Ten thousand lights from Low Bell. Voss showed me the carbon copy of the order to open the gate.'
      : 'Ten thousand lanterns. All from Low Bell, with the names I put on overdue notices.');
    if (id === 'authority' && action) add('Authority key', !flags.key
      ? 'Left with Director Voss. I’ll have to ask people to listen.'
      : flags.archive === 'receipt'
        ? 'Venn first, then Mara. This time the signature is mine. So are the orders.'
        : 'Signed out to Mara Venn. The city will hold me to the orders I give.');
    if (id === 'switch' && action) add('Live circuit', `I sent the remaining power to the ${action.label.toLowerCase()}.`);
    if (entry.chapter >= 5 && action && (action.set || action.bond || action.timeout || entry.chapter === 6)) {
      add(entry.title, action.timeout ? 'Time ran out. ' + action.label + '.' : action.label);
    }
  }
  return records.reverse();
}

export function readLedger(game, nodes) {
  const entries = readShift(game, nodes);
  const cast = profiles(entries, game.state);
  const records = fieldRecord(entries, game.state.flags);
  const station = entries.find(entry => entry.id.endsWith('-entry'));
  if (station && game.ended) {
    const title = {
      living:'The duty tags', rent:'Nell’s envelope', receipt:'The pink copy',
      empty: game.state.flags.key ? 'On my authority' : 'An unsigned release',
    }[game.state.flags.archive];
    records.unshift({entry:entries.at(-1),title,text:archiveBeat(station.id,game.state,true)});
  }
  const bookmarks = entries.filter(e => e.id === 'passage' || e.id === 'archive');
  return { entries, cast, records, bookmarks };
}

function el(parent, tag, name, text = '') {
  const item = document.createElement(tag);
  item.className = 'an-' + name;
  item.textContent = text;
  parent.append(item);
  return item;
}

function button(parent, name, label, click, symbol = '') {
  const item = el(parent, 'button', name);
  item.type = 'button';
  item.setAttribute('aria-label', label);
  if (symbol) item.innerHTML = icon(symbol);
  else item.textContent = label;
  item.addEventListener('click', click);
  return item;
}

export function mountNotes(container, { game, nodes, chapters, sound, onClose, replay = null, initialSection = 0 }) {
  const { entries, cast, records, bookmarks } = readLedger(game, nodes);
  const latest = entries.at(-1);
  const oldFocus = document.activeElement;
  let section = 0;
  let person = 0;
  const root = el(container, 'section', 'root');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Field notes');
  const book = el(root, 'div', 'book');
  const cloth = el(book, 'div', 'cloth');
  const badge = el(cloth, 'div', 'badge');
  badge.innerHTML = mark;
  el(cloth, 'div', 'agency', 'Office of Returns');
  el(cloth, 'h1', 'heading', 'Field notes');
  const nav = el(cloth, 'nav', 'nav');
  nav.setAttribute('aria-label', 'Ledger sections');
  const tabs = names.map((name, i) => {
    const tab = button(nav, 'section', name, () => open(i));
    const n = el(tab, 'span', 'index', num(i + 1));
    tab.prepend(n);
    return tab;
  });
  const current = el(cloth, 'div', 'location');
  el(current, 'div', 'shift', `${latest.time}    /    Ch. ${num(latest.chapter)}`);
  el(current, 'div', 'station', latest.place);
  const back = button(cloth, 'back', 'Return to story', onClose, 'back');
  el(back, 'span', 'back-label', 'Return to story');
  const paper = el(book, 'article', 'paper');
  const header = el(paper, 'div', 'running');
  const folio = el(header, 'div', 'folio');
  el(header, 'span', 'city', 'Bellweather   ·   Night shift');
  const close = button(header, 'close', 'Close field notes', onClose, 'close');
  close.title = 'Close field notes (Esc)';
  const controls = el(paper, 'div', 'controls');
  const content = el(paper, 'div', 'content');
  content.tabIndex = 0;

  let playing = null;
  function stopReplay() {
    if (!playing) return;
    playing.finish();
    replay.stop();
  }

  function addReplay(speaker, who, text, lineId) {
    const control = button(speaker, 'replay', `Replay ${who}’s line`, toggle, 'voice');
    control.setAttribute('aria-describedby', lineId);
    function pressed(value) {
      control.setAttribute('aria-pressed', String(value));
      control.title = value ? 'Stop replay' : 'Replay line';
    }
    pressed(false);
    function toggle() {
      const sameLine = playing?.control === control;
      stopReplay();
      if (sameLine) return;
      // A second play of the same button also needs a distinct completion.
      const finish = () => {
        if (playing?.finish !== finish) return;
        playing = null;
        pressed(false);
      };
      playing = {control, finish};
      pressed(true);
      try {
        replay.play(who, text, finish);
      } catch (error) {
        finish();
        throw error;
      }
    }
  }

  function showProfile() {
    const profile = cast[person];
    const panel = el(content, 'div', 'profile');
    const figure = el(panel, 'figure', 'photo');
    const portrait = el(figure, 'img', 'portrait');
    portrait.alt = profile.key === 'oda' ? 'Oda’s lantern' : profile.name;
    portrait.src = artURL(profile.art || profile.key);
    portrait.style.objectPosition = profile.crop + ' center';
    el(figure, 'figcaption', 'caption', profile.caption);
    const stamp = el(figure, 'span', 'stamp');
    stamp.innerHTML = mark;
    const details = el(panel, 'div', 'bio');
    el(details, 'div', 'role', profile.role);
    el(details, 'h2', 'name', profile.name);
    el(details, 'p', 'copy', profile.bio);
    el(details, 'p', 'copy', profile.note);
    const score = game.state.bonds[profile.key];
    if (score === undefined) return;
    const bond = el(details, 'div', 'bond');
    const changes = entries.filter(e => e.action?.bond?.[profile.key]);
    const level = ['Fractured', 'Strained', changes.length ? 'Unsettled' : 'Uncertain', 'Trusting', 'Steadfast'];
    const label = level[Math.min(4, Math.max(0, 2 + score))];
    el(bond, 'div', 'role', 'Trust');
    el(bond, 'div', 'level', label);
    for (const e of changes) {
      const line = el(bond, 'div', 'change');
      const rose = e.action.bond[profile.key] > 0;
      const direction = el(line, 'span', rose ? 'rose' : 'fell');
      direction.setAttribute('aria-label', rose ? 'Trust rose' : 'Trust fell');
      direction.innerHTML = icon(rose ? 'up' : 'down');
      el(line, 'span', 'reason', e.action.label);
    }
  }

  function showRecord() {
    el(controls, 'h2', 'subtitle', 'Field record');
    el(controls, 'div', 'record-count', num(records.length) + (records.length === 1 ? ' entry' : ' entries'));
    for (const {entry, title, text} of records) {
      const row = button(content, 'record', title + '. Read transcript', () => open(2,entry.id));
      row.textContent = '';
      el(row, 'span', 'time', entry.time);
      const detail = el(row, 'span', 'record-info');
      el(detail, 'span', 'record-title', title);
      el(detail, 'span', 'record-copy', text);
      row.insertAdjacentHTML('beforeend',icon('chevron'));
    }
  }

  function showTranscript(target) {
    const reached = [...new Set(entries.map(e => e.chapter))];
    const chapterMap = new Map();
    const sceneMap = new Map();
    const jump = (element) => {
      stopReplay();
      content.scrollTop = element ? element.offsetTop : content.scrollHeight;
    };
    const chapterList = el(controls, 'div', 'chapter-list');
    el(chapterList, 'span', 'chapter-label', 'Chapter');
    for (const n of reached) {
      const part = button(chapterList, 'chapter', num(n), () => jump(chapterMap.get(n)));
      part.title = chapters[n];
    }
    if (bookmarks.length) {
      const jumps = el(controls, 'div', 'bookmarks');
      for (const entry of bookmarks) {
        const jumpTo = button(jumps, 'bookmark', entry.id === 'passage' ? 'Bridge' : 'Vault',
          () => jump(sceneMap.get(entry.id)));
        jumpTo.title = entry.title;
        jumpTo.setAttribute('aria-label', 'Jump to ' + entry.title);
      }
    }
    const end = button(controls, 'latest', 'Latest line', () => jump(null), 'down');
    el(end, 'span', 'latest-label', 'Latest');
    let targetScene;
    for (const entry of entries) {
      const scene = el(content, 'section', 'scene');
      sceneMap.set(entry.id, scene);
      if (!chapterMap.has(entry.chapter)) chapterMap.set(entry.chapter, scene);
      if (target === entry.id) targetScene = scene;
      el(scene, 'h2', 'scene-name', entry.title);
      el(scene, 'div', 'scene-time', `${entry.time}   /   ${entry.place}`);
      for (const [i, [who, text]] of entry.lines.entries()) {
        const line = el(scene, 'p', who ? 'dialogue' : 'narration');
        const speaker = who && el(line, 'span', 'speaker', who);
        const words = el(line, 'span', 'words', text);
        if (speaker && replay?.has(who, text)) {
          words.id = `an-line-${entry.id}-${i}`;
          addReplay(speaker, who, text, words.id);
        }
      }
      if (entry.action) {
        const decision = el(scene, 'div', 'decision');
        el(decision, 'span', 'speaker', entry.action.timeout ? 'Time elapsed' : 'Your choice');
        el(decision, 'span', 'words', entry.action.label);
      }
    }
    jump(targetScene);
  }

  function open(index, target = '') {
    stopReplay();
    section = index;
    tabs.forEach((tab,i) => tab.setAttribute('aria-pressed', String(section === i)));
    folio.textContent = `Folio ${num(section + 1)}   /   ${names[section]}`;
    content.setAttribute('aria-label', names[section]);
    controls.replaceChildren();
    content.replaceChildren();
    content.scrollTop = 0;
    if (section === 0) {
      const people = el(controls, 'div', 'people');
      cast.forEach((profile, i) => {
        const name = button(people, 'person', profile.name.split(' ')[0], () => {
          person = i;
          for (const [j,tab] of [...people.children].entries()) tab.setAttribute('aria-pressed', String(j === i));
          content.replaceChildren();
          content.scrollTop = 0;
          showProfile();
        });
        name.setAttribute('aria-pressed',String(person === i));
      });
      showProfile();
    } else if (section === 1) showRecord();
    else showTranscript(target);
    if (target) content.focus({preventScroll:true});
  }
  open(initialSection);
  root.addEventListener('pointerover', event => {
    const item = event.target.closest('button');
    if (!playing && item && !item.contains(event.relatedTarget)) sound?.cue('hover');
  });
  root.addEventListener('click', event => {
    event.stopPropagation();
    if (event.target.closest('button:not(.an-replay)')) sound?.cue('select');
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'n') return;
    event.stopPropagation();
    if (event.key !== 'Tab') return;
    const items = root.querySelectorAll('button,[tabindex="0"]');
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) last.focus();
    else if (!event.shiftKey && document.activeElement === last) first.focus();
    else return;
    event.preventDefault();
  });
  close.focus({ preventScroll: true });
  return () => {
    stopReplay();
    root.remove();
    if (oldFocus instanceof HTMLElement && oldFocus.isConnected) oldFocus.focus({preventScroll:true});
  };
}
