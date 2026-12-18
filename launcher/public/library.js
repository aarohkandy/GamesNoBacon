const games = [
  {
    id: 'parallax', title: 'Parallax', genre: 'Tactical shooter', players: '5v5 · 1-4 explorers', lan: true,
    description: 'Start with camera practice aboard Aphelion. Play a 5v5 match or explore the ship, San Francisco, UW Quad and Seattle.',
    guide: {
      '5v5': [
        ['Gear and aim', 'Press [B] to buy. Move with [WASD], click to fire and right-click to focus. If the mouse stays free, hold right-click and drag to turn. Press [R] to reload.'],
        ['Win five rounds', 'Stand still and hold [E]. Ember links at A or B for three seconds. Tide needs four seconds at the device to disconnect it.'],
        ['Power a route', 'Hold [E] at the console. On Aphelion, jump from the powered Hull Rail lift. Open the Seattle shortcut or charge up at the waterfront or the UW pavilion.'],
      ],
      Camera: [
        ['Try untimed practice', 'Select Camera setup. Pick an aiming hand and enable video. Face the screen and rest your hands for one second.'],
        ['Walk and tag', 'Lean forward or step in place. Return upright to stop. Aim with small wrist movements. Reach farther to turn. Open your palm, pinch to fire and open to stop. [J] switches hands. [P] toggles steady solo aim.'],
        ['Enter the match', 'Lower your free hand in view, then hold it on the opposite shoulder. Repeat to buy a kit or use a console. Lean sideways to turn. [T] switches to hand travel. [L] recalibrates.'],
      ],
      LAN: [
        ['Host on this Mac', 'Select Host on LAN on a trusted network. Open Parallax here on localhost for camera access. Video stays on this device.'],
        ['Invite the other player', 'Pick Private LAN for 5v5 or Explore together for up to four players. Copy the link inside the game. Open it in Parallax Guest Mac for camera play on a second Mac.'],
        ['Find your crew', 'In 5v5, choose the same team. In Explore, walk up to a recorder or shoot it to share a discovery. Wave high or press [Y] to switch views. Hold [E] for a scenic ride.'],
      ],
      'Free roam': [
        ['Find Iri', 'Select Free roam in the library. Walk straight to Iri on the waterfront and press [E] to talk. Use [1] or [2] to answer.'],
        ['Find your way', 'Press [M] for the chart and [J] for your journal. Hold [Shift] to run. In Free roam, [C] recalibrates the camera.'],
        ['Save your place', 'Port Meridian saves progress in this browser. Use the same browser on this Mac to continue your adventure.'],
      ],
    },
  },
  {
    id: 'crosswind', title: 'Crosswind', genre: 'Tactical shooter', players: '5v5 · Solo or LAN', lan: true,
    description: 'Someone crossed the last tram off the timetable. Take control of Blackwater, Frostline or Cape Solis and decide who gets out.',
    guide: {
      Basics: [
        ['First purchase', 'Choose an arena, team and bot level. Press [Q] for the suggested kit or [B] to shop. Vector and full armor cost 2,950 of your 3,200 credits.'],
        ['Move and tag', 'Move with [WASD], click to fire and right-click to focus. If the mouse stays free, hold right-click and drag to turn. Press [R] to reload.'],
        ['Win five rounds', 'Stand still and hold [E]. Ember needs three seconds at A or B to link. Tide needs four seconds at the device to disconnect it.'],
      ],
      Teamwork: [
        ['Call a site', 'Before the link, press [Z] for A or [X] for B. Only teammates see your call. Watch the radar for a bot’s reply.'],
        ['Move Tram 17', 'On Blackwater, look for a violet lightning mark on the radar. Hold [E] at the amber switch to open Clock Avenue once per round.'],
        ['After a tag', 'Click to follow the next teammate. In solo play, hold [F] to watch the rest of the round at four times the usual speed.'],
      ],
      'LAN & rematch': [
        ['Start a private match', 'On trusted Wi-Fi, select Host on LAN, open Crosswind and select Host match. Press [Esc] and copy the arena invite.'],
        ['Join a friend', 'Open the invite on the second computer and select Join match. Pick the same team to play together. The host can press [Enter] to start with bots.'],
        ['Play again', 'After the match, press [Enter] to rematch or [M] for setup. A rematch starts automatically after ten seconds. The host can also use [Esc] → Change match.'],
      ],
    },
  },
  {
    id: 'afterlight', title: 'Afterlight', genre: 'Interactive drama', players: 'Single player',
    description: 'The breakwater will fail at 2:13. Carry your mother’s last memory through a sinking city and decide who makes it out.',
    guide: {
      Story: [
        ['Walk the ferry', 'Walk toward Sil with [WASD] and drag to look. Press [E] or [Space] to approach the mailbag. Move during a conversation to look around again.'],
        ['Make a choice', 'Use the number keys to answer. Some choices are timed. Press [P] for auto-play, [N] for notes or [Esc] to pause.'],
        ['Explore 81 endings', 'Press [C] for the story chart. Replaying a scene replaces your autosave and keeps the paths and endings you’ve discovered.'],
      ],
      Exploration: [
        ['Examine the lantern', 'Drag or use the left and right arrows to rotate the lantern. Press the up and down arrows to inspect details. Scroll to zoom.'],
        ['Pilot the ferry', 'Steer with [A] and [D]. Adjust speed with [W] and [S]. Pass between the amber buoys, or select Let Sil steer.'],
        ['Search the archive', 'Walk with [WASD], drag to look around and press [E] to inspect a clue. Use [N] to review your field notes during the story.'],
      ],
    },
  },
]
const $ = selector => document.querySelector(selector)
// Remember the selected game only. Sound is opt-in for each library visit.
function selection(value) {
  try {
    if (value === undefined) return sessionStorage.getItem('arcade.selection')
    sessionStorage.setItem('arcade.selection', value)
  } catch (error) {
    console.warn('Library preferences are unavailable:', error.message)
  }
}
const previous = selection()
let selected = games.find(game => game.id === previous) ?? games[0]
let soundOn = false
let context
let pending = null
let pollTimer
let lastRequest = 0
let message = ''
let disconnected = false
const state = new Map()
const launcher = $('#launch')
const host = $('#network')
const cameraSetup = $('#camera-setup')
const roam = $('#roam')
const modal = $('#session')
const guide = $('#guide-panel')
const report = $('#report')

