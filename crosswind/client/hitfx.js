// Hits that land: brass hit mark, tram-ticket kill stub, the wound arc and smear,
// last-one-standing plate and the cap that leaves a struck head.
import * as THREE from 'three'
import { CHANGES, changed, inZone } from '../shared/changes.js'
import { mapId } from '../shared/arena.js'

const TEAM = { a: 'Ember', b: 'Tide' }

// World yaw from the viewer toward a source, in the same convention as player yaw.
export const bearingTo = (view, source) => Math.atan2(view.x - source.x, view.z - source.z)

// Is this spot inside a change that has happened and is of this kind?
export function inChange(game, p, kind) {
  if (!game?.city?.mask || p?.x == null) return false
  return (CHANGES[game.map] ?? []).some(c => c.kind === kind && changed(game.city.mask, game.map, c.id) && inZone(c.zone, p))
}

// What the ticket stub may truthfully say about a kill.
export function killNotes(game, e) {
  const victim = game.players.find(p => p.id === e.hit)
  const at = victim?.x != null ? victim : { x: e.tx, z: e.tz }
  const notes = []
  if (e.head) notes.push('head')
  if (e.type === 'crush' || e.cause === 'load') notes.push('under the load')
  if (inChange(game, at, 'flood')) notes.push('in the flood')
  if (inChange(game, at, 'dark')) notes.push('in the dark')
  return notes
}

// Teams that have just dropped to their final player in this live round.
export function lastStanding(previous, game) {
  if (game.phase !== 'live' || !previous || previous.round !== game.round) return []
  const alive = (state, team) => state.players.filter(p => p.team === team && p.alive).length
  return ['a', 'b'].filter(team => alive(game, team) === 1 && alive(previous, team) > 1)
}

// Dying, in milliseconds since the killing hit: the blow knocks his head back, the knees go,
// he drops hard onto the road with his head a little over, and turns to whoever did it.
export const FALL = 650
const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)

// height: his eyes standing. low: where they come to rest. side: which way the head goes over.
// turn: how far round the man who shot him is. pitch and rest: where he was looking, and looks after.
export function fallPose(ms, { height = 1.55, low = .68, side = 1, turn = 0, pitch = 0, rest = -.06 } = {}) {
  const give = ease(ms / 130), k = Math.min(1, Math.max(0, (ms - 130) / 420))
  const landed = Math.min(1, Math.max(0, (ms - 550) / 260))
  const knock = Math.sin(landed * Math.PI) * (1 - landed)
  const snap = ms < 90 ? ms / 90 : Math.max(0, 1 - (ms - 90) / 170)
  // The last half second and more is slow: the head settles over onto its cheek.
  const settle = ease((ms - 700) / 750)
  return {
    eye: height - .09 * give - (height - .17 - low) * k * k - .04 * knock - .08 * settle,
    roll: side * (.25 * ease(k) + .03 * knock + .095 * settle),
    yaw: turn * ease((ms - 240) / 800),
    pitch: pitch + (rest - pitch) * ease((ms - 300) / 700) + .07 * snap - .16 * Math.sin(Math.PI * k) * (1 - landed),
    zoom: ease((ms - 650) / 800)
  }
}

// The first time Chrome paints a kind of gradient, mask or shadow it builds a graphics pipeline for it:
// on a Mac that froze the first wound for 0.2 s and more. So each is painted once, all but invisibly,
// while the game loads (the HUD itself is hidden then, and hidden things are not painted).
function warmPaint(page) {
  if (!page?.body || typeof requestAnimationFrame !== 'function') return
  const box = page.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483647'
  // Turned as the real ones are: a slanted edge is another pipeline than a straight one.
  const faint = (className, turn = '', inner = '') => `<div class="${className}" style="opacity:.01;--weight:1;transform:${turn || 'none'}">${inner}</div>`
  const cross = '<i></i><i></i><i></i><i></i>', tilted = 'translate(-50%,-50%) rotate(.7rad)'
  box.innerHTML = faint('fx-mark head', 'rotate(45deg) scale(1.15)', cross) + faint('fx-mark kill', 'rotate(45deg)', cross) +
    faint('fx-smear', 'translate(50vw,50vh) ' + tilted) + faint('fx-wound', tilted) + faint('fx-flinch') + faint('fx-low') + faint('fx-dying') +
    faint('fx-stubs', '', '<div class="fx-stub" style="transform:rotate(-1.6deg)"><small>.</small><b>.</b><p><em>.</em></p><span class="serial">.</span></div>') +
    faint('fx-last', 'translateX(-50%)', '.') + faint('feed-row involved', '', '.') +
    '<b style="position:absolute;left:0;bottom:0;opacity:.01;color:#ff5a44;transform:scale(1.14);font:800 3rem/1 var(--display)">100</b>'
  page.body.append(box)
  // Two frames painted, and some to spare for a busy load.
  let frames = 8
  const wait = () => --frames ? requestAnimationFrame(wait) : box.remove()
  requestAnimationFrame(wait)
}

