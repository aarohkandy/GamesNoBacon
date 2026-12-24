// Strike Night screens: the telegram briefing, the signs shown in a match and the
// debrief. No DOM access at import time, so ui.js can import openCampaign freely.
import { mapId } from '../shared/arena.js'
import {
  MATCHES, SAVE_KEY, VERDICTS, newSave, loadSave, storeSave, matchOptions, replayOptions, finishMatch, nightRecord,
  letter, briefing, verdict, changesIn, changeText, ledgerLine, ending, letGo, didNothing, bigLine, remembered
} from '../shared/campaign.js'
import { RULES } from '../shared/game.js'
import { LANDMARKS } from '../shared/landmarks.js'
import { keyName } from './input.js'
import { gearName } from './ui-gear.js'
import { arenaHref, storage } from './launcher-mode.js'
import { setNight } from './nights.js'
import { paintPlan } from './radar.js'
import { createTutorial } from './tutorial.js'
import { story } from './story.js'
import { press } from './front-page.js'
import { foretold, SEEN, BOY_SEEN } from './remembers.js'

const ARENAS = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }
// What a night leaves standing in the city, as the papers name it.
const STANDS = {
  searchlight: 'the Company\'s searchlight', 'tram-9': 'Tram 9 through the wall', balloon: 'the balloon on the avenue roofs',
  flares: 'the red flares', 'boat-hung': 'the boat over the town', 'troop-train': 'the troop train',
  'fallen-face': 'the clock face on its chains', 'wall-boarded': 'boards over the hole Tram 9 made', 'big-banner': 'our banner',
  'red-eight': 'the red sails', 'mail-plane': 'the mail plane'
}
const named = ids => ids.map(id => STANDS[id.split(':')[0]]).filter(Boolean).join(', and ')

const REOPEN = 'crosswind.campaign.open'
// Safe to use with site data blocked, where the plain names throw.
const week = storage()
const visit = storage('sessionStorage')
let api

// What the player did himself tonight, gathered from what the server tells the page. Nothing a
// team mate did goes in.
export const newDeeds = () => ({ kills: 0, assists: 0, dropped: {}, hit: [], set: [], cut: [], covered: [], gun: {}, marks: [], shot: false, home: 0, cable: false, crate: false })
const COVER = 5   // seconds: the man dropped had just been shooting a mate
// Wednesday's choice, in the words the last page uses.
const BOY = { cut: 'You cut him loose.', spared: 'You had the cable in your hands, and let him stay.' }

/** Adds one snapshot to `deeds`. `seen` carries what has to be remembered between snapshots. */
export function tally(deeds, seen, state, me) {
  if (!me) return deeds
  deeds.kills = me.kills || 0
  const man = id => state.players?.find(p => p.id === id)
  const once = (list, value) => { if (value && !list.includes(value)) list.push(value) }
  for (const e of state.events ?? []) {
    if (e.n <= (seen.n ?? 0)) continue
    seen.n = e.n
    const target = man(e.id)
    if (e.type === 'hit') {
      if (e.by === me.id && target && target.team !== me.team) once(deeds.hit, target.name)
      else if (e.id !== me.id && target?.team === me.team) (seen.hurt ??= {})[e.by] = { id: e.id, time: e.time }
    } else if (e.type === 'death' && e.by === me.id && target && target.team !== me.team) {
      deeds.dropped[target.name] = (deeds.dropped[target.name] || 0) + 1
      const gun = state.feed?.findLast(f => f.killer === me.name && f.victim === target.name)?.gun
      if (gun && gun !== 'pulse') deeds.gun[gun] = (deeds.gun[gun] || 0) + 1
      const hurt = seen.hurt?.[e.id], mate = hurt && e.time - hurt.time < COVER && man(hurt.id)
      if (mate?.alive) once(deeds.covered, mate.name)
      if (seen.leaving === e.id) deeds.shot = true
    } else if (e.type === 'say' && e.line === 'leaving') seen.leaving = e.id
    else if (e.type === 'cable' && e.id === me.id) deeds.cable = true
    else if (e.type === 'crate' && e.id === me.id) deeds.crate = true
    else if (e.type === 'link' && e.id === me.id) once(deeds.set, e.site)
    else if (e.type === 'unlink' && e.id === me.id) once(deeds.cut, e.site)
  }
  for (const entry of state.ledger ?? []) if (entry.name === me.name) once(deeds.marks, entry.change)
  // A boy (night-rules.js) who turns for home just as this man's hands were telling him to was sent by him.
  for (const boy of state.deed?.boys ?? []) {
    if (boy.state === 'going' && seen.doing === 'Tell him to go home' && !(seen.sent ??= []).includes(boy.id)) {
      seen.sent.push(boy.id)
      deeds.home++
    }
  }
  seen.doing = me.action
  if (state.boyGone) deeds.boy = 'cut'
  else if (state.boySpared) deeds.boy = 'spared'
  // The server counts a boy sent home as an assist: he is told of once, as what it was.
  deeds.assists = Math.max(0, (me.assists || 0) - deeds.home)
  return deeds
}