function chime(note = 400) {
  if (!soundOn || !window.AudioContext) return
  context ??= new AudioContext()
  const osc = context.createOscillator()
  const gain = context.createGain()
  const now = context.currentTime
  osc.frequency.value = note
  osc.frequency.exponentialRampToValueAtTime(note * 1.5, now + .1)
  gain.gain.setValueAtTime(.0001, now)
  gain.gain.exponentialRampToValueAtTime(.035, now + .012)
  gain.gain.exponentialRampToValueAtTime(.0001, now + .2)
  osc.connect(gain).connect(context.destination)
  osc.start(now)
  osc.stop(now + .21)
}
function setToggle(button, active, icon, title) {
  button.setAttribute('aria-pressed', String(active))
  button.querySelector('use').setAttribute('href', '#' + icon)
  button.title = title
}
function soundIcon() {
  setToggle($('#audio'), soundOn, soundOn ? 'volume' : 'mute', soundOn ? 'Mute library sounds' : 'Turn on library sounds')
}
function muteLibrary() {
  soundOn = false
  context?.close()
  context = undefined
  soundIcon()
}
$('#audio').onclick = event => {
  if (!event.isTrusted) return
  if (soundOn) return muteLibrary()
  soundOn = true
  soundIcon()
  chime(515)
}
// Back navigation may restore this same document with its JavaScript intact.
window.addEventListener('pagehide', muteLibrary)
soundIcon()
$('#fullscreen').hidden = !document.fullscreenEnabled
$('#fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    notify('Full screen is unavailable in this browser.')
  }
}
document.onfullscreenchange = () => {
  const full = Boolean(document.fullscreenElement)
  setToggle($('#fullscreen'), full, full ? 'shrink' : 'expand', full ? 'Exit full screen' : 'Full screen')
}
function clock() {
  const now = new Date()
  $('time').dateTime = now.toISOString()
  $('time').textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
clock()
setInterval(clock, 10000)

function mark({id, title}) {
  if (id === 'parallax') {
    return '<span class="sr-only">Parallax</span><svg class="wordmark parallax" aria-hidden="true" preserveAspectRatio="xMinYMid meet" viewBox="0 0 559 64"><use href="#px"/></svg>'
  }
  return '<span class="wordmark ' + id + '">' + title + '</span>'
}
const tiles = games.map(game => {
  const tile = document.createElement('button')
  tile.className = 'tile'
  tile.type = 'button'
  tile.setAttribute('aria-label', game.title)
  tile.innerHTML = '<img alt="" src="art/' + game.id + '.jpg">' + mark(game) + '<span class="badge"></span>'
  tile.onclick = () => select(game)
  tile.ondblclick = () => launcher.click()
  $('.games').append(tile)
  return tile
})
function select(game, animate = true) {
  if (selected !== game) {
    chime([340, 437, 485][games.indexOf(game)])
    message = ''
    if (pending) pending.follow = false
  }
  selected = game
  selection(game.id)
  document.body.dataset.game = game.id
  $('#genre').textContent = game.genre
  $('#players').textContent = game.players
  $('#game-title').innerHTML = mark(game)
  $('#game-title').setAttribute('aria-label', game.title)
  $('#synopsis').textContent = game.description
  $('#index').textContent = '0' + (games.indexOf(game) + 1)
  tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', games[i] === game))
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('#intro').animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 330, easing: 'ease-out' })
  }
  updateView()
}
function step(direction, keyboard = false) {
  const index = (games.indexOf(selected) + direction + games.length) % games.length
  select(games[index])
  // Arrow keys move focus off the last control, including a dismissed guide.
  if (keyboard) {
    tiles[index].focus({ preventScroll: true })
  }
}
$('#previous').onclick = () => step(-1)
$('#next-game').onclick = () => step(1)
document.addEventListener('keydown', event => {
  if (modal.open || guide.open || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    step(event.key === 'ArrowRight' ? 1 : -1, true)
  } else if (event.key === 'Enter') {
    const tile = tiles.indexOf(document.activeElement)
    if (tile >= 0 && selected !== games[tile]) return
    if (tile < 0 && document.activeElement?.tagName === 'BUTTON') return
    if (!event.repeat) launcher.click()
  } else if (event.key === '?') $('#learn').click()
  else return
  event.preventDefault()
})

