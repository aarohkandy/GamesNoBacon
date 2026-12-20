const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
const crouchKeys = ['KeyC', 'ControlLeft', 'ControlRight']
const walkKeys = ['ShiftLeft', 'ShiftRight']
const heldKeys = [['KeyW'], ['KeyA'], ['KeyS'], ['KeyD'], ['KeyE'], ['Space'], crouchKeys, walkKeys]
const controls = new Set([...heldKeys.flat(), 'KeyR', 'KeyB', 'KeyQ', 'KeyZ', 'KeyX', 'KeyM', 'KeyF',
  'Digit1', 'Digit2', 'Enter', 'NumpadEnter', 'Tab', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export function createInput(canvas, ui, { pause, resume, spectate, pulse, begin, fastForward, kit, call, changeMatch, hasMatch }) {
  const down = new Set()
  let fire = false, aim = false, tap = false, jump = false, swap = 0, reload = false
  let sensitivity = 1, focusScale = 1, yaw = 0, pitch = 0, swayX = 0, swayY = 0, seq = 0
  let requested = false, fallback = false, drag = null
  const key = k => Number(down.has(k))
  const locked = () => document.pointerLockElement === canvas
  const dragMode = () => fallback || typeof canvas.requestPointerLock !== 'function'
  const active = () => hasMatch() && !ui.blocked
  function clear() {
    if (down.has('KeyF')) fastForward(false)
    down.clear()
    fire = aim = tap = jump = reload = false
    drag = null
    focusScale = 1
    swap = 0
    ui.showScores(false)
  }
  function release() {
    requested = false
    clear()
    if (locked()) document.exitPointerLock()
  }
  function mouseHint() {
    if (active() && !locked() && !requested) {
      ui.notify?.(dragMode() ? 'Drag to turn or use the arrow keys.' : 'Click the arena to capture your mouse.')
    }
  }
  function captureFailed() {
    if (locked() || fallback) return
    requested = false
    fallback = true
    mouseHint()
  }
  async function lock() {
    if (locked() || requested || dragMode()) return
    requested = true
    try {
      const pending = canvas.requestPointerLock()
      await pending
      // A void-returning host may report success later or do nothing at all.
      // Accept drags in the meantime without prompting over a pending grant.
      if (!locked() && !pending) fallback = true
      else if (!locked()) captureFailed()
    } catch {
      captureFailed()
    } finally {
      requested = false
    }
  }
  // Older hosts signal denial by event alone. Others also reject the promise.
  document.addEventListener('pointerlockerror', captureFailed)
  document.addEventListener('pointerlockchange', () => {
    if (locked()) {
      fallback = false
      drag = null
    } else if (!dragMode() && active()) pause()
  })
  window.addEventListener('blur', () => {
    if (active()) pause()
    clear()
  })
  document.addEventListener('contextmenu', e => { if (active()) e.preventDefault() })
  function releaseButtons(left, right) {
    if (!(left && fire) && !(right && aim)) return
    if (left) fire = false
    if (right) aim = false
    if (!fire && !aim) drag = null
    if (active()) pulse()
  }
  function cancelDrag() {
    if (drag) releaseButtons(true, true)
  }
  const mouseUp = e => releaseButtons(e.button === 0, e.button === 2)
  document.addEventListener('mouseup', mouseUp)
  window.addEventListener('mouseup', mouseUp)
  canvas.addEventListener('mouseleave', cancelDrag)
  document.addEventListener('pointercancel', cancelDrag)
  document.addEventListener('mousemove', e => {
    if (!active()) return
    let x = e.movementX, y = e.movementY
    if (!locked()) {
      if (!drag) return
      // A release outside a web view can skip mouseup. Reconcile the buttons
      // before applying another delta and use viewport coordinates for drags.
      if (typeof e.buttons === 'number') releaseButtons(!(e.buttons & 1), !(e.buttons & 2))
      if (!drag) return
      x = e.clientX - drag.x
      y = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
    }
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    const scale = sensitivity * .00208 * focusScale
    const dx = x * scale, dy = y * scale
    yaw -= dx
    pitch = clamp(pitch - dy, -1.54, 1.54)
    swayX += dx
    swayY += dy
  })
  canvas.addEventListener('mousedown', e => {
    if (!active()) return
    if (!locked() && !dragMode()) { lock(); return }
    if (e.button === 0) {
      if (spectate()) return
      fire = tap = true
    } else if (e.button === 2) aim = true
    else return
    if (!locked()) {
      e.preventDefault()
      drag = { x: e.clientX, y: e.clientY }
    }
    pulse()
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
    if (e.code === 'Tab') ui.showScores(false)
    if (!down.delete(e.code)) return
    if (e.code === 'KeyF') fastForward(false)
    // A server tick can land before the next render. Release each held
    // action immediately, unless another key still holds the same action.
    const keys = heldKeys.find(group => group.includes(e.code))
    if (keys && !keys.some(key) && active()) pulse()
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
      crouch: crouchKeys.some(key), walk: walkKeys.some(key), interact: !!key('KeyE'),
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
    lock, release, clear, sample, orient, step, locked, mouseHint,
    sensitivity: value => { sensitivity = value },
    focusScale: value => { focusScale = value }
  }
}
