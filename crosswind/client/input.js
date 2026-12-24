const down = new Set()
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyB', 'KeyQ', 'KeyZ', 'KeyX', 'KeyM', 'KeyE', 'KeyF', 'KeyC',
  'Digit1', 'Digit2', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
  'Enter', 'NumpadEnter', 'Space', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function createInput(canvas, ui, { pause, resume, spectate, pulse, begin, fastForward, kit, call, changeMatch, hasMatch }) {
  let fire = false, aim = false, tap = false, jump = false, swap = 0, reload = false
  let sensitivity = 1, focusScale = 1, yaw = 0, pitch = 0, swayX = 0, swayY = 0, seq = 0
  let requested = false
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
  async function lock() {
    if (locked() || requested) return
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
    const scale = sensitivity * .00208 * focusScale
    const dx = e.movementX * scale, dy = e.movementY * scale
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
    if (!hasMatch() || !controls.has(e.code) || e.metaKey || e.altKey) return
    if (e.code === 'Tab' && !ui.blocked) { e.preventDefault(); ui.showScores(true); return }
    if (e.repeat) return
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && active()) {
      e.preventDefault()
      begin()
      return
    }
    if (e.code === 'Escape') {
      if (ui.buyOpen) ui.toggleBuy()
      else if (active()) pause()
      else resume()
      return
    }
    if (e.code === 'KeyB' && (active() || ui.buyOpen)) {
      e.preventDefault()
      ui.toggleBuy()
      if (ui.buyOpen) { release(); pulse() }
      return
    }
    // With the stores open the quick kit still buys: it is what the prompt just offered.
    if (e.code === 'KeyQ' && ui.buyOpen) {
      e.preventDefault()
      kit()
      return
    }
    if (!active()) return
    e.preventDefault()
    down.add(e.code)
    if (e.code === 'KeyF') fastForward(true)
    if (e.code === 'KeyQ') kit()
    if (e.code === 'KeyM') changeMatch()
    if (e.code === 'KeyZ' || e.code === 'KeyX') call(e.code === 'KeyZ' ? 'A' : 'B')
    if (e.code === 'Digit1') swap = 1
    if (e.code === 'Digit2') swap = 2
    if (e.code === 'KeyR') reload = true
    if (e.code === 'Space') jump = true
    pulse()
  })
  document.addEventListener('keyup', e => {
    if (e.code === 'KeyF' && down.has(e.code)) fastForward(false)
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
