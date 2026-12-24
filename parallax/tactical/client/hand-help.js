// Plain help while playing: when the room is dark, the camera slow or the hands out of the picture, one
// short line says what to do. It goes as soon as that is put right. createAdvice() is the rules alone.

// ONE LANGUAGE for the controls. Every act has one short sentence for hands in front of the camera, one for the
// mouse, and one small drawing of each. Each says what to do and what for, to somebody who has never played; the
// drawing shows the gesture, so no line names one. Nothing else in the game words a control: campaign.js and plays/
// ask for an act, ui.js draws it beside the line. Camera lines never name a button or a key; mouse lines never a hand.
/** @type {Record<string, [string, string, string, string]>} act -> [camera, mouse, hand drawing, mouse drawing] */
export const ACTS = {
  // the camera check and the practice page
  raise: ['Show your open hand.', 'Move the mouse.', 'open', 'move'],
  onLamp: ['Hold your hand on the lantern.', 'Click on the lamp.', 'rest', 'left click'],
  // the night
  hello: ['Lift your hand so Iri can see you.', 'Move the mouse so Iri can see you.', 'open', 'move'],
  lock: ['Keep your hand still to send light.', 'Click to send your light.', 'rest', 'left click'],
  atThem: ['Hold your palm at scared neighbours to calm them.', 'Click on scared neighbours to calm them.', 'throw', 'left click'],
  protect: ['Show your hand to stop the crowbar.', 'Click the crowbar before it reaches them.', 'throw', 'left click'],
  guard: ['Show your hand to save the lanterns.', 'Click on them to save the lanterns.', 'throw', 'left click'],
  longer: ['Too weak: keep your hand there longer.', 'Too weak: hold the button longer.', 'rest', 'left'],
  shield: ['Raise both hands to block the lamp.', 'Hold the right button to block the lamp.', 'block', 'right'],
  glass: ['Raise both hands to save the glass.', 'Hold the right button to save the glass.', 'block', 'right'],
  give: ['Hold your hand out to warm them.', 'Press E to warm them.', 'rest', 'E'],
  givePia: ['Hold your hand out to light her tin.', 'Press E to light her tin.', 'rest', 'E'],
  join: ['Close both hands to gather one big light.', 'Hold button and Space for one big light.', 'fist', 'left Space'],
  both: ['Open both hands to stop all three.', 'Let go to stop all three.', 'throw', 'click'],
  lamp: ['Hold up both hands. Longer wakes more windows.', 'Hold button and Space. Longer wakes more windows.', 'block', 'left Space'],
  lampKeep: ['Keep your hands up to wake every window.', 'Keep holding to wake every window.', 'block', 'left Space'],
  search: ['Move your hand to see in the dark.', 'Move the mouse to see in the dark.', 'open', 'move'],
  warm: ['Hold your hand on her to warm her.', 'Keep clicking on her to warm her.', 'rest', 'left click'],
  bring: ['Hold your hand on them to call them.', 'Hold the button on them to call them.', 'rest', 'left'],
  keep: ['Keep your hand there, they are coming.', 'Keep holding the button, they are coming.', 'rest', 'left'],
  slowly: ['Move your hand slowly or they hide.', 'Move the mouse slowly or they hide.', 'open', 'move'],
  answer: ['Guide him in: show your hand to his lamps.', 'Guide him in: click the lamps he blinks.', 'throw', 'left click'],
  choose: ['Hold your palm at one.', 'Click on one.', 'rest', 'left click'],
  turbine: ['Start the turbine: show each blade your hand.', 'Start the turbine: click each passing blade.', 'throw', 'left click'],
  sleeper: ['Hold your hand on a sleeper to warm them.', 'Click on a sleeper to warm them.', 'rest', 'left click'],
  stay: ['Lower your hand to stay, raise it to go.', 'Wait to stay with Lio, or click to go.', 'throw', 'left click'],
  catchLamps: ['Reach for their lamps to light the lane.', 'Click their lamps to light the lane.', 'rest', 'left'],
  atIt: ['Light the road: show a lamp your hand.', 'Light the road: click on a dark lamp.', 'throw', 'left click'],
  ferry: ['Hold your hand up to light the road.', 'Hold the left button to light the road.', 'rest', 'left'],
  // each place's own lamp
  pilot: ['Hold your hand up to relight the foundry.', 'Keep clicking the lamp to relight the foundry.', 'throw', 'left click'],
  read: ['Hold your hand on the lamp for Neri.', 'Click the lamp so Neri can read.', 'throw', 'left click'],
  thrice: ['Hold your hand on the lamp to light it.', 'Click the lamp three times to light it.', 'throw', 'left click'],
  band: ['Hold your palm at a musician. Raise it: louder.', 'Hold on a musician. Move up: louder.', 'rest', 'left'],
  // Port Meridian's gangway, and the line when nobody has pushed for a while
  push: ['Push the gangway down with both palms.', 'Hold both buttons to push the gangway down.', 'push', 'left right'],
  pushHelp: ['Show both palms flat and push them forward.', 'Keep the left and right buttons held down.', 'push', 'left right'],
  // Needle Lane's wet sheets (plays/sheets.js)
  sheet: ['Hold your palm out. Blow the sheet aside.', 'Hold the button to blow the sheet aside.', 'palm', 'left'],
  sheetHelp: ['Keep a flat palm toward the sheet.', 'Keep the left button held down.', 'palm', 'left'],
  catch: ['Reach for her lamp before it breaks.', 'Click her lamp before it breaks.', 'rest', 'left'],
  lamps: ['Hold your hand on each lamp in turn.', 'Hold the button on each lamp in turn.', 'rest', 'left']
}
/** The line for an act. */
export const words = (act, camera) => ACTS[act][camera ? 0 : 1]
/** What is missing, in one plain sentence, once a lesson step has waited too long (hand-show.js).
 *  seen: a hand is in the picture now. both: two are. open: it reads open. dark: the picture is too dark. */
