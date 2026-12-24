import { mapId } from '../shared/arena.js'

const TOKEN_KEY = 'crosswind.lan.resume.' + mapId
const EXPIRED = 'Your reconnect slot expired. Join again to reserve a new place.'

function token(value = undefined) {
  try {
    if (value === undefined) return sessionStorage.getItem(TOKEN_KEY)
    if (value) sessionStorage.setItem(TOKEN_KEY, value)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch (err) {
    console.warn('LAN reconnect storage unavailable.', err)
  }
}

export function createConnection({ onWelcome, onState, onPurchase, onStatus, onEnd, onLobby }) {
  let socket, opts, resumeToken, retry, watchdog, interrupted, notice
  let joined = false, resumeAttempt
  // A solo match that is over stays on the glass until the player chooses: the server's own
  // countdown to a rematch is stopped near its middle, and let go again for the rematch.
  let released = false
  function send(message) {
    if (socket?.readyState !== WebSocket.OPEN) return
    if (message.type === 'rematch' && opts?.mode === 'solo') {
      released = true
      socket.send(JSON.stringify({ type: 'pause', value: false }))
    }
    socket.send(JSON.stringify(message))
  }
  function hold(game) {
    if (game?.phase !== 'finished') released = false
    else if (opts.mode === 'solo' && !released && game.remaining < 5) send({ type: 'pause', value: true })
  }
  function retire() {
    clearTimeout(watchdog)
    const closing = socket
    // Don't wait for a broken connection to finish its closing handshake.
    socket = null
    if (closing && closing.readyState <= WebSocket.OPEN) closing.close()
  }
  // The notice lasts as long as the wait does: it is said again each second with the time left.
  function waiting() {
    clearTimeout(notice)
    const left = Math.ceil((18000 - (Date.now() - interrupted)) / 1000)
    if (left <= 0) return
    onStatus('The line is down. Rejoining your team… ' + left + ' s. Esc to leave.')
    notice = setTimeout(waiting, 1000)
  }
  function stop() {
    clearTimeout(notice)
    clearTimeout(retry)
    retire()
    opts = interrupted = null
    joined = false
    resumeAttempt = undefined
  }
  function leave() {
    if (opts?.mode === 'lan') token(null)
    send({ type: 'leave' })
    stop()
  }
  function fail(message) {
    if (opts?.mode === 'lan') token(null)
    stop()
    onEnd(message)
  }
  function connect() {
    const ws = new WebSocket('ws://' + location.host + '/match')
    socket = ws
    function lost() {
      if (ws !== socket) return
      retire()
      if (opts.mode === 'lan' && resumeToken) {
        interrupted ??= Date.now()
        if (Date.now() - interrupted < 18000) {
          waiting()
          retry = setTimeout(connect, 900)
          return
        }
      }
      fail('Lost contact with the game server. Check the host and rejoin.')
    }
    function receivedState() {
      clearTimeout(watchdog)
      // LAN keeps ticking while menus are open. Paused solo matches go silent.
      if (opts.mode === 'lan') watchdog = setTimeout(lost, 4000)
    }
    watchdog = setTimeout(lost, 5000)
    ws.addEventListener('close', lost)
    ws.addEventListener('open', () => {
      if (socket !== ws) return
      // A replacement welcome can disappear on a second Wi-Fi interruption.
      // Repeat its private attempt ID until we have stored the rotated token.
      if (resumeToken && !resumeAttempt) {
        const bytes = crypto.getRandomValues(new Uint8Array(16))
        resumeAttempt = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
      }
      send({ type: 'join', ...opts, map: mapId, resumeToken, resumeAttempt })
    })
    ws.addEventListener('message', e => {
      if (ws !== socket) return
      const msg = JSON.parse(e.data)
      switch (msg.type) {
        case 'welcome': {
          receivedState()
          if (msg.resumeToken) {
            resumeToken = msg.resumeToken
            token(resumeToken)
            if (resumeAttempt) send({ type: 'resumeAck' })
            resumeAttempt = undefined
          }
          const resumed = joined
          joined = true
          interrupted = null
          clearTimeout(notice)
          onWelcome(msg.game, msg.id, resumed)
          break
        }
        case 'lobby':
          if (opts.mode === 'lan') token(null)
          stop()
          onLobby(msg)
          break
        case 'state': receivedState(); onState(msg.game); hold(msg.game); break
        case 'purchase': onPurchase(msg); break
        case 'error':
          // Only a manual join may request a new seat. Automatic recovery must
          // preserve the original player's team, economy and elimination state.
          if (!joined && resumeToken && msg.message === EXPIRED) {
            retire()
            token(null)
            resumeToken = interrupted = null
            resumeAttempt = undefined
            onStatus('Saved seat expired. Joining with your selected settings…')
            connect()
          } else fail(msg.message)
          break
      }
    })
  }
  function join(options) {
    stop()
    opts = {
      name: options.name, team: options.team, level: options.level, mode: options.mode,
      waitForPartner: options.mode === 'lan',
      // Strike Night: the carried city and this match's rules.
      ...options.match
    }
    resumeToken = opts.mode === 'lan' ? token() : null
    connect()
  }
  return { send, join, leave }
}
