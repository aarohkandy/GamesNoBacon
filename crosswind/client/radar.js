import { mapId, boxes, bounds, sites, spawns } from '../shared/arena.js'
import { CHANGES } from '../shared/changes.js'
import { eyeHeight, visible } from '../shared/physics.js'
import { PANELS } from '../shared/tram.js'
import { flareLit } from '../shared/round-events.js'
import { eventCue } from './audio.js'

const ink = '#10191d'
const bone = '#f8f6e8'
const accent = '#dfff45'
const switchColor = '#d6c6ff'
const colors = { a: '#ff864f', b: '#49d8d6' }
// The second pair, for eyes that cannot tell the first apart.
const PAIRS = { usual: { ...colors }, other: { a: '#ffd23f', b: '#b58cff' } }
globalThis.addEventListener?.('crosswind:settings', (/** @type {CustomEvent} */ e) => Object.assign(colors, PAIRS[e.detail.colours] ?? PAIRS.usual))
const size = 360
const margin = 18
const span = size - margin * 2
const scale = span / Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ)
const mapX = x => size / 2 + (x - (bounds.minX + bounds.maxX) / 2) * scale
const mapZ = z => size / 2 + (z - (bounds.minZ + bounds.maxZ) / 2) * scale
const tau = Math.PI * 2
const memory = 1.25
// How long the round's event blinks on the map after its line.
const BLINK = 5

