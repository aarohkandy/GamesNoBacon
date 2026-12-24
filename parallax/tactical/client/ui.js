import { callouts, mapId } from '../shared/arena.js'
import { powerSites, inPowerField } from '../shared/power.js'
import { BOT_LEVELS } from '../shared/bots.js'
import { GEAR, ARMOR_PRICE } from '../shared/gear.js'
import { loadSave, freshSave, writeSave } from './campaign.js'
import { PLACES } from './places.js'

const ARENAS = { cape: 'Aphelion', ridge: 'Rain District' }
// The card between places: the hour of the night and one plain line.
const CARDS = {
  'south-quay': ['21:14', 'The power is out. Carry your light to the great lamp.'],
  'orchid-row': ['21:50', 'Somebody has to keep the orchids warm.'],
  'needle-lane': ['22:30', 'The foundry has never been cold before.'],
  'north-quay': ['23:05', 'Somebody is out there in the fog.'],
  concourse: ['23:45', 'A square full of names.'],
  'relay-club': ['00:30', 'Osei has taken the lamps upstairs.'],
  turbine: ['01:20', 'Aboard the Aphelion. Her turbine has stopped.'],
  'flight-deck': ['02:10', 'People are asleep up here. Go softly.'],
  'port-meridian': ['03:15', 'The great lamp is just above. The ferry is close.'],
  'great-lamp': ['04:10', 'The ferry is coming in. Light her home.']
}
// One small picture of one gesture, with one line: [mouse, camera].
const GESTURES = {
  raise: [null, 'Hands up, by your shoulders'],
  fist: ['Hold the left button', 'Close your hand'],
  open: ['Hold, then let go', 'Close it, then throw it open'],
  palm: ['Hold the right button', 'Flat palm, hold it there'],
  give: ['Hold E: open slowly', 'Open your hand slowly'],
  join: ['Hold the button and Space, then let go', 'Fists side by side. Hold. Throw both open.']
}
function mousePicture(kind) {
  const lit = side => (side === 'left' ? kind !== 'palm' && kind !== 'give' : kind === 'palm') ? '#ffb765' : 'none'
  const key = kind === 'give' ? 'E' : kind === 'join' ? 'Space' : ''
  return `<svg viewBox="0 0 ${key ? 76 : 44} 62" aria-hidden="true"><g fill="none" stroke="#f4efe3" stroke-width="2">
    <path d="M22 4C11 4 5 11 5 24H22Z" fill="${lit('left')}"/><path d="M22 4c11 0 17 7 17 20H22Z" fill="${lit('right')}"/>
    <path d="M5 24v17c0 11 7 17 17 17s17-6 17-17V24"/>${key ? `<rect x="44" y="36" width="30" height="20" rx="3" fill="#ffb765" stroke="none"/>` : ''}</g>
    ${key ? `<text x="59" y="50" text-anchor="middle" font-size="${key.length > 1 ? 10 : 13}" font-weight="700" fill="#111319">${key}</text>` : ''}</svg>`
}
function handPicture(kind) {
  const open = '<path d="M20 58c-6-4-13-17-13-22 0-3 4-4 6 0l5 7V14c0-4 6-4 6 0v18-24c0-4 6-4 6 0v24-22c0-4 6-4 6 0v24-16c0-4 6-4 6 0v26c0 8-4 14-8 14Z"/>'
  const fist = '<path d="M14 52c-5-5-7-12-6-22 0-5 6-6 8-2 0-5 7-6 8-1 1-5 8-5 9 0 1-4 8-4 8 2v10c0 9-6 17-14 17-5 0-10-1-13-4Z"/>'
  const shape = kind === 'fist' || kind === 'join' ? fist : open
  return `<svg viewBox="0 0 ${kind === 'join' ? 90 : 48} 62" aria-hidden="true" fill="none" stroke="#ffb765" stroke-width="2.4" stroke-linejoin="round">${shape}${kind === 'join' ? `<g transform="translate(90 0) scale(-1 1)">${shape}</g>` : ''}</svg>`
}
const arenaName = ARENAS[mapId]
const TEAM = { a: 'Ember', b: 'Tide' }
const defaults = { name: 'Rookie', level: 4, team: 'auto', quality: 'medium', sensitivity: 1, volume: .65, ambience: 1, music: 1, voices: 1, effects: 1, reduceFlashes: false, subtitles: true, hands: 'mouse' }
const key = 'parallax.tactical.preferences.v1'
const MIX = ['ambience', 'music', 'voices', 'effects']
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
  const prefs = { ...defaults, reduceFlashes: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (!saved) return prefs
    if (typeof saved.name === 'string') prefs.name = saved.name.slice(0, 16)
    if (['a', 'b', 'auto'].includes(saved.team)) prefs.team = saved.team
    if (['low', 'medium', 'high'].includes(saved.quality)) prefs.quality = saved.quality
    if (Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= 10) prefs.level = saved.level
    if (Number.isFinite(saved.sensitivity) && saved.sensitivity >= .2 && saved.sensitivity <= 2.5) prefs.sensitivity = saved.sensitivity
    if (Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1) prefs.volume = saved.volume
    for (const id of MIX) if (Number.isFinite(saved[id]) && saved[id] >= 0 && saved[id] <= 1) prefs[id] = saved[id]
    if (typeof saved.reduceFlashes === 'boolean') prefs.reduceFlashes = saved.reduceFlashes
    if (typeof saved.subtitles === 'boolean') prefs.subtitles = saved.subtitles
    if (saved.hands === 'camera') prefs.hands = 'camera'
  } catch (err) {
    console.warn('Parallax could not read preferences.', err)
  }
  return prefs
}