export function missing(act, { seen = false, both = false, open = true, dark = false } = {}) {
  if (dark) return DARK
  if (act === 'shield') return !seen ? "I can't see your hands. Lift them up." : !both ? 'I need both hands up.' : 'Higher. In front of your face.'
  if (!seen) return "I can't see your hand. Lift it up."
  if (act === 'raise') return 'Hold it up and still.'
  if (!open) return 'Open your fingers wide.'
  if (act === 'give') return 'Hold it out toward her.'
  return act === 'atThem' ? 'Point your hand at them.' : 'Move your hand onto the little lantern.'
}
export const DARK = "It's dark. Turn on a room light."
/** The act a line on screen belongs to, or '' when it is not a control instruction. */
export const actOf = text => Object.keys(ACTS).find(act => ACTS[act][0] === text || ACTS[act][1] === text) || ''

// fingers wide apart
export const OPEN = 'M17 58c-2-6-9-10-13-18-2-4 3-6 5-3l5 5-4-24c-1-5 5-6 6-1l4 18V9c0-5 6-5 6 0v25l5-21c1-5 7-4 6 1l-4 23 7-11c3-4 8-1 5 3L34 46c0 7-3 9-4 12Z'
// four knuckles and the thumb laid across them
const FIST = 'M8 40V24a4 4 0 0 1 8 0v8-12a4 4 0 0 1 8 0v12-13a4 4 0 0 1 8 0v13-10a4 4 0 0 1 8 0v20c0 10-6 16-15 16S8 50 8 40Zm0-3h17a5 5 0 0 1 0 10h-8'
// a flat hand, fingers together, upright
const PALM = 'M15 58c-3-6-4-10-8-18-2-4 2-6 5-3l3 4V12c0-4 6-4 6 0V8c0-4 6-4 6 0v2c0-4 6-4 6 0v6c0-4 6-4 6 0v30c0 7-3 9-5 12Z M21 12v20 M27 10v22 M33 16v17'
const RAYS = 'M4 8l5 5M24 1v6M44 8l-5 5'
// two flat hands, one each side of the face
const BLOCK = `<path d="${PALM}"/><path d="${PALM}" transform="translate(90 0) scale(-1 1)"/><circle cx="45" cy="30" r="9" stroke-dasharray="3 4"/>`
/** The small picture that goes beside an act's line: a drawn hand, or a drawn mouse. */
export function picture(act, camera) {
  const [, , hand, mouse] = ACTS[act]
  const path = d => `<path d="${d}"/>`
  if (camera) {
    let inside = path(hand === 'fist' || hand === 'two' ? FIST : hand === 'palm' ? PALM : OPEN), box = '0 0 48 62'
    if (hand === 'block') inside = BLOCK, box = '0 0 90 62'
    // two palms forward, pressing something down
    if (hand === 'push') inside = `<path d="${PALM}"/><path d="${PALM}" transform="translate(108 0) scale(-1 1)"/><path d="M54 14v36M45 40l9 11 9-11" stroke-width="4"/>`, box = '0 0 108 62'
    if (hand === 'two') inside += `<g transform="translate(90 0) scale(-1 1)">${path(FIST)}</g>`, box = '0 0 90 62'
    if (hand === 'throw') inside = `<g transform="translate(0 8)">${inside}</g>` + path(RAYS), box = '0 0 48 70'
    // slowly: the fingers coming apart, drawn as three small steps beside the hand
    if (hand === 'slow') inside += path('M45 30h4M50 30h4M55 30h4'), box = '0 0 62 62'
    if (hand === 'rest') inside += '<circle cx="27" cy="34" r="31" stroke-dasharray="7 6"/>', box = '-6 1 66 66'
    return `<svg viewBox="${box}" aria-hidden="true" fill="none" stroke="#ffb765" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${inside}</svg>`
  }
  const has = word => mouse.split(' ').includes(word)
  const key = has('E') ? 'E' : has('Space') ? 'Space' : ''
  const lit = side => has(side) ? '#ffb765' : 'none'
  // E and Space are keys: a key alone is drawn without a mouse.
  const body = mouse !== 'E' && mouse !== 'Space'
  const left = body ? `<path d="M22 4C11 4 5 11 5 24H22Z" fill="${lit('left')}"/><path d="M22 4c11 0 17 7 17 20H22Z" fill="${lit('right')}"/><path d="M5 24v17c0 11 7 17 17 17s17-6 17-17V24"/>` +
    (has('move') ? '<path d="M-6 31h6M-6 31l4-4M-6 31l4 4M50 31h-6M50 31l-4-4M50 31l-4 4"/>' : '') : ''
  const rays = has('click') ? '<path d="M0 6l5 4M10-5l2 7M-4 18h6" stroke="#ffb765"/>' : ''
  const at = body ? 50 : 2, wide = key === 'E' ? 38 : 52, high = body ? 24 : 36, y = body ? 34 : 16
  const cap = key ? `<rect x="${at}" y="${y}" width="${wide}" height="${high}" rx="5" fill="#ffb765" stroke="none"/><text x="${at + wide / 2}" y="${y + high / 2 + 6}" text-anchor="middle" font-size="${key === 'E' ? 20 : 14}" font-weight="700" fill="#111319" stroke="none">${key}</text>` : ''
  const from = has('click') || has('move') ? -8 : 0, to = key ? at + wide + 2 : has('move') ? 52 : 44
  return `<svg viewBox="${from} -7 ${to - from} 70" aria-hidden="true" fill="none" stroke="#f4efe3" stroke-width="2.4" stroke-linecap="round">${left}${rays}${cap}</svg>`
}

