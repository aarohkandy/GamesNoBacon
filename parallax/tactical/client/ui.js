import { routes } from './explore/routes.js'
import { callouts, mapId } from '../shared/arena.js'
import { powerSites, inPowerField } from '../shared/power.js'
import { BOT_LEVELS } from '../shared/bots.js'
import { GEAR, ARMOR_PRICE } from '../shared/gear.js'
import { routeStory } from './route-story.js'
import { gearIcon } from './ui-gear.js'

const ARENAS = { cape: 'Aphelion', ridge: 'Seattle', bay: 'San Francisco', quad: 'UW Quad' }
const rotation = Object.keys(ARENAS)
const arenaName = ARENAS[mapId]
const route = routeStory(mapId)
const TEAM = { a: 'Ember', b: 'Tide' }
const defaults = { name: 'Rookie', level: 4, team: 'auto', quality: 'medium', sensitivity: 1, volume: 0 }
const key = 'parallax.tactical.preferences.v1'
const credits = new Intl.NumberFormat('en-US')
const byId = id => document.getElementById(id)
const input = id => /** @type {HTMLInputElement} */ (byId(id))
const dialog = id => /** @type {HTMLDialogElement} */ (byId(id))
const button = id => /** @type {HTMLButtonElement} */ (byId(id))
const children = (selector, fn) => document.querySelectorAll(selector).forEach(fn)
const setText = (id, value) => {
  const node = byId(id)
  const text = String(value)
  if (node.textContent !== text) node.textContent = text
}
const show = (id, visible) => {
  const node = byId(id)
  if (node.hidden === Boolean(visible)) node.hidden = !visible
}
const element = (tag, text, className = '') => {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  return el
}
const icon = symbol => `<svg class="icon" aria-hidden="true"><use href="#i-${symbol}"/></svg>`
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
    // Sound is a per-page choice. Ignore the volume saved by older builds.
  } catch (err) {
    console.warn('Parallax could not read preferences.', err)
  }
  return prefs
}

function previousMode() {
  try {
    const mode = sessionStorage.getItem('parallax.tactical.next-mode') || new URLSearchParams(location.search).get('mode')
    sessionStorage.removeItem('parallax.tactical.next-mode')
    if (!mode && new URLSearchParams(window.location.search).get('mode') === 'lan') return 'lan'
    return mode === 'lan' || mode === 'explore' ? mode : 'solo'
  } catch (err) {
    console.warn('Parallax could not restore the previous match type.', err)
    return 'solo'
  }
}