function previousMode() {
  try {
    const mode = sessionStorage.getItem('parallax.tactical.next-mode')
    sessionStorage.removeItem('parallax.tactical.next-mode')
    if (!mode && new URLSearchParams(window.location.search).get('mode') === 'lan') return 'lan'
    return mode === 'lan' ? 'lan' : 'solo'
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

// The match engine's four weapons, told as ways of holding the light.
const LIGHTS = {
  pulse: ['Spark', 'One burst at a time.'],
  gust: ['Scatter', 'Fast, close, restless.'],
  vector: ['Stream', 'Steady bursts at range.'],
  prism: ['Lance', 'Slow. One hard line. Hold focus to look closer.'],
  armor: ['Cover', 'Refill protection to 100.']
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
    const info = document.createElement('div')
    const [name, description] = LIGHTS[item.id]
    info.append(element('b', name), element('p', description))
    const price = element('span', '', 'price')
    row.append(info, price)
    row.addEventListener('click', () => onBuy(item.id))
    byId('shop').append(row)
    return { row, item, price }
  })
}

function paintShop(game, me, shop) {
  setText('credits', credits.format(me.money))
  setText('buy-phase', 'Before the round  /  ' + clock(game.remaining))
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
    const gear = element('span', '·')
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

export function createUI({ onPlay, onBuy, onResume, onLeave, onSettings, onMapChange, onSwapControls, onStory, onStoryCancel, onStoryResume, onStoryMouse, onStoryLeave }) {
  const settings = loadPreferences()
  let mode = previousMode(), screen = 'menu', connecting = false
  document.title = 'Parallax · Carry it home'
  setText('map-detail', mapId === 'cape' ? 'The dead ship' : 'Blacked-out rail town')
  setText('map-name', arenaName)
  setText('score-map', arenaName)
  setText('map-number', mapId === 'cape' ? '01 / 02' : '02 / 02')
  /** @type {{lan: boolean, urls: string[], map?: string, level?: number, players?: number}} */
  let server = { lan: false, urls: [] }
  let camera = false
  let game, me, lastGun, lastFeed, lastPrompt, lastPhaseNote
  let toastTimer, scoreboardTime = -Infinity
  const shop = makeShop(onBuy)
  const bars = Array.from({ length: 10 }, () => byId('level-bars').appendChild(document.createElement('i')))
  const pips = { a: [], b: [] }
  for (const team of ['a', 'b']) {
    pips[team] = Array.from({ length: 5 }, () => byId('alive-' + team).appendChild(document.createElement('i')))
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(settings)) }
    catch (err) { console.warn('Parallax could not save preferences.', err) }
  }
  // The title is the story; the match form sits behind "5v5 match".
  const query = new URLSearchParams(window.location.search)
  let versus = mode === 'lan' || query.get('qa') === '1'
  let subtitle = null, subtitleLeft = 0
  const lines = []
  // The title column shows one sheet at a time.
  function sheet(name) {
    const from = document.activeElement?.closest('.sheet')?.id
    for (const id of ['title-menu', 'camera-ask', 'places', 'confirm-over']) show(id, !versus && id === name)
    show('menu-error', false)
    if (name !== 'title-menu') return /** @type {HTMLElement | null} */ (byId(name).querySelector('button:not([disabled])'))?.focus({ preventScroll: true })
    // Back from a sheet, the keyboard stays where it was: on the button that opened it.
    const opener = from && button({ places: 'places-button', 'confirm-over': 'start-over' }[from] || 'carry-mouse')
    if (opener) (opener.hidden ? button('carry-mouse') : opener).focus({ preventScroll: true })
  }
  function renderTitle() {
    const save = loadSave(localStorage)
    const night = save.place > 0 && save.place < 10 ? 'Continue' : 'Play'
    setText('carry-label', night + ' with your hands')
    setText('mouse-label', night + ' with the mouse')
    const lit = save.windows.reduce((sum, bits) => sum + (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1), 0)
    const gone = save.dark.reduce((sum, bits) => sum + (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1), 0)
    setText('windows-lit', lit + ' of ' + PLACES.length * 3 + ' windows lit' + (gone ? ', ' + gone + ' gone dark' : ''))
    show('places-button', save.place > 0)
    show('start-over', save.place > 0)
    byId('place-list').replaceChildren(...[...PLACES, { name: 'The great lamp' }].map((place, i) => {
      const item = document.createElement('li')
      const open = i <= save.place
      const entry = element('button', '')
      entry.type = 'button'
      entry.disabled = !open
      const panes = element('span', '', 'panes')
      if (i < PLACES.length) {
        const dark = [1, 2, 4].filter(bit => save.dark[i] & bit).length
        panes.setAttribute('aria-label', [1, 2, 4].filter(bit => save.windows[i] & bit).length + ' of 3 windows lit' + (dark ? ', ' + dark + ' went dark' : ''))
        for (const bit of [1, 2, 4]) panes.append(element('i', '', save.windows[i] & bit ? 'lit' : save.dark[i] & bit ? 'dark' : ''))
      }
      entry.append(element('span', open ? place.name : 'Still dark'), panes)
      entry.addEventListener('click', () => carry(settings.hands === 'camera', i))
      item.append(entry)
      return item
    }))
    show('match-form', versus)
    show('match-kicker', versus)
    show('tagline', !versus)
    document.querySelector('.place').toggleAttribute('hidden', !versus)
    sheet('title-menu')
  }
  function showVersus(value) {
    versus = value
    renderTitle()
  }

  // Camera play asks in our own words before the browser asks in its own.
  let asking = 0, askPlace
  async function cameraState() {
    try { return await navigator.permissions.query({ name: /** @type {PermissionName} */ ('camera') }) }
    catch { return null }
  }
  async function carry(camera, place) {
    askPlace = place
    if (!camera) { start(false); return }
    const permission = await cameraState()
    if (permission?.state === 'granted') { allow(); return }
    askReset()
    sheet('camera-ask')
  }
  function askReset(error = '') {
    show('ask-status', !!error)
    setText('ask-status', error)
    show('ask-copy', !error)
    button('ask-allow').disabled = false
    byId('camera-ask').classList.remove('allowed')
    setText('ask-title', error ? 'No camera yet.' : 'Your hands are the light.')
    byId('ask-allow').firstElementChild.textContent = error ? 'Try again' : 'Turn on the camera'
  }
  async function allow() {
    const mine = ++asking
    const status = text => { if (mine === asking) setText('ask-status', text) }
    askReset()
    sheet('camera-ask')
    button('ask-allow').disabled = true
    show('ask-status', true)
    const waking = 'Waking the hand tracking. A few seconds the first time.'
    status(waking)
    // Once allowed, the asking is over: only the waking is left to say.
    const allowed = () => {
      if (mine !== asking) return
      byId('camera-ask').classList.add('allowed')
      setText('ask-title', 'Waking your hands.')
      status(waking)
    }
    cameraState().then(permission => {
      if (permission?.state === 'granted') return allowed()
      if (permission?.state !== 'prompt') return
      status('Your browser is asking now. Choose Allow.')
      permission.onchange = () => { if (permission.state === 'granted') allowed() }
    })
    try { await start(true) }
    catch (err) {
      if (mine !== asking) return
      askReset((err instanceof Error ? err.message : String(err)).replaceAll('the keyboard', 'the mouse'))
      sheet('camera-ask')
    }
  }
  async function start(camera) {
    settings.hands = camera ? 'camera' : 'mouse'
    save()
    show('menu-error', false)
    try { await onStory({ ...settings, camera, place: askPlace }) }
    catch (err) {
      if (camera) throw err
      showMenu(err instanceof Error ? err.message : String(err))
    }
  }
  function cancelAsk() {
    asking++
    onStoryCancel()
  }
  // Score and window news: its own quiet corner, never where people's words stand.
  const scoreNote = element('p', ''), gestureBox = element('div', '')
  scoreNote.id = 'score-note'
  gestureBox.id = 'gesture'
  scoreNote.hidden = gestureBox.hidden = true
  byId('story').append(scoreNote, gestureBox)
  // The camera's one lesson (campaign.js `teach`): under whoever is speaking, until the hand has done it.
  const lockHint = element('p', '')
  lockHint.id = 'lock-hint'
  lockHint.hidden = true
  byId('captions').append(lockHint)
  // The choice (campaign.js `choice`): the question, and a card over each thing that answers it.
  const choiceBox = element('div', ''), choiceAsk = element('p', ''), choiceHow = element('p', '')
  const choiceSigns = [0, 1].map(() => { const card = element('div', ''); card.append(element('b', ''), element('span', '')); return card })
  const choiceHead = element('header', '')
  choiceBox.id = 'choice'
  choiceBox.hidden = true
  choiceHead.append(choiceAsk, choiceHow)
  choiceBox.append(choiceHead, ...choiceSigns)
  byId('story').insertBefore(choiceBox, byId('story-pause'))
  function paintChoice(choice) {
    choiceBox.hidden = !choice
    if (!choice) return
    choiceAsk.textContent = choice.question
    choiceHow.textContent = choice.how
    // The same lens as the pointer (mouse-light.js): 72 degrees tall.
    const half = Math.tan(36 * Math.PI / 180), wide = half * innerWidth / innerHeight
    choice.signs.forEach((sign, i) => {
      const card = choiceSigns[i]
      card.firstElementChild.textContent = sign.title
      card.lastElementChild.textContent = sign.text
      card.className = sign.on ? 'on' : sign.off ? 'off' : ''
      card.style.left = 50 + 50 * Math.tan(sign.yaw) / wide + '%'
      card.style.top = 50 - 50 * Math.tan(sign.pitch) / Math.cos(sign.yaw) / half + '%'
    })
  }
  let noteTimer, shownGesture = '', waitingNote = ''
  // It never talks over anybody: it comes up at the edge once the speaker has finished.
  function note(text) {
    if (subtitle || lines.length) { waitingNote = text; return }
    scoreNote.textContent = text
    scoreNote.hidden = false
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => { scoreNote.hidden = true }, 4500)
  }
  function gesture(kind, camera = false) {
    const words = kind && GESTURES[kind]?.[camera ? 1 : 0]
    const next = words ? kind + camera : ''
    if (next === shownGesture) return
    shownGesture = next
    gestureBox.hidden = !next
    if (next) gestureBox.innerHTML = (camera ? handPicture(kind) : mousePicture(kind)) + `<span>${words}</span>`
  }
  const talking = () => !!subtitle || lines.length > 0
  function storyStart() {
    for (const id of ['settings', 'guide']) dialog(id).close()
    scoreNote.hidden = true
    waitingNote = ''
    gesture(null)
    lines.length = 0
    subtitle = null
    changeScreen('story')
    show('story-pause', false)
    show('subtitle', false)
    show('mouse-hint', false)
    show('lock-hint', false)
    paintChoice(null)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  function say(line) { if (line?.text) lines.push(line) }
  // Take a line down now, shown or still waiting: its moment has passed.
  function hush(line) {
    const at = lines.indexOf(line)
    if (at >= 0) lines.splice(at, 1)
    if (line && subtitle === line) subtitleLeft = 0
  }
  function paintStory(dt, { dim = 0, card = '', waiting = false, teach = '', choice = null } = {}) {
    let spoken = null
    subtitleLeft -= dt
    if (subtitle && subtitleLeft <= 0) { subtitle = null; show('subtitle', false) }
    if (!subtitle && lines.length) {
      subtitle = lines.shift()
      subtitleLeft = 1.8 + .3 * subtitle.text.split(' ').length
      const node = byId('subtitle')
      node.firstElementChild.textContent = subtitle.who || ''
      node.lastElementChild.textContent = subtitle.text
      show('subtitle', settings.subtitles)
      spoken = subtitle
    }
    if (waitingNote && !subtitle && !lines.length) note(waitingNote), waitingNote = ''
    byId('story-dim').style.opacity = String(dim)
    setText('story-card', card)
    show('hands-lost', waiting)
    setText('lock-hint', teach)
    show('lock-hint', !!teach)
    paintChoice(choice)
    return spoken
  }
  function storyPause(paused, { camera = false, note = '' } = {}) {
    show('story-pause', paused)
    if (!paused) return
    show('story-mouse', camera)
    show('keys-camera', camera)
    show('keys-mouse', !camera)
    show('pause-note', !!note)
    setText('pause-note', note)
    button('story-resume').focus({ preventScroll: true })
  }
  // A black card while the district loads, so a click never leaves a frozen title.
  function veil(text) {
    const node = byId('veil')
    node.classList.toggle('on', !!text)
    // Put over the page before any script ran (ui.css, #veil:target): this lets it go again.
    node.classList.toggle('done', !text)
    if (text) {
      node.querySelector('.card')?.remove()
      node.firstElementChild.textContent = text
    }
  }
  // The card for the place that is coming: the same on both sides of a page reload. part = 0..1 loaded.
  function placeCard(place, part = 0) {
    const node = byId('veil')
    let card = /** @type {HTMLElement | null} */ (node.querySelector('.card'))
    if (!card) {
      const [hour, line] = CARDS[place.id] || ['', '']
      card = element('div', '', 'card')
      const bar = element('i', '')
      bar.append(element('b', ''))
      card.append(element('small', hour), element('h2', place.name), element('p', line), bar)
      node.firstElementChild.textContent = ''
      node.append(card)
    }
    card.style.setProperty('--part', String(part))
    node.classList.add('on')
    node.classList.remove('done')
  }
  // The camera is allowed and awake: its panel has said what it had to.
  function askDone() {
    for (const id of ['title-menu', 'camera-ask', 'places', 'confirm-over']) show(id, false)
  }
  function switchMap(target) {
    settings.name = input('name').value.trim() || defaults.name
    save()
    try { sessionStorage.setItem('parallax.tactical.next-mode', mode) }
    catch (err) { console.warn('Parallax could not save the current match type.', err) }
    onMapChange(target)
  }
  for (const id of ['map-prev', 'map-next']) {
    button(id).addEventListener('click', () => switchMap(mapId === 'cape' ? 'ridge' : 'cape'))
  }
  function renderMode() {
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
    button('play').disabled = connecting || offline
    button('play-camera').disabled = connecting || offline || !window.isSecureContext
    button('camera-practice').disabled = button('play-camera').disabled
    const buttonLabel = offline ? 'LAN offline' : wrongMap ? 'Switch to ' + ARENAS[server.map] : ''
    const playLabel = mode === 'solo' ? 'Play with keyboard' : 'Join with keyboard'
    setText('play-label', connecting && !camera ? 'Connecting…' : buttonLabel || playLabel)
    setText('camera-label', !window.isSecureContext ? 'Camera needs localhost' : connecting && camera ? 'Connecting…' : buttonLabel || (mode === 'lan' ? 'Join with camera' : 'Start with camera'))
  }
  function selectTeam(team) {
    settings.team = team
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
    for (const id of ['volume', ...MIX]) setText(id + '-text', Math.round(100 * settings[id]) + '%')
  }
  function changeScreen(next) {
    screen = next
    show('menu', screen === 'menu')
    show('story', screen === 'story')
    show('hud', screen !== 'menu' && screen !== 'story')
    show('pause', screen === 'pause')
    show('buy', screen === 'buy')
    show('scores', false)
    if (screen === 'play' && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (screen === 'pause') button('resume').focus({ preventScroll: true })
    if (screen === 'buy') (shop.find(option => !option.row.disabled)?.row || button('buy-close')).focus({ preventScroll: true })
  }
  // Nothing to play yet: say so in plain words and offer the one thing that helps.
  function loadFailed(message) {
    showMenu(message)
    for (const id of ['carry', 'carry-mouse', 'places-button']) show(id, false)
    show('retry', true)
    button('retry').focus({ preventScroll: true })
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
    asking++
    changeScreen('menu')
    show('toast', false)
    renderMode()
    renderTitle()
    show('menu-error', !!error)
    setText('menu-error', error)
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
    const lan = (game?.mode || mode) === 'lan'
    setText('pause-mode', arenaName + '  /  ' + (lan ? 'Private LAN' : 'Solo'))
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
    if (game.phase !== 'buy') { notify('Choose your light at the start of the next round.'); return }
    paintShop(game, me, shop)
    changeScreen('buy')
  }
  document.addEventListener('keydown', e => {
    if (e.code === 'KeyM' && !e.repeat && screen === 'play') byId('map-block').classList.toggle('open')
  })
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
  for (const id of ['quality', 'sensitivity', 'volume', ...MIX]) {
    const el = input(id)
    el.value = String(settings[id])
    el.addEventListener('input', () => {
      settings[id] = id === 'quality' ? el.value : el.valueAsNumber
      settingsLabels()
      save()
      onSettings({ ...settings })
    })
  }
  const subs = input('subtitles')
  subs.checked = settings.subtitles
  subs.addEventListener('input', () => {
    settings.subtitles = subs.checked
    save()
    show('subtitle', subs.checked && !!subtitle)
  })
  const calm = input('reduce-flashes')
  calm.checked = settings.reduceFlashes
  calm.addEventListener('input', () => {
    settings.reduceFlashes = calm.checked
    save()
    onSettings({ ...settings })
  })
  for (const type of ['solo', 'lan']) {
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
    if (button('play').disabled) return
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
    connecting = true
    renderMode()
    try { await onPlay({ ...settings, mode, level: input('level').valueAsNumber, camera, practice }) }
    catch (err) { showMenu(err instanceof Error ? err.message : String(err)) }
  })
  byId('versus').addEventListener('click', () => showVersus(true))
  byId('to-title').addEventListener('click', () => showVersus(false))
  byId('carry').addEventListener('click', () => carry(true))
  byId('carry-mouse').addEventListener('click', () => carry(false))
  byId('ask-allow').addEventListener('click', allow)
  byId('ask-mouse').addEventListener('click', () => { cancelAsk(); start(false) })
  byId('ask-back').addEventListener('click', () => { cancelAsk(); sheet('title-menu') })
  byId('retry').addEventListener('click', () => location.reload())
  // Escape leaves a sheet the way its Back button does.
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || screen !== 'menu' || e.repeat || document.querySelector('dialog[open]')) return
    const back = { 'camera-ask': 'ask-back', places: 'places-back', 'confirm-over': 'over-no' }
    for (const [id, to] of Object.entries(back)) if (!byId(id).hidden) return button(to).click()
  })
  byId('places-button').addEventListener('click', () => sheet('places'))
  byId('places-back').addEventListener('click', () => sheet('title-menu'))
  byId('start-over').addEventListener('click', () => sheet('confirm-over'))
  byId('over-no').addEventListener('click', () => sheet('title-menu'))
  byId('over-yes').addEventListener('click', () => {
    const { F, O, seenIntro } = loadSave(localStorage)
    writeSave(localStorage, { ...freshSave(), F, O, seenIntro })
    renderTitle()
  })
  // Arrow keys walk any menu list.
  document.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const list = document.querySelector('#menu:not([hidden]) .sheet:not([hidden]), #menu:not([hidden]) #title-menu:not([hidden]), #story-pause:not([hidden]) .list')
    if (!list || document.querySelector('dialog[open]')) return
    e.preventDefault()
    const items = /** @type {HTMLButtonElement[]} */ ([...list.querySelectorAll('button:not([disabled]):not([hidden])')])
    const at = items.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement)), step = e.key === 'ArrowDown' ? 1 : -1
    items[at < 0 ? 0 : (at + step + items.length) % items.length]?.focus({ preventScroll: true })
  })
  byId('story-mouse').addEventListener('click', onStoryMouse)
  byId('story-resume').addEventListener('click', onStoryResume)
  byId('story-leave').addEventListener('click', onStoryLeave)
  renderTitle()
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
      ? `<kbd>B</kbd> Your light <i></i> <b class="${TEAM[me.team].toLowerCase()}">${TEAM[me.team]}</b> ${me.team === 'a' ? 'Link A or B' : 'Defend A and B'}`
      : linked ? icon('link') + ' ' + (me.team === 'a' ? 'Protect ' : 'Unlink ') + device.site : ''
    if (phaseNote !== lastPhaseNote) {
      byId('phase-note').innerHTML = phaseNote
      byId('phase-note').classList.toggle('linked', linked)
      show('phase-note', !!phaseNote)
      lastPhaseNote = phaseNote
    }
    show('banner', done)
    if (done) {
      const match = game.phase === 'finished'
      const won = me.team === game.winner
      setText('outcome', TEAM[game.winner] + '  /  ' + game.reason)
      setText('result', (match ? 'Match ' : 'Round ') + (won ? 'won' : 'lost'))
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
      setText('gun-name', LIGHTS[view.gun][0])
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
      const command=camera?document.createTextNode('left hand to right shoulder'):element('kbd', 'E')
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
    storyStart, say, hush, paintStory, storyPause, veil, placeCard, askDone, note, gesture, talking, showMenu, loadFailed, cancelPlay, enterGame, pause, resume, toggleBuy, closeBuy, showScores, update, notify, hit, damage, setServer
  }
}
