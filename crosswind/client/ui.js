import { callouts, mapId, sites } from '../shared/arena.js'
import { CHANGES, TRAM_BIT } from '../shared/changes.js'
import { RULES } from '../shared/game.js'
import { BOT_LEVELS } from '../shared/bots.js'
import { GEAR, armorCost, recommendedKit } from '../shared/gear.js'
import { gearIcon, gearName, gearNote } from './ui-gear.js'
import { arenaHref, launcherMode } from './launcher-mode.js'
import { openCampaign } from './campaign-ui.js'

const ARENAS = { storm: 'Blackwater', cape: 'Cape Solis', ridge: 'Frostline' }
const arenaOrder = Object.keys(ARENAS)
const currentIndex = arenaOrder.indexOf(mapId)
const padded = n => String(n).padStart(2, '0')
const arenaName = ARENAS[mapId]
// The style classes that carry each spawn's colour.
const TEAM = { a: 'Ember', b: 'Tide' }
// Two sides in the street: the strikers who raise the wire and the Company who stop it. In Strike
// Night you are a striker whichever spawn you start from. Colours stay with the spawn.
export const sideName = (team, mine, campaign = globalThis.document?.body?.dataset.campaign) =>
  (campaign ? team === mine : team === 'a') ? 'Strikers' : 'Company'