const list = items => items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1)
const fallen = ({ kills, dropped }) => {
  const names = Object.entries(dropped).sort((a, b) => b[1] - a[1])
  if (!names.length) return String(kills)
  const shown = names.slice(0, 3).map(([name, n]) => name + (n > 1 ? ' \u00d7' + n : ''))
  const rest = kills - names.slice(0, 3).reduce((sum, [, n]) => sum + n, 0)
  if (rest > 0) shown.push(rest + ' more')
  return (kills > 1 ? kills + ': ' : '') + list(shown)
}

/** The deeds as short sentences, none of them if there were none. `changes` adds the marks left on the city. */
export function deedLines(d, changes = true) {
  if (!d || didNothing(d)) return []
  return [
    d.kills && 'You dropped ' + fallen(d) + '.',
    d.home && 'You sent ' + (d.home > 1 ? d.home + ' boys' : 'a boy') + ' home.',
    BOY[d.boy] || d.cable && 'You cut the balloon\u2019s cable.',
    d.crate && 'You broke open the gun crate.',
    d.assists && 'You helped drop ' + d.assists + (d.kills ? ' more.' : '.'),
    !d.kills && !d.assists && d.hit.length && 'You wounded ' + list(d.hit.slice(0, 3)) + ', and dropped nobody.',
    d.set.length && 'You set the wire at ' + list(d.set) + '.',
    d.cut.length && 'You cut their wire at ' + list(d.cut) + '.',
    d.covered.length && 'You covered ' + list(d.covered) + '.',
    ...Object.entries(d.gun).map(([gun, n]) => 'Your ' + gearName(gun) + ' dropped ' + n + '.'),
    d.shot && 'You shot a man who had asked to go.',
    ...(changes ? d.marks.map(id => 'Your doing: ' + changeText(id)) : [])
  ].filter(Boolean)
}

// The same, cut to a line for a week on one screen.
const brief = d => [
  d.kills && 'dropped ' + d.kills,
  d.assists && 'helped drop ' + d.assists,
  !d.kills && !d.assists && d.hit.length && 'wounded ' + d.hit.length,
  d.set.length && 'set the wire at ' + list(d.set),
  d.cut.length && 'cut theirs at ' + list(d.cut),
  d.covered.length && 'covered ' + list(d.covered),
  d.home && 'sent ' + d.home + ' home',
  d.cable && !d.boy && 'cut the balloon',
  d.crate && 'opened the crate',
  d.shot && 'shot a man asking to go',
  d.marks.length && !d.kills && !d.set.length && !d.cut.length && changeText(d.marks[0]).replace(/\.$/, '')
].filter(Boolean).join(', ')