function renderLAN(id, server) {
  const host = byId(id)
  host.replaceChildren()
  if (!server.lan) {
    host.innerHTML = 'To host, stop this server and run <code>npm run lan</code> in the game folder. On the same Wi-Fi, open the printed address on both computers and choose Private LAN.'
    return
  }
  if (server.map) {
    const count = server.players === 1 ? '1 player' : server.players + ' players'
    host.append(element('b', ARENAS[server.map] + '  ·  ' + count + '  ·  Level ' + server.level, 'room-info'))
  }
  const guidance = server.map && server.map !== mapId
    ? 'Switch arenas to join the active match. Your callsign and team will carry over.'
    : 'On the same Wi-Fi, open this address and choose Private LAN.'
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

function locationName(p) {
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
  for (const title of [TEAM[team] + '  /  ' + game.score[team], 'Alive', 'K', 'A', 'D']) {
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

function makeShop(onBuy) {
  const items = [
    ...Object.values(GEAR),
    { id: 'armor', name: 'Armor', price: ARMOR_PRICE, description: 'Refill protective armor to 100.' }
  ]
  return items.map(item => {
    const row = document.createElement('button')
    row.dataset.buy = item.id
    row.className = 'shop-row'
    row.innerHTML = gearIcon(item.id)
    const info = document.createElement('div')
    info.append(element('b', item.name), element('p', item.description))
    const price = element('span', '', 'price')
    row.append(info, price)
    row.addEventListener('click', () => onBuy(item.id))
    byId('shop').append(row)
    return { row, item, price }
  })
}

function paintShop(game, me, shop) {
  setText('credits', credits.format(me.money))
  setText('buy-phase', 'Buy phase  /  ' + clock(game.remaining))
  for (const { row, item, price } of shop) {
    const owned = item.id === 'pulse' || item.id === me.primary || (item.id === 'armor' && me.armor >= 100)
    row.disabled = owned || me.money < item.price
    row.classList.toggle('owned', owned)
    const text = owned ? (item.id === 'pulse' ? 'Sidearm' : 'Equipped') : credits.format(item.price)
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
    if (hit.head) row.append(element('span', '◎', 'head-tag'))
    row.append(victim)
    return row
  })
  byId('feed').replaceChildren(...rows)
}

function animate(id, property, from, duration) {
  const node = byId(id)
  for (const animation of node.getAnimations()) animation.cancel()
  node.animate([{ [property]: from }, { [property]: 0 }], { duration, easing: 'ease-out' })
}

export function createUI({ onPlay, onBuy, onResume, onLeave, onSettings, onMapChange, onSwapControls, linkCommand }) {
  const settings = loadPreferences()
  let mode = previousMode(), screen = 'menu', connecting = false
  document.title = 'Parallax · ' + arenaName + ' · Tactical 5v5'
  const tour=routes[mapId]
  setText('expedition-city',tour.name+' · Free exploration')
  setText('expedition-title',tour.story)
  setText('expedition-description','Find '+tour.signals.length+' lost recordings at your own pace. Ride the '+tour.ride.toLowerCase()+' and try to beat your time. No opponents or round timer.')
  const [cause, effect] = route.setup.split('\n')
  byId('map-detail').replaceChildren(cause, document.createElement('br'), effect)
  setText('map-name', arenaName)
  setText('score-map', arenaName)
  setText('map-number', String(Object.keys(ARENAS).indexOf(mapId)+1).padStart(2,'0')+' / '+String(Object.keys(ARENAS).length).padStart(2,'0'))
  /** @type {{lan: boolean, urls: string[], map?: string, level?: number, players?: number}} */
  let server = { lan: false, urls: [] }
  let camera = false, ready = false
  let game, me, lastGun, lastFeed, lastPrompt, lastPhaseNote
  let toastTimer, scoreboardTime = -Infinity
  const shop = makeShop(onBuy)
  const bars = Array.from({ length: 10 }, () => byId('level-bars').appendChild(document.createElement('i')))
  const pips = { a: [], b: [] }
  for (const team of ['a', 'b']) {
    pips[team] = Array.from({ length: 5 }, () => byId('alive-' + team).appendChild(document.createElement('i')))
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify({ ...settings, volume: undefined })) }
    catch (err) { console.warn('Parallax could not save preferences.', err) }
  }
  function switchMap(target) {
    settings.name = input('name').value.trim() || defaults.name
    save()
    try { sessionStorage.setItem('parallax.tactical.next-mode', mode) }
    catch (err) { console.warn('Parallax could not save the current match type.', err) }
    onMapChange(target)
  }
  for (const id of ['map-prev', 'map-next']) {
    const offset = id === 'map-next' ? 1 : -1
    button(id).addEventListener('click', () => switchMap(rotation[(rotation.indexOf(mapId)+offset+rotation.length)%rotation.length]))
  }
  function showArenaSelector(visible) {
    show('arena-load', !visible)
    for (const id of ['arena-position','map-name','map-actions']) show(id, visible)
  }
  function arenaReady(value) {
    ready = value
    const form = byId('match-form')
    form.inert = !ready
    form.setAttribute('aria-busy', String(!ready))
    showArenaSelector(ready)
    renderMode()
  }
  function renderMode() {
    const explore=mode==='explore'
    show('team-fields',!explore)
    show('expedition-note',explore)
    show('rule-label',!explore)
    button('mode-explore').setAttribute('aria-pressed',String(explore))
    button('mode-solo').setAttribute('aria-pressed', String(mode === 'solo'))
    button('mode-lan').setAttribute('aria-pressed', String(mode === 'lan'))
    show('lan-guide', mode === 'lan')
    const offline = mode === 'lan' && !server.lan
    const active = mode === 'lan' && !!server.map
    const wrongMap = active && server.map !== mapId
    input('level').disabled = active
    input('level').value = String(active ? server.level : settings.level)
    setText('level-label', active ? 'Host difficulty' : 'Bot difficulty')
    levelChanged()
    button('play').disabled = !ready || connecting || offline
    button('play-camera').disabled = !ready || connecting || offline || !window.isSecureContext
    button('camera-practice').disabled = button('play-camera').disabled
    const buttonLabel = offline ? 'LAN offline' : wrongMap ? 'Switch to ' + ARENAS[server.map] : ''
    const playLabel = explore ? 'Explore with keyboard' : mode === 'solo' ? 'Play with keyboard' : 'Join with keyboard'
    setText('play-label', connecting && !camera ? 'Connecting…' : buttonLabel || playLabel)
    setText('camera-label', !window.isSecureContext ? 'Camera needs localhost' : connecting && camera ? 'Connecting…' : buttonLabel || (explore?'Explore with camera':mode === 'lan' ? 'Join with camera' : 'Start with camera'))
  }
  function selectTeam(team) {
    settings.team = team
    setText('team-label', team === 'a' ? 'Hijack' : team === 'b' ? 'Rescue' : 'Team')
    children('[data-team]', el => el.setAttribute('aria-pressed', String(el.dataset.team === team)))
  }
  function levelChanged() {
    const level = input('level').valueAsNumber
    if (!input('level').disabled) settings.level = level
    const label = BOT_LEVELS[level - 1].name + '  /  ' + level + ' of 10'
    setText('level-text', label)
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
    if (screen === 'play' && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (screen === 'pause') button('resume').focus({ preventScroll: true })
    if (screen === 'buy') (shop.find(option => !option.row.disabled)?.row || button('buy-close')).focus({ preventScroll: true })
  }
  function cancelPlay() {
    connecting = false
    camera = false
    renderMode()
  }
  function showMenu(error = '') {
    for (const id of ['settings', 'guide']) dialog(id).close()
    game = me = undefined
    connecting = false
    changeScreen('menu')
    show('menu-error', !!error)
    setText('menu-error', error)
    if (error) showArenaSelector(true)
    show('toast', false)
    renderMode()
  }
  function enterGame(usingCamera = camera) {
    connecting = false
    camera = usingCamera
    lastGun = lastFeed = lastPrompt = lastPhaseNote = undefined
    scoreboardTime = -Infinity
    changeScreen('play')
  }
  function pause(usingCamera = camera) {
    if (screen === 'menu') return
    camera = usingCamera
    show('swap-controls',window.isSecureContext)
    setText('swap-label',camera?'Switch to keyboard':'Switch to camera')
    byId('swap-controls').querySelector('use').setAttribute('href',camera?'#i-keyboard':'#i-camera')
    const lan = mode === 'lan'
    setText('pause-mode', arenaName + '  /  ' + (lan ? 'Private LAN' : mode==='explore' ? 'Explore' : 'Solo'))
    setText('pause-copy', lan ? 'The match continues while this menu is open.' : 'Resume to return to the arena.')
    show('pause-lan', lan)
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
    if (game.phase !== 'buy') { notify('Buy gear at the start of the next round.'); return }
    paintShop(game, me, shop)
    changeScreen('buy')
  }
  function showScores(visible) {
    show('scores', visible && screen === 'play' && !!game)
    if (!byId('scores').hidden) renderScores()
  }
  function renderScores() {
    const label = me.waiting
      ? 'Queued for next round'
      : 'Round ' + game.round + '  /  Bots ' + game.level + ' of 10'
    setText('scores-detail', label)
    byId('team-scores').replaceChildren(scoreTable(game, me.team, me), scoreTable(game, me.team === 'a' ? 'b' : 'a', me))
    scoreboardTime = game.time
  }
  function setServer(info) {
    server = info
    renderLAN('lan-guide', server)
    renderLAN('pause-lan', server)
    renderMode()
  }
  function hit(kill = false) {
    byId('hitmark').classList.toggle('kill', kill)
    animate('hitmark', 'opacity', 1, kill ? 370 : 225)
  }
  function damage() { animate('damage', 'opacity', 1, 490) }

  input('name').value = settings.name
  selectTeam(settings.team)
  input('level').value = String(settings.level)
  levelChanged()
  settingsLabels()
  setServer(server)
  for (const id of ['quality', 'sensitivity', 'volume']) {
    const el = input(id)
    el.value = String(settings[id])
    el.addEventListener('input', event => {
      if (id === 'volume' && !event.isTrusted) return
      settings[id] = id === 'quality' ? el.value : el.valueAsNumber
      settingsLabels()
      save()
      onSettings({ ...settings }, id)
    })
  }
  for (const type of ['solo', 'explore', 'lan']) {
    byId('mode-' + type).addEventListener('click', () => {
      mode = type
      show('menu-error', false)
      renderMode()
    })
  }
  children('[data-team]', el => el.addEventListener('click', () => selectTeam(el.dataset.team)))
  input('level').addEventListener('input', levelChanged)
  function showGuideTab(tab) {
    children('[data-guide-tab]', el => el.setAttribute('aria-pressed', String(el.dataset.guideTab === tab)))
    show('keyboard-guide', tab === 'keyboard')
    show('camera-guide', tab === 'camera')
  }
  children('[data-guide-tab]', el => el.addEventListener('click', () => showGuideTab(el.dataset.guideTab)))
  children('[data-open]', el => el.addEventListener('click', () => {
    if (el.dataset.open === 'guide') showGuideTab(el.dataset.guide || (screen !== 'menu' && camera ? 'camera' : 'keyboard'))
    dialog(el.dataset.open).showModal()
  }))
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
    if (!ready || button('play').disabled) return
    if (mode === 'lan' && server.map && server.map !== mapId) {
      switchMap(server.map)
      return
    }
    settings.name = input('name').value.trim() || defaults.name
    input('name').value = settings.name
    save()
    show('menu-error', false)
    const practice = e.submitter === button('camera-practice')
    camera = practice || e.submitter === button('play-camera')
    setText('range-cta',mode==='explore'?'Explore':'Start match')
    connecting = true
    renderMode()
    try { await onPlay({ ...settings, mode, level: input('level').valueAsNumber, camera, practice }) }
    catch (err) { showMenu(err instanceof Error ? err.message : String(err)) }
  })
  byId('swap-controls').addEventListener('click',onSwapControls)
  byId('leave').addEventListener('click', () => { showMenu(); onLeave() })
  byId('resume').addEventListener('click', () => { resume(); onResume() })
  byId('buy-close').addEventListener('click', () => { closeBuy(); onResume() })

  function update(state, self, view = self, usingCamera = camera) {
    camera=usingCamera
    game = state
    me = self
    if (screen === 'menu' || !me || !view) return
    if (screen === 'buy') {
      if (game.phase !== 'buy' || !me.alive) { closeBuy(); onResume() }
      else paintShop(game, me, shop)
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
      byId('alive-' + team).parentElement.parentElement.classList.toggle('mine', me.team === team)
    }
    setText('stage', linked ? 'Link ' + device.site : 'Round ' + game.round)
    setText('timer', clock(linked ? device.remaining : game.remaining))
    byId('timer').classList.toggle('urgent', !done && !buy && game.remaining <= 10)
    const phaseNote = done || (buy && !me.alive) ? '' : buy
      ? `<kbd>B</kbd> Buy gear <i></i> <b class="${TEAM[me.team].toLowerCase()}">${TEAM[me.team]}</b> ${me.team === 'a' ? 'Link A or B' : 'Defend A and B'}`
      : linked ? icon('link') + ' ' + (me.team === 'a' ? 'Protect ' : 'Unlink ') + device.site : ''
    if (phaseNote !== lastPhaseNote) {
      byId('phase-note').innerHTML = phaseNote
      byId('phase-note').classList.toggle('linked', linked)
      show('phase-note', !!phaseNote)
      lastPhaseNote = phaseNote
    }
    if (done && byId('banner').hidden) show('toast', false)
    show('banner', done)
    if (done) {
      const match = game.phase === 'finished'
      const won = me.team === game.winner
      setText('outcome', TEAM[game.winner] + '  /  ' + game.reason)
      setText('result', (match ? 'Match ' : 'Round ') + (won ? 'won' : 'lost'))
      show('route-result', match)
      if (match) setText('route-result', route[game.winner])
      setText('reason', (match ? 'New match' : 'Next round') + ' in ' + Math.ceil(game.remaining) + 's')
      byId('banner').classList.toggle('lost', !won)
    }
    const feed = game.feed.filter(e => game.time - e.time < 5.5)
    const feedKey = feed.length + '/' + feed.at(-1)?.time
    if (lastFeed !== feedKey) {
      paintFeed(feed, me)
      lastFeed = feedKey
    }
    setText('location', locationName(view))
    setText('health', Math.ceil(view.hp))
    setText('armor', Math.ceil(view.armor))
    setText('wallet', credits.format(view.money))
    byId('health-fill').style.width = Math.max(0, view.hp) + '%'
    byId('vitals').classList.toggle('critical', view.hp <= 30)
    setText('ammo', view.ammo)
    setText('reserve', '/ ' + view.reserve)
    setText('reload-label', view.reload > 0 ? 'Reloading' : !view.ammo && view.reserve ? '[R] Reload' : !view.ammo ? 'Empty' : '')
    byId('ammo').classList.toggle('urgent', view.ammo <= Math.ceil(GEAR[view.gun].mag * .2))
    if (view.gun !== lastGun) {
      setText('gun-name', GEAR[view.gun].name)
      byId('gun-icon').innerHTML = gearIcon(view.gun)
      lastGun = view.gun
    }
    show('crosshair', !done && view.alive && screen === 'play')
    show('interaction', !done && me.alive && !!me.action)
    const field=game.power
    const activeField=game.phase==='live'&&field?.active
    show('field-status',!!activeField)
    if(activeField){
      const nearby=inPowerField(field,mapId,view)
      const zone=nearby?(mapId==='cape'?'Jump boost':'2× recharge'):powerSites[mapId].name
      setText('field-status',zone+'  ·  '+Math.ceil(field.remaining)+'s')
      byId('field-status').classList.toggle('inside',nearby)
    }
    const message = me.action==='power' ? powerSites[mapId].name : me.action
    const key=(camera?'camera':'keys')+message
    if (me.action && key !== lastPrompt) {
      const prompt = byId('prompt')
      const command=camera?document.createTextNode(linkCommand()):element('kbd', 'E')
      prompt.replaceChildren(document.createTextNode('Hold '),command,document.createTextNode('  ·  '+message))
      lastPrompt = key
    }
    byId('progress').style.transform = 'scaleX(' + me.interact + ')'
    const queued = !!(me.waiting || game.waitingPlayer)
    show('queued', queued)
    show('spectating', !done && !me.alive)
    if (!me.alive) {
      setText('spectator-name', view.alive ? view.name : 'Team out')
      byId('spectating').classList.toggle('no-view', !view.alive)
    }
    show('vitals', me.alive || view.alive)
    show('loadout', me.alive || view.alive)
  }
  return {
    get settings() { return { ...settings } },
    get blocked() { return screen !== 'play' },
    get buyOpen() { return screen === 'buy' },
    setDragMode(drag) {
      setText('look-method', drag ? 'Drag or arrow keys' : 'Mouse or arrow keys')
      setText('capture-label', drag ? 'Aim and turn' : 'Capture mouse')
      setText('capture-method', drag ? 'Right-click and drag' : 'Click the arena')
    },
    arenaReady, showMenu, cancelPlay, enterGame, pause, resume, toggleBuy, closeBuy, showScores, update, notify, hit, damage, setServer
  }
}