export function createHitFX(root = document.getElementById('hud')) {
  const add = (className, html = '') => {
    const el = document.createElement('div')
    el.className = className
    el.innerHTML = html
    el.setAttribute('aria-hidden', 'true')
    root.append(el)
    return el
  }
  const mark = add('fx-mark', '<i></i><i></i><i></i><i></i>')
  const stubs = add('fx-stubs')
  const plate = add('fx-last')
  const dim = add('fx-dying')
  stubs.removeAttribute('aria-hidden')
  plate.removeAttribute('aria-hidden')
  stubs.setAttribute('role', 'status')
  plate.setAttribute('role', 'status')
  warmPaint(root.ownerDocument)
  const flinch = add('fx-flinch')
  const faint = add('fx-low')
  let weak = 0
  const smears = new Set()
  let ticket = 4000 + Math.floor(Math.random() * 500)
  // Nothing here fades. The first fade of the page over the 3D picture makes Chrome build a new graphics
  // pipeline, a freeze of 0.1 to 0.2 s in the middle of a fight: things appear, stay, and go.
  const held = new Map()
  function flashUp(el, ms, opacity = 1) {
    clearTimeout(held.get(el))
    el.style.opacity = String(opacity)
    held.set(el, setTimeout(() => { el.style.opacity = '' }, ms))
  }

  function hit(head = false, kill = false) {
    mark.className = 'fx-mark' + (head ? ' head' : kill ? ' kill' : '')
    mark.style.transform = `rotate(45deg) scale(${head ? 1.15 : 1})`
    flashUp(mark, head || kill ? 340 : 230)
  }

  function kill(name, notes = []) {
    const stub = document.createElement('div')
    stub.className = 'fx-stub'
    const line = (tag, text, className = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      el.className = className
      stub.append(el)
      return el
    }
    line('small', { cape: 'Cape Solis Harbour Trust', ridge: 'Frostline Mountain Railway' }[mapId] ?? 'Blackwater Corporation Tramways')
    line('b', name)
    const stamps = line('p', '')
    for (const note of notes) {
      const em = document.createElement('em')
      em.textContent = note
      stamps.append(em)
    }
    line('span', 'No ' + ++ticket, 'serial')
    stubs.prepend(stub)
    while (stubs.children.length > 3) stubs.lastElementChild.remove()
    // Slapped down, held for about a second, gone.
    stub.style.transform = 'rotate(-1.6deg)'
    setTimeout(() => stub.remove(), 1100)
  }

  function place(smear, yaw) {
    const angle = yaw - smear.bearing
    // The arc turns about the sight. The stain sits centred on the glass's edge, so only its
    // inner half shows: a red rim, never a shape.
    if (!smear.round) {
      smear.el.style.left = 50 + Math.sin(angle) * 50 + '%'
      smear.el.style.top = 50 - Math.cos(angle) * 50 + '%'
    }
    smear.el.style.transform = `translate(-50%,-50%) rotate(${angle}rad)`
  }

  // bearing: world yaw toward whoever fired; the marks stay put as you turn.
  // strength: the health the round took, 0 to 1, which sets how heavy everything is.
  function hurt(bearing, yaw, strength = .25) {
    const weight = Math.max(.3, Math.min(1, strength * 2))
    const show = (className, round, opacity, duration) => {
      const el = add(className)
      el.style.setProperty('--weight', String(weight))
      el.style.opacity = String(opacity)
      const smear = { el, bearing, round }
      smears.add(smear)
      place(smear, yaw)
      setTimeout(() => { el.remove(); smears.delete(smear) }, duration)
    }
    show('fx-smear', false, .6 + .4 * weight, 450 + 350 * weight)
    show('fx-wound', true, 1, 600 + 500 * weight)
    flashUp(flinch, 90 + 80 * weight, .2 + .5 * weight)
  }

  function last(team, name = TEAM[team]) {
    plate.textContent = 'Last of ' + name
    flashUp(plate, 2600)
  }

  // How far gone he is, 0 to 1: the edges of the world close in.
  let gone = 0
  function dying(k) {
    // The arc of the last round lies over the man who fired it: gone, once it has said where.
    if (k > .35) for (const smear of smears) {
      smears.delete(smear)
      smear.el.remove()
    }
    if (Math.abs(k - gone) < .004 && !(k === 0 && gone)) return
    gone = k
    // A fixed picture, faded and drawn in: nothing is repainted while you die.
    dim.style.opacity = String(k)
    dim.style.transform = `scale(${(2.06 - 1.06 * k).toFixed(3)})`
  }

  // Badly hurt, the edges stay closed a little and breathe until he is well or the round is over.
  function health(hp) {
    const level = hp > 0 && hp <= 40 ? +(.45 + .55 * (40 - hp) / 40).toFixed(2) : 0
    if (level === weak) return
    weak = level
    faint.style.opacity = String(level)
    faint.classList.toggle('on', level > 0)
  }

  return {
    hit, kill, hurt, last, dying, health,
    update(yaw) { for (const smear of smears) place(smear, yaw) },
    clear() {
      for (const smear of smears) smear.el.remove()
      smears.clear()
      stubs.replaceChildren()
      dying(0)
      health(100)
      for (const el of [mark, plate, flinch]) clearTimeout(held.get(el)), el.style.opacity = ''
    }
  }
}

