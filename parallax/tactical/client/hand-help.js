// Plain help while playing: when the room is dark, the camera slow or the hands out of the picture, one
// short line says what to do. It goes as soon as that is put right. createAdvice() is the rules alone.

const AFTER = 900 // a problem has to last this long before it is worth a word

/** advise({ luma, fps, light, turned, teach }, t) -> the line to show, or ''. teach: there is somebody to shoot and
 *  the player has not yet let the light go by resting a hand on them. */
export function createAdvice() {
  let pending = '', since = 0, slowSince = -1
  return function advise({ luma = 255, fps = 30, light, turned = false, teach = false, span = null }, t) {
    if (fps >= 14) slowSince = -1
    else if (slowSince < 0) slowSince = t
    let line = ''
    // where the hands are in the camera's picture (without the follow zoom that is where they are drawn too)
    const hands = light ? [light.left, light.right].filter(h => h.present && h.at).map(h => ({ ...h, at: h.cam ?? h.at })) : []
    if (luma < 45) line = 'Come closer to the light. A lamp in front of you helps, and the mouse works too.'
    else if (slowSince >= 0 && t - slowSince > 3000) line = 'The camera is slow. A brighter room helps it, and the mouse works too.'
    else if (light && light.lostMs > 2500) line = span !== null && span < .17 ? 'Come a little closer to the camera.' : 'I cannot see your hands. Lift them to your chest, facing the camera.'
    else if (turned) line = 'Turn your palm to the camera, not sideways.'
    else {
      for (const { at } of hands) {
        if (at.x < .05 || at.x > .95 || at.y < .06 || at.y > .94) line = 'Keep your hand inside the picture.'
        else if (at.size < .038) line = 'Come a little closer to the camera.'
        else if (at.size > .32) line = 'Move your hand back a little.'
      }
      if (!line && teach && hands.some(h => h.open > .8 && !h.charge && !h.lock)) line = 'Rest your open hand on them and hold still. The light goes by itself.'
    }
    if (line !== pending) {
      pending = line
      since = t
    }
    return line && t - since >= AFTER ? line : ''
  }
}

/** Lock and go: a ring closes on whatever a resting hand is about to light, and says what to do. Its own thing, not
 *  part of createHelp(): the game runs the camera without that and must still show the ring. */
export function createRings(root = document.body) {
  const NS = 'http://www.w3.org/2000/svg'
  const el = (name, attrs) => {
    const node = document.createElementNS(NS, name)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
    return node
  }
  let taught = false
  const rings = ['left', 'right'].map(side => {
    const ring = document.createElement('div')
    ring.className = 'lock-ring'
    ring.style.cssText = 'position:fixed;z-index:59;width:220px;height:220px;margin:-110px 0 0 -110px;pointer-events:none;display:none'
    const svg = el('svg', { viewBox: '-110 -110 220 220', width: 220, height: 220 })
    // a dark edge under a pale line, so it reads on white fog and on a black wall alike
    const under = el('circle', { fill: 'none', stroke: '#0a0806', 'stroke-width': 7, 'stroke-opacity': .45 })
    const arc = el('circle', { fill: 'none', stroke: '#ffe6c4', 'stroke-width': 3.5, 'stroke-linecap': 'round', transform: 'rotate(-90)' })
    svg.append(under, arc)
    const word = document.createElement('b')
    word.style.cssText = 'position:absolute;top:208px;left:50%;transform:translateX(-50%);white-space:nowrap;color:#eee8da;font:600 clamp(18px,1.6vw,30px)/1.3 Space,system-ui,sans-serif;text-shadow:0 0 6px #05070b,0 0 3px #05070b'
    word.textContent = 'Hold still. Close your hand to wait.'
    ring.append(svg, word)
    root.append(ring)
    const draw = (radius, p, alpha) => {
      const round = 2 * Math.PI * radius
      for (const circle of [under, arc]) {
        circle.setAttribute('r', String(radius))
        circle.setAttribute('stroke-dasharray', `${round * p} ${round}`)
      }
      ring.style.opacity = String(alpha)
    }
    return { side, ring, word, draw, last: 0, shut: 0 }
  })
  const hide = () => { for (const one of rings) { one.ring.style.display = 'none'; one.last = one.shut = 0 } }
  let stale = /** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined)
  return {
    hide,
    /** Once a drawn frame. The aim is relative to the view (72 degrees up and down, as the walking camera). */
    show(light) {
      // a paused game stops calling: the ring must not stay on top of the menu
      clearTimeout(stale)
      stale = setTimeout(hide, 300)
      const tall = Math.tan(36 * Math.PI / 180), now = performance.now()
      for (const one of rings) {
        const { side, ring, word } = one, lock = light[side].lock
        if (lock) {
          const { yaw, pitch } = lock.aim, p = Math.min(1, lock.p)
          ring.style.display = 'block'
          ring.style.left = `${(Math.tan(yaw) / (tall * innerWidth / innerHeight) + 1) * 50}%`
          ring.style.top = `${(1 - Math.tan(pitch) / (Math.cos(yaw) * tall)) * 50}%`
          word.style.display = taught ? 'none' : 'block'
          // it closes on them as it fills: wide and faint at first, small and whole as the light goes
          one.draw(96 - 56 * p * p, Math.max(.04, p), Math.min(1, .55 + p))
          one.last = p
          one.shut = 0
          continue
        }
        // gone when nearly full: it went. The ring snaps shut on them and is gone.
        if (one.last > .8) { one.shut = now; one.last = 0; taught = true }
        const gone = one.shut ? (now - one.shut) / 100 : 1
        one.last = 0
        word.style.display = 'none'
        ring.style.display = gone < 1 ? 'block' : 'none'
        if (gone < 1) one.draw(40 - 22 * gone, 1, 1 - gone * gone)
      }
    },
    dispose() { clearTimeout(stale); for (const { ring } of rings) ring.remove() }
  }
}

/** The line on screen. tick() once a drawn frame; hide() when the camera is not in charge. */
export function createHelp(video, root = document.body) {
  const advise = createAdvice()
  const note = document.createElement('div')
  note.id = 'hand-help'
  note.setAttribute('role', 'status')
  note.style.cssText = 'position:fixed;left:50%;bottom:7%;transform:translateX(-50%);z-index:60;max-width:min(88vw,640px);' +
    'padding:10px 18px;background:#05070bd0;border-left:2px solid #e8a35c;color:#eee8da;font:500 16px/1.4 Space,system-ui,sans-serif;' +
    'text-align:center;pointer-events:none;opacity:0;transition:opacity .35s'
  root.append(note)
  const probe = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }).getContext('2d', { willReadFrequently: true })
  let luma = 255, looked = 0, turnedUntil = 0
  return {
    /** A fist was lost: most often it turned edge-on. */
    fizzled(t) { turnedUntil = t + 2500 },
    tick(light, fps, t, teach, span) {
      if (t - looked > 900 && video.videoWidth) {
        looked = t
        probe.drawImage(video, 0, 0, 32, 24)
        const pixels = probe.getImageData(0, 0, 32, 24).data
        let sum = 0
        for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07
        luma = sum / 768
      }
      const line = advise({ luma, fps, light, turned: t < turnedUntil, teach, span }, t)
      if (line && note.textContent !== line) note.textContent = line
      note.style.opacity = line ? '1' : '0'
    },
    hide() { note.style.opacity = '0' },
    dispose() { note.remove() }
  }
}
