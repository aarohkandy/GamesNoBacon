import { callouts, mapId, sites } from '../shared/arena.js'
import { CHANGES, TRAM_BIT } from '../shared/changes.js'
import { RULES, canTake } from '../shared/game.js'
import { BOT_LEVELS } from '../shared/bots.js'
import { GEAR, armorCost, recommendedKit } from '../shared/gear.js'
import { gearIcon, gearName, gearNote } from './ui-gear.js'
import { arenaHref, launcherMode, storage } from './launcher-mode.js'
import { openCampaign, nightSoFar } from './campaign-ui.js'
import { BINDINGS, bindable, crouchNote, keyName, setKeys } from './input.js'
import { MATCHES, ledgerLine, didNothing } from '../shared/campaign.js'
import { setNight } from './nights.js'
import { press } from './front-page.js'

const ARENAS = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }
const arenaOrder = Object.keys(ARENAS)
const currentIndex = arenaOrder.indexOf(mapId)
const padded = n => String(n).padStart(2, '0')
const arenaName = ARENAS[mapId]
// Each arena heads its own papers; the page is printed for Blackwater.
const PAPERS = {
  cape: {
    tagline: 'The Cape, 1947. Hired men come in by boat, and the jetty is their way ashore.',
    committee: 'Cape Solis Strike Committee', bill: 'No boat lands tonight.', ticket: 'Cape Solis Harbour Trust'
  },
  ridge: {
    tagline: 'The mountain line, 1947. The troop train has to come through this station.',
    committee: 'Frostline Strike Committee', bill: 'Hold the line above the city.', ticket: 'Frostline Mountain Railway'
  }
}
const TICKET = PAPERS[mapId]?.ticket ?? 'Blackwater Corporation Tramways'
// The style classes that carry each spawn's colour.
const TEAM = { a: 'Ember', b: 'Tide' }
// Two sides in the street: the strikers who raise the wire and the Company who stop it. In Strike
// Night you are a striker whichever spawn you start from. Colours stay with the spawn.
export const sideName = (team, mine, campaign = globalThis.document?.body?.dataset.campaign) =>
  (campaign ? team === mine : team === 'a') ? 'Strikers' : 'Company'