/** Nobody is trapped: seconds on one asked step before the game says how to help, and before it does the step
 *  itself. Held by the camera check (camera-check.js) and the first night (campaign.js). */
export const HELP_AT = 12, GO_AT = 25
export const HELP_DARK = 'Turn on a lamp near you, or use the mouse.'
export const HELP_LIT = 'Lift your hand up, or use the mouse.'

/** The page as a lamp on the player's face while a step is not working, and the pointer shown again while the
 *  mouse is being used beside the camera. Does nothing without a page (tests). */
export function createHelpLamp(doc = globalThis.document) {
  if (!doc) return { show() {}, mouse() {}, line() {}, dispose() {} }
  const sheet = doc.createElement('style')
  // under the night's words, which move in to sit inside it (as camera-light.js's softer frame does)
  sheet.textContent = `#help-lamp{position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;transition:opacity 1s;box-shadow:inset 0 0 3vmin 7.5vmin #fff3e0,inset 0 0 6vmin 10.5vmin rgb(255 228 196 / .55)}
body.help-lamp #help-lamp{opacity:1;transition-duration:1.5s}
body.help-lamp :is(#goal,#score-note){margin:9.5vmin 0 0 9.5vmin;background:rgb(4 6 11 / .86);padding-top:.4em;padding-bottom:.4em;padding-right:.8em}
body.help-lamp #captions{bottom:calc(9.5vmin + 2vh)}
body.help-lamp #cam-mirror{margin:0 0 9.5vmin 9.5vmin}
body.help-line #cam-mirror:not(.away) .why{display:none}
body.mouse-beside #reticle[hidden]{display:block}`
  const frame = doc.createElement('div')
  frame.id = 'help-lamp'
  frame.setAttribute('aria-hidden', 'true')
  doc.head.append(sheet)
  doc.body.append(frame)
  return {
    show(on) { doc.body.classList.toggle('help-lamp', on) },
    mouse(on) { doc.body.classList.toggle('mouse-beside', on) },
    // (while the one help line stands, the corner picture says nothing of its own)
    line(on) { doc.body.classList.toggle('help-line', on) },
    dispose() {
      doc.body.classList.remove('help-lamp', 'mouse-beside', 'help-line')
      frame.remove()
      sheet.remove()
    }
  }
}