/** The last page: a line a night, from what was written down. */
export const weekDeeds = save => MATCHES.map((m, i) => {
  const d = save.deeds?.[i], won = save.won[i], boy = m.day === 'Wednesday' && BOY[save.boy]
  if (typeof won !== 'boolean') return m.day + '. ' + (boy || 'Not fought.')
  if (!boy && didNothing(d)) return m.day + '. ' + (won ? m.side === 'hold' ? 'Held' : 'Won' : 'Lost') + ' without you.'
  // No entry (an old save): who held it, and no claim either way.
  const rest = d && brief(d)
  return m.day + (won ? ', held.' : ', lost.') + (boy ? ' ' + boy : '') + (rest ? ' You ' + rest + '.' : '')
})

let tonight = null
/** The player's deeds on the night being fought, or null outside Strike Night. */
export const nightSoFar = () => tonight

/** Entry point for the menu's "Strike Night" button. */
export function openCampaign() { api?.open() }

const element = (tag, className = '', text = '') => {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}

function telegram(lines) {
  const paper = element('div', 'telegram')
  paper.append(element('small', '', 'Blackwater Telegraphs'))
  for (const line of lines) paper.append(element('p', '', line))
  paper.append(element('small', 'sender', 'Ferris, Strike Hall'))
  return paper
}

// Between nights the telegram is one sentence and one picture, read at a glance.
function wire(big, picture) {
  const paper = element('div', 'telegram wire-big')
  const view = element('div', 'wire-view')
  view.append(picture, element('strong', '', big))
  paper.append(element('small', '', 'Blackwater Telegraphs'), view)
  return paper
}

// Everything in small type waits for a key.
function folded(...parts) {
  const more = element('button', 'more', 'T  \u00b7  read the whole telegram')
  more.type = 'button'
  const rest = element('div', 'small-type')
  rest.hidden = true
  rest.append(...parts)
  more.addEventListener('click', () => {
    rest.hidden = !rest.hidden
    more.textContent = 'T  \u00b7  ' + (rest.hidden ? 'read the whole telegram' : 'put it away')
    if (!rest.hidden) more.scrollIntoView({ block: 'start' })
  })
  return [more, rest]
}

function damage(heading, rows) {
  const plate = element('div', 'damage-list')
  plate.append(element('h3', '', heading))
  const list = element('ul')
  for (const row of rows) list.append(element('li', '', row))
  plate.append(list)
  return plate
}

// Tomorrow's street, shown: what tonight has put in it (remembers.js), rendered once from the game's own
// objects (public/tomorrow), under its sentence. After Sunday it is Monday's own photograph.
function tomorrow(save, index) {
  const said = foretold(save, index)
  if (!said) return null
  const [title, what] = said
  const day = MATCHES[index + 1]?.day, id = day && remembered(save, day)
  const boy = day === 'Thursday' && BOY_SEEN[save.boy]
  const picture = (src, alt, className) => {
    const img = element('img', className)
    img.src = src
    img.alt = alt
    return img
  }
  const figure = element('figure', 'tomorrow'), view = element('div', 'tomorrow-view')
  const morning = () => verdict(save.match > index ? save : letGo(save)) === 'lost' ? 'lost' : 'won'
  view.append(picture(id ? '/tomorrow/' + id + '.webp' : '/press/last-' + morning() + '.webp', id ? SEEN[id] : what, 'street'))
  // Wednesday's balloon: what was done with the boy has its own picture and words.
  if (boy) view.append(picture('/tomorrow/boy_' + save.boy + '.webp', boy, 'boy'))
  figure.append(element('h3', '', title), view, element('strong', '', id ? SEEN[id] : what))
  if (boy) figure.append(element('span', '', boy))
  return figure
}

