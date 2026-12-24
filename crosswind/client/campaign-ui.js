// Strike Night screens: the telegram briefing, the signs shown in a match and the
// debrief. No DOM access at import time, so ui.js can import openCampaign freely.
import { mapId } from '../shared/arena.js'
import {
  MATCHES, SAVE_KEY, newSave, loadSave, storeSave, matchOptions, finishMatch, changesIn, changeText, ledgerLine,
  weekWon, ending, letGo
} from '../shared/campaign.js'
import { RULES } from '../shared/game.js'
import { keyName } from './input.js'
import { arenaHref, storage } from './launcher-mode.js'
import { paintPlan } from './radar.js'
import { createTutorial } from './tutorial.js'

const ARENAS = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }
const REOPEN = 'crosswind.campaign.open'
// Safe to use with site data blocked, where the plain names throw.
const week = storage()
const visit = storage('sessionStorage')
let api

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

function damage(heading, rows) {
  const plate = element('div', 'damage-list')
  plate.append(element('h3', '', heading))
  const list = element('ul')
  for (const row of rows.length ? rows : ['Nothing. Not one window.']) list.append(element('li', '', row))
  plate.append(list)
  return plate
}

// What the night is about, shown: the thing itself, who carries it and what to do with it.
function wireCard(attack) {
  const card = element('figure', 'wire-card')
  const picture = element('img')
  picture.src = new URL('./wire-set.jpg', import.meta.url).href
  picture.alt = 'A telegraph set on a crate, its mast raised and its wire run out'
  const text = element('figcaption')
  const use = keyName('use')
  text.append(element('b', '', attack ? 'The wire: you raise it' : 'The wire: you stop it'), element('span', '', attack
    ? `A telegraph set that gets our story out of the city. Every one of you carries one. Stand on A or B, hold ${use} for ${RULES.link} seconds, then guard it until it has sent.`
    : `The Company has its own, to call in the army. Keep them off A and B. If theirs goes up, stand at it and hold ${use} for ${RULES.unlink} seconds to cut it.`))
  card.append(picture, text)
  return card
}

// The street on a printed handbill: the two sites and where you set out from.
function streetPlan(side) {
  const plan = element('figure', 'street-plan')
  const sheet = element('canvas')
  sheet.setAttribute('role', 'img')
  sheet.setAttribute('aria-label', 'Street plan: site A, site B and where you start')
  paintPlan(sheet, side)
  plan.append(sheet, element('figcaption', '', 'You start at the arrow. A and B are where the wire goes up.'))
  return plan
}

