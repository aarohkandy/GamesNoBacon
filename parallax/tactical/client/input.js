const down = new Set()
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const heldControls = new Set(['KeyF', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyC',
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space'])
const controls = new Set([...heldControls, 'KeyY', 'KeyR', 'KeyB', 'Digit1', 'Digit2',
  'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function createInput(canvas, ui, { pause, spectate, pulse, hasMatch, motion, current }) {
  let wave = false, fire = false, aim = false, tap = false, jump = false, swap = 0, reload = false
  let sensitivity = 1, yaw = 0, pitch = 0, swayX = 0, swayY = 0, seq = 0
  let requested = false, denied = false, dragX = 0, dragY = 0
  const key = k => Number(down.has(k))
  const locked = () => document.pointerLockElement === canvas
  const dragMode = () => denied || typeof canvas.requestPointerLock !== 'function'
  const dragging = () => (fire || aim) && !motion.enabled && dragMode()
  const mouseHint = () => dragMode()
    ? 'Drag to look. Left click fires. Right click aims.'
    : 'Click the arena to capture your mouse.'
  const active = () => hasMatch() && !ui.blocked
  ui.setDragMode?.(dragMode())
  function clear() {
    down.clear()
    wave = fire = aim = tap = jump = reload = false
    swap = 0
    ui.showScores(false)
  }
  function release() {
    requested = false
    clear()
    if (locked()) document.exitPointerLock()
  }
  function lockFailed() {
    if (!requested || locked()) return
    requested = false
    denied = true
    ui.setDragMode?.(true)
    if (active() && !motion.enabled) ui.notify(mouseHint())
  }
  async function lock() {
    if (locked() || requested || motion.enabled || typeof canvas.requestPointerLock !== 'function') return
    requested = true
    denied = false
    try {
      await canvas.requestPointerLock()
    } catch {
      lockFailed()
    }
  }
  // Older engines report success or failure only through document events.
  document.addEventListener('pointerlockerror', lockFailed)
  document.addEventListener('pointerlockchange', () => {
    requested = false
    if (locked()) {
      denied = false
      ui.setDragMode?.(false)
    }
    else if (active()) pause()
  })
  window.addEventListener('blur', () => {
    if (active()) pause()
    clear()
  })
  document.addEventListener('contextmenu', e => { if (active()) e.preventDefault() })
  document.addEventListener('mouseleave', () => {
    // A button released outside an embedded view may never send mouseup.
    if (locked() || !dragging()) return
    fire = aim = false
    if (active()) pulse()
  })
  document.addEventListener('mousemove', e => {
    if (!active()) return
    let mx = e.movementX, my = e.movementY
    if (!locked()) {
      if (!dragging()) return
      // Embedded views may omit relative movement on an uncaptured drag.
      mx = e.clientX - dragX || mx || 0
      my = e.clientY - dragY || my || 0
      dragX = e.clientX
      dragY = e.clientY
    }
    const scale = sensitivity * .00208 * (aim ? .59 : 1)
    const dx = mx * scale, dy = my * scale
    yaw -= dx
    pitch = clamp(pitch - dy, -1.54, 1.54)
    swayX += dx
    swayY += dy
  })
  canvas.addEventListener('mousedown', e => {
    if (!active()) return
    if (!locked() && !motion.enabled && !dragMode()) { lock(); return }
    if (e.button === 0) {
      if (spectate()) return
      fire = tap = true
    } else if (e.button === 2) aim = true
    dragX = e.clientX
    dragY = e.clientY
    pulse()
  })
  document.addEventListener('mouseup', e => {
    if (e.button === 0 && fire) fire = false
    else if (e.button === 2 && aim) aim = false
    else return
    if (active()) pulse()
  })
  document.addEventListener('keydown', e => {
    if (!hasMatch() || !controls.has(e.code) || e.metaKey || e.altKey) return
    if (motion.recovering && e.code !== 'Escape') return
    if (e.code === 'Tab' && !ui.blocked) { e.preventDefault(); ui.showScores(true); return }
    if (e.repeat) return
    if (e.code === 'Escape') {
      if (ui.buyOpen) ui.toggleBuy()
      else if (active()) pause()
      return
    }
    if (e.code === 'KeyB' && (active() || ui.buyOpen)) {
      e.preventDefault()
      ui.toggleBuy()
      if (ui.buyOpen) { release(); pulse() }
      return
    }
    if (!active()) return
    e.preventDefault()
    down.add(e.code)
    if (e.code === 'Digit1') swap = 1
    if (e.code === 'Digit2') swap = 2
    if (e.code === 'KeyY') wave = true
    if (e.code === 'KeyR') reload = true
    if (e.code === 'Space') jump = true
    if (e.code === 'KeyF') {
      if(spectate())return
      tap=true
    }
    pulse()
  })
  document.addEventListener('keyup', e => {
    // The host keeps simulating during slow frames. Send the remaining held
    // controls now so a released trigger or objective cannot run until redraw.
    if (down.delete(e.code) && heldControls.has(e.code) && active()) pulse()
    if (e.code === 'Tab') ui.showScores(false)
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
      jump: jump || !!key('Space'), slot: swap, reload, fire: fire || tap || !!key('KeyF'), aim
    }
    if (send) {
      if(wave){input.wave=true;wave=false}
      input.seq = ++seq
      tap = jump = reload = false
      swap = 0
    }
    return motion.apply(input,send,current())
  }
  function step(dt,steering) {
    if (active()) {
      yaw += steering.yaw + (key('ArrowLeft') - key('ArrowRight')) * dt * 1.88
      pitch = clamp(pitch + steering.pitch + (key('ArrowUp') - key('ArrowDown')) * dt * 1.34, -1.54, 1.54)
    }
    const look = { x: swayX, y: swayY }
    swayX = swayY = 0
    return look
  }
  return {
    lock, release, clear, sample, orient, step, locked, mouseHint,
    get angles() { return {yaw,pitch} },
    sensitivity: value => { sensitivity = value }
  }
}
