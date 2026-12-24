// The fittings under Frostline's roofs: the lamps that light them, the stoves, and
// real ceilings of limewashed boards, joists and roof lanterns.
import { rooms } from './ridge-light.js'
import { placeProps } from './dress-kit.js'

const enamel = 0x24443a, iron = 0x2b3136, brass = 0xc9a25e, cream = 0xffe2b0, flame = 0xff8a32

// An enamel cone on a rod: dark green outside, white inside round the bulb.
function pendant(world, f, lamp, ceiling, low) {
  const { x, y, z } = lamp
  const sides = low ? 10 : 20
  const ring = (r, h) => Array.from({ length: sides }, (_, i) => {
    const a = i * Math.PI * 2 / sides
    return world.p(x + Math.cos(a) * r, h, z + Math.sin(a) * r)
  })
  const rim = ring(.34, y), lip = ring(.355, y - .018), belly = ring(.235, y + .115), neck = ring(.085, y + .19)
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    f.quad('metal', enamel, belly[i], neck[i], neck[j], belly[j])
    f.quad('metal', enamel, rim[i], belly[i], belly[j], rim[j])
    // The rolled lip, chipped to bare iron.
    f.quad('metal', i % 7 === 3 ? 0x6a5442 : iron, lip[i], rim[i], rim[j], lip[j])
    // The white inside of the shade: hot round the bulb, falling off to the lip.
    f.quad('glow', 0xd8a868, neck[i], belly[i], belly[j], neck[j])
    f.quad('glow', 0x94704a, belly[i], rim[i], rim[j], belly[j])
  }
  world.solid(x, y + .24, z, .13, .11, .13, iron, 'metal')
  world.solid(x, y + .035, z, .075, .09, .075, cream, 'glow')
  // The bulb's holder, down from the socket inside the shade.
  world.solid(x, y + .12, z, .045, .17, .045, iron, 'metal')
  const top = ceiling - .02
  world.solid(x, (y + .28 + top) / 2, z, .028, top - y - .28, .028, iron, 'metal')
  world.solid(x, top - .025, z, .17, .05, .17, iron, 'metal')
}

function stoveWorks(frame, lamp, ceiling) {
  // lamp.yaw turns the firebox door out of its corner.
  const f = frame(lamp.x, lamp.z, Math.sin(lamp.yaw), Math.cos(lamp.yaw))
  f.solid(0, .4, .315, .21, .19, .02, flame, 'glow')
  for (const u of [-.07, 0, .07]) f.solid(u, .4, .33, .017, .21, .012, iron, 'metal')
  f.solid(0, .28, .33, .28, .03, .05, brass, 'metal')
  // Stovepipe up and out through the roof.
  f.solid(0, (ceiling + .86) / 2, -.06, .13, ceiling - .86, .13, iron, 'metal')
  for (let y = 1.3; y < ceiling; y += .9) f.solid(0, y, -.06, .16, .05, .16, 0x3d4449, 'metal')
  f.solid(0, ceiling - .03, -.06, .34, .045, .34, iron, 'metal')
  f.solid(0, .016, .12, 1.05, .032, .95, 0x55595c, 'stone')
}

// Limewashed boards on joists. The bare underside of the roof slab read as a black hole.
function ceiling(world, room, low) {
  const b = room.box
  const x0 = b.x - b.w / 2 + .02, x1 = b.x + b.w / 2 - .02
  const z0 = b.z - b.d / 2 + .02, z1 = b.z + b.d / 2 - .02
  // Clear of the roof slab's underside (b.y - .011): 3 mm above it, the boards hid and bare gloss metal showed.
  const y = b.y - .02
  const board = low ? .62 : .31
  const count = Math.ceil((z1 - z0) / board)
  const tones = [0xa49d8e, 0x969082, 0xb0a999, 0x8b8477]
  const span = (z1 - z0) / count
  for (let i = 0; i < count; i++) {
    const lo = z0 + i * span, hi = lo + span - .012
    world.quad('ceiling', tones[(i * 5 + (i >> 2)) % 4], world.p(x0, y, lo), world.p(x1, y, lo), world.p(x1, y, hi), world.p(x0, y, hi))
  }
  // Two iron-strapped spine beams run the length of the room, across the rafters.
  if (b.w > 10) {
    for (const x of [b.x - b.w * .26, b.x + b.w * .26]) {
      world.solid(x, b.y - .15, b.z, .24, .28, b.d - .1, 0x9a7a5c, 'timber')
      for (let z = z0 + 1.6; z < z1 - 1; z += 3.2) world.solid(x, b.y - .15, z, .27, .31, .07, iron, 'metal')
    }
  }
}

// A glazed roof lantern: the dusk sky seen through the roof, over each skylight lamp.
function lantern(world, lamp, b, loc) {
  const y = b.y - .045, w = 2.4, d = 1.5
  const { x, z } = lamp
  world.quad('glazing', 0xffffff, world.p(x - w / 2, y, z - d / 2), world.p(x + w / 2, y, z - d / 2),
    world.p(x + w / 2, y, z + d / 2), world.p(x - w / 2, y, z + d / 2), loc.dusk)
  for (const u of [-w / 2, -w / 6, w / 6, w / 2]) world.solid(x + u, y - .035, z, .07, .07, d + .1, iron, 'metal')
  for (const v of [-d / 2, 0, d / 2]) world.solid(x, y - .035, z + v, w + .1, .07, .07, iron, 'metal')
}

export function furnishRooms(scene, frame, loc, low) {
  const world = frame(0, 0)
  const stoves = []
  for (const room of rooms) {
    const b = room.box
    ceiling(world, room, low)
    for (const lamp of room.lamps) {
      if (lamp.kind === 'pendant') pendant(world, world, lamp, b.y, low)
      else if (lamp.kind === 'stove') {
        stoveWorks(frame, lamp, b.y)
        stoves.push(['barrel_stove', lamp.x, .03, lamp.z, lamp.yaw, 1])
      } else if (lamp.kind === 'skylight') lantern(world, lamp, b, loc)
    }
  }
  placeProps(scene, 'ridge stoves', stoves, { shadow: !low })
}
