// Plain help while playing: when the room is dark, the camera slow or the hands out of the picture, one
// short line says what to do. It goes as soon as that is put right. createAdvice() is the rules alone.

const AFTER = 900 // a problem has to last this long before it is worth a word

/** advise({ luma, fps, light, turned }, t) -> the line to show, or ''. */
export function createAdvice() {
  let pending = '', since = 0, slowSince = -1
  return function advise({ luma = 255, fps = 30, light, turned = false }, t) {
    if (fps >= 14) slowSince = -1
    else if (slowSince < 0) slowSince = t
    let line = ''
    const hands = light ? [light.left, light.right].filter(h => h.present && h.at) : []
    if (luma < 45) line = 'Come closer to the light. A lamp in front of you helps, and the mouse works too.'
    else if (slowSince >= 0 && t - slowSince > 3000) line = 'The camera is slow. A brighter room helps it, and the mouse works too.'
    else if (light && light.lostMs > 2500) line = 'I cannot see your hands. Lift them to your chest, an arm’s length back.'
    else if (turned) line = 'Turn your palm to the camera, not sideways.'
    else {
      for (const { at } of hands) {
        if (at.x < .05 || at.x > .95 || at.y < .06 || at.y > .94) line = 'Keep your hand inside the picture.'
        else if (at.size < .07) line = 'Come a little closer to the camera.'
        else if (at.size > .32) line = 'Move your hand back a little.'
      }
    }
    if (line !== pending) {
      pending = line
      since = t
    }
    return line && t - since >= AFTER ? line : ''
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
    tick(light, fps, t) {
      if (t - looked > 900 && video.videoWidth) {
        looked = t
        probe.drawImage(video, 0, 0, 32, 24)
        const pixels = probe.getImageData(0, 0, 32, 24).data
        let sum = 0
        for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07
        luma = sum / 768
      }
      const line = advise({ luma, fps, light, turned: t < turnedUntil }, t)
      if (line && note.textContent !== line) note.textContent = line
      note.style.opacity = line ? '1' : '0'
    },
    hide() { note.style.opacity = '0' },
    dispose() { note.remove() }
  }
}