const AFTER = 900 // a problem has to last this long before it is worth a word

/** advise({ luma, fps, light, turned }, t) -> the line to show, or ''. Camera trouble only: what to do in the game
 *  is campaign.js's one line, so nothing here may word a control. */
export function createAdvice() {
  let pending = '', since = 0, slowSince = -1
  return function advise({ luma = 255, fps = 30, light, turned = false, span = null }, t) {
    if (fps >= 14) slowSince = -1
    else if (slowSince < 0) slowSince = t
    let line = ''
    // where the hands are in the camera's picture (without the follow zoom that is where they are drawn too)
    const hands = light ? [light.left, light.right].filter(h => h.present && h.at).map(h => ({ ...h, at: h.cam ?? h.at })) : []
    if (luma < 45) line = DARK
    else if (slowSince >= 0 && t - slowSince > 3000) line = 'The camera is slow. A brighter room helps it, and the mouse works too.'
    else if (light && light.lostMs > 2500) line = span !== null && span < .17 ? 'Come a little closer to the camera.' : 'I cannot see your hands. Lift them to your chest, facing the camera.'
    else if (turned) line = 'Turn your palm to the camera, not sideways.'
    else {
      for (const { at } of hands) {
        if (at.x < .05 || at.x > .95 || at.y < .06 || at.y > .94) line = 'Keep your hand inside the picture.'
        else if (at.size < .038) line = 'Come a little closer to the camera.'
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

/** Lock and go: a ring closes on whatever a resting hand is about to light. It says nothing: the one line on screen
 *  (campaign.js) has already said it. Its own thing, not part of createHelp(). */
export function createRings(root = document.body) {
  const NS = 'http://www.w3.org/2000/svg'
  const el = (name, attrs) => {
    const node = document.createElementNS(NS, name)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
    return node
  }
  const rings = ['left', 'right'].map(side => {
    const ring = document.createElement('div')
    ring.className = 'lock-ring'
    ring.style.cssText = 'position:fixed;z-index:59;width:220px;height:220px;margin:-110px 0 0 -110px;pointer-events:none;display:none'
    const svg = el('svg', { viewBox: '-110 -110 220 220', width: 220, height: 220 })
    // a dark edge under a pale line, so it reads on white fog and on a black wall alike
    const under = el('circle', { fill: 'none', stroke: '#0a0806', 'stroke-width': 7, 'stroke-opacity': .45 })
    const arc = el('circle', { fill: 'none', stroke: '#ffe6c4', 'stroke-width': 3.5, 'stroke-linecap': 'round', transform: 'rotate(-90)' })
    svg.append(under, arc)
    ring.append(svg)
    root.append(ring)
    const draw = (radius, p, alpha) => {
      const round = 2 * Math.PI * radius
      for (const circle of [under, arc]) {
        circle.setAttribute('r', String(radius))
        circle.setAttribute('stroke-dasharray', `${round * p} ${round}`)
      }
      ring.style.opacity = String(alpha)
    }
    return { side, ring, draw, last: 0, shut: 0 }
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
        const { side, ring } = one, lock = light[side].lock
        if (lock) {
          const { yaw, pitch } = lock.aim, p = Math.min(1, lock.p)
          ring.style.display = 'block'
          ring.style.left = `${(Math.tan(yaw) / (tall * innerWidth / innerHeight) + 1) * 50}%`
          ring.style.top = `${(1 - Math.tan(pitch) / (Math.cos(yaw) * tall)) * 50}%`
          // it closes on them as it fills: wide and faint at first, small and whole as the light goes
          one.draw(96 - 56 * p * p, Math.max(.04, p), Math.min(1, .55 + p))
          one.last = p
          one.shut = 0
          continue
        }
        // gone when nearly full: it went. The ring snaps shut on them and is gone.
        if (one.last > .8) { one.shut = now; one.last = 0 }
        const gone = one.shut ? (now - one.shut) / 100 : 1
        one.last = 0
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
    tick(light, fps, t, span) {
      if (t - looked > 900 && video.videoWidth) {
        looked = t
        probe.drawImage(video, 0, 0, 32, 24)
        const pixels = probe.getImageData(0, 0, 32, 24).data
        let sum = 0
        for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07
        luma = sum / 768
      }
      const line = advise({ luma, fps, light, turned: t < turnedUntil, span }, t)
      if (line && note.textContent !== line) note.textContent = line
      note.style.opacity = line ? '1' : '0'
    },
    hide() { note.style.opacity = '0' },
    dispose() { note.remove() }
  }
}
