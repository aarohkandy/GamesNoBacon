// Hits that land: brass hit mark, tram-ticket kill stub, the wound arc and smear,
// last-one-standing plate and the cap that leaves a struck head.
import * as THREE from 'three'
import { CHANGES, changed, inZone } from '../shared/changes.js'
import { GEAR } from '../shared/gear.js'
import { clearPath } from '../shared/physics.js'
import { createRealGun, whenLoaded } from './weapon-assets.js'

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
  return {
    eye: height - .09 * give - (height - .09 - low) * k * k - .07 * knock,
    roll: side * (.25 * ease(k) + .05 * knock),
    yaw: turn * ease((ms - 240) / 560),
    pitch: pitch + (rest - pitch) * ease((ms - 300) / 500) + .07 * snap - .16 * Math.sin(Math.PI * k) * (1 - landed),
    zoom: ease((ms - 650) / 800)
  }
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
  const flinch = add('fx-flinch')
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
    const show = (className, round, frames, duration) => {
      const el = add(className)
      el.style.setProperty('--weight', String(weight))
      const smear = { el, bearing, round }
      smears.add(smear)
      place(smear, yaw)
      el.animate(frames, { duration }).onfinish = () => { el.remove(); smears.delete(smear) }
    }
    const fade = top => [{ opacity: 0 }, { opacity: top, offset: .05 }, { opacity: top, offset: .6 }, { opacity: 0 }]
    show('fx-smear', false, fade(.6 + .4 * weight), 600 + 500 * weight)
    show('fx-wound', true, fade(1), 800 + 700 * weight)
    flinch.getAnimations().forEach(a => a.cancel())
    flinch.animate([{ opacity: 0 }, { opacity: .25 + .65 * weight, offset: .08 }, { opacity: 0 }], { duration: 260 + 360 * weight })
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

  // How far gone he is, 0 to 1: the edges of the world close in.
  let gone = 0
  function dying(k) {
    if (Math.abs(k - gone) < .004 && !(k === 0 && gone)) return
    gone = k
    dim.style.opacity = String(k)
    dim.style.setProperty('--open', 66 - 34 * k + '%')
  }

  return {
    hit, kill, hurt, last, dying,
    update(yaw) { for (const smear of smears) place(smear, yaw) },
    clear() {
      for (const smear of smears) smear.el.remove()
      smears.clear()
      stubs.replaceChildren()
      dying(0)
      for (const el of [mark, plate, flinch]) el.getAnimations().forEach(a => a.cancel())
    }
  }
}

function capMaker() {
  const wool = new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 1 })
  const band = new THREE.MeshStandardMaterial({ color: 0x1d1814, roughness: .8 })
  const crown = new THREE.SphereGeometry(.14, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1.12)
  const under = new THREE.CircleGeometry(.14, 16).rotateX(Math.PI / 2).scale(1, 1, 1.12)
  const peak = new THREE.CylinderGeometry(.115, .115, .012, 14, 1, false, -Math.PI / 2, Math.PI).translate(0, .006, .105)
  return () => new THREE.Group().add(new THREE.Mesh(crown, wool), new THREE.Mesh(under, band), new THREE.Mesh(peak, wool))
}

// The struck man's flat cap: up and back off his head, tumbling to the cobbles.
export function createCapSpin(scene) {
  const make = capMaker()
  const flying = []

  function spin(e, eye) {
    // Never throw one through the viewer's own lens.
    if (eye && Math.hypot(e.tx - eye.x, e.ty - eye.y, e.tz - eye.z) < .7) return
    const cap = make()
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

// What he drops when he goes down: his gun skids out onto the road ahead and his cap follows.
// Both are placed from the time since the hit alone.
export function createDeathProps(parent) {
  const group = new THREE.Group()
  group.name = 'Dropped'
  const cap = capMaker()()
  const guns = Object.fromEntries(Object.keys(GEAR).map(id => {
    const { model } = createRealGun(id, { muzzle: [0, .022, -.57] })
    // Its own copies of the skins: the street's lamps are patched onto these, never onto the pair in hand.
    whenLoaded(() => model.traverse((/** @type {any} */ o) => {
      if (o.isMesh) o.material = o.material.clone()
    }))
    const lie = new THREE.Group().add(model)
    lie.visible = false
    group.add(lie)
    return [id, lie]
  }))
  group.add(cap)
  group.visible = false
  parent.add(group)
  let reach = 1.6, key = null

  // fall: { ms, x, y, z, yaw, gun, floor(x, z) }. null hides everything.
  function update(fall) {
    group.visible = !!fall
    if (!fall) return
    const fx = -Math.sin(fall.yaw), fz = -Math.cos(fall.yaw), rx = -fz, rz = fx
    if (key !== fall.x + ':' + fall.z) {
      key = fall.x + ':' + fall.z
      // Nothing goes through a wall he was facing.
      reach = [1.65, 1.25].find(d => clearPath(fall.x, fall.z, fall.x + fx * d, fall.z + fz * d, .15)) ?? .8
    }
    const place = (thing, ahead, across, height, rest) => {
      const x = fall.x + fx * ahead + rx * across, z = fall.z + fz * ahead + rz * across
      thing.position.set(x, Math.max(fall.floor(x, z) + rest, height), z)
    }
    const u = Math.min(1, Math.max(0, (fall.ms - 80) / 420)), skid = ease((fall.ms - 500) / 220)
    for (const [id, lie] of Object.entries(guns)) lie.visible = id === fall.gun
    const gun = guns[fall.gun]
    place(gun, .35 + (reach - .5) * u + .15 * skid, .2 - .5 * u - .06 * skid, fall.y + 1.05 * (1 - u * u), .04)
    // On its side, muzzle across the road.
    gun.rotation.set(0, fall.yaw + 1.1 + (1 - u) * 1.4 + .2 * skid, Math.PI / 2 * u + .5 * (1 - u), 'YXZ')
    const v = Math.min(1, Math.max(0, (fall.ms - 60) / 660))
    place(cap, .25 + (reach - .2) * v, .08 + .3 * v, fall.y + 1.62 + 1.1 * v - 2.75 * v * v, .03)
    cap.rotation.set((1 - v) * 7, fall.yaw + 2.3, (1 - v) * 3)
  }

  return { group, update }
}