// What the night is about, shown: the thing itself, who carries it and what to do with it.
function wireCard({ side, escort, site }) {
  const attack = side === 'attack'
  const card = element('figure', 'wire-card')
  const picture = element('img')
  picture.src = new URL('./wire-set.jpg', import.meta.url).href
  picture.alt = 'A telegraph set on a crate, its mast raised and its wire run out'
  const text = element('figcaption')
  const use = keyName('use')
  const carried = escort ? 'The others cover you and leave it to you.' : 'Every one of you carries one.'
  text.append(element('b', '', attack ? 'The wire: you set it' : 'The wire: you stop it'), element('span', '', attack
    ? `A telegraph set that gets our story out of the city. ${carried} Stand on A or B, hold ${use} for ${RULES.link} seconds, then guard it until it has sent.`
    : `The Company has its own, to call in the army. Keep them off ${site ?? 'A and B'}. If theirs goes up, stand at it and hold ${use} for ${RULES.unlink} seconds to cut it.`))
  card.append(picture, text)
  return card
}

// The first night also says which keys do what, before there is a street to be lost in.
function hands() {
  const list = element('dl', 'hands')
  for (const [keys, does] of [
    [['forward', 'left', 'back', 'right'].map(keyName).join(' '), 'walk'],
    ['Mouse', 'look, left button fires'],
    [keyName('use'), 'hold at A or B to set the wire'],
    [keyName('quick'), 'take what is offered, as a round begins'],
    ['Esc', 'stop and breathe']
  ]) list.append(element('dt', '', keys), element('dd', '', does))
  return list
}

// The street on a printed handbill: the two sites and where you set out from.
function streetPlan(side, only) {
  const plan = element('figure', 'street-plan')
  const sheet = element('canvas')
  sheet.setAttribute('role', 'img')
  sheet.setAttribute('aria-label', 'Street plan: ' + (only ? 'site ' + only : 'site A, site B') + ' and where you start')
  paintPlan(sheet, side, only)
  plan.append(sheet, element('figcaption', '', 'You start at the arrow. ' + (only ? only + ' is' : 'A and B are') + ' where the wire goes up.'))
  return plan
}