// The radar's brass-brown cast (sepia .75, then saturate 1.1) is mixed into each colour as it is set. As a
// CSS filter on the canvas it stopped the picture 0.2 s when the radar first came up (Chrome building a pipeline).
const toned = new Map()
function tone(colour) {
  let out = toned.get(colour)
  if (out) return out
  let [r, g, b, a = 1] = colour[0] === '#'
    ? colour.slice(1).match(/../g).map((h, i) => parseInt(h, 16) / (i === 3 ? 255 : 1))
    : colour.match(/[\d.]+/g).map(Number)
  const clip = v => Math.min(255, Math.max(0, v))
  ;[r, g, b] = [.54475 * r + .57675 * g + .14175 * b, .26175 * r + .7645 * g + .126 * b, .204 * r + .4005 * g + .34825 * b].map(clip)
  ;[r, g, b] = [1.0787 * r - .0715 * g - .0072 * b, -.0213 * r + 1.0285 * g - .0072 * b, -.0213 * r - .0715 * g + 1.0928 * b].map(clip)
  toned.set(colour, out = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(3)})`)
  return out
}

function inked(ctx) {
  const Real = globalThis.CanvasRenderingContext2D
  if (!Real || !(ctx instanceof Real)) return ctx
  for (const key of ['fillStyle', 'strokeStyle']) {
    const own = Object.getOwnPropertyDescriptor(Real.prototype, key)
    Object.defineProperty(ctx, key, { get: () => own.get.call(ctx), set: v => { own.set.call(ctx, typeof v === 'string' ? tone(v) : v) } })
  }
  return ctx
}

function circle(ctx, x, y, r) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
}

function paintMap(canvas) {
  const floor = canvas.ownerDocument.createElement('canvas')
  floor.width = floor.height = size
  const ctx = inked(floor.getContext('2d'))
  ctx.fillStyle = 'rgba(10, 20, 24, 0.90)'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = 'rgba(90, 110, 114, 0.72)'
  ctx.fillRect(margin, margin, span, span)
  ctx.strokeStyle = '#d6f0ec24'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 1; i < 6; i++) {
    const mark = margin + i * span / 6 + 0.5
    ctx.moveTo(mark, margin)
    ctx.lineTo(mark, size - margin)
    ctx.moveTo(margin, mark)
    ctx.lineTo(size - margin, mark)
  }
  ctx.stroke()

  ctx.save()
  ctx.beginPath()
  ctx.rect(margin, margin, span, span)
  ctx.clip()
  for (const b of boxes) {
    if (b.kind === 'tram') continue
    const x = mapX(b.x - b.w / 2)
    const y = mapZ(b.z - b.d / 2)
    const w = b.w * scale
    const h = b.d * scale
    if (b.y > 1.55) {
      // Overhead passages should still read as walkable.
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = '#e0ece35c'
      ctx.strokeRect(x, y, w, h)
      ctx.setLineDash([])
      continue
    }
    ctx.fillStyle = b.h < 1.55 ? '#344348' : '#18272d'
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = b.h < 1.55 ? '#a8b8b254' : '#d0e0d983'
    ctx.lineWidth = 1.35
    ctx.strokeRect(x, y, w, h)
  }
  for (const site of sites) {
    const x = mapX(site.x)
    const y = mapZ(site.z)
    circle(ctx, x, y, site.r * scale)
    ctx.fillStyle = '#dfff4535'
    ctx.fill()
    ctx.strokeStyle = '#dfff45c9'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.restore()

  ctx.strokeStyle = '#dbe9e47a'
  ctx.strokeRect(margin + 0.5, margin + 0.5, span - 1, span - 1)
  ctx.fillStyle = '#c3cfca'
  for (let i = 0; i <= 6; i++) {
    const pos = margin + i * span / 6
    ctx.fillRect(10, pos - 1, 5, 2)
    ctx.fillRect(size - 15, pos - 1, 5, 2)
    if (i !== 3) ctx.fillRect(pos - 1, 10, 2, 5)
    ctx.fillRect(pos - 1, size - 15, 2, 5)
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = bone
  ctx.font = '800 36px Barlow, sans-serif'
  ctx.fillText('N', size / 2, margin + 30)
  return floor
}

// The same street printed in two inks on a handbill: walls, the two sites and the start.
// `only` is the one site in play on a night when the other is shut.
export function paintPlan(canvas, side, only) {
  canvas.width = canvas.height = size * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const black = '#2a2118', red = '#8f2f1f'
  ctx.scale(2, 2)
  ctx.strokeStyle = black
  ctx.lineWidth = 3
  ctx.strokeRect(margin - 8, margin - 8, span + 16, span + 16)
  ctx.lineWidth = 1
  ctx.strokeRect(margin - 3, margin - 3, span + 6, span + 6)
  ctx.save()
  ctx.beginPath()
  ctx.rect(margin, margin, span, span)
  ctx.clip()
  for (const b of boxes) {
    if (b.y > 1.55) continue
    const x = mapX(b.x - b.w / 2), y = mapZ(b.z - b.d / 2), w = b.w * scale, h = b.d * scale
    // Buildings print solid; carts, crates and low walls print pale.
    ctx.fillStyle = b.h < 1.55 ? '#2a211855' : '#2a2118c4'
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const site of sites) {
    if (only && site.id !== only) continue
    const x = mapX(site.x), y = mapZ(site.z)
    circle(ctx, x, y, Math.max(19, site.r * scale))
    ctx.fillStyle = '#efe2bdee'
    ctx.fill()
    ctx.strokeStyle = red
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = red
    ctx.font = '900 27px Barlow, sans-serif'
    ctx.fillText(site.id, x, y + 2)
  }
  const start = spawns[side][0]
  const x = mapX(start.x), y = mapZ(start.z)
  ctx.save()
  ctx.translate(x, y)
  // The arrow points from the start toward the middle of the street.
  ctx.rotate(Math.atan2(size / 2 - x, y - size / 2))
  ctx.beginPath()
  ctx.moveTo(0, -20)
  ctx.lineTo(13, 10)
  ctx.lineTo(0, 3)
  ctx.lineTo(-13, 10)
  ctx.closePath()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#efe2bd'
  ctx.stroke()
  ctx.fillStyle = red
  ctx.fill()
  ctx.restore()
  ctx.font = '900 19px Barlow, sans-serif'
  ctx.lineWidth = 5
  ctx.strokeStyle = '#efe2bd'
  ctx.fillStyle = black
  const low = y > size / 2
  ctx.strokeText('YOU', x, y + (low ? -30 : 30))
  ctx.fillText('YOU', x, y + (low ? -30 : 30))
}

function eye(p) {
  return (p.y ?? 0) + eyeHeight(p)
}

function spotted(observer, target) {
  const dx = target.x - observer.x
  const dz = target.z - observer.z
  const distance = Math.hypot(dx, dz)
  const dot = -Math.sin(observer.yaw) * dx - Math.cos(observer.yaw) * dz
  if (dot < distance * Math.cos(Math.PI / 4)) return false
  const from = eye(observer)
  const to = eye(target)
  if (Math.abs(Math.atan2(to - from, distance) - observer.pitch) > 0.61) return false
  return visible(observer.x, observer.z, target.x, target.z, from, to)
}

function drawHeading(ctx, p) {
  ctx.save()
  ctx.translate(mapX(p.x), mapZ(p.z))
  ctx.rotate(-p.yaw)
  const light = ctx.createRadialGradient(0, 0, 5, 0, 0, 76)
  light.addColorStop(0, tone('#dfff4580'))
  light.addColorStop(1, tone('#dfff4500'))
  ctx.fillStyle = light
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, 76, -Math.PI * 0.75, -Math.PI * 0.25)
  ctx.fill()
  ctx.restore()
}

function drawPlayer(ctx, p, self, time) {
  ctx.save()
  ctx.translate(mapX(p.x), mapZ(p.z))
  ctx.rotate(-p.yaw)
  ctx.strokeStyle = ink
  ctx.lineJoin = 'round'
  if (self) {
    ctx.beginPath()
    ctx.moveTo(0, -14)
    ctx.lineTo(10, 10)
    ctx.lineTo(0, 6)
    ctx.lineTo(-10, 10)
    ctx.closePath()
    ctx.lineWidth = 5
    ctx.fillStyle = accent
  } else {
    const age = time - p.lastShot
    if (age >= 0 && age < 0.22) {
      circle(ctx, 0, 0, 8 + age * 24)
      ctx.lineWidth = 1.8
      ctx.strokeStyle = colors[p.team]
      ctx.stroke()
      ctx.strokeStyle = ink
    }
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(4, -4)
    ctx.arc(0, 0, 5.5, -Math.PI / 4, Math.PI * 1.25)
    ctx.closePath()
    ctx.lineWidth = 3.5
    ctx.fillStyle = colors[p.team]
  }
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

function drawContact(ctx, contact, time) {
  const age = time - contact.time
  ctx.save()
  ctx.translate(mapX(contact.x), mapZ(contact.z))
  ctx.rotate(Math.PI / 4)
  ctx.globalAlpha = Math.min(1, (memory - age) * 1.6)
  ctx.lineWidth = 5
  ctx.strokeStyle = ink
  ctx.strokeRect(-5.5, -5.5, 11, 11)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = colors[contact.team]
  ctx.strokeRect(-5.5, -5.5, 11, 11)
  if (age < 0.16) {
    ctx.fillStyle = colors[contact.team]
    ctx.fillRect(-5, -5, 10, 10)
  }
  ctx.restore()
}

function drawTram(ctx, car, tram) {
  const x = mapX(car.x + tram.shift - car.w / 2)
  const y = mapZ(car.z - car.d / 2)
  const w = car.w * scale
  const h = car.d * scale
  ctx.save()
  ctx.fillStyle = ink
  ctx.fillRect(x, y, w, h)
  ctx.lineWidth = 2
  ctx.strokeStyle = tram.moving ? bone : '#b9c6ce'
  ctx.strokeRect(x, y, w, h)
  ctx.fillStyle = '#a8bac3'
  for (let i = 0; i < 5; i++) ctx.fillRect(x + 4 + i * (w - 5) / 5, y + 3, 6, h - 6)
  if (tram.moving) {
    for (let i = 0; i < 3; i++) {
      const trail = x - 5 - i * 9
      ctx.globalAlpha = .8 - i * .24
      ctx.beginPath()
      ctx.moveTo(trail - 5, y + 1)
      ctx.lineTo(trail, y + h / 2)
      ctx.lineTo(trail - 5, y + h - 1)
      ctx.stroke()
    }
  }
  ctx.restore()

  // Power switches are square and violet, distinct from team markers and sites.
  if (tram.activatedBy != null) return
  for (const panel of PANELS) {
    ctx.save()
    ctx.translate(mapX(panel.x), mapZ(panel.z))
    ctx.fillStyle = switchColor
    ctx.strokeStyle = ink
    ctx.lineWidth = 4
    ctx.strokeRect(-10, -10, 20, 20)
    ctx.fillRect(-10, -10, 20, 20)
    ctx.fillStyle = ink
    ctx.beginPath()
    ctx.moveTo(0, -8)
    ctx.lineTo(-6, 1)
    ctx.lineTo(-1, 1)
    ctx.lineTo(-3, 8)
    ctx.lineTo(7, -3)
    ctx.lineTo(2, -3)
    ctx.lineTo(5, -8)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
}

const changeInk = {
  dark: ['#0b1c3a4d', '#9fb8dccc'], flood: ['#4d93c866', '#a9d8ff'], ice: ['#d8efff55', '#eefaff'],
  close: ['#18272d', '#e0a84a'], open: ['#5a6e72', '#e0a84a']
}

// Nothing is drawn until it has happened. Darkness goes down first, under the rest.
function drawChanges(ctx, mask) {
  const done = (CHANGES[mapId] || []).filter((c, i) => mask & 1 << i && c.zone)
  done.sort((a, b) => Number(b.kind === 'dark') - Number(a.kind === 'dark'))
  for (const { kind, zone } of done) {
    const [fill, edge] = changeInk[kind]
    if (zone.r) {
      circle(ctx, mapX(zone.x), mapZ(zone.z), zone.r * scale)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = edge
      ctx.stroke()
      continue
    }
    const x = mapX(zone.minX), y = mapZ(zone.minZ)
    const w = (zone.maxX - zone.minX) * scale, h = (zone.maxZ - zone.minZ) * scale
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
    ctx.lineWidth = 2
    ctx.strokeStyle = edge
    // Darkness is a tint over walls you can still read, not a wall itself.
    ctx.setLineDash(kind === 'dark' ? [7, 5] : [])
    ctx.strokeRect(x, y, w, h)
    ctx.setLineDash([])
  }
}

// Where the round's event is; nothing for the clock's. `sounded`: main.js already plays the change there.
// The spots of the changes are the ones main.js sounds them from (changeAt).
const MOVES = { shutter: { x: 20.7, z: 0 }, drift: { x: -31.65, z: -8.3 } }
export function eventPlace(game) {
  const r = game.city?.round
  if (!r) return null
  if (r.id === 'flare') return { x: -4, z: 4 } // where night-things.js sends it up
  if (r.id === 'crate' || r.id === 'dressings') return { x: r.x, z: r.z }
  if (r.id === 'post') return sites.find(s => s.id === r.site) ?? null
  if (r.id === 'tram') {
    const tram = boxes.find(b => b.kind === 'tram')
    return tram ? { x: tram.x + (game.tram?.shift ?? 0), z: tram.z } : null
  }
  const change = CHANGES[mapId]?.find(c => c.id === r.id)
  if (!change) return null
  const { zone, trigger } = change
  const spot = MOVES[r.id] ?? (r.id === 'crane' || r.id === 'sluice'
    ? { x: (zone.minX + zone.maxX) / 2, z: (zone.minZ + zone.maxZ) / 2 } : trigger.shoot ?? trigger.hold)
  return { x: spot.x, z: spot.z, sounded: true }
}

function drawEvent(ctx, place, age) {
  // On two thirds of every 0.45 s.
  if (age % 0.45 >= 0.3) return
  ctx.save()
  ctx.translate(mapX(place.x), mapZ(place.z))
  for (const [width, colour] of [[11, ink], [5, bone]]) {
    ctx.lineWidth = width
    ctx.strokeStyle = colour
    circle(ctx, 0, 0, 22)
    ctx.stroke()
    ctx.beginPath()
    for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      ctx.moveTo(x * 22, y * 22)
      ctx.lineTo(x * 33, y * 33)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function drawCall(ctx, x, y, radius, color, age) {
  const pulse = Math.max(0, age) / 1.1
  if (pulse < 1) {
    ctx.globalAlpha = 1 - pulse
    ctx.lineWidth = 4
    ctx.strokeStyle = color
    circle(ctx, x, y, radius + 5 + 24 * pulse)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  // Keep the call distinct from the square linked-device marker after the pulse fades.
  ctx.beginPath()
  ctx.arc(x, y, radius, Math.PI * .64, Math.PI * 2.36)
  ctx.lineTo(x, y + radius + 9)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.strokeStyle = ink
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.fill()
}

function drawSites(ctx, game, team) {
  const { device, time, phase } = game
  const call = !device && (phase === 'buy' || phase === 'live') ? game.call : null
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const site of sites) {
    if (game.site && site.id !== game.site) continue
    const linked = device?.site === site.id
    const x = mapX(linked ? device.x : site.x)
    const y = mapZ(linked ? device.z : site.z)
    if (linked) {
      const urgent = device.remaining < 8
      const pulse = (time * (urgent ? 2.5 : 1.25)) % 1
      ctx.lineWidth = 3
      ctx.strokeStyle = bone
      ctx.globalAlpha = 1 - pulse
      circle(ctx, x, y, 16 + pulse * 20)
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.fillStyle = urgent ? colors.a : bone
      ctx.strokeStyle = ink
      ctx.strokeRect(x - 19, y - 19, 38, 38)
      ctx.fillRect(x - 19, y - 19, 38, 38)
      ctx.fillStyle = ink
      ctx.font = '800 36px Barlow, sans-serif'
    } else if (call?.site === site.id) {
      drawCall(ctx, x, y, site.r * scale, colors[team], time - call.at)
      ctx.fillStyle = ink
      ctx.font = '800 38px Barlow, sans-serif'
    } else {
      ctx.font = '800 38px Barlow, sans-serif'
      ctx.lineWidth = 5
      ctx.strokeStyle = ink
      ctx.strokeText(site.id, x, y + 1)
      ctx.fillStyle = accent
    }
    ctx.fillText(site.id, x, y + 1)
  }
  ctx.restore()
}

// Chrome builds a drawing pipeline the first time it paints each kind of thing, and on a Mac with nothing
// cached each one stops the picture 0.2 s: here the sight cone's gradient and the brass frame.
// So a copy is painted, all but invisibly, while the game loads.
function warm(page) {
  if (!page?.body || typeof requestAnimationFrame !== 'function') return
  const copy = page.createElement('canvas')
  copy.width = copy.height = size
  copy.className = 'radar-warm'
  copy.setAttribute('aria-hidden', 'true')
  const ctx = copy.getContext('2d')
  if (!ctx) return
  page.body.append(copy)
  const view = { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2, yaw: 0, team: 'a' }
  // Long enough for the brass of its frame to arrive and be painted too.
  let frames = 90
  const paint = () => {
    if (!frames--) return copy.remove()
    ctx.clearRect(0, 0, size, size)
    ctx.save()
    ctx.beginPath()
    ctx.rect(margin, margin, span, span)
    ctx.clip()
    drawHeading(ctx, view)
    ctx.restore()
    drawPlayer(ctx, view, true, 0)
    requestAnimationFrame(paint)
  }
  requestAnimationFrame(paint)
}

export function createRadar(canvas) {
  const ctx = inked(canvas.getContext('2d'))
  warm(canvas.ownerDocument)
  const floor = paintMap(canvas)
  const car = boxes.find(b => b.kind === 'tram')
  const contacts = new Map()
  let lastScan = -Infinity
  let round
  let team
  let told = null, from = -Infinity
  return function draw(game, view) {
    const { time, players } = game
    if (round !== game.round || team !== view.team || time < lastScan) {
      contacts.clear()
      lastScan = -Infinity
      round = game.round
      team = view.team
    }
    if (game.phase !== 'live') {
      contacts.clear()
    } else if (time - lastScan >= 0.09) {
      // Freeze sightings at the last observed position, never the enemy's live position.
      lastScan = time
      const allies = players.filter(p => p.alive && p.team === team)
      for (const p of players) {
        if (!p.alive || p.team === team) {
          contacts.delete(p.id)
        } else if (!p.hidden && (flareLit(game, p) || allies.some(ally => spotted(ally, p)))) {
          contacts.set(p.id, { x: p.x, z: p.z, team: p.team, time })
        }
      }
    }

    // Once, when the line is said: the sound from there, and the blink starts.
    const event = game.city?.round
    if (!event || event.phase === 'wait') {
      told = null
      from = -Infinity
    } else if (game.phase === 'live' && told !== game.round + event.id && time - event.since < 2) {
      const place = eventPlace(game)
      told = game.round + event.id
      from = place ? time : -Infinity
      if (place && !place.sounded) eventCue.play?.({ id: event.id, at: [place.x, 1, place.z] })
    }

    ctx.save()
    ctx.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0)
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(floor, 0, 0)
    drawChanges(ctx, game.city?.mask ?? 0)
    if (car && game.tram) drawTram(ctx, car, game.tram)
    if (view.alive) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(margin, margin, span, span)
      ctx.clip()
      drawHeading(ctx, view)
      ctx.restore()
    }
    drawSites(ctx, game, team)
    const age = time - from
    if (game.phase === 'live' && age >= 0 && age < BLINK) {
      const place = eventPlace(game)
      if (place) drawEvent(ctx, place, age)
    }
    for (const [id, contact] of contacts) {
      if (time - contact.time >= memory) contacts.delete(id)
      else drawContact(ctx, contact, time)
    }
    for (const p of players) {
      if (p.alive && p.team === team && p.id !== view.id) drawPlayer(ctx, p, false, time)
    }
    if (view.alive) drawPlayer(ctx, view, true, time)
    ctx.restore()
  }
}