function capMaker() {
  const wool = new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 1 })
  const band = new THREE.MeshStandardMaterial({ color: 0x1d1814, roughness: .8 })
  const lining = new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: .9 })
  const crown = new THREE.SphereGeometry(.14, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1.12)
  const under = new THREE.CircleGeometry(.14, 16).rotateX(Math.PI / 2).scale(1, 1, 1.12)
  const peak = new THREE.CylinderGeometry(.115, .115, .012, 14, 1, false, -Math.PI / 2, Math.PI).translate(0, .006, .105)
  // The watch wear a peaked cap: dark blue, taller, with a pale band.
  const navy = new THREE.MeshStandardMaterial({ color: 0x1c2438, roughness: .9 })
  const pale = new THREE.MeshStandardMaterial({ color: 0xb9b09a, roughness: .8, side: THREE.DoubleSide })
  const tall = new THREE.SphereGeometry(.14, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .72, 1.08).translate(0, .026, 0)
  const ring = new THREE.CylinderGeometry(.14, .14, .03, 16, 1, true).translate(0, .015, 0).scale(1, 1, 1.09)
  return company => company
    ? new THREE.Group().add(new THREE.Mesh(tall, navy), new THREE.Mesh(ring, pale), new THREE.Mesh(under, lining), new THREE.Mesh(peak, band))
    : new THREE.Group().add(new THREE.Mesh(crown, wool), new THREE.Mesh(under, lining), new THREE.Mesh(peak, wool))
}

// The struck man's cap: up and back off his head, tumbling to the cobbles.
export function createCapSpin(scene) {
  const make = capMaker()
  const flying = []

  // True when a cap flew, so that the one on his head is taken off.
  function spin(e, eye, company) {
    // Never throw one through the viewer's own lens.
    if (eye && Math.hypot(e.tx - eye.x, e.ty - eye.y, e.tz - eye.z) < .7) return false
    const cap = make(company)
    cap.position.set(e.tx, e.ty + .09, e.tz)
    const away = new THREE.Vector3(e.tx - e.x, 0, e.tz - e.z).normalize()
    flying.push({
      cap, age: 0, floor: Math.max(.03, e.ty - 1.62),
      velocity: away.multiplyScalar(1.5 + Math.random()).setY(2.8 + Math.random()),
      spin: new THREE.Vector3(8 + Math.random() * 6, 5, Math.random() * 7 - 3.5)
    })
    scene.add(cap)
    while (flying.length > 10) flying.shift().cap.removeFromParent()
    return true
  }

  function update(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]
      f.age += dt
      if (f.age > 7) {
        f.cap.removeFromParent()
        flying.splice(i, 1)
        continue
      }
      if (f.resting) continue
      f.velocity.y -= 9.8 * dt
      f.cap.position.addScaledVector(f.velocity, dt)
      f.cap.rotation.x += f.spin.x * dt
      f.cap.rotation.y += f.spin.y * dt
      f.cap.rotation.z += f.spin.z * dt
      if (f.cap.position.y > f.floor) continue
      f.cap.position.y = f.floor
      if (f.velocity.y > -1.2) {
        f.resting = true
        // Tipped on its peak with the lining half showing: lying flat it reads as a black disc.
        f.cap.rotation.set(.75, f.cap.rotation.y, f.spin.z > 0 ? .3 : -.3)
        f.cap.position.y = f.floor + .08
      } else {
        f.velocity.y *= -.28
        f.velocity.x *= .5
        f.velocity.z *= .5
        f.spin.multiplyScalar(.45)
      }
    }
  }

  return {
    spin, update,
    clear() { while (flying.length) flying.pop().cap.removeFromParent() }
  }
}
