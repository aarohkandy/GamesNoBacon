import { createRenderer } from '../tactical/client/render.js'
import { activateMap, mapId } from '../tactical/shared/arena.js'
import { createGame } from '../tactical/shared/game.js'
import { eyeHeight } from '../tactical/shared/physics.js'
import { createCrew } from '../tactical/client/crew.js'
import { createPerson, PEOPLE } from '../tactical/client/lamp-set.js'
import { createCloseUp, createPlayerAvatar } from '../tactical/client/crew-body.js'

console.warn('T entry'); const renderer = createRenderer(document.getElementById('scene'), 'medium'); console.warn('T renderer')
const game = createGame({ map: mapId })
activateMap(mapId, game.power)
game.phase = 'live'; game.remaining = 90
const player = game.players[0]
game.players.forEach((p, i) => { if (i) p.hidden = true })
const look = { x: 0, y: 0 }
const { scene, flash } = renderer.world
const crew = createCrew(scene, flash)
let spot = null, extras = []
console.warn('T crew'); window.ready = crew.ready.then(() => { console.warn('T ready', performance.now() | 0); return true })
window.go = (at, to, list, pitch = -.06) => {
  crew.reset()
  for (const e of extras) e.dispose(); extras = []
  const yaw = Math.atan2(-(to[0] - at[0]), -(to[1] - at[1]))
  Object.assign(player, { x: at[0], y: 1.55 - eyeHeight(player), z: at[1], yaw, pitch })
  const f = [-Math.sin(yaw), -Math.cos(yaw)], r = [-f[1], f[0]]
  spot = { x: at[0], y: 1.55, z: at[1], f, r }
  for (const [type, ahead, side] of list) crew.spawn(type, at[0] + f[0] * ahead + r[0] * side, at[1] + f[1] * ahead + r[1] * side, true)
}
window.step = (seconds, draw = true) => {
  const events = []
  for (let t = 0; t < seconds - 1e-6; t += 1 / 30) {
    events.push(...crew.update(1 / 30, { player: spot }))
    for (const e of extras) e.update(1 / 30)
  }
  if (draw) renderer.draw(game, player, 1 / 30, look)
  return events.map(e => e.name || e.type)
}
window.until = name => { for (let i = 0; i < 300; i++) if (step(1 / 30, false).includes(name)) return true; return false }
window.hit = () => {
  const origin = { x: spot.x, y: 1.4, z: spot.z }
  const n = crew.burst({ origin, dir: { x: spot.f[0], y: 0, z: spot.f[1] }, cone: 60, range: 30, tier: 'big' })
  return n
}
window.folk = () => {
  Object.values(PEOPLE).forEach((kind, i) => {
    const ahead = 4.2, side = (i - 3.5) * .72
    const x = spot.x + spot.f[0] * ahead + spot.r[0] * side, z = spot.z + spot.f[1] * ahead + spot.r[1] * side
    extras.push(createPerson(scene, kind, { x, z, face: Math.atan2(spot.x - x, spot.z - z), pose: kind === 'child' ? 'cup' : 'lantern' }))
  })
}
window.others = () => {
  for (let i = 0; i < 4; i++) {
    const a = createPlayerAvatar(i % 2 ? 'b' : 'a', i)
    const x = spot.x + spot.f[0] * 4 + spot.r[0] * (i - 1.5) * .9, z = spot.z + spot.f[1] * 4 + spot.r[1] * (i - 1.5) * .9
    a.group.position.set(x, 0, z)
    a.group.rotation.y = Math.atan2(-(spot.x - x), -(spot.z - z))
    scene.add(a.group)
    extras.push({ update: dt => a.update({ alive: true, speed: 0 }, dt), dispose: () => a.dispose() })
  }
}
window.faces = async () => {
  for (const [i, name] of ['iri', 'mum'].entries()) {
    const p = await createCloseUp(name)
    const x = spot.x + spot.f[0] * 1.2 + spot.r[0] * (i - .5) * .5, z = spot.z + spot.f[1] * 1.2 + spot.r[1] * (i - .5) * .5
    p.group.position.set(x, 0, z)
    p.group.rotation.y = Math.atan2(spot.x - x, spot.z - z)
    scene.add(p.group)
    extras.push({ update: dt => p.apply({}, dt), dispose: () => p.dispose() })
  }
}
window.near = () => {
  const m = crew.members()[0]
  const dx = spot.x - m.x, dz = spot.z - m.z, far = Math.hypot(dx, dz)
  Object.assign(player, { x: m.x + dx / far * 1.35, z: m.z + dz / far * 1.35, y: 1.3 - eyeHeight(player), yaw: Math.atan2(dx, dz), pitch: -.22 })
  player.yaw = Math.atan2(-(m.x - player.x), -(m.z - player.z))
  renderer.draw(game, player, 1 / 30, look)
}