function notify(text) {
  message = text
  updateView()
}
function updateView() {
  games.forEach(({id}, i) => {
    const g = state.get(id)
    const badge = tiles[i].querySelector('.badge')
    const text = g?.state === 'running' ? (g.mode === 'lan' ? 'LAN active' : 'Running') :
      g?.state === 'starting' ? 'Starting' : g?.state === 'stopping' ? 'Stopping' : ''
    if (badge.textContent !== text) badge.textContent = text
  })
  const game = state.get(selected.id)
  const running = game?.state === 'running'
  const starting = game?.state === 'starting'
  const stopping = game?.state === 'stopping'
  const unavailable = game && !game.available && !running
  const isLan = running && game.mode === 'lan'
  const inFlight = Boolean(pending && pending.id === selected.id)
  launcher.disabled = Boolean(disconnected || !game || unavailable || starting || stopping || inFlight)
  launcher.classList.toggle('loading', starting || stopping || inFlight)
  const action = stopping || (inFlight && pending.stop) ? 'Stopping…' :
    starting || inFlight ? 'Starting…' : running ? 'Open game' : game?.state === 'error' ? 'Try again' : selected.lan ? 'Play 5v5' : 'Play game'
  $('#launch span').textContent = action
  launcher.setAttribute('aria-label', action + ' · ' + selected.title)
  host.hidden = !selected.lan
  roam.hidden = selected.id !== 'parallax'
  roam.disabled = launcher.disabled
  cameraSetup.hidden = roam.hidden || isLan
  cameraSetup.disabled = launcher.disabled
  host.disabled = launcher.disabled
  $('#network span').textContent = isLan ? 'LAN details' : 'Host on LAN'
  $('#halt').hidden = !game?.managed || (!running && !starting)
  $('#halt').disabled = disconnected || stopping
  const visibleActions = document.querySelectorAll('.hero .actions > button:not([hidden])')
  launcher.classList.toggle('wide', visibleActions.length % 2 === 1)
  const warning = disconnected ? 'Can’t reach the library. Reopen Play Games.command to reconnect.' :
    message || game?.error || (unavailable ? 'This game is still being prepared.' : '')
  const text = warning || (starting ? 'Getting ' + selected.title + ' ready. The first start may take a moment.' :
    isLan ? 'Hosting on your network. Open LAN details to invite another player.' : '')
  if (report.textContent !== text) report.textContent = text
  report.classList.toggle('alert', Boolean(warning))
}
async function request(path, body) {
  const options = { signal: AbortSignal.timeout(body ? 12500 : 5000), cache: 'no-store' }
  if (body) Object.assign(options, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const response = await fetch('/api/' + path, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'The game could not start.')
  return data
}
function openGame(game, destination) {
  const target = new URL(game.url)
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname) || Number(target.port) !== game.port) {
    notify('The game server did not return a local address.')
    return
  }
  if (destination === 'roam' && game.id === 'parallax') target.pathname = '/roam.html'
  else if (game.mode === 'lan') target.searchParams.set('mode', 'lan')
  else if (destination === 'camera' && game.id === 'parallax') target.search = '?arena=cape&mode=solo&setup=1'
  window.location.assign(target.href)
}
function checkProgress() {
  if (!pending || pending.sending) return
  const game = state.get(pending.id)
  if (!game || game.state === 'starting' || game.state === 'stopping') return
  const action = pending
  pending = null
  updateView()
  if (!action.follow || game.state !== 'running' || game.id !== selected.id || modal.open || guide.open) return
  if (action.destination === 'invite') showInvite(game)
  else if (!action.stop) openGame(game, action.destination)
}
async function refresh() {
  clearTimeout(pollTimer)
  const serial = ++lastRequest
  try {
    const data = await request('status')
    if (serial !== lastRequest) return
    disconnected = false
    data.games.forEach(game => state.set(game.id, game))
    checkProgress()
  } catch {
    if (serial !== lastRequest) return
    disconnected = true
    if (pending) pending.follow = false
  }
  updateView()
  const busy = [...state.values()].some(game => ['starting', 'stopping'].includes(game.state))
  pollTimer = setTimeout(refresh, busy ? 400 : document.hidden ? 15000 : 4000)
}
async function action(id, command, mode, destination = 'game') {
  clearTimeout(pollTimer)
  lastRequest++
  message = ''
  const current = pending = { id, destination, stop: command === 'stop', sending: true, follow: true }
  updateView()
  try {
    const game = await request(id + '/' + command, mode ? { mode } : {})
    if (pending !== current) return
    state.set(id, game)
    current.sending = false
    checkProgress()
  } catch (error) {
    if (pending !== current) return
    pending = null
    if (selected.id === id) message = error.message
  }
  updateView()
  refresh()
}
function play(destination) {
  const game = state.get(selected.id)
  chime(640)
  action(selected.id, 'start', game?.state === 'running' ? game.mode : 'solo', destination)
}
launcher.onclick = () => play('game')
cameraSetup.onclick = () => play('camera')
roam.onclick = () => play('roam')
function session(title, info, confirm, onConfirm, cancel = 'Cancel') {
  $('#session-game').textContent = selected.title
  $('#session-title').textContent = title
  $('#session-info').textContent = info
  $('#addresses').replaceChildren()
  $('#session-report').textContent = ''
  $('#cancel').textContent = cancel
  $('#confirm').hidden = !confirm
  $('#confirm').textContent = confirm
  $('#confirm').onclick = () => { modal.close(); onConfirm() }
  modal.showModal()
}
function showInvite(game) {
  const links = (game.lanUrls || []).map(base => {
    const url = new URL(base)
    url.searchParams.set('mode', 'lan')
    return url.href
  })
  const instructions = game.id === 'parallax'
    ? 'Play here on localhost to use the camera. Send the guest link to a player on your Wi-Fi. Choose the same arena. Guests on HTTP use a keyboard and mouse.'
    : 'Choose an arena and select Host match. Press Esc to copy the arena invite for your friend on the same Wi-Fi. The link below opens the LAN lobby.'
  session('LAN lobby ready', links.length ? instructions :
    'No LAN address was found. Connect to a trusted network, then stop and restart hosting to pick up the new address.',
    'Open ' + selected.title, () => openGame(game), 'Close')
  for (const url of links) {
    const row = document.createElement('div')
    row.className = 'address'
    row.innerHTML = '<code></code><button class="icon-button" aria-label="Copy address" title="Copy address"><svg class="icon"><use href="#copy"/></svg></button>'
    row.querySelector('code').textContent = url
    row.querySelector('button').onclick = async () => {
      try {
        await navigator.clipboard.writeText(url)
        $('#session-report').textContent = 'Address copied.'
      } catch {
        $('#session-report').textContent = 'Copy didn’t work. Select the address and copy it manually.'
      }
    }
    $('#addresses').append(row)
  }
}
host.onclick = () => {
  const id = selected.id
  const game = state.get(id)
  if (game.state === 'running') {
    if (game.mode === 'lan') return showInvite(game)
    if (!game.managed) return session('Solo server active', 'Stop the solo game in the terminal where it was launched, then return here to host on LAN.', '', null, 'Close')
    return session('Stop solo play?', 'Your solo match will end. You can then start a LAN session from this library.', 'Stop solo', () => action(id, 'stop'))
  }
  const details = id === 'parallax'
    ? ' Use localhost for camera controls on this Mac. Guests using the HTTP address need a keyboard and mouse.'
    : ' You can stop hosting from this library.'
  session('Host on LAN?', 'Only host on a trusted network. Anyone on it can join without a password.' + details,
    'Start hosting', () => action(id, 'start', 'lan', 'invite'))
}
$('#halt').onclick = () => {
  const id = selected.id
  const activeLan = state.get(id).mode === 'lan'
  session('Stop ' + selected.title + '?', activeLan ? 'This will end the current session for everyone connected.' : 'The game server will shut down. Unsaved progress may be lost.',
    'Stop game', () => action(id, 'stop'))
}
$('#learn').onclick = () => {
  const game = selected
  const preview = $('#preview')
  preview.src = 'art/' + game.id + '.jpg'
  preview.alt = game.title + ' cover art'
  $('#caption').textContent = 'Cover art'
  const screenshot = new Image()
  screenshot.onload = () => {
    if (selected !== game || !guide.open) return
    preview.src = screenshot.src
    preview.alt = game.title + ' screenshot'
    $('#caption').textContent = 'In game'
  }
  screenshot.src = '/previews/' + game.id + '.jpg'
  $('#guide-title').textContent = game.title + ' · How to play'
  const tabs = $('#guide-tabs')
  const panels = $('#guide-topics')
  tabs.replaceChildren()
  panels.replaceChildren()
  const topics = Object.entries(game.guide)
  function activate(index) {
    for (let i = 0; i < topics.length; i++) {
      const active = i === index
      tabs.children[i].setAttribute('aria-selected', String(active))
      tabs.children[i].tabIndex = active ? 0 : -1
      panels.children[i].hidden = !active
    }
    tabs.children[index].focus({ preventScroll: true })
    guide.scrollTop = 0
  }
  topics.forEach(([topic, entries], i) => {
    const tab = document.createElement('button')
    tab.type = 'button'
    tab.textContent = topic
    tab.id = 'topic-' + i
    tab.setAttribute('role', 'tab')
    tab.setAttribute('aria-controls', 'panel-' + i)
    tab.onclick = () => activate(i)
    tab.onkeydown = event => {
      const count = topics.length
      const keys = { ArrowLeft: (i + count - 1) % count, ArrowRight: (i + 1) % count, Home: 0, End: count - 1 }
      if (Object.hasOwn(keys, event.key)) {
        event.preventDefault()
        activate(keys[event.key])
      }
    }
    tabs.append(tab)
    const panel = document.createElement('div')
    panel.id = 'panel-' + i
    panel.tabIndex = 0
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-labelledby', tab.id)
    const list = document.createElement('dl')
    list.className = 'guide-items'
    for (const [title, description] of entries) {
      const dt = document.createElement('dt'), dd = document.createElement('dd')
      dt.textContent = title
      for (const [j, part] of description.split(/\[([^\]]+)\]/).entries()) {
        if (j % 2 === 0) dd.append(part)
        else {
          const key = document.createElement('kbd')
          key.textContent = part
          dd.append(key)
        }
      }
      list.append(dt, dd)
    }
    panel.append(list)
    panels.append(panel)
  })
  guide.showModal()
  activate(0)
}
document.querySelectorAll('.dismiss').forEach(button => {
  button.onclick = () => button.closest('dialog').close()
})
for (const dialog of [modal, guide]) {
  dialog.onclick = event => {
    if (event.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close()
  }
}
window.addEventListener('pageshow', () => {
  clock()
  refresh()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    clock()
    refresh()
  }
})
select(selected, false)
refresh()