const defaults = {
  name: 'Rookie', level: 4, team: 'auto', quality: 'medium', sensitivity: 1, volume: .65,
  music: 1, voice: 1, fov: 70, invert: false, raw: true, edge: true, colours: 'usual', keys: {}
}
const yards = metres => Math.round(metres * 1.094)
// Full text of the credits, printed on demand.
const CREDITS = new URL('../ATTRIBUTION.md', import.meta.url).href
const key = 'crosswind.preferences.v1'
const number = new Intl.NumberFormat('en-US')
export const pounds = value => '£' + number.format(value)
// The rules speak of uplinks; the street speaks of the strike wire.
const REASONS = { 'Uplink complete': 'The wire got through', 'Signal unlinked': 'The wire was cut' }
const plain = text => text.replace('Unlink ', 'Cut the wire at ').replace(/^Link /, 'Set the strike wire at ')
const difficultyTag = level => level === 10 ? ' · Extreme' : ''
const byId = id => document.getElementById(id)
const input = id => /** @type {HTMLInputElement} */ (byId(id))
const dialog = id => /** @type {HTMLDialogElement} */ (byId(id))
const button = id => /** @type {HTMLButtonElement} */ (byId(id))
const children = (selector, fn) => document.querySelectorAll(selector).forEach(fn)
const setNodeText = (node, value) => {
  const text = String(value)
  if (node.textContent !== text) node.textContent = text
}
const setVisible = (node, visible) => {
  const hidden = !visible
  if (node.hidden !== hidden) node.hidden = hidden
}
const setText = (id, value) => setNodeText(byId(id), value)
const show = (id, visible) => setVisible(byId(id), visible)
const element = (tag, text, className = '') => {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  return el
}
// The night of the week being played, if this is Strike Night.
const tonight = () => MATCHES[Number(globalThis.document?.body?.dataset.campaign) - 1]
const clock = seconds => {
  const s = Math.max(0, Math.ceil(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
function loadPreferences() {
  const prefs = { ...defaults, keys: {} }
  try {
    const saved = JSON.parse(storage().getItem(key))
    if (!saved) return prefs
    if (typeof saved.name === 'string') prefs.name = saved.name.slice(0, 16)
    if (['a', 'b', 'auto'].includes(saved.team)) prefs.team = saved.team
    if (['low', 'medium', 'high'].includes(saved.quality)) prefs.quality = saved.quality
    if (Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= 10) prefs.level = saved.level
    if (Number.isFinite(saved.sensitivity) && saved.sensitivity >= .2 && saved.sensitivity <= 2.5) prefs.sensitivity = saved.sensitivity
    for (const id of ['volume', 'music', 'voice']) {
      if (Number.isFinite(saved[id]) && saved[id] >= 0 && saved[id] <= 1) prefs[id] = saved[id]
    }
    if (Number.isFinite(saved.fov) && saved.fov >= 60 && saved.fov <= 90) prefs.fov = saved.fov
    for (const id of ['invert', 'raw', 'edge']) if (typeof saved[id] === 'boolean') prefs[id] = saved[id]
    if (saved.colours === 'other') prefs.colours = saved.colours
    for (const [action] of BINDINGS) {
      const code = saved.keys?.[action]
      if (typeof code === 'string' && /^[A-Za-z0-9]+$/.test(code) && bindable(code)) prefs.keys[action] = code
    }
  } catch (err) {
    console.warn('Crosswind could not read preferences.', err)
  }
  return prefs
}

function renderLAN(id, server) {
  const host = byId(id)
  host.replaceChildren()
  if (!server.lan) {
    host.innerHTML = 'No line to the other hall. Whoever hosts must start Crosswind with its network line open (the read-me says how); friends on the same Wi-Fi can then join from their browsers.'
    return
  }
  if (server.map) {
    const count = server.players === 1 ? '1 player' : server.players + ' players'
    host.append(element('b', ARENAS[server.map] + '  ·  ' + count + '  ·  Level ' + server.level + difficultyTag(server.level), 'room-info'))
  }
  const guidance = id === 'pause-lan'
    ? 'To invite another player, share this link on the same Wi-Fi.'
    : !server.map
      ? 'Host a match and share this link on the same Wi-Fi. The timer waits for player 2.'
      : server.map !== mapId
        ? 'Switch arenas to join the active match. Your callsign and team will carry over.'
        : 'Join the active match or share this link with players on the same Wi-Fi.'
  host.append(element('p', guidance))
  for (const base of server.urls) {
    const invite = new URL(base)
    invite.searchParams.set('arena', server.map || mapId)
    invite.searchParams.set('mode', 'lan')
    const url = invite.href
    const row = element('div', '', 'address')
    const address = element('code', url)
    const copy = element('button', 'Copy')
    copy.type = 'button'
    copy.addEventListener('click', async () => {
      // LAN addresses use HTTP. Browsers may only expose clipboard.writeText on localhost.
      try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable')
        await navigator.clipboard.writeText(url)
        copy.textContent = 'Copied'
      } catch {
        const range = document.createRange()
        range.selectNodeContents(address)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        copy.textContent = /mac/i.test(navigator.platform) ? 'Press ⌘C' : 'Press Ctrl+C'
      }
      setTimeout(() => { copy.textContent = 'Copy' }, 2250)
    })
    row.append(address, copy)
    host.append(row)
  }
  if (!server.urls.length) host.append(element('p', 'No network address detected. Connect to a local network and refresh this page.'))
}

export function locationName(p) {
  let nearest = arenaName
  let min = Infinity
  for (const place of callouts) {
    const d = (p.x - Number(place.x)) ** 2 + (p.z - Number(place.z)) ** 2
    if (d < min) {
      min = d
      nearest = String(place.name)
    }
  }
  return nearest
}

function scoreTable(game, team, me) {
  const table = element('table', '', TEAM[team].toLowerCase())
  const tr = table.insertRow()
  for (const title of [sideName(team, me.team) + '  ' + game.score[team], 'Up', 'Kills', 'Aided', 'Fell']) {
    tr.append(element('th', title))
  }
  const squad = game.players.filter(p => p.team === team && !p.taken).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
  for (const p of squad) {
    const row = table.insertRow()
    row.classList.toggle('local', p.id === me.id)
    row.classList.toggle('out', !p.alive)
    const name = row.insertCell()
    name.textContent = p.name
    if (p.bot || p.id === me.id) name.append(element('span', p.bot ? 'BOT' : 'YOU', 'bot'))
    for (const stat of [p.alive ? '●' : '×', p.kills, p.assists, p.deaths]) row.insertCell().textContent = stat
  }
  return table
}

// The server decides which call is active and which teammate can see it.
export function updateSiteCall(nodes, game, canCall) {
  const planning = !game.device && (game.phase === 'buy' || game.phase === 'live')
  const call = planning ? game.call : null
  setVisible(nodes.keys, canCall && game.phase === 'buy' && planning && !call)
  setVisible(nodes.panel, call)
  setNodeText(nodes.caller, call?.by ?? '')
  setNodeText(nodes.site, call ? 'Site ' + call.site : '')
  setNodeText(nodes.ack, call?.ack ? '✓ ' + call.ack + ' responding' : '')
  setVisible(nodes.ack, call?.ack)
}

// What this match has done to the street so far, in the order the table lists it.
export function cityChanges(game) {
  const list = (CHANGES[game.map] ?? []).filter((_, i) => (game.city?.mask ?? 0) & 1 << i)
  if (game.map === 'storm' && ((game.city?.mask ?? 0) & TRAM_BIT || game.tram?.shift > 0 || game.tram?.moving)) {
    list.push({ name: 'Tram moved', zone: null })
  }
  return list
}

// One line that says what to do now, in the same words for both sides and every arena.
export function objectiveLine(game, me) {
  if (game.phase === 'end' || game.phase === 'finished') return ''
  // A night's own rule speaks first: it is what he has to do now.
  if (game.deed?.line) return game.deed.line
  if (game.phase === 'buy') {
    const changed = cityChanges(game)
    return changed.length ? 'The city tonight: ' + changed.map(c => c.name).join(' · ') : ''
  }
  // A story night's standing order says where they are coming from and why it matters.
  if (game.order) return game.order.text
  const device = game.device
  // `site` is the one site in play on a night when the other is shut.
  const both = game.site ? 'Site ' + game.site : null
  if (!device) return me.team === 'a' ? 'Set the strike wire at ' + (both ?? 'Site A or Site B') : 'Stop the wire: hold ' + (both ?? 'Site A and Site B')
  if (me.team === 'a') return 'Guard the wire at Site ' + device.site + ' until it gets through'
  return device.remaining < RULES.unlink * (1 - (me.interact || 0))
    ? 'Too late to cut it. Get clear and keep your gear.'
    : 'Cut the wire at Site ' + device.site + ' · ' + Math.round(RULES.unlink) + ' second job'
}

// The spots worth walking to, to be pinned on the street itself.
export function objectiveMarks(game) {
  // The night's rule pins its own thing, in the stores too: he sees where to go before the whistle.
  const deed = game.deed?.marks ?? []
  if (game.phase === 'buy') {
    return [...deed, ...cityChanges(game).filter(c => c.zone).map(c => ({
      x: (c.zone.minX + c.zone.maxX) / 2, y: 2.6, z: (c.zone.minZ + c.zone.maxZ) / 2, tag: '!', label: c.name, kind: 'change'
    }))]
  }
  if (game.phase !== 'live') return []
  if (game.device) return [{ x: game.device.x, y: 1.7, z: game.device.z, tag: game.device.site, label: 'Wire', kind: 'wire' }]
  return deed.length ? deed : sites.filter(s => !game.site || s.id === game.site)
    .map(s => ({ x: s.x, y: 2.4, z: s.z, tag: s.id, label: 'Site ' + s.id, kind: 'site' }))
}

// The stores are open through the wait, and for a moment into the round near where he started.
export const canShop = game => game.phase === 'buy' || !!game.shop

// `left` is given once the round is on: the seconds the stores stay open.
export function buyPrompt(me, inArena, mode = 'lan', gear = undefined, night = undefined, left = undefined) {
  const ready = inArena && mode === 'solo' ? '<i></i><span id="solo-ready"><kbd>Enter</kbd> Ready</span>' : ''
  // Nights 1 and 2 open no stores: one short line offers the one thing worth having.
  if (night?.issue) {
    const cost = armorCost(me.armor)
    const offer = !cost ? '<span id="quick-kit">\u2713 Waistcoat on: you last longer</span>'
      : me.money >= cost ? `<span id="quick-kit"><kbd>${keyName('quick')}</kbd> ${me.armor ? 'Mend waistcoat' : 'Waistcoat'}: you last longer, ${pounds(cost)}</span>` : ''
    if (left != null) return offer.includes('<kbd>') ? `${offer}<i></i><span>${Math.ceil(left)} s more</span>` : ''
    return offer + (offer ? ready : ready.replace('<i></i>', ''))
  }
  const kit = inArena ? recommendedKit(me, gear) : null
  const label = kit && [kit.primary && gearName(kit.primary), kit.armor && (kit.primary ? 'waistcoat' : 'Waistcoat')].filter(Boolean).join(' + ')
  const hint = kit
    ? `<span id="quick-kit"><kbd>${keyName('quick')}</kbd> ${label} · ${pounds(kit.price)}</span><i></i>`
    : `<b class="${TEAM[me.team].toLowerCase()}">${sideName(me.team, me.team)}</b>`
  if (left != null) return `<kbd>${keyName('stores')}</kbd> Buy gear <i></i> ${kit ? hint : ''}<span>Stores open ${Math.ceil(left)} s more</span>`
  const at = night?.site ? 'Site ' + night.site : null
  const goal = me.team === 'a'
    ? `Set the strike wire at ${at ?? 'Site A or Site B'}: ${night?.escort ? 'it is yours to set' : 'any of you'}, hold <kbd>${keyName('use')}</kbd>`
    : 'Keep them off ' + (at ?? 'Site A and Site B')
  return `<kbd>${keyName('stores')}</kbd> Buy gear <i></i> ${hint} <span>${goal}</span>${ready}`
}

// What each does for the man buying it, in words a newcomer can choose by.
const FOR_YOU = {
  coach: 'Hits very hard at arm\u2019s length. Two shots, then you reload.',
  gust: 'Hold the button and it keeps firing. The easiest to hit with.',
  armor: 'Shots to your body hurt less, so you last longer.'
}

function makeShop(onBuy) {
  const items = [
    ...Object.values(GEAR),
    { id: 'armor', name: 'Waistcoat', price: 0 }
  ]
  return items.map((item, shelf) => {
    const row = document.createElement('button')
    row.type = 'button'
    row.dataset.buy = item.id
    row.className = 'shop-row'
    row.innerHTML = '<kbd class="shelf">' + (shelf + 1) + '</kbd>' + gearIcon(item.id)
    const info = document.createElement('div')
    const stats = element('span', '', 'gear-stats')
    if ('damage' in item) {
      stats.textContent = ('pellets' in item ? item.pellets + ' × ' : '') + item.damage + ' damage  ·  ' + item.mag + ' rounds  ·  ' + (item.auto ? 'Auto' : 'Single')
    }
    const warning = element('span', '', 'swap-note')
    info.append(element('b', gearName(item.id, item.name)), warning, element('p', FOR_YOU[item.id] ?? gearNote(item.id, 'description' in item ? String(item.description) : '')), stats)
    const price = element('span', '', 'price')
    row.append(info, price)
    row.addEventListener('click', () => onBuy(item.id))
    byId('shop').append(row)
    return { row, item, price, stats, warning }
  })
}

function owns(me, id) {
  return id === 'pulse' || id === me.primary || (id === 'armor' && me.armor >= 100)
}

function paintShop(game, me, shop, pending) {
  setText('purse', pounds(me.money))
  setText('buy-phase', game.awaitPartner ? 'Waiting for player 2' : game.phase === 'buy' ? 'Buy phase  /  ' + clock(game.remaining)
    : 'Round is on  /  stores shut in ' + clock(game.opening))
  for (const { row, item, price, stats, warning } of shop) {
    const owned = owns(me, item.id)
    const cost = item.id === 'armor' ? armorCost(me.armor) : item.price
    // Some nights the hall can only hand out what it has.
    const issued = !game.gear || item.id === 'armor' || item.id === 'pulse' || game.gear.includes(item.id)
    row.classList.toggle('withheld', !issued)
    const replace = me.primary && issued && !owned && item.id !== 'armor' ? 'Replaces ' + gearName(me.primary) : ''
    if (warning.textContent !== replace) warning.textContent = replace
    if (item.id === 'armor') {
      const detail = 'Worn ' + me.armor + ' of 100'
      if (stats.textContent !== detail) stats.textContent = detail
    }
    const disabled = !!pending || !issued || owned || me.money < cost
    if (row.disabled !== disabled) row.disabled = disabled
    row.classList.toggle('owned', owned)
    // Stamped the moment it changes hands, by the row or by the Q kit.
    if (owned && row.dataset.owned === 'no') row.classList.add('stamped')
    else if (!owned) row.classList.remove('stamped')
    row.dataset.owned = owned ? 'yes' : 'no'
    const text = pending?.id === item.id ? 'Buying…' : owned
      ? (item.id === 'pulse' ? 'Sidearm' : 'Carried') : issued ? pounds(cost) : 'Not issued tonight'
    if (price.textContent !== text) price.textContent = text
  }
}

function paintFeed(feed, me) {
  const rows = feed.map(hit => {
    const row = element('div', '', 'feed-row')
    row.classList.toggle('involved', hit.killer === me.name || hit.victim === me.name)
    const gear = element('span', '', 'feed-icon')
    gear.innerHTML = gearIcon(hit.gun)
    const killer = element('span', hit.killer, TEAM[hit.team].toLowerCase())
    const victim = element('span', hit.victim, hit.team === 'a' ? 'tide' : 'ember')
    row.append(killer, gear)
    if (hit.head) row.append(element('span', 'head', 'head-tag'))
    row.append(victim)
    return row
  })
  byId('feed').replaceChildren(...rows)
}

// The death beat: the camera turns to the shooter and "Round lost" waits.
export const DOWNED = 1500
const SIDES = ['ahead', 'your right', 'behind you', 'your left']

// by is the killing shot: a position for a man in sight, else the coarse bearing
// and distance the server sends. from is where, and which way, you fell.
export function deathCard(hit, by, from) {
  const card = (kicker, name) => ({ kicker, name, gun: '', from: '', head: false })
  if (hit?.cause === 'load') return card('Crushed', 'Under the load')
  if (hit?.cause === 'fire') return card('Caught', 'In the fire')
  if (!hit?.killer) return card('You were', 'Shot')
  const seen = by?.x != null
  const bearing = seen && from ? Math.atan2(from.x - by.x, from.z - by.z) : by?.bearing
  let where = ''
  if (from && bearing != null) {
    const side = SIDES[((Math.round((from.yaw - bearing) / (Math.PI / 2)) % 4) + 4) % 4]
    const metres = seen ? Math.hypot(by.x - from.x, by.z - from.z) : by.distance
    where = (metres < 2 ? ['At arm\u2019s length'] : ['From ' + side, yards(metres) + ' yards']).concat(seen && locationName(by) || []).join(' · ')
  }
  return { ...card('Shot by', hit.killer), gun: gearName(hit.gun, GEAR[hit.gun]?.name), from: where, head: !!hit.head }
}

export function setupAction(game) {
  if (game.mode === 'solo') return 'change'
  if (!game.host) return 'leave'
  return game.awaitPartner || game.phase === 'finished' ? 'change' : 'confirm'
}

// The wire gauge is for a living player in play: a shot man has no hands on the set, so no bar.
export function wireShown({ screen, done, alive, device, job }) {
  return screen === 'play' && !done && !!alive && !!(device || job)
}
export function personalResult(game) {
  if (!game.summary || (game.phase !== 'end' && game.phase !== 'finished')) return null
  const { tags, assists, damage, earned } = game.summary
  return [
    tags + ' down',
    assists + (assists === 1 ? ' assist' : ' assists'),
    damage + ' damage',
    '+' + pounds(earned)
  ].join(' · ')
}

export function lobbyAction(mode, server, waitingForHost, currentMap) {
  if (mode === 'solo') return 'solo'
  if (waitingForHost && !server.map) return 'wait'
  if (!server.lan) return 'offline'
  if (!server.map) return 'host'
  return server.map === currentMap ? 'join' : 'switch'
}

const playLabels = {
  solo: 'Quick match', wait: 'Waiting for host', offline: 'LAN offline',
  host: 'Host match', join: 'Join match'
}

// The credits file is plain Markdown: headings, paragraphs, tables and links.
function inline(text) {
  const parts = []
  for (const [, label, href, plain] of text.matchAll(/\[([^\]]+)\]\(([^)]+)\)|([^[]+|\[)/g)) {
    if (plain) parts.push(plain.replace(/\*\*|`/g, ''))
    else if (/^https?:/.test(href)) {
      const link = element('a', label)
      link.href = href
      link.target = '_blank'
      link.rel = 'noopener'
      parts.push(link)
    } else parts.push(label)
  }
  return parts
}
export function handbill(markdown) {
  const out = []
  let table = null
  for (const line of markdown.split('\n')) {
    if (line.startsWith('|')) {
      const cells = line.slice(1, -1).split('|').map(cell => cell.trim())
      if (cells.every(cell => /^:?-+:?$/.test(cell))) continue
      if (!table) out.push(table = element('table', ''))
      const row = table.insertRow()
      for (const cell of cells) row.insertCell().append(...inline(cell))
      continue
    }
    table = null
    const heading = /^(#+)\s+(.*)/.exec(line)
    const text = heading ? heading[2] : line.replace(/^[-*]\s+/, '')
    if (!text.trim()) continue
    const node = element(heading ? 'h3' : 'p', '')
    node.append(...inline(text))
    out.push(node)
  }
  return out
}

export function createUI({ onPlay, onBuy, onResume, onLeave, onSettings, onMapChange, onSetup }) {
  const settings = loadPreferences()
  let mode = launcherMode(window.location), screen = 'menu', connecting = false
  let waitingForHost = false
  // Ask for the shipped faces now, so the first street is never lettered in a stand-in.
  for (const face of ['500 16px Archivo', '800 16px Barlow']) document.fonts?.load(face)
  document.documentElement.dataset.arena = mapId
  document.title = 'Crosswind · ' + arenaName
  // The kill ticket is drawn elsewhere and reads the same heading.
  document.documentElement.dataset.ticket = TICKET
  setText('blind-name', arenaName)
  const paper = PAPERS[mapId]
  if (paper) {
    show('blind-number', false)
    for (const key of ['tagline', 'committee', 'bill']) setText(key === 'tagline' ? key : 'bill-' + key, paper[key])
  }
  setText('map-name', arenaName)
  setText('score-map', arenaName)
  show('tram-guide', mapId === 'storm')
  show('tram-tip', mapId === 'storm')
  if (mapId === 'storm') setText('use-label', 'Wire / Cut / Rail switch')
  // A reload that chose an arena or mode keeps the setup drawer open.
  const options = /** @type {HTMLDetailsElement} */ (byId('options'))
  if (/[?&](arena|mode)=/.test(window.location.search) || mode === 'lan') options.open = true
  setText('map-number', padded(currentIndex + 1) + ' / ' + padded(arenaOrder.length))
  /** @type {{lan: boolean, urls: string[], map?: string, level?: number, players?: number}} */
  let server = { lan: false, urls: [] }
  const entry = () => lobbyAction(mode, server, waitingForHost, mapId)
  let game, me, lastGun, lastFeed, lastPrompt, lastPhaseNote
  let toastTimer, setupTimer, pauseKey, scoreboardTime = -Infinity
  const siteCall = {
    keys: byId('site-keys'), panel: byId('site-call'), caller: byId('call-by'),
    site: byId('call-site'), ack: byId('call-ack')
  }
  let pending
  setKeys(settings.keys)
  // The loading failed: nothing on the menu can work until the page is asked for again.
  let broken = false
  const shop = makeShop(id => {
    if (pending || screen !== 'buy' || !me.alive || !canShop(game)) return
    pending = { id, round: game.round, acknowledged: false }
    paintShop(game, me, shop, pending)
    onBuy(id)
  })
  // A reply and its corresponding inventory snapshot can arrive in either order.
  function purchaseResult(id, ok) {
    if (pending?.id !== id) return
    if (!ok || owns(me, id)) pending = null
    else pending.acknowledged = true
    if (screen === 'buy') paintShop(game, me, shop, pending)
  }
  const bars = Array.from({ length: 10 }, () => byId('level-bars').appendChild(document.createElement('i')))
  const pips = { a: [], b: [] }
  for (const team of ['a', 'b']) {
    pips[team] = Array.from({ length: 5 }, () => byId('alive-' + team).appendChild(document.createElement('i')))
  }
  function save() {
    storage().setItem(key, JSON.stringify(settings))
  }
  function switchMap(target) {
    settings.name = input('name').value.trim() || defaults.name
    save()
    onMapChange(target, arenaHref(window.location, target, mode))
  }
  for (const id of ['map-prev', 'map-next']) {
    const direction = id === 'map-next' ? 1 : -1
    const next = arenaOrder[(currentIndex + direction + arenaOrder.length) % arenaOrder.length]
    button(id).title = ARENAS[next]
    button(id).addEventListener('click', () => switchMap(next))
  }
  function renderMode() {
    const action = entry()
    const waiting = action === 'wait'
    const active = action === 'switch' || action === 'join'
    button('mode-solo').setAttribute('aria-pressed', String(mode === 'solo'))
    button('mode-lan').setAttribute('aria-pressed', String(mode === 'lan'))
    show('lan-guide', mode === 'lan' && !waiting)
    show('guest-wait', waiting)
    show('guide-fast', mode === 'solo')
    show('guide-ready', mode === 'solo')
    // Arena navigation reloads the page. Keep the host's choices locked
    // until a room appears or this guest deliberately takes over.
    button('map-prev').disabled = button('map-next').disabled = waiting
    input('level').disabled = active || waiting
    input('level').value = String(active ? server.level : settings.level)
    setText('level-label', active ? 'Host difficulty' : waiting ? 'Last bot level' : 'Bot difficulty')
    levelChanged()
    if (mode === 'lan') options.open = true
    button('play').disabled = connecting || waiting || action === 'offline'
    const label = action === 'switch' ? 'Switch to ' + ARENAS[server.map] : playLabels[action]
    setText('play-label', connecting ? 'Connecting…' : label)
  }
  function selectTeam(team) {
    settings.team = team
    setText('team-role', team === 'a' ? 'Attack' : team === 'b' ? 'Defend' : 'Either side')
    children('[data-team]', el => el.setAttribute('aria-pressed', String(el.dataset.team === team)))
  }
  function levelChanged() {
    const level = input('level').valueAsNumber
    if (!input('level').disabled) settings.level = level
    const label = BOT_LEVELS[level - 1].name + difficultyTag(level) + ' / ' + level + ' of 10'
    setText('level-text', label)
    byId('level-text').classList.toggle('extreme', level === 10)
    input('level').setAttribute('aria-valuetext', label)
    bars.forEach((bar, i) => {
      bar.classList.toggle('active', i < level)
      bar.classList.toggle('current', i === level - 1)
    })
  }
  function settingsLabels() {
    setText('sensitivity-text', settings.sensitivity.toFixed(2) + '×')
    for (const id of ['volume', 'music', 'voice']) setText(id + '-text', Math.round(100 * settings[id]) + '%')
    setText('fov-text', settings.fov + '°')
  }
  // Whatever draws or sounds the game may listen; the main loop is told as well.
  function changed() {
    save()
    setKeys(settings.keys)
    document.documentElement.dataset.colours = settings.colours
    window.dispatchEvent(new CustomEvent('crosswind:settings', { detail: { ...settings } }))
    onSettings({ ...settings })
  }
  // Every printed key follows the player's own choice.
  function printKeys() {
    children('[data-key]', el => setNodeText(el, keyName(el.dataset.key)))
    children('[data-crouch-also]', el => setNodeText(el, crouchNote()))
    byId('site-keys').innerHTML = `<span><kbd>${keyName('callA')}</kbd> squad to A</span><span><kbd>${keyName('callB')}</kbd> squad to B</span>`
  }
  let binding = null
  function renderKeys() {
    byId('keys').replaceChildren(...BINDINGS.map(([action, label]) => {
      const row = element('button', '', 'key-row')
      row.type = 'button'
      row.append(element('span', label), element('kbd', binding === action ? 'press a key' : keyName(action)))
      row.classList.toggle('binding', binding === action)
      row.addEventListener('click', () => {
        binding = action
        renderKeys()
        ;/** @type {HTMLElement} */ (byId('keys').children[BINDINGS.findIndex(b => b[0] === action)]).focus()
      })
      return row
    }))
    printKeys()
  }
  function bind(code) {
    const action = binding
    binding = null
    if (code !== 'Escape' && bindable(code)) {
      // A key does one job: whatever had it takes the old one in exchange.
      const old = settings.keys[action] ?? BINDINGS.find(b => b[0] === action)[2]
      for (const [other, , standard] of BINDINGS) {
        if (other !== action && (settings.keys[other] ?? standard) === code) settings.keys[other] = old
      }
      settings.keys[action] = code
      changed()
    }
    renderKeys()
  }
  // How a match is played to, printed from the rules themselves.
  function printRules() {
    const night = tonight()
    const rules = {
      wins: game?.wins ?? night?.wins ?? RULES.wins, quick: RULES.wins,
      link: RULES.link, unlink: RULES.unlink, buy: RULES.buy, rebuy: RULES.rebuy, grace: RULES.grace,
      live: game?.wins && night?.live ? night.live : RULES.live,
      send: RULES.fuse[mapId] ?? RULES.signal
    }
    children('[data-rule]', el => setNodeText(el, rules[el.dataset.rule]))
    setText('guide-length', game ? 'This one is first to ' + rules.wins + ' rounds' : 'First to ' + rules.wins + ' rounds')
  }
  let credited = false
  async function printCredits() {
    if (credited) return
    credited = true
    try {
      const response = await fetch(CREDITS)
      if (!response.ok) throw new Error('HTTP ' + response.status)
      byId('credits-text').replaceChildren(...handbill(await response.text()))
    } catch (err) {
      credited = false
      console.warn('Credits unavailable.', err)
      setText('credits-text', 'The credits sheet did not arrive. Close and open it again.')
    }
  }
  function changeScreen(next) {
    screen = next
    show('menu', screen === 'menu')
    show('hud', screen !== 'menu')
    show('pause', screen === 'pause')
    show('buy', screen === 'buy')
    show('scores', false)
    show('await-partner', screen === 'play' && game?.awaitPartner)
    if (screen === 'play' && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (screen === 'pause') button('resume').focus({ preventScroll: true })
    if (screen === 'buy') (shop.find(option => !option.row.disabled)?.row || button('buy-close')).focus({ preventScroll: true })
  }
  // How far the loading has really got, and what it is busy with.
  function loadProgress(done, doing) {
    // The machine keeps a build's shaders after its first start, so only that one is slow.
    if (done >= 1) storage().setItem('crosswind.loaded.' + mapId, import.meta.url)
    byId('load-fill').style.transform = 'scaleX(' + Math.min(1, done).toFixed(3) + ')'
    press.progress(done)
    setText('load-label', 'Preparing ' + arenaName + ' \u00b7 ' + doing)
  }
  function loading(active) {
    show('loading', active)
    byId('menu').inert = active
    const paper = press.loading(active)
    if (!active) return
    setText('load-label', 'Preparing ' + arenaName)
    setText('load-note', storage().getItem('crosswind.loaded.' + mapId) === import.meta.url ? '' : 'First start takes a little longer.')
    return paper
  }
  function showMenu(error = '') {
    // An error while the loading screen is still up is a failed load, not a failed match.
    if (error && !byId('loading').hidden) {
      broken = true
      error = document.createElement('canvas').getContext('webgl2')
        ? 'Something did not arrive, so the street could not be set.'
        : 'This browser cannot draw the street: WebGL 2 is off. Turn on hardware acceleration and try again.'
      show('match-form', false)
      show('retry', true)
    } else if (broken) error = ''
    loading(false)
    for (const id of ['settings', 'guide', 'setup-confirm', 'ask']) dialog(id).close()
    clearTimeout(setupTimer)
    show('setup-note', false)
    game = me = pending = undefined
    connecting = false
    changeScreen('menu')
    if (!broken || error) {
      show('menu-error', !!error)
      setText('menu-error', error)
    }
    show('toast', false)
    renderMode()
  }
  function setup(team, level, message, host = true) {
    selectTeam(team)
    settings.level = level
    waitingForHost = mode === 'lan' && !host
    // Discard the dissolved room before waiting for the next server poll.
    if (mode === 'lan') setServer({ lan: server.lan, urls: server.urls, players: 0 })
    else renderMode()
    save()
    clearTimeout(setupTimer)
    if (waitingForHost) {
      show('setup-note', false)
      setText('guest-message', message || 'Choose a side and join when the host starts a match.')
      return
    }
    setText('setup-note', message || 'Choose an arena, team and bot level.')
    show('setup-note', true)
    setupTimer = setTimeout(() => show('setup-note', false), 6000)
  }
  function enterGame() {
    connecting = false
    lastGun = lastFeed = lastPrompt = lastPhaseNote = pending = undefined
    scoreboardTime = -Infinity
    changeScreen('play')
  }
  function renderPause() {
    const lan = (game?.mode || mode) === 'lan'
    const players = game?.players.filter(p => !p.bot).length
    const action = game ? setupAction(game) : 'leave'
    const next = [lan, game?.awaitPartner, game?.level, players, action].join('/')
    if (next === pauseKey) return
    pauseKey = next
    const night = tonight()
    setText('pause-mode', arenaName + '  ·  ' + (night ? 'Strike Night, ' + night.day : lan ? 'Private LAN' : 'Solo'))
    setText('leave', night ? 'Abandon ' + night.day : 'Leave match')
    const message = game?.awaitPartner
      ? 'Waiting for player 2. The countdown starts when they join.'
      : 'The match continues while this menu is open.'
    setText('pause-copy', lan ? message : 'Resume to return to the arena.')
    // A night of the week has no other arena or side to change to.
    show('change-match', action !== 'leave' && !night)
    if (action === 'leave') dialog('setup-confirm').close()
    show('pause-lan', lan)
    if (lan && game) renderLAN('pause-lan', { ...server, map: mapId, level: game.level, players })
  }
  function pause() {
    if (screen === 'menu') return
    pauseKey = undefined
    renderPause()
    changeScreen('pause')
  }
  function resume() {
    if (screen !== 'menu') changeScreen('play')
  }
  function notify(message, ms = 2700) {
    if (screen === 'menu') {
      show('menu-error', true)
      setText('menu-error', message)
      return
    }
    clearTimeout(toastTimer)
    show('toast', true)
    setText('toast', message)
    toastTimer = setTimeout(() => show('toast', false), ms)
  }
  function closeBuy() {
    if (screen === 'buy') changeScreen('play')
  }
  function buyNumber(n) {
    if (screen === 'buy') shop[n - 1]?.row.click()
  }
  function captureFailed() {
    if (screen === 'pause') setText('pause-copy', 'Click Resume to take the mouse back.')
  }
  function toggleBuy() {
    if (screen === 'buy') { closeBuy(); onResume(); return }
    if (screen !== 'play' || !game || !me.alive) return
    if (tonight()?.issue) { notify('The stores open on Wednesday.'); return }
    if (!canShop(game)) {
      notify(game.opening > 0 ? 'The stores are back where you started.' : 'The stores open at the start of the next round.')
      return
    }
    paintShop(game, me, shop, pending)
    changeScreen('buy')
  }
  function showScores(visible) {
    show('scores', visible && screen === 'play' && !!game)
    if (!byId('scores').hidden) renderScores()
  }
  function renderScores() {
    const label = me.waiting
      ? 'Queued for next round'
      : 'Round ' + game.round + '  ·  Bots ' + game.level + ' of 10' + difficultyTag(game.level)
    setText('scores-detail', label)
    byId('team-scores').replaceChildren(scoreTable(game, me.team, me), scoreTable(game, me.team === 'a' ? 'b' : 'a', me))
    scoreboardTime = game.time
  }
  function setServer(info) {
    server = info
    if (server.map) waitingForHost = false
    renderLAN('lan-guide', server)
    renderLAN('pause-lan', server)
    renderMode()
  }
  input('name').value = settings.name
  selectTeam(settings.team)
  input('level').value = String(settings.level)
  levelChanged()
  settingsLabels()
  setServer(server)
  for (const id of ['sensitivity', 'volume', 'music', 'voice', 'fov']) {
    const el = input(id)
    el.value = String(settings[id])
    el.addEventListener('input', () => {
      settings[id] = el.valueAsNumber
      settingsLabels()
      changed()
    })
  }
  for (const id of ['quality', 'colours']) {
    children('input[name=' + id + ']', el => {
      el.checked = el.value === settings[id]
      el.addEventListener('change', () => { settings[id] = el.value; changed() })
    })
  }
  for (const id of ['invert', 'raw', 'edge']) {
    const el = input(id)
    el.checked = settings[id]
    el.addEventListener('change', () => { settings[id] = el.checked; changed() })
  }
  input('fullscreen').addEventListener('change', () => {
    const asked = input('fullscreen').checked ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.()
    asked?.catch(err => console.warn('Full screen:', err))
  })
  document.addEventListener('fullscreenchange', () => {
    input('fullscreen').checked = !!document.fullscreenElement
    printKeys()
  })
  button('keys-reset').addEventListener('click', () => {
    settings.keys = {}
    binding = null
    changed()
    renderKeys()
  })
  document.addEventListener('keydown', e => {
    if (!binding) return
    e.preventDefault()
    e.stopImmediatePropagation()
    bind(e.code)
  }, true)
  dialog('settings').addEventListener('close', () => { binding = null; renderKeys() })
  renderKeys()
  document.documentElement.dataset.colours = settings.colours
  window.dispatchEvent(new CustomEvent('crosswind:settings', { detail: { ...settings } }))
  // The name and side are kept as they are typed, so the week knows them too.
  input('name').addEventListener('input', () => {
    settings.name = input('name').value.trim() || defaults.name
    save()
  })
  button('guide-button').addEventListener('click', printRules)
  children('#pause [data-open=guide]', el => el.addEventListener('click', printRules))
  button('credits-button').addEventListener('click', printCredits)
  button('retry').addEventListener('click', () => location.reload())
  for (const type of ['solo', 'lan']) {
    byId('mode-' + type).addEventListener('click', () => {
      mode = type
      show('menu-error', false)
      renderMode()
    })
  }
  button('campaign').addEventListener('click', openCampaign)
  // The week is the game, so it is the big button; a single match waits underneath.
  button('campaign').classList.replace('secondary', 'primary')
  button('play').classList.replace('primary', 'secondary')
  button('play').before(button('campaign'))
  children('[data-team]', el => { if (el.dataset.team !== 'auto') el.textContent = sideName(el.dataset.team, '', '') })
  button('take-over').addEventListener('click', () => {
    if (entry() !== 'wait') return
    waitingForHost = false
    renderMode()
  })
  children('[data-team]', el => el.addEventListener('click', () => { selectTeam(el.dataset.team); save() }))
  input('level').addEventListener('input', levelChanged)
  children('[data-open]', el => el.addEventListener('click', () => dialog(el.dataset.open).showModal()))
  children('[data-close]', el => el.addEventListener('click', () => el.closest('dialog').close()))
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return
    const active = document.querySelector('dialog[open]')
    if (active instanceof HTMLDialogElement) {
      e.preventDefault()
      e.stopImmediatePropagation()
      active.close()
    }
  }, true)
  byId('match-form').addEventListener('submit', async e => {
    e.preventDefault()
    const action = entry()
    if (button('play').disabled || action === 'wait') return
    if (action === 'switch') {
      switchMap(server.map)
      return
    }
    settings.name = input('name').value.trim() || defaults.name
    input('name').value = settings.name
    save()
    show('menu-error', false)
    connecting = true
    renderMode()
    // A match from this form belongs to no night of the week.
    setNight('quick')
    if (mode === 'solo') await press.play()
    try { await onPlay({ ...settings, mode, level: input('level').valueAsNumber }) }
    catch (err) { showMenu(err instanceof Error ? err.message : String(err)) }
  })
  const leave = () => { showMenu(); onLeave() }
  byId('leave').addEventListener('click', () => {
    const night = tonight()
    if (!night) return leave()
    // A whole night's rounds are not thrown away on one click.
    setText('ask-title', 'Abandon ' + night.day + '?')
    setText('ask-text', 'The rounds played tonight are lost, and the night starts over.')
    dialog('ask').showModal()
  })
  byId('ask-go').addEventListener('click', () => {
    if (!dialog('ask').open) return
    dialog('ask').close()
    leave()
  })
  byId('change-match').addEventListener('click', () => {
    if (screen !== 'pause' || !game) return
    const action = setupAction(game)
    if (action === 'confirm') dialog('setup-confirm').showModal()
    if (action === 'change') onSetup()
  })
  byId('confirm-setup').addEventListener('click', () => {
    const confirmation = dialog('setup-confirm')
    if (!confirmation.open || screen !== 'pause' || !game || setupAction(game) === 'leave') return
    confirmation.close()
    onSetup()
  })
  byId('resume').addEventListener('click', () => { resume(); onResume() })
  byId('buy-close').addEventListener('click', () => { closeBuy(); onResume() })

  let downedAt = -Infinity, fatal = false

  const hud = byId('hud')
  const goal = element('div', '', 'fx-goal'), radio = element('div', '', 'fx-radio')
  radio.setAttribute('role', 'status')
  const pins = element('div', '', 'fx-pins')
  pins.setAttribute('aria-hidden', 'true')
  hud.prepend(pins)
  // The wire's own gauge: how far it has got, being raised, sending or being cut. Both sides read it.
  const wire = element('div', '', 'fx-wire'), gauge = element('i', ''), wireLine = element('span', '')
  const chance = element('em', '')
  wire.append(wireLine, element('b', ''))
  wire.lastElementChild.append(gauge, chance)
  wire.setAttribute('role', 'status')
  wire.hidden = true
  const story = element('ul', '', 'fx-story')
  const tally = element('p', '', 'fx-tally')
  const city = element('div', '', 'fx-city')
  city.append(element('h3', ''), element('ul', ''))
  byId('result').after(tally)
  byId('reason').before(story, city)
  // The whole match, when it is over: the score, and what the night left of the street.
  function matchTally(match) {
    setVisible(tally, match)
    const left = match && !document.body.dataset.campaign ? game.ledger ?? [] : []
    setVisible(city, left.length)
    byId('banner').classList.toggle('final', match)
    if (!match) return
    const other = me.team === 'a' ? 'b' : 'a'
    setNodeText(tally, sideName(me.team, me.team) + ' ' + game.score[me.team] + ' : ' + game.score[other] + ' ' + sideName(other, me.team))
    if (!left.length) return
    const key = left.map(ledgerLine).join('\n')
    // Not data-key: that marks a key cap, and printKeys() writes a key's name over whatever carries it.
    if (city.dataset.lines === key) return
    city.dataset.lines = key
    setNodeText(city.firstElementChild, 'What the night did to ' + arenaName)
    city.lastElementChild.replaceChildren(...left.map(entry => element('li', ledgerLine(entry))))
  }
  const spent = element('span', '', 'fx-spent')
  byId('wallet').after(spent)
  const bulletin = element('p', '', 'fx-bulletin')
  bulletin.setAttribute('role', 'status')
  bulletin.hidden = true
  let word = null
  hud.append(goal, wire, radio, bulletin)
  const sizes = new WeakMap()
  let radioTimer, hurtTimer, spentTimer, pinned = [], work = null, purse = null, health = null
  // The number that fell says so.
  function paintHurt(view) {
    if (health && health.id === view.id && view.hp < health.hp) {
      // No page animation over the 3D picture: its first frame can freeze (see hitfx.js).
      const figure = byId('health')
      figure.style.color = '#ff5a44'
      figure.style.transform = 'scale(1.14)'
      clearTimeout(hurtTimer)
      hurtTimer = setTimeout(() => { figure.style.color = figure.style.transform = '' }, 500)
    }
    health = { id: view.id, hp: view.hp }
  }
  // Hands on the set: the server says once a second how long the job still has to run.
  function wireWork(type, left, site) {
    work = { type, left, site, at: performance.now() }
  }
  function paintWire(done) {
    const device = !done && game.device
    const since = work ? (performance.now() - work.at) / 1000 : Infinity
    // Silent for more than a beat: they let go, or were stopped.
    const job = since < 1.3 && (work.type === 'cutting' ? device : !device) ? work : null
    const show = wireShown({ screen, done, alive: me.alive, device, job })
    setVisible(wire, show)
    if (!show) return
    const attacking = me.team === 'a'
    let line, fill, state
    if (job) {
      const cutting = job.type === 'cutting'
      fill = 1 - Math.max(0, job.left - since) / (cutting ? RULES.unlink : RULES.link)
      line = cutting ? (attacking ? 'They are cutting your wire' : 'Cutting the wire')
        : (attacking ? 'Setting the wire at ' : 'They are setting the wire at ') + job.site
      state = cutting ? 'fx-wire cut' : 'fx-wire set'
    } else {
      fill = 1 - device.remaining / device.total
      line = (attacking ? 'Your wire gets through in ' : 'Their wire gets through in ') + Math.ceil(device.remaining) + ' s'
      state = 'fx-wire send'
    }
    // The mark past which a cut no longer finishes in time.
    setVisible(chance, !job && !!device)
    if (device) chance.style.left = 100 * Math.max(0, 1 - RULES.unlink / device.total) + '%'
    if (wire.className !== state) wire.className = state
    setNodeText(wireLine, line)
    gauge.style.width = Math.max(0, Math.min(1, fill)) * 100 + '%'
  }
  // Words from outside the street: the fund behind the door, and Sunday's wireless.
  function paintBulletin() {
    for (const e of game.events ?? []) {
      if (e.type === 'fund') word = { text: e.text, at: e.time, seconds: .4 }
      else if (e.type === 'broadcast' && !e.cut) word = { text: e.text, at: e.time, seconds: e.seconds, wireless: true }
      // Cut off where it is, in the middle of a word.
      else if (e.type === 'broadcast' && word?.wireless) word.cut = word.cut ?? e.time
    }
    // A new match starts the clock again.
    if (word && game.time < word.at - 1) word = null
    const age = word ? (word.cut ?? game.time) - word.at : 0
    const live = !!word && screen === 'play' && game.time - (word.cut ?? word.at + word.seconds) < 3.5
    setVisible(bulletin, live)
    if (!live) return
    const length = Math.ceil(word.text.length * Math.min(1, Math.max(0, age / word.seconds)))
    bulletin.classList.toggle('cut', word.cut != null)
    setNodeText(bulletin, word.text.slice(0, length) + (word.cut != null ? '—' : ''))
  }
  // What happened this round, in up to three lines, under the result.
  function recap(lines) {
    const key = lines.join('\n')
    if (story.dataset.lines === key) return
    story.dataset.lines = key
    story.replaceChildren(...lines.map(line => element('li', line)))
  }
  // Money leaving the pocket is shown leaving it.
  function paintSpent() {
    if (purse && purse.round === game.round && me.money < purse.money && canShop(game)) {
      spent.textContent = '\u2212' + pounds(purse.money - me.money)
      // Shown and taken away, not faded (see hitfx.js).
      spent.style.opacity = '1'
      clearTimeout(spentTimer)
      spentTimer = setTimeout(() => { spent.style.opacity = '' }, 1300)
    }
    purse = { money: me.money, round: game.round }
  }
  // A squadmate's voice, written where it can be read without looking away.
  function say(name, text) {
    radio.replaceChildren(element('b', name), document.createTextNode(' ' + text))
    radio.classList.add('on')
    clearTimeout(radioTimer)
    radioTimer = setTimeout(() => radio.classList.remove('on'), 2400)
  }
  // Asking the page for a size makes it lay itself out, so it is asked when a size changes and not in every frame.
  let room = null
  const resized = () => { room = null }
  window.addEventListener?.('resize', resized)
  const watch = globalThis.ResizeObserver && new ResizeObserver(resized)
  if (watch) for (const el of [byId('map-block'), document.querySelector('.scorebug')]) watch.observe(el)
  function measure() {
    const block = byId('map-block'), top = /** @type {HTMLElement} */ (document.querySelector('.scorebug'))
    // The map and street plate take the top left, the score and orders the top middle.
    const sheet = {
      width: hud.clientWidth, height: hud.clientHeight,
      left: block.offsetLeft + block.offsetWidth, under: block.offsetTop + block.offsetHeight,
      middle: top.offsetTop + top.offsetHeight + 96
    }
    // A hidden HUD measures nothing: ask again next time.
    if (sheet.width) room = sheet
    return sheet
  }
  function marks(points, project) {
    const { width, height, left, under, middle } = room ?? measure()
    const taken = []
    for (let i = pinned.length; i < points.length; i++) {
      const el = element('div', '')
      el.append(element('b', ''), element('span', ''), element('small', ''))
      pins.append(el)
      pinned.push({ el, at: { x: 0, y: 0, range: 0, behind: false } })
    }
    for (const [i, { el, at }] of pinned.entries()) {
      const point = points[i]
      if (!point) { setVisible(el, false); continue }
      project(point.x, point.y, point.z, at)
      let x = at.x, y = at.y
      // Behind or off the glass: hold it at the edge on the side it lies.
      if (at.behind) { x = x > .5 ? .04 : .96; y = .5 }
      x = Math.min(.96, Math.max(.04, x))
      y = Math.min(.82, Math.max(.14, y))
      setVisible(el, true)
      el.className = point.kind
      setNodeText(el.children[0], point.tag)
      setNodeText(el.children[1], point.label)
      const range = yards(at.range) + ' yd'
      setNodeText(el.children[2], range)
      // A pin hangs above its point: move the point so the plate stands clear.
      const shape = point.kind + point.label + range.length + width
      if (el.dataset.shape !== shape && el.offsetWidth) {
        el.dataset.shape = shape
        sizes.set(el, [el.offsetHeight, el.offsetWidth / 2])
      }
      const [high, half] = sizes.get(el) ?? [0, 0]
      let px = x * width, py = y * height
      if (px - half < left + 12 && py - high < under + 8) px = left + 12 + half
      if (Math.abs(px - width / 2) < 170 + half && py - high < middle) py = middle + high
      for (const other of taken) {
        if (Math.abs(px - other.x) < half + other.half + 4 && Math.abs(py - other.y) < Math.max(high, other.high)) {
          px = other.x + (px < other.x ? -1 : 1) * (half + other.half + 6)
        }
      }
      taken.push({ x: px, y: py, half, high })
      el.style.transform = `translate(-50%,-100%) translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`
      // Never a plate over the man you are aiming at.
      // The man who just shot you is the one thing to look at.
      el.style.opacity = point.kind === 'killer' ? '1' : Math.hypot(x - .5, (y - .5) * .6) < .07 ? '.18' : '.9'
    }
  }
  // delay: the ticket waits for the fall, but from this instant the screen belongs to the death.
  function downed(hit, by, from, delay = 0) {
    const card = deathCard(hit, by, from)
    const stub = element('div', '', 'fx-stub')
    stub.append(element('small', TICKET), element('span', card.kicker, 'death-kicker'), element('b', card.name))
    if (card.gun) stub.append(element('span', card.gun, 'death-gun'))
    if (card.from) stub.append(element('span', card.from, 'death-from'))
    if (card.head) {
      const stamps = element('p', '')
      stamps.append(element('em', 'head'))
      stub.append(stamps)
    }
    byId('downed').replaceChildren(stub)
    downedAt = performance.now() + delay
    fatal = false
    show('downed', !delay)
  }

  function update(state, self, view = self) {
    game = state
    me = self
    if (screen === 'menu' || !me || !view) return
    if (screen === 'pause') renderPause()
    show('await-partner', screen === 'play' && game.awaitPartner)
    // The capture hint has had its say once the mouse is taken or the street is live.
    if ((game.phase === 'live' || document.pointerLockElement) && byId('toast').textContent.startsWith('Click the')) show('toast', false)
    if (pending && (!canShop(game) || game.round !== pending.round || (pending.acknowledged && owns(me, pending.id)))) pending = null
    if (screen === 'buy') {
      if (!canShop(game) || !me.alive) { closeBuy(); onResume() }
      else paintShop(game, me, shop, pending)
    }
    if (!byId('scores').hidden && game.time - scoreboardTime >= .25) renderScores()
    const done = game.phase === 'end' || game.phase === 'finished'
    const buy = game.phase === 'buy'
    const device = !done && game.device
    const linked = !!device
    for (const team of ['a', 'b']) {
      const alive = game.players.reduce((sum, p) => sum + (p.team === team && p.alive ? 1 : 0), 0)
      setText('score-' + team, game.score[team])
      pips[team].forEach((pip, i) => pip.classList.toggle('alive', i < alive))
      setNodeText(byId('alive-' + team).previousElementSibling, sideName(team, me.team))
      byId('alive-' + team).parentElement.parentElement.classList.toggle('mine', me.team === team)
    }
    const night = tonight()
    // The night the boat comes in, the round clock is the tide.
    setText('stage', linked ? 'Wire at ' + device.site : night?.horn && game.phase === 'live' ? 'Tide' : 'Round ' + game.round)
    byId('site-keys').classList.toggle('one-site', !!game.site)
    // On the last-tram night the driver has the key, and the switches do nothing.
    if (screen === 'buy') show('tram-tip', mapId === 'storm' && !night?.lastTram)
    paintBulletin()
    setText('timer', clock(linked ? device.remaining : game.remaining))
    byId('timer').classList.toggle('urgent', !done && !buy && game.remaining <= 10)
    const phaseNote = done || (buy && !me.alive) ? '' : buy
      ? buyPrompt(me, screen === 'play' && !pending, game.mode, game.gear, night)
      : me.alive && canShop(game) ? buyPrompt(me, screen === 'play' && !pending, game.mode, game.gear, night, game.opening)
      : ''
    if (phaseNote !== lastPhaseNote) {
      byId('phase-note').innerHTML = phaseNote
      show('phase-note', !!phaseNote)
      lastPhaseNote = phaseNote
    }
    setNodeText(goal, screen === 'play' ? objectiveLine(game, me) : '')
    goal.classList.toggle('wire', linked)
    paintWire(done)
    paintSpent()
    // Your own death reads first, even when it ends the round.
    if (me.alive) downedAt = -Infinity
    const dying = performance.now() - downedAt < DOWNED
    if (dying && done) fatal = true
    show('banner', done && !dying)
    show('downed', (dying && performance.now() >= downedAt) || (done && fatal && !me.alive))
    show('match-actions', game.phase === 'finished')
    const personal = personalResult(game)
    show('personal-result', !!personal)
    if (done) {
      const match = game.phase === 'finished'
      const won = me.team === game.winner
      const reason = (REASONS[game.reason] || game.reason).replace(/Ember|Tide/, w => sideName(w === 'Ember' ? 'a' : 'b', me.team))
      setText('outcome', sideName(game.winner, me.team) + '  ·  ' + reason)
      // A campaign night he did nothing in is not called his.
      const idle = match && didNothing(nightSoFar())
      setText('result', idle ? (won ? 'They held it without you' : 'Lost without you') : (match ? 'Match ' : 'Round ') + (won ? 'won' : 'lost'))
      byId('banner').classList.toggle('alone', idle)
      if (idle) show('personal-result', false)
      if (personal && !idle) {
        setText('personal-context', match ? 'Your match' : 'You')
        setText('personal-stats', match ? me.kills + ' down  ·  ' + me.assists + ' assisted  ·  ' + me.deaths + ' fallen' : personal)
      }
      // A solo match waits for the player; a shared one cannot.
      const waits = match && game.mode === 'solo'
      show('reason', !waits)
      setText('reason', (match ? 'Automatic rematch' : 'Next round') + ' in ' + Math.ceil(game.remaining) + 's')
      if (match) setText('setup-label', setupAction(game) === 'leave' ? 'Return to setup alone' : 'Change arena, side and level')
      byId('banner').classList.toggle('lost', !won)
      matchTally(match)
    }
    const feed = game.feed.filter(e => game.time - e.time < 5.5)
    const feedKey = feed.length + '/' + feed.at(-1)?.time
    if (lastFeed !== feedKey) {
      paintFeed(feed, me)
      lastFeed = feedKey
    }
    setText('location', locationName(view))
    updateSiteCall(siteCall, game, me.alive && screen === 'play')
    setText('health', Math.ceil(view.hp))
    paintHurt(view)
    setText('armor', Math.ceil(view.armor))
    setText('wallet', pounds(view.money))
    const teamTag = byId('my-team')
    // Whose body you are going on in, after your own fell.
    const tag = sideName(me.team, me.team) + (me.as ? '  ·  as ' + me.as : '')
    if (teamTag.textContent !== tag) {
      teamTag.textContent = tag
      teamTag.className = TEAM[me.team].toLowerCase()
    }
    byId('health-fill').style.width = Math.max(0, view.hp) + '%'
    byId('vitals').classList.toggle('critical', view.hp <= 30)
    setText('ammo', view.ammo)
    setText('reserve', '/ ' + view.reserve)
    setText('reload-label', view.reload > 0 ? 'Reloading' : !view.ammo && view.reserve ? '[' + keyName('reload') + '] Reload' : !view.ammo ? 'Empty' : '')
    byId('ammo').classList.toggle('urgent', view.ammo <= Math.ceil(GEAR[view.gun].mag * .2))
    if (view.gun !== lastGun) {
      setText('gun-name', gearName(view.gun, GEAR[view.gun].name))
      byId('gun-icon').innerHTML = gearIcon(view.gun)
      lastGun = view.gun
    }
    show('crosshair', !done && view.alive && screen === 'play')
    // No "hold to cut" once the cut can no longer finish.
    const tooLate = !!device && me.action?.startsWith('Unlink') && device.remaining < RULES.unlink * (1 - (me.interact || 0))
    show('interaction', !done && me.alive && !!me.action && !tooLate)
    if (me.action && me.action !== lastPrompt) {
      const prompt = byId('prompt')
      // A refusal is a sentence, not something to hold E for.
      if (me.action.startsWith('The city')) prompt.replaceChildren(document.createTextNode(me.action))
      else prompt.replaceChildren(document.createTextNode('Hold '), element('kbd', keyName('use')), document.createTextNode('  ' + plain(me.action)))
      lastPrompt = me.action
    }
    byId('progress').style.transform = 'scaleX(' + me.interact + ')'
    const queued = !!(me.waiting || game.waitingPlayer)
    show('queued', queued)
    const spectating = !done && !me.alive && !dying
    show('spectating', spectating)
    show('spectator-switch', spectating && view.alive)
    show('spectator-fast', spectating && game.mode === 'solo')
    const mine = spectating && view.alive && view.bot && !me.waiting && game.phase === 'live'
    show('spectator-take', mine && canTake(me, view))
    show('spectator-busy', mine && view.interact > 0)
    if (mine) {
      setText('spectator-take-name', view.name)
      setText('spectator-busy', view.name + ' has their hands full')
    }
    if (spectating) {
      byId('spectating').classList.toggle('out', !view.alive)
      setText('spectator-name', view.alive ? view.name : 'Your side is out')
      // The other man's numbers belong on his plate, never where yours were.
      setText('spectator-state', view.alive
        ? 'Health ' + Math.ceil(view.hp) + '  ·  ' + gearName(view.gun, GEAR[view.gun].name) + ' ' + view.ammo + ' / ' + view.reserve
        : device ? 'The wire is still sending' : 'Waiting for the round to end')
      setText('spectator-fast', game.fastForward ? '4× playback' : 'Hold ' + keyName('fast') + ' · 4× speed')
      byId('spectator-fast').classList.toggle('active', !!game.fastForward)
    }
    show('vitals', me.alive)
    show('loadout', me.alive)
  }
  return {
    get settings() { return { ...settings } },
    get blocked() { return screen !== 'play' || !byId('loading').hidden },
    get buyOpen() { return screen === 'buy' },
    // What the quick key buys: on nights 1 and 2 the one thing offered.
    get quickId() { return tonight()?.issue ? 'armor' : 'kit' },
    get prefs() { return settings },
    // Nothing left to lose by closing the page.
    get over() { return !game || game.phase === 'finished' },
    buyNumber, captureFailed,
    radio: say, marks,
    showMenu, setup, enterGame, pause, resume, toggleBuy, closeBuy, showScores, update, downed, notify, setServer, purchaseResult, loading, loadProgress, wireWork, recap
  }
}
