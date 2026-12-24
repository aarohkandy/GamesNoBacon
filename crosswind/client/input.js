const down = new Set()
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// The keys a player may move, in the order the settings card lists them. The code is the one
// the game is written in; a moved key is read back into it.
export const BINDINGS = [
  ['forward', 'Forward', 'KeyW'], ['back', 'Back', 'KeyS'], ['left', 'Step left', 'KeyA'], ['right', 'Step right', 'KeyD'],
  ['jump', 'Jump', 'Space'], ['crouch', 'Crouch', 'KeyC'], ['walk', 'Walk quietly', 'ShiftLeft'], ['reload', 'Reload', 'KeyR'],
  ['use', 'Wire, cut and switches', 'KeyE'], ['long', 'Long gun', 'Digit1'], ['pistol', 'Pistol', 'Digit2'],
  ['stores', 'Stores', 'KeyB'], ['quick', 'Quick buy', 'KeyQ'], ['callA', 'Call site A', 'KeyZ'], ['callB', 'Call site B', 'KeyX'],
  ['scores', 'The roll', 'Tab'], ['fast', 'Watch at 4×', 'KeyF']
]
// Keys that keep their one job whatever the player moves.
const FIXED = ['Escape', 'Enter', 'NumpadEnter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyM']
export const bindable = code => !!code && !FIXED.includes(code) && !/^(Meta|Alt|OS|F\d)/.test(code)

let moved = {}
/** The player's own keys, as settings holds them: action to KeyboardEvent.code. */
export function setKeys(keys) { moved = keys ?? {} }
export const codeFor = action => moved[action] ?? BINDINGS.find(b => b[0] === action)?.[2]

const NAMES = {
  Space: 'Space', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '\'', Comma: ',',
  Period: '.', Slash: '/', Backslash: '\\', CapsLock: 'Caps', Backspace: 'Backspace'
}
export const codeName = code => NAMES[code] ?? String(code).replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Pad ').replace(/^Arrow/, '')
/** What is printed on the key that does this, for prompts and the guide. */
export const keyName = action => codeName(codeFor(action))

// The key pressed, as the code the game is written in; null when its job has moved elsewhere.
export function canonical(code) {
  for (const [action, , standard] of BINDINGS) if ((moved[action] ?? standard) === code) return standard
  return BINDINGS.some(b => b[2] === code) ? null : code
}

const controls = new Set([...BINDINGS.map(b => b[2]), ...FIXED, 'ShiftRight', 'ControlLeft', 'ControlRight'])

// Ctrl+W closes a browser tab and no page can refuse it. A Mac uses Cmd for that, and a page
// that holds the whole keyboard (full screen) is given the keys.
const ctrlSafe = () => /mac/i.test(globalThis.navigator?.platform ?? '') || !!globalThis.document?.fullscreenElement
export const crouchNote = () => ctrlSafe() ? 'or Ctrl' : ''

