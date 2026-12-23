// Hits that land: brass hit mark, tram-ticket kill stub, damage smear,
// last-one-standing plate and the cap that leaves a struck head.
import * as THREE from 'three'
import { CHANGES, changed } from '../shared/changes.js'

const TEAM = { a: 'Ember', b: 'Tide' }

// World yaw from the viewer toward a source, in the same convention as player yaw.
export const bearingTo = (view, source) => Math.atan2(view.x - source.x, view.z - source.z)

// Is this spot inside a change that has happened and is of this kind?
export function inChange(game, p, kind) {
  if (!game?.city?.mask || p?.x == null) return false
  return (CHANGES[game.map] ?? []).some(c => c.kind === kind && c.zone && changed(game.city.mask, game.map, c.id) &&
    p.x >= c.zone.minX && p.x <= c.zone.maxX && p.z >= c.zone.minZ && p.z <= c.zone.maxZ)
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

// A dried, dragged stain rather than a gradient. Painted once.
function smearImage() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  let seed = 1947
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 520; i++) {
    const spread = (random() - .5) * (random() + .25)
    const x = 256 + spread * 420
    const fall = 1 - Math.min(1, Math.abs(spread) * 1.5)
    const y = 62 + spread * spread * 190 + (random() - .5) * 74 * fall
    ctx.fillStyle = `rgba(${14 + random() * 34 | 0},${4 + random() * 7 | 0},${3 + random() * 5 | 0},${(.18 + random() * .46) * fall})`
    ctx.beginPath()
    ctx.ellipse(x, y, 5 + random() * 46 * fall, 1 + random() * 8 * fall, spread * .55 + (random() - .5) * .12, 0, Math.PI * 2)
    ctx.fill()
  }
  return canvas.toDataURL()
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
  const image = smearImage()
  const mark = add('fx-mark', '<i></i><i></i><i></i><i></i>')
  const stubs = add('fx-stubs')
  const plate = add('fx-last')
  stubs.removeAttribute('aria-hidden')
  plate.removeAttribute('aria-hidden')
  stubs.setAttribute('role', 'status')
  plate.setAttribute('role', 'status')
  const smears = new Set()
  let ticket = 4000 + Math.floor(Math.random() * 500)

  function hit(head = false, kill = false) {
    mark.className = 'fx-mark' + (head ? ' head' : kill ? ' kill' : '')
    mark.getAnimations().forEach(a => a.cancel())
    const size = head ? 1.4 : 1
    mark.animate([
      { opacity: 1, transform: `rotate(45deg) scale(${size * 1.35})` },
      { opacity: 1, transform: `rotate(45deg) scale(${size})`, offset: .25 },
      { opacity: 0, transform: `rotate(45deg) scale(${size * .92})` }
    ], { duration: head || kill ? 420 : 230, easing: 'ease-out' })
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
    line('small', 'Blackwater Corporation Tramways')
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
    // In from the side, held for under a second, then torn away.
    stub.animate([
      { opacity: 0, transform: 'translateX(-70px) rotate(-5deg)' },
      { opacity: 1, transform: 'translateX(5px) rotate(-2.4deg)', offset: .12 },
      { opacity: 1, transform: 'translateX(0) rotate(-1.6deg)', offset: .18 },
      { opacity: 1, transform: 'translateX(0) rotate(-1.6deg)', offset: .84 },
      { opacity: 0, transform: 'translateY(16px) rotate(2deg)' }
    ], { duration: 1200, easing: 'ease-out' }).onfinish = () => stub.remove()
  }

  function place(smear, yaw) {
    const angle = yaw - smear.bearing
    const x = 50 + Math.sin(angle) * 40, y = 50 - Math.cos(angle) * 39
    smear.el.style.left = x + '%'
    smear.el.style.top = y + '%'
    smear.el.style.transform = `translate(-50%,-50%) rotate(${angle}rad)`
  }

  // bearing: world yaw toward whoever fired. The mark stays put as you turn.
  function hurt(bearing, yaw) {
    const el = add('fx-smear')
    el.style.backgroundImage = `url(${image})`
    const smear = { el, bearing }
    smears.add(smear)
    place(smear, yaw)
    el.animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: .85, offset: .55 }, { opacity: 0 }],
      { duration: 600 }).onfinish = () => { el.remove(); smears.delete(smear) }
  }

  function last(team, name = TEAM[team]) {
    plate.textContent = 'Last of ' + name
    plate.getAnimations().forEach(a => a.cancel())
    plate.animate([
      { opacity: 0, transform: 'translateX(-50%) translateY(-8px)' },
      { opacity: 1, transform: 'translateX(-50%)', offset: .08 },
      { opacity: 1, transform: 'translateX(-50%)', offset: .85 },
      { opacity: 0, transform: 'translateX(-50%)' }
    ], { duration: 2800 })
  }

  return {
    hit, kill, hurt, last,
    update(yaw) { for (const smear of smears) place(smear, yaw) },
    clear() {
      for (const smear of smears) smear.el.remove()
      smears.clear()
      stubs.replaceChildren()
      for (const el of [mark, plate]) el.getAnimations().forEach(a => a.cancel())
    }
  }
}

// The struck man's flat cap: up and back off his head, tumbling to the cobbles.
export function createCapSpin(scene) {
  const wool = new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 1 })
  const band = new THREE.MeshStandardMaterial({ color: 0x1d1814, roughness: .8 })
  const crown = new THREE.SphereGeometry(.14, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1.12)
  const under = new THREE.CircleGeometry(.14, 16).rotateX(Math.PI / 2).scale(1, 1, 1.12)
  const peak = new THREE.CylinderGeometry(.115, .115, .012, 14, 1, false, -Math.PI / 2, Math.PI).translate(0, .006, .105)
  const flying = []

  function spin(e, eye) {
    // Never throw one through the viewer's own lens.
    if (eye && Math.hypot(e.tx - eye.x, e.ty - eye.y, e.tz - eye.z) < .7) return
    const cap = new THREE.Group()
    cap.add(new THREE.Mesh(crown, wool), new THREE.Mesh(under, band), new THREE.Mesh(peak, wool))
    cap.position.set(e.tx, e.ty + .09, e.tz)
    const away = new THREE.Vector3(e.tx - e.x, 0, e.tz - e.z).normalize()
    flying.push({
      cap, age: 0, floor: Math.max(.03, e.ty - 1.62),
      velocity: away.multiplyScalar(1.5 + Math.random()).setY(2.8 + Math.random()),
      spin: new THREE.Vector3(8 + Math.random() * 6, 5, Math.random() * 7 - 3.5)
    })
    scene.add(cap)
    while (flying.length > 10) flying.shift().cap.removeFromParent()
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
        f.cap.rotation.set(0, f.cap.rotation.y, 0)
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
