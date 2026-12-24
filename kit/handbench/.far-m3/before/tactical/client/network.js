import { mapId } from '../shared/arena.js'

const TOKEN_KEY = 'parallax.lan.resume.' + mapId
const STATE_TIMEOUT = 3500
const LOST = 'Lost contact with the game server. Check the host and rejoin.'

function token(value = undefined) {
  try {
    if (value === undefined) return sessionStorage.getItem(TOKEN_KEY)
    if (value) sessionStorage.setItem(TOKEN_KEY, value)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch (err) {
    console.warn('LAN reconnect storage unavailable.', err)
  }
}

export function createConnection({ onWelcome, onState, onPurchase, onStatus, onEnd, onReconnecting = null }) {
  let socket, opts, resumeToken, resumeAttempt, retry, socketTimer, resumeTimer
  let joined = false
  function endRecovery() {
    if (resumeTimer === undefined) return
    clearTimeout(resumeTimer)
    resumeTimer = undefined
    onReconnecting?.(false)
  }
  function send(message) {
    // An open replacement socket still has to reclaim its room. Never buffer
    // a movement, purchase or held trigger across this boundary.
    if (joined && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
  function stop() {
    clearTimeout(retry)
    clearTimeout(socketTimer)
    const closing = socket
    socket = opts = null
    resumeAttempt = undefined
    joined = false
    closing?.close()
    endRecovery()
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
    function interrupted() {
      if (ws !== socket) return
      clearTimeout(socketTimer)
      joined = false
      socket = null
      if (opts.mode !== 'lan' || !resumeToken) return fail(LOST)
      retry = setTimeout(connect, 900)
      if (resumeTimer === undefined) {
        // One deadline spans all retries, including stalled handshakes.
        resumeTimer = setTimeout(() => fail(LOST), 18000)
        onReconnecting?.(true)
        onStatus('Connection interrupted. Rejoining your team…')
      }
    }
    // WebSocket.close() can itself stall after a Wi-Fi change. Detach before
    // requesting closure so the replacement does not depend on that event.
    function expire() {
      if (ws !== socket) return
      interrupted()
      ws.close()
    }
    let lastState
    function checkFeed() {
      if (ws !== socket) return
      const remaining = STATE_TIMEOUT - (Date.now() - lastState)
      if (remaining > 0) socketTimer = setTimeout(checkFeed, remaining)
      else expire()
    }
    socketTimer = setTimeout(expire, 5000)
    ws.addEventListener('open', () => {
      if (socket !== ws) return
      if (resumeToken && !resumeAttempt) {
        // Retain this proof across retries only until the rotated token arrives.
        const bytes = crypto.getRandomValues(new Uint8Array(24))
        resumeAttempt = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
      }
      ws.send(JSON.stringify({ type: 'join', ...opts, map: mapId, resumeToken, resumeAttempt }))
    })
    ws.addEventListener('message', e => {
      if (ws !== socket || ws.readyState !== WebSocket.OPEN) return
      const msg = JSON.parse(e.data)
      if (!joined && msg.type !== 'welcome' && msg.type !== 'error') return
      switch (msg.type) {
        case 'welcome': {
          clearTimeout(socketTimer)
          resumeAttempt = undefined
          if (opts.mode === 'lan') {
            lastState = Date.now()
            socketTimer = setTimeout(checkFeed, STATE_TIMEOUT)
          }
          if (msg.resumeToken) {
            resumeToken = msg.resumeToken
            token(resumeToken)
          }
          const resumed = resumeTimer !== undefined
          joined = true
          endRecovery()
          onWelcome(msg.game, msg.id, resumed)
          break
        }
        case 'state': lastState = Date.now(); onState(msg.game); break
        case 'purchase': onPurchase(msg); break
        case 'error': fail(msg.message); break
      }
    })
    ws.addEventListener('close', interrupted)
  }
  function join(options) {
    stop()
    opts = { name: options.name, team: options.team, level: options.level, mode: options.mode }
    resumeToken = opts.mode === 'lan' ? token() : null
    connect()
  }
  return { send, join, leave, get reconnecting() { return resumeTimer !== undefined } }
}