export function createInput(canvas, ui, { pause, resume: _resume, spectate, pulse, begin, fastForward, kit, call, changeMatch, takeOver, hasMatch }) {
  let fire = false, aim = false, tap = false, jump = false, swap = 0, reload = false
  let sensitivity = 1, focusScale = 1, yaw = 0, pitch = 0, swayX = 0, swayY = 0, seq = 0
  let requested = false, warned = false
  const key = k => Number(down.has(k))
  const locked = () => document.pointerLockElement === canvas
  const active = () => hasMatch() && !ui.blocked
  function clear() {
    if (down.has('KeyF')) fastForward(false)
    down.clear()
    fire = aim = tap = jump = reload = false
    focusScale = 1
    swap = 0
    ui.showScores(false)
  }
  function release() {
    requested = false
    clear()
    if (locked()) document.exitPointerLock()
  }
  // Without the mouse the player cannot look about, so the street waits for him.
  function refused() {
    if (!active() || !pause) return
    pause()
    ui.captureFailed?.()
  }
  async function lock() {
    if (locked() || requested) return
    requested = true
    try {
      // Raw movement, without the computer's mouse acceleration, wherever the browser can give it.
      try {
        await canvas.requestPointerLock(ui.prefs?.raw === false ? undefined : { unadjustedMovement: true })
      } catch (err) {
        if (err.name !== 'NotSupportedError') throw err
        await canvas.requestPointerLock()
      }
    } catch (err) {
      refused()
      if (!['NotAllowedError', 'SecurityError', 'WrongDocumentError'].includes(err.name)) console.warn('Mouse capture:', err)
    } finally {
      requested = false
    }
  }
  // The player has looked away: nothing in a solo match goes on without him, stores open or not.
  function away() {
    if (hasMatch()) {
      if (ui.buyOpen) ui.closeBuy()
      if (active()) pause()
    }
    clear()
  }
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && active()) pause()
  })
  window.addEventListener('blur', away)
  document.addEventListener('visibilitychange', () => { if (document.hidden) away() })
  // Closing or reloading in the middle of a match throws the night away, so the browser asks first.
  window.addEventListener('beforeunload', e => {
    if (!hasMatch() || ui.over) return
    e.preventDefault()
    e.returnValue = ''
  })
  // Full screen holds the keys a browser keeps for itself.
  document.addEventListener('fullscreenchange', () => {
    // Not in every browser, and not in the type library.
    const board = /** @type {any} */ (globalThis.navigator)?.keyboard
    if (!document.fullscreenElement) return board?.unlock?.()
    board?.lock?.(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyR', 'KeyE', 'ControlLeft', 'ControlRight', 'Tab'])
      .catch(err => console.warn('Keyboard capture:', err))
  })
  document.addEventListener('contextmenu', e => { if (active()) e.preventDefault() })
  document.addEventListener('mousemove', e => {
    if (!locked() || !active()) return
    const scale = sensitivity * .00208 * focusScale
    const dx = e.movementX * scale, dy = e.movementY * scale * (ui.prefs?.invert ? -1 : 1)
    yaw -= dx
    pitch = clamp(pitch - dy, -1.54, 1.54)
    swayX += dx
    swayY += dy
  })
  canvas.addEventListener('mousedown', e => {
    if (!active()) return
    if (!locked()) { lock(); return }
    if (e.button === 0) {
      if (spectate()) return
      fire = tap = true
    } else if (e.button === 2) aim = true
    pulse()
  })
  document.addEventListener('mouseup', e => {
    if (e.button === 0 && fire) {
      fire = false
      if (active()) pulse()
    }
    if (e.button === 2 && aim) {
      aim = false
      if (active()) pulse()
    }
  })
  document.addEventListener('keydown', e => {
    if (!hasMatch() || e.metaKey || e.altKey) return
    let code = canonical(e.code)
    if (!controls.has(code)) return
    if (/^Control/.test(code) && !ctrlSafe()) {
      if (!warned && active()) ui.notify('Crouch is ' + keyName('crouch') + '. Ctrl+W would close the tab.')
      warned = true
      code = null
    }
    // With Ctrl held the browser's own shortcuts are refused where a page is allowed to.
    if (e.ctrlKey && active()) e.preventDefault()
    if (!code) return
    if (code === 'Tab' && !ui.blocked) { e.preventDefault(); ui.showScores(true); return }
    if (e.repeat) return
    if ((code === 'Enter' || code === 'NumpadEnter') && active()) {
      e.preventDefault()
      begin()
      return
    }
    if (code === 'Escape') {
      // A browser gives the mouse back only to a click, so Esc never resumes: the card's button does.
      if (ui.buyOpen) ui.toggleBuy()
      else if (active()) pause()
      return
    }
    if (code === 'KeyB' && (active() || ui.buyOpen)) {
      e.preventDefault()
      ui.toggleBuy()
      if (ui.buyOpen) { release(); pulse() }
      return
    }
    // With the stores open the quick kit still buys, and the shelf numbers buy what they mark.
    if (ui.buyOpen) {
      if (code === 'KeyQ') { e.preventDefault(); kit() }
      const shelf = /^Digit([1-9])$/.exec(e.code)
      if (shelf) { e.preventDefault(); ui.buyNumber?.(Number(shelf[1])) }
      return
    }
    if (!active()) return
    e.preventDefault()
    // The press that takes over a team-mate is spent on that: a hold needs a new one.
    if (code === 'KeyE' && takeOver?.()) return
    down.add(code)
    if (code === 'KeyF') fastForward(true)
    if (code === 'KeyQ') kit()
    if (code === 'KeyM') changeMatch()
    if (code === 'KeyZ' || code === 'KeyX') call(code === 'KeyZ' ? 'A' : 'B')
    if (code === 'Digit1') swap = 1
    if (code === 'Digit2') swap = 2
    if (code === 'KeyR') reload = true
    if (code === 'Space') jump = true
    pulse()
  })
  document.addEventListener('keyup', e => {
    const code = canonical(e.code)
    if (code === 'KeyF' && down.has(code)) fastForward(false)
    down.delete(code)
    if (code === 'Tab') ui.showScores(false)
  })
  function orient(p) {
    yaw = p.yaw
    pitch = p.pitch
    swayX = swayY = 0
    seq = Math.max(seq, p.lastSeq ?? 0)
  }
  function sample(send = false) {
    const focus = active()
    const input = {
      type: 'input', seq, yaw, pitch, focus,
      forward: key('KeyW') - key('KeyS'), strafe: key('KeyD') - key('KeyA'),
      crouch: !!(key('KeyC') || key('ControlLeft') || key('ControlRight')),
      walk: !!(key('ShiftLeft') || key('ShiftRight')), interact: !!key('KeyE'),
      jump: jump || !!key('Space'), slot: swap, reload, fire: fire || tap, aim
    }
    if (send) {
      input.seq = ++seq
      tap = jump = reload = false
      swap = 0
    }
    return input
  }
  function step(dt) {
    if (active()) {
      yaw += (key('ArrowLeft') - key('ArrowRight')) * dt * 1.88
      pitch = clamp(pitch + (key('ArrowUp') - key('ArrowDown')) * dt * 1.34, -1.54, 1.54)
    }
    const look = { x: swayX, y: swayY }
    swayX = swayY = 0
    return look
  }
  return {
    lock, release, clear, sample, orient, step, locked,
    sensitivity: value => { sensitivity = value },
    focusScale: value => { focusScale = value }
  }
}