/** start(options) joins a solo match; leave() drops it and returns to the menu. */
export function createCampaign({ start, leave }) {
  let dialog, sign, lesson, signTimer, debriefTimer, tutorial
  let active = null, round = 0, seenLedger = 0, ended = false, plate = null

  function build() {
    if (dialog) return
    dialog = /** @type {HTMLDialogElement} */ (element('dialog', 'campaign'))
    sign = element('div', 'enamel night-sign')
    lesson = element('div', 'enamel night-lesson')
    sign.hidden = lesson.hidden = true
    document.body.append(dialog, sign, lesson)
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

  // The menu's big button says where the week stands.
  function nameButton() {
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

  function open() {
    const save = loadSave(week)
    if (save.match >= MATCHES.length) return finale(save)
    const match = MATCHES[save.match]
    const options = matchOptions(save)
    const days = element('ol', 'week')
    MATCHES.forEach((m, i) => days.append(element('li', i < save.match ? 'done' : i === save.match ? 'now' : '', m.day.slice(0, 3))))
    const goal = match.side === 'attack' ? 'Raise the wire' : 'Hold the street'
    const left = changesIn(match.map, options.mask).map(changeText)
    const here = match.map === mapId
    const words = element('div', 'briefing-words')
    words.append(
      telegram(save.won[save.match] === false ? [...match.lost.slice(0, 1), ...match.before.slice(1)] : match.before),
      wireCard(match.side === 'attack'))
    if (left.length) words.append(damage('As you left it', left))
    const briefing = element('div', 'briefing')
    briefing.append(words)
    // Only the street that is loaded can be drawn; the others are a tram ride away.
    if (here) briefing.append(streetPlan(options.team))
    const parts = [
      days,
      heading('Strike Night  ·  ' + match.day, match.title, ARENAS[match.map] + '  ·  ' + goal + '  ·  First to ' + match.wins),
      briefing
    ]
    screen(parts, [
      [here ? 'Report for duty' : 'Take the night tram to ' + ARENAS[match.map], () => {
        if (!here) {
          visit.setItem(REOPEN, '1')
          location.assign(arenaHref(window.location, match.map, 'solo'))
          return
        }
        // This paper may be old: another window can have played the night since.
        const now = loadSave(week)
        if (now.match !== save.match) return open()
        close()
        begin(now, matchOptions(now))
      }],
      ['Not yet', close, true],
      ...(save.won[save.match] === false ? [giveUp(save)] : []),
      ...(save.match ? [['Start the week again', burn, true]] : [])
    ])
  }

  function begin(save, options) {
    const { map, team, level, ...match } = options
    try {
      start({ team, level, match })
    } catch (err) {
      screen([heading('Strike Night', 'Not ready', err.message)], [['Back', close, true]])
      return
    }
    active = { index: save.match, map, team }
    tutorial = save.match === 0 ? createTutorial() : null
    document.body.dataset.campaign = String(save.match + 1)
  }

  function finale(save) {
    const rows = save.changes.map(c => MATCHES[c.match].day + '. ' + ledgerLine({ ...c, change: c.id }))
    const won = weekWon(save)
    screen([
      heading('Strike Night  ·  Monday again', won ? 'Blackwater was heard' : 'The air stayed dead',
        'What the night did to Blackwater'),
      damage('Every mark you lived through', rows),
      telegram(ending(save))
    ], [['Close', close], ['Begin again', burn, true]])
  }

  function debrief(state, index, stale) {
    const save = loadSave(week)
    const match = MATCHES[index]
    const won = stale ? state.winner === stale : save.won[index]
    const parts = [
      heading(match.day + '  ·  ' + match.title, won ? 'You held the night' : 'The night went to them',
        (won ? Math.max : Math.min)(state.score.a, state.score.b) + ' : ' + (won ? Math.min : Math.max)(state.score.a, state.score.b)),
      telegram(won ? match.won : match.lost),
      damage('What the night did to ' + ARENAS[match.map], (state.ledger || []).map(ledgerLine))
    ]
    if (stale) parts.push(element('p', 'stale', 'Another window has already written up the week, so this night is not counted.'))
    screen(parts, [
      [save.match >= MATCHES.length ? 'Read the last page' : won ? 'Next night' : 'Go again', open],
      ...(won || stale ? [] : [giveUp(save)]),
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
    if (state.phase === 'finished') {
      if (ended) return
      ended = true
      // The result is on the glass, with the city under it; nothing is laid over them.
      lesson.hidden = sign.hidden = true
      if (!active) return
      const { index, team } = active
      const before = loadSave(week)
      const stale = before.match === index ? '' : team
      if (!stale) storeSave(week, finishMatch(before, state))
      // Leave before the server's automatic rematch wipes the city.
      debriefTimer = setTimeout(() => { leave(); debrief(state, index, stale) }, 5000)
      return
    }
    ended = false
    if (state.round !== round) {
      round = state.round
      if (round === 1) seenLedger = 0
      sign.hidden = true
      const newest = ledger.at(-1)
      const carried = changesIn(state.map, state.city?.mask ?? 0)
      if (newest && ledger.length > seenLedger) showSign('The city remembers', [ledgerLine(newest)], 3)
      else if (round === 1 && carried.length) {
        // Newest first: tonight's own twist, else the last mark the week left.
        const newest = active && (MATCHES[active.index].broken || loadSave(week).changes.at(-1)?.id)
        showSign('As you left it', [changeText(carried.includes(newest) ? newest : carried.at(-1))], 4)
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
    active = tutorial = plate = null
    round = seenLedger = 0
    ended = false
    if (sign) sign.hidden = lesson.hidden = true
    delete document.body.dataset.campaign
    nameButton()
  }

  // Changing arena reloads the page; come back to the same telegram.
  function resume() {
    if (!visit.getItem(REOPEN)) return
    visit.removeItem(REOPEN)
    open()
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