const defaults = { name: 'Rookie', level: 4, team: 'auto', quality: 'medium', sensitivity: 1, volume: .65 }
const key = 'crosswind.preferences.v1'
const number = new Intl.NumberFormat('en-US')
export const pounds = value => '£' + number.format(value)
// The rules speak of uplinks; the street speaks of the strike wire.
const REASONS = { 'Uplink complete': 'The wire got through', 'Signal unlinked': 'The wire was cut' }
const plain = text => text.replace('Unlink ', 'Cut the wire at ').replace(/^Link /, 'Plant the strike wire at ')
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
const clock = seconds => {
  const s = Math.max(0, Math.ceil(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
function loadPreferences() {
  const prefs = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (!saved) return prefs
    if (typeof saved.name === 'string') prefs.name = saved.name.slice(0, 16)
    if (['a', 'b', 'auto'].includes(saved.team)) prefs.team = saved.team
    if (['low', 'medium', 'high'].includes(saved.quality)) prefs.quality = saved.quality
    if (Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= 10) prefs.level = saved.level
    if (Number.isFinite(saved.sensitivity) && saved.sensitivity >= .2 && saved.sensitivity <= 2.5) prefs.sensitivity = saved.sensitivity
    if (Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1) prefs.volume = saved.volume
  } catch (err) {
    console.warn('Crosswind could not read preferences.', err)
  }
  return prefs
}

function renderLAN(id, server) {
  const host = byId(id)
  host.replaceChildren()
  if (!server.lan) {
    host.innerHTML = 'Private LAN is off. Stop the solo server and run <code>npm run lan</code> in the game folder. Players on the same Wi-Fi can then join from their browsers.'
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
  const squad = game.players.filter(p => p.team === team).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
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
  if (game.phase === 'buy') {
    const changed = cityChanges(game)
    return changed.length ? 'The city tonight: ' + changed.map(c => c.name).join(' · ') : ''
  }
  const device = game.device
  if (!device) return me.team === 'a' ? 'Plant the strike wire at Site A or Site B' : 'Stop the wire: hold Site A and Site B'
  if (me.team === 'a') return 'Guard the wire at Site ' + device.site + ' until it gets through'
  return device.remaining < RULES.unlink * (1 - (me.interact || 0))
    ? 'Too late to cut it. Get clear and keep your gear.'
    : 'Cut the wire at Site ' + device.site + ' · ' + Math.round(RULES.unlink) + ' second job'
}

// The spots worth walking to, to be pinned on the street itself.
export function objectiveMarks(game) {
  if (game.phase === 'buy') {
    return cityChanges(game).filter(c => c.zone).map(c => ({
      x: (c.zone.minX + c.zone.maxX) / 2, y: 2.6, z: (c.zone.minZ + c.zone.maxZ) / 2, tag: '!', label: c.name, kind: 'change'
    }))
  }
  if (game.phase !== 'live') return []
  if (game.device) return [{ x: game.device.x, y: 1.7, z: game.device.z, tag: game.device.site, label: 'Wire', kind: 'wire' }]
  return sites.map(s => ({ x: s.x, y: 2.4, z: s.z, tag: s.id, label: 'Site ' + s.id, kind: 'site' }))
}

export function buyPrompt(me, inArena, mode = 'lan') {
  const kit = inArena ? recommendedKit(me) : null
  const label = kit && [kit.primary && gearName(kit.primary), kit.armor && (kit.primary ? 'waistcoat' : 'Waistcoat')].filter(Boolean).join(' + ')
  const hint = kit
    ? `<span id="quick-kit"><kbd>Q</kbd> ${label} · ${pounds(kit.price)}</span><i></i>`
    : `<b class="${TEAM[me.team].toLowerCase()}">${sideName(me.team, me.team)}</b>`
  const goal = me.team === 'a' ? 'Plant the strike wire at Site A or Site B' : 'Keep them off Site A and Site B'
  const ready = inArena && mode === 'solo' ? '<i></i><span id="solo-ready"><kbd>Enter</kbd> Ready</span>' : ''
  return `<kbd>B</kbd> Buy gear <i></i> ${hint} <span>${goal}</span>${ready}`
}

function makeShop(onBuy) {
  const items = [
    ...Object.values(GEAR),
    { id: 'armor', name: 'Waistcoat', price: 0 }
  ]
  return items.map(item => {
    const row = document.createElement('button')
    row.dataset.buy = item.id
    row.className = 'shop-row'
    row.innerHTML = gearIcon(item.id)
    const info = document.createElement('div')
    const stats = element('span', '', 'gear-stats')
    if ('damage' in item) {
      stats.textContent = ('pellets' in item ? item.pellets + ' × ' : '') + item.damage + ' damage  ·  ' + item.mag + ' rounds  ·  ' + (item.auto ? 'Auto' : 'Single')
    }
    const warning = element('span', '', 'swap-note')
    info.append(element('b', gearName(item.id, item.name)), warning, element('p', gearNote(item.id, 'description' in item ? String(item.description) : '')), stats)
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
  setText('credits', pounds(me.money))
  setText('buy-phase', game.awaitPartner ? 'Waiting for player 2' : 'Buy phase  /  ' + clock(game.remaining))
  for (const { row, item, price, stats, warning } of shop) {
    const owned = owns(me, item.id)
    const cost = item.id === 'armor' ? armorCost(me.armor) : item.price
    const replace = me.primary && !owned && item.id !== 'armor' ? 'Replaces ' + gearName(me.primary) : ''
    if (warning.textContent !== replace) warning.textContent = replace
    if (item.id === 'armor') {
      const detail = 'Worn ' + me.armor + ' of 100'
      if (stats.textContent !== detail) stats.textContent = detail
    }
    const disabled = !!pending || owned || me.money < cost
    if (row.disabled !== disabled) row.disabled = disabled
    row.classList.toggle('owned', owned)
    // Stamped the moment it changes hands, by the row or by the Q kit.
    if (owned && row.dataset.owned === 'no') row.classList.add('stamped')
    else if (!owned) row.classList.remove('stamped')
    row.dataset.owned = owned ? 'yes' : 'no'
    const text = pending?.id === item.id ? 'Buying…' : owned
      ? (item.id === 'pulse' ? 'Sidearm' : 'Carried') : pounds(cost)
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
export const DOWNED = 2200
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
    where = (metres < 2 ? ['At arm\u2019s length'] : ['From ' + side, Math.round(metres * 1.094) + ' yards']).concat(seen && locationName(by) || []).join(' · ')
  }
  return { ...card('Shot by', hit.killer), gun: gearName(hit.gun, GEAR[hit.gun]?.name), from: where, head: !!hit.head }
}

export function setupAction(game) {
  if (game.mode === 'solo') return 'change'
  if (!game.host) return 'leave'
  return game.awaitPartner || game.phase === 'finished' ? 'change' : 'confirm'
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

export function createUI({ onPlay, onBuy, onResume, onLeave, onSettings, onMapChange, onSetup }) {
  const settings = loadPreferences()
  let mode = launcherMode(window.location), screen = 'menu', connecting = false
  let waitingForHost = false
  document.documentElement.dataset.arena = mapId
  document.title = 'Crosswind · ' + arenaName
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
  const shop = makeShop(id => {
    if (pending || screen !== 'buy' || !me.alive || game.phase !== 'buy') return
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
    try { localStorage.setItem(key, JSON.stringify(settings)) }
    catch (err) { console.warn('Crosswind could not save preferences.', err) }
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
    setText('volume-text', Math.round(100 * settings.volume) + '%')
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
    if (done >= 1) localStorage.setItem('crosswind.loaded.' + mapId, import.meta.url)
    byId('load-fill').style.transform = 'scaleX(' + Math.min(1, done).toFixed(3) + ')'
    setText('load-label', 'Preparing ' + arenaName + ' \u00b7 ' + doing)
  }
  function loading(active) {
    show('loading', active)
    byId('menu').inert = active
    if (!active) return
    setText('load-label', 'Preparing ' + arenaName)
    setText('load-note', localStorage.getItem('crosswind.loaded.' + mapId) === import.meta.url ? '' : 'First start takes a little longer.')
  }
  function showMenu(error = '') {
    loading(false)
    for (const id of ['settings', 'guide', 'setup-confirm']) dialog(id).close()
    clearTimeout(setupTimer)
    show('setup-note', false)
    game = me = pending = undefined
    connecting = false
    changeScreen('menu')
    show('menu-error', !!error)
    setText('menu-error', error)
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
    setText('pause-mode', arenaName + '  ·  ' + (lan ? 'Private LAN' : 'Solo'))
    const message = game?.awaitPartner
      ? 'Waiting for player 2. The countdown starts when they join.'
      : 'The match continues while this menu is open.'
    setText('pause-copy', lan ? message : 'Resume to return to the arena.')
    show('change-match', action !== 'leave')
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
  function notify(message) {
    if (screen === 'menu') {
      show('menu-error', true)
      setText('menu-error', message)
      return
    }
    clearTimeout(toastTimer)
    show('toast', true)
    setText('toast', message)
    toastTimer = setTimeout(() => show('toast', false), 2700)
  }
  function closeBuy() {
    if (screen === 'buy') changeScreen('play')
  }
  function toggleBuy() {
    if (screen === 'buy') { closeBuy(); onResume(); return }
    if (screen !== 'play' || !game || !me.alive) return
    if (game.phase !== 'buy') { notify('The stores open at the start of the next round.'); return }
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
  for (const id of ['quality', 'sensitivity', 'volume']) {
    const el = input(id)
    el.value = String(settings[id])
    el.addEventListener('input', () => {
      settings[id] = id === 'quality' ? el.value : el.valueAsNumber
      settingsLabels()
      save()
      onSettings({ ...settings })
    })
  }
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
  byId('site-keys').innerHTML = 'Tell your squad <kbd>Z</kbd> go A <kbd>X</kbd> go B'
  button('take-over').addEventListener('click', () => {
    if (entry() !== 'wait') return
    waitingForHost = false
    renderMode()
  })
  children('[data-team]', el => el.addEventListener('click', () => selectTeam(el.dataset.team)))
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
    try { await onPlay({ ...settings, mode, level: input('level').valueAsNumber }) }
    catch (err) { showMenu(err instanceof Error ? err.message : String(err)) }
  })
  byId('leave').addEventListener('click', () => { showMenu(); onLeave() })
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
  wire.append(wireLine, element('b', ''))
  wire.lastElementChild.append(gauge)
  wire.setAttribute('role', 'status')
  wire.hidden = true
  const story = element('ul', '', 'fx-story')
  byId('reason').before(story)
  const spent = element('span', '', 'fx-spent')
  byId('wallet').after(spent)
  hud.append(goal, wire, radio)
  let radioTimer, pinned = [], work = null, purse = null, health = null
  // The number that fell says so.
  function paintHurt(view) {
    if (health && health.id === view.id && view.hp < health.hp) {
      byId('health').animate([
        { color: '#ff5a44', transform: 'scale(1.18)' },
        { color: '#ff5a44', transform: 'scale(1.06)', offset: .5 },
        { color: 'currentColor', transform: 'scale(1)' }
      ], { duration: 900, easing: 'ease-out' })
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
    const show = screen === 'play' && !done && !!(device || job)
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
      line = 'Wire sending  ' + Math.floor(fill * 100) + '%'
      state = 'fx-wire send'
    }
    if (wire.className !== state) wire.className = state
    setNodeText(wireLine, line)
    gauge.style.width = Math.max(0, Math.min(1, fill)) * 100 + '%'
  }
  // What happened this round, in up to three lines, under the result.
  function recap(lines) {
    const key = lines.join('\n')
    if (story.dataset.key === key) return
    story.dataset.key = key
    story.replaceChildren(...lines.map(line => element('li', line)))
  }
  // Money leaving the pocket is shown leaving it.
  function paintSpent() {
    if (purse && purse.round === game.round && me.money < purse.money && game.phase === 'buy') {
      spent.textContent = '\u2212' + pounds(purse.money - me.money)
      spent.getAnimations().forEach(a => a.cancel())
      spent.animate([
        { opacity: 1, transform: 'translateY(0)' },
        { opacity: 1, transform: 'translateY(-4px)', offset: .75 },
        { opacity: 0, transform: 'translateY(-14px)' }
      ], { duration: 1600, fill: 'forwards' })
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
  function marks(points, project) {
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
      setNodeText(el.children[2], Math.round(at.range) + ' m')
      el.style.transform = `translate(-50%,-100%) translate(${(x * hud.clientWidth).toFixed(1)}px,${(y * hud.clientHeight).toFixed(1)}px)`
      // Never a plate over the man you are aiming at.
      el.style.opacity = Math.hypot(x - .5, (y - .5) * .6) < .07 ? '.18' : '.9'
    }
  }
  // delay: the ticket waits for the fall, but from this instant the screen belongs to the death.
  function downed(hit, by, from, delay = 0) {
    const card = deathCard(hit, by, from)
    const stub = element('div', '', 'fx-stub')
    stub.append(element('small', 'Blackwater Corporation Tramways'), element('span', card.kicker, 'death-kicker'), element('b', card.name))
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
    if (pending && (game.phase !== 'buy' || game.round !== pending.round || (pending.acknowledged && owns(me, pending.id)))) pending = null
    if (screen === 'buy') {
      if (game.phase !== 'buy' || !me.alive) { closeBuy(); onResume() }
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
    setText('stage', linked ? 'Wire at ' + device.site : 'Round ' + game.round)
    setText('timer', clock(linked ? device.remaining : game.remaining))
    byId('timer').classList.toggle('urgent', !done && !buy && game.remaining <= 10)
    const phaseNote = done || (buy && !me.alive) ? '' : buy
      ? buyPrompt(me, screen === 'play' && !pending, game.mode)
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
      setText('result', (match ? 'Match ' : 'Round ') + (won ? 'won' : 'lost'))
      if (personal) {
        setText('personal-context', match ? 'This round' : 'You')
        setText('personal-stats', personal)
      }
      setText('reason', (match ? 'Automatic rematch' : 'Next round') + ' in ' + Math.ceil(game.remaining) + 's')
      if (match) setText('setup-label', setupAction(game) === 'leave' ? 'Return to setup alone' : 'Change arena, side and level')
      byId('banner').classList.toggle('lost', !won)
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
    if (teamTag.textContent !== sideName(me.team, me.team)) {
      teamTag.textContent = sideName(me.team, me.team)
      teamTag.className = TEAM[me.team].toLowerCase()
    }
    byId('health-fill').style.width = Math.max(0, view.hp) + '%'
    byId('vitals').classList.toggle('critical', view.hp <= 30)
    setText('ammo', view.ammo)
    setText('reserve', '/ ' + view.reserve)
    setText('reload-label', view.reload > 0 ? 'Reloading' : !view.ammo && view.reserve ? '[R] Reload' : !view.ammo ? 'Empty' : '')
    byId('ammo').classList.toggle('urgent', view.ammo <= Math.ceil(GEAR[view.gun].mag * .2))
    if (view.gun !== lastGun) {
      setText('gun-name', gearName(view.gun, GEAR[view.gun].name))
      byId('gun-icon').innerHTML = gearIcon(view.gun)
      lastGun = view.gun
    }
    show('crosshair', !done && view.alive && screen === 'play')
    show('interaction', !done && me.alive && !!me.action)
    if (me.action && me.action !== lastPrompt) {
      const prompt = byId('prompt')
      // A refusal is a sentence, not something to hold E for.
      if (me.action.startsWith('The city')) prompt.replaceChildren(document.createTextNode(me.action))
      else prompt.replaceChildren(document.createTextNode('Hold '), element('kbd', 'E'), document.createTextNode('  ' + plain(me.action)))
      lastPrompt = me.action
    }
    byId('progress').style.transform = 'scaleX(' + me.interact + ')'
    const queued = !!(me.waiting || game.waitingPlayer)
    show('queued', queued)
    const spectating = !done && !me.alive && !dying
    show('spectating', spectating)
    show('spectator-switch', spectating && view.alive)
    show('spectator-fast', spectating && game.mode === 'solo')
    if (spectating) {
      setText('spectator-name', view.alive ? view.name : 'Team out')
      // The other man's numbers belong on his plate, never where yours were.
      setText('spectator-state', view.alive ? 'Health ' + Math.ceil(view.hp) + '  ·  ' + gearName(view.gun, GEAR[view.gun].name) + ' ' + view.ammo + ' / ' + view.reserve : '')
      setText('spectator-fast', game.fastForward ? '4× playback' : 'Hold F · 4× speed')
      byId('spectator-fast').classList.toggle('active', !!game.fastForward)
    }
    show('vitals', me.alive)
    show('loadout', me.alive)
  }
  return {
    get settings() { return { ...settings } },
    get blocked() { return screen !== 'play' || !byId('loading').hidden },
    get buyOpen() { return screen === 'buy' },
    radio: say, marks,
    showMenu, setup, enterGame, pause, resume, toggleBuy, closeBuy, showScores, update, downed, notify, setServer, purchaseResult, loading, loadProgress, wireWork, recap
  }
}
