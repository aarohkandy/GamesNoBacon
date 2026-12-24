const down = new Set()
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const controls = new Set(['KeyF', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyB', 'KeyE', 'KeyC',
  'Digit1', 'Digit2', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
  'Space', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function createInput(canvas, ui, { pause, spectate, pulse, hasMatch, motion, current }) {
  let fire = false, aim = false, tap = false, jump = false, swap = 0, reload = false
  let sensitivity = 1, yaw = 0, pitch = 0, swayX = 0, swayY = 0, seq = 0
  let requested = false
  const key = k => Number(down.has(k))
  const locked = () => document.pointerLockElement === canvas
  const active = () => hasMatch() && !ui.blocked
  function clear() {
    down.clear()
    fire = aim = tap = jump = reload = false
    swap = 0
    ui.showScores(false)
  }
  function release() {
    requested = false
    clear()
    if (locked()) document.exitPointerLock()
  }
  async function lock() {
    if (locked() || requested || motion.enabled) return
    requested = true
    try {
      await canvas.requestPointerLock()
    } catch (err) {
      if (hasMatch() && !ui.blocked) ui.notify('Click the arena to capture your mouse.')
      if (err.name !== 'NotAllowedError' && err.name !== 'SecurityError') console.warn('Mouse capture:', err)
    } finally {
      requested = false
    }
  }
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && active()) pause()
  })
  window.addEventListener('blur', () => {
    if (active()) pause()
    clear()
  })
  document.addEventListener('contextmenu', e => { if (active()) e.preventDefault() })
  document.addEventListener('mousemove', e => {
    if (!locked() || !active()) return
    const scale = sensitivity * .00208 * (aim ? .59 : 1)
    const dx = e.movementX * scale, dy = e.movementY * scale
    yaw -= dx
    pitch = clamp(pitch - dy, -1.54, 1.54)
    swayX += dx
    swayY += dy
  })
  canvas.addEventListener('mousedown', e => {
    if (!active()) return
    if (!locked() && !motion.enabled) { lock(); return }
    if (e.button === 0) {
      if (spectate()) return
      fire = tap = true
    } else if (e.button === 2) aim = true
    pulse()
  })
  document.addEventListener('mouseup', e => {
    if (e.button === 0) fire = false
    if (e.button === 2) aim = false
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
    if (e.code === 'KeyR') reload = true
    if (e.code === 'Space') jump = true
    if (e.code === 'KeyF') {
      if(spectate())return
      tap=true
    }
    pulse()
  })
  document.addEventListener('keyup', e => {
    down.delete(e.code)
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
    lock, release, clear, sample, orient, step, locked,
    sensitivity: value => { sensitivity = value }
  }
}