/** start(options) joins a solo match; leave() drops it and returns to the menu. */
export function createCampaign({ start, leave }) {
  let dialog, sign, lesson, signTimer, debriefTimer, tutorial
  let active = null, round = 0, seenLedger = 0, ended = false, plate = null, seen = {}

  function build() {
    if (dialog) return
    dialog = /** @type {HTMLDialogElement} */ (element('dialog', 'campaign'))
    sign = element('div', 'enamel night-sign')
    lesson = element('div', 'enamel night-lesson')
    sign.hidden = lesson.hidden = true
    document.body.append(dialog, sign, lesson)
    dialog.addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat) dialog.querySelector('button.more')?.click() })
  }

  function screen(parts, actions) {
    build()
    const bar = element('div', 'campaign-actions')
    for (const [label, fn, quiet] of actions) {
      const button = element('button', quiet ? 'quiet' : 'go', label)
      button.type = 'button'
      button.addEventListener('click', fn)
      bar.append(button)
    }
    const card = element('div', 'enamel card')
    card.append(...parts, bar)
    dialog.replaceChildren(card)
    if (!dialog.open) dialog.showModal()
    bar.querySelector('button').focus({ preventScroll: true })
  }

  function heading(kicker, title, detail) {
    const head = element('header')
    head.append(element('small', '', kicker), element('h2', '', title))
    if (detail) head.append(element('p', '', detail))
    return head
  }

  const close = () => dialog?.close()

  // The title says where the week stands, in the button and in the night behind it.
  function nameButton() {
    // Another window can write the week while a night is on: that night keeps its own sky.
    const next = MATCHES[Math.min(loadSave(week).match, MATCHES.length - 1)].day
    if (!active) setNight(next)
    press.preload(next)
    const label = document.getElementById('campaign')?.firstChild
    if (!label) return
    const save = loadSave(week)
    label.textContent = save.match && save.match < MATCHES.length ? 'Continue ' + MATCHES[save.match].day + ' ' : 'Strike Night '
  }

  // Anything that cannot be had back is asked once, with the safe answer under the hand.
  function ask(title, detail, keep, spend, act) {
    screen([heading('Strike Hall', title, detail)], [[keep, open], [spend, act, true]])
  }

  const burn = () => ask('Burn the week?', 'Every night you have held, and every mark on the city, goes in the stove. Monday starts again.',
    'Keep my week', 'Burn it, start Monday', () => {
      storeSave(week, newSave())
      open()
    })

  const giveUp = save => {
    const last = save.match === MATCHES.length - 1
    const label = last ? 'Let the week end there' : 'Let that night go'
    return [label, () => ask(label + '?', 'It goes down as lost and there is no playing it again this week.', 'Not yet', label, () => {
      // Another window may have moved the week on while we asked.
      const now = loadSave(week)
      if (now.match === save.match) storeSave(week, letGo(now))
      open()
    }), true]
  }

  // Tonight in one sentence and one picture, and the way there. The first night also gets the
  // street and the keys; after that they wait with the small type.
  function sheet(parts, match, options, lines, actions, start, first = false) {
    const here = match.map === mapId
    const left = changesIn(match.map, options.mask).map(changeText)
    // Monday shows the thing he carries; later nights the photograph from that night's paper.
    let picture = first ? null : press.clipping(match.day, '')
    if (!picture) {
      picture = element('img')
      picture.src = new URL('./wire-set.jpg', import.meta.url).href
      picture.alt = 'A telegraph set on a crate, its mast raised and its wire run out'
    }
    // Only the street that is loaded can be drawn; the others are a tram ride away.
    const plan = here && streetPlan(options.team, match.site)
    const rest = [telegram(lines), wireCard(match)]
    if (left.length) rest.push(damage('As it was left', left))
    if (plan && !first) rest.push(plan)
    const words = element('div', 'briefing-words')
    words.append(wire(match.big, picture), ...folded(...rest))
    const columns = element('div', 'briefing')
    columns.append(words)
    if (first && here) {
      const side = element('div', 'briefing-side')
      side.append(plan, hands())
      columns.append(side)
    } else if (first) words.append(hands())
    screen([...parts, columns], [[here ? 'Report for duty' : 'Take the night tram to ' + ARENAS[match.map], start], ...actions])
  }

  const nightHeading = (kicker, match) => heading(kicker, match.title, 'You are a striker  ·  ' + ARENAS[match.map] + '  ·  ' +
    (match.side === 'attack' ? 'Set the wire' : 'Hold the street') + '  ·  First to ' + match.wins + ' rounds')

  // Changing arena reloads the page; the telegram is opened again on the other side.
  function ride(map, errand) {
    visit.setItem(REOPEN, errand)
    location.assign(arenaHref(window.location, map, 'solo'))
  }

  function open() {
    const save = loadSave(week)
    // Monday morning is shown before the last page is read.
    if (save.match >= MATCHES.length) {
      close()
      // Once: the morning, then its newspaper, then the last page. After that the last page alone.
      if (save.morning) return finale(save)
      press.preload(verdict(save) === 'lost' ? 'last-lost' : 'last-won')
      return story.morning(save, () => press.last(save).then(() => finale(save)))
    }
    const match = MATCHES[save.match]
    const days = element('ol', 'week')
    MATCHES.forEach((m, i) => days.append(element('li', i < save.match ? 'done' : i === save.match ? 'now' : '', m.day.slice(0, 3))))
    sheet([days, nightHeading('Strike Night  ·  ' + match.day, match)], match, matchOptions(save), briefing(save), [
      ['Not yet', close, true],
      ...(save.won[save.match] === false ? [giveUp(save)] : []),
      ...(save.match ? [['Start the week again', burn, true]] : [])
    ], () => {
      if (match.map !== mapId) return ride(match.map, 'tonight')
      // This paper may be old: another window can have played the night since.
      const now = loadSave(week)
      if (now.match !== save.match) return open()
      close()
      begin(now.match, matchOptions(now))
    }, !save.match)
  }

  // After Sunday any night can be walked again. It changes nothing that is written down.
  function again(index) {
    const save = loadSave(week)
    if (save.match < MATCHES.length) return open()
    const match = MATCHES[index], options = replayOptions(save, index)
    sheet([nightHeading(match.day + ' again', match)], match, options, match.before, [['Back', open, true]], () => {
      if (match.map !== mapId) return ride(match.map, String(index))
      close()
      begin(index, options, true)
    })
  }

  async function begin(index, options, replay = false) {
    const { map, team, level, ...match } = options
    await press.play(MATCHES[index].day)
    try {
      start({ team, level, match })
    } catch (err) {
      screen([heading('Strike Night', 'Not ready', err.message)], [['Back', close, true]])
      return
    }
    setNight(MATCHES[index].day)
    active = { index, map, team, options, replay }
    tonight = newDeeds()
    seen = {}
    tutorial = index === 0 && !replay ? createTutorial() : null
    document.body.dataset.campaign = String(index + 1)
  }

  function finale(save) {
    nameButton()   // the week is over: the title no longer offers to continue it
    const nights = element('div', 'replays')
    nights.append(element('h3', '', 'Walk a night again'))
    MATCHES.forEach((m, i) => {
      const button = element('button', '', m.day + '  ·  ' + m.title)
      button.type = 'button'
      button.addEventListener('click', () => again(i))
      nights.append(button)
    })
    screen([
      heading('Strike Night  ·  Monday again', VERDICTS[verdict(save)].title),
      telegram(ending(save)),
      damage('Your week', weekDeeds(save)),
      nights
    ], [['Close', close], ['Monday\u2019s paper', () => { close(); press.last(save).then(() => finale(save)) }, true], ['Begin again', burn, true]])
  }

  function debrief(state, { index, team, options, replay }, stale, deeds) {
    const save = loadSave(week)
    const match = MATCHES[index]
    // What happened, as it was written down, or as it would have been.
    const night = replay || stale ? nightRecord(options, state) : save.nights[index]
    const won = night.won
    const us = state.score[team], them = state.score[team === 'a' ? 'b' : 'a']
    // A night he did nothing in is not called his.
    const idle = didNothing(deeds)
    const verb = match.side === 'hold' ? 'held' : 'won'
    const title = idle ? (won ? 'They ' + verb + ' it without you' : 'Lost without you') : (won ? 'You ' + verb + ' the night' : 'The night went to them')
    // The telegram on the left, his own part and the city on the right.
    const mine = element('div', 'debrief-side'), city = element('div', 'debrief-side')
    const columns = element('div', 'debrief')
    columns.append(city, mine)
    const parts = [heading(match.day + '  ·  ' + match.title, title, us + ' : ' + them), columns]
    city.append(wire(bigLine(index, night), press.clipping(match.day, '')), ...folded(telegram(letter(index, night))))
    // What this night has put in front of him next takes the other half; the rest goes under both.
    const next = !replay && !stale && tomorrow(save, index)
    const under = next ? element('div', 'debrief-under') : mine
    if (next) mine.append(next)
    // What he did first; what the city did with it under that.
    const did = deedLines(deeds, false)
    if (did.length) under.append(damage('What you did', did))
    // Any marks the night left. A plate with nothing on it is not shown: the city never answers 'nothing'.
    const ledger = state.ledger || []
    if (won || replay || stale) {
      if (ledger.length) under.append(damage('What the night did to ' + ARENAS[match.map], ledger.map(ledgerLine)))
    } else {
      // A lost night is put right by morning, all but its last mark.
      const mark = save.changes.at(-1)
      if (mark?.match === index) under.append(damage(ledger.length > 1 ? 'Only this stays. The rest is put right by morning.' : 'What stays in ' + ARENAS[match.map],
        [ledgerLine({ ...mark, change: mark.id })]))
    }
    const leaves = won && !replay && !stale && named(LANDMARKS.filter(l => l.from === index).map(l => l.id))
    if (leaves) under.append(element('p', 'stands', 'From tomorrow the city keeps this: ' + leaves + '.'))
    if (replay) mine.append(element('p', 'stale', 'A night walked again. The week stays as you wrote it.'))
    if (stale) mine.append(element('p', 'stale', 'Another window has already written up the week, so this night is not counted.'))
    if (next && under.childElementCount) parts.push(under)
    screen(parts, [
      [save.match >= MATCHES.length ? 'Read the last page' : won ? 'Next night' : 'Go again', open],
      ...(won || stale || replay ? [] : [giveUp(save)]),
      ['Back to the menu', close, true]
    ])
  }

  function showSign(title, lines, seconds) {
    build()
    sign.replaceChildren(element('small', '', title), ...lines.map(line => element('p', '', line)))
    sign.hidden = false
    clearTimeout(signTimer)
    if (seconds) signTimer = setTimeout(() => { sign.hidden = true }, seconds * 1000)
  }

  function update(state, me) {
    build()
    const ledger = state.ledger || []
    if (active && tonight) tally(tonight, seen, state, me)
    if (state.phase === 'finished') {
      if (ended) return
      ended = true
      // The result is on the glass, with the city under it; nothing is laid over them.
      lesson.hidden = sign.hidden = true
      if (!active) return
      const night = active, deeds = tonight
      const before = loadSave(week)
      const stale = !night.replay && before.match !== night.index
      if (!night.replay && !stale) storeSave(week, finishMatch(before, state, deeds))
      // Leave before the server's automatic rematch wipes the city.
      debriefTimer = setTimeout(() => { leave(); debrief(state, night, stale, deeds) }, 5000)
      return
    }
    ended = false
    if (story.running) return   // the night's signs wait for the opening shot
    if (state.round !== round) {
      round = state.round
      if (round === 1) seenLedger = 0
      sign.hidden = true
      const newest = ledger.at(-1)
      const carried = changesIn(state.map, (state.city?.mask ?? 0) & ~(state.city?.lent ?? 0))
      if (newest && ledger.length > seenLedger) showSign('The city remembers', [ledgerLine(newest)], 3)
      else if (round === 1 && carried.length) {
        // Newest first: tonight's own twist, else the last mark the week left.
        const newest = active && (MATCHES[active.index].broken || loadSave(week).changes.at(-1)?.id)
        showSign('As it was left', [changeText(carried.includes(newest) ? newest : carried.at(-1))], 4)
      }
      seenLedger = ledger.length
    }
    if (!tutorial) return
    const save = loadSave(week)
    const next = tutorial(save.tutorial, state, me)
    if (next.step !== save.tutorial) storeSave(week, { ...save, tutorial: next.step })
    if (next.text !== plate) {
      plate = next.text
      lesson.innerHTML = plate || ''
      // A new lesson gets its six seconds, even if the last one had already faded.
      for (const fade of lesson.getAnimations()) fade.currentTime = 0
    }
    lesson.hidden = !plate
  }

  // The match is gone, however it ended. The save already holds what counts.
  function stop() {
    clearTimeout(debriefTimer)
    clearTimeout(signTimer)
    active = tutorial = plate = tonight = null
    round = seenLedger = 0
    ended = false
    if (sign) sign.hidden = lesson.hidden = true
    delete document.body.dataset.campaign
    nameButton()
  }

  // Changing arena reloads the page; come back to the same telegram.
  function resume() {
    const errand = visit.getItem(REOPEN)
    if (!errand) return
    visit.removeItem(REOPEN)
    if (MATCHES[Number(errand)]) again(Number(errand))
    else open()
  }

  // The week was written in another window: say what it says now.
  globalThis.addEventListener?.('storage', e => {
    if (e.key !== SAVE_KEY) return
    nameButton()
    if (dialog?.open && !active) open()
  })

  api = { open }
  nameButton()
  return { update, stop, resume, get active() { return !!active } }
}
