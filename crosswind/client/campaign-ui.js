// Strike Night screens: the telegram briefing, the signs shown in a match and the
// debrief. No DOM access at import time, so ui.js can import openCampaign freely.
import { mapId } from '../shared/arena.js'
import {
  MATCHES, newSave, loadSave, storeSave, matchOptions, finishMatch, changesIn, changeText, ledgerLine,
  weekWon, ending, letGo
} from '../shared/campaign.js'
import { arenaHref } from './launcher-mode.js'
import { createTutorial } from './tutorial.js'

const ARENAS = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }
const REOPEN = 'crosswind.campaign.open'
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
  text.append(element('b', '', 'The wire'), element('span', '', attack
    ? 'Our telegraph set. Any striker can set it: stand on A or B, hold E, then guard it until it has sent.'
    : 'The strikers will set it at A or B. Keep them off. If it goes in, stand by it and hold E for ten seconds to cut it.'))
  card.append(picture, text)
  return card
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
    const save = loadSave(localStorage)
    label.textContent = save.match && save.match < MATCHES.length ? 'Continue ' + MATCHES[save.match].day + ' ' : 'Strike Night '
  }

  function restart() {
    storeSave(localStorage, newSave())
    open()
  }

  const giveUp = save => [save.match === MATCHES.length - 1 ? 'Let the week end there' : 'Let that night go', () => {
    storeSave(localStorage, letGo(loadSave(localStorage)))
    open()
  }, true]

  function open() {
    const save = loadSave(localStorage)
    if (save.match >= MATCHES.length) return finale(save)
    const match = MATCHES[save.match]
    const options = matchOptions(save)
    const week = element('ol', 'week')
    MATCHES.forEach((m, i) => week.append(element('li', i < save.match ? 'done' : i === save.match ? 'now' : '', m.day.slice(0, 3))))
    const goal = match.side === 'attack' ? 'Raise the wire' : 'Hold the street'
    const left = changesIn(match.map, options.mask).map(changeText)
    const here = match.map === mapId
    const parts = [
      week,
      heading('Strike Night  ·  ' + match.day, match.title, ARENAS[match.map] + '  ·  ' + goal + '  ·  First to ' + match.wins),
      telegram(save.won[save.match] === false ? [...match.lost.slice(0, 1), ...match.before.slice(1)] : match.before),
      wireCard(match.side === 'attack')
    ]
    if (left.length) parts.push(damage('As you left it', left))
    screen(parts, [
      [here ? 'Report for duty' : 'Take the night tram to ' + ARENAS[match.map], () => {
        if (!here) {
          try { sessionStorage.setItem(REOPEN, '1') } catch (err) { console.warn('Campaign travel flag lost.', err) }
          location.assign(arenaHref(window.location, match.map, 'solo'))
          return
        }
        close()
        begin(save, options)
      }],
      ['Not yet', close, true],
      ...(save.won[save.match] === false ? [giveUp(save)] : []),
      ...(save.match ? [['Start the week again', restart, true]] : [])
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
    ], [['Close', close], ['Begin again', restart, true]])
  }

  function debrief(state, index) {
    const save = loadSave(localStorage)
    const match = MATCHES[index]
    const won = save.won[index]
    const parts = [
      heading(match.day + '  ·  ' + match.title, won ? 'You held the night' : 'The night went to them',
        (won ? Math.max : Math.min)(state.score.a, state.score.b) + ' : ' + (won ? Math.min : Math.max)(state.score.a, state.score.b)),
      telegram(won ? match.won : match.lost),
      damage('What the night did to ' + ARENAS[match.map], (state.ledger || []).map(ledgerLine))
    ]
    screen(parts, [
      [save.match >= MATCHES.length ? 'Read the last page' : won ? 'Next night' : 'Go again', open],
      ...(won ? [] : [giveUp(save)]),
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
      lesson.hidden = true
      if (!active) {
        if (ledger.length) showSign('What the night did to ' + ARENAS[state.map], ledger.map(ledgerLine))
        return
      }
      const index = active.index
      const save = finishMatch(loadSave(localStorage), state)
      storeSave(localStorage, save)
      // Leave before the server's automatic rematch wipes the city.
      debriefTimer = setTimeout(() => { leave(); debrief(state, index) }, 5000)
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
        const newest = active && (MATCHES[active.index].broken || loadSave(localStorage).changes.at(-1)?.id)
        showSign('As you left it', [changeText(carried.includes(newest) ? newest : carried.at(-1))], 4)
      }
      seenLedger = ledger.length
    }
    if (!tutorial) return
    const save = loadSave(localStorage)
    const next = tutorial(save.tutorial, state, me)
    if (next.step !== save.tutorial) storeSave(localStorage, { ...save, tutorial: next.step })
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
    try {
      if (!sessionStorage.getItem(REOPEN)) return
      sessionStorage.removeItem(REOPEN)
    } catch {
      return
    }
    open()
  }

  api = { open }
  nameButton()
  return { update, stop, resume, get active() { return !!active } }
}
