// The city remembers. Server-owned map changes that persist for the whole match.
// Data shape (agreed; extend, don't rename):
//   g.city = { mask, hp }  mask bit i = CHANGES[map][i] has happened; hp[i] = remaining hit points.
//   g.events gets { type: 'change', id, by, team } when one fires.
//   activateMap(map, shift, mask) returns the collision boxes for that mask.
// entry: { id, name, kind: 'open'|'close'|'flood'|'ice'|'dark',
//   trigger: { shoot: { x, y, z, r, hp } } | { hold: { x, z, seconds } },
//   boxes?, zone?: { minX, maxX, minZ, maxZ, x?, z?, r? }, crush?, prompt? (hold), line }
export const CHANGES = {
  storm: [
    { id: 'hydrant', name: 'Standpipe', kind: 'flood', trigger: { shoot: { x: -6.6, y: .6, z: 13.2, r: .45, hp: 60 } }, zone: { minX: -8.5, maxX: 8.5, minZ: 7, maxZ: 19 }, line: 'the standpipe is open. The street is flooding.' },
    { id: 'chandlery', name: 'Chandlery', kind: 'open', trigger: { shoot: { x: -13.9, y: .7, z: 8.6, r: .5, hp: 40 } }, zone: { minX: -15.2, maxX: -12.6, minZ: 4.5, maxZ: 8.1 }, line: 'they have burned the chandlery open.' },
    { id: 'crane', name: 'Crane load', kind: 'close', trigger: { shoot: { x: 23.2, y: 4.6, z: 17.9, r: .35, hp: 80 } }, zone: { minX: 21, maxX: 25.35, minZ: 17, maxZ: 18.8 },
      crush: true, boxes: [{ kind: 'crate', x: 23.175, z: 17.9, w: 4.35, d: 1.8, y: 0, h: 2.4, tone: 1 }], line: 'the load is down. Dock Lane is shut.' },
    { id: 'fusebox', name: 'Avenue fusebox', kind: 'dark', trigger: { shoot: { x: -6.9, y: 1.4, z: 5.6, r: .4, hp: 60 } }, zone: { minX: -8.5, maxX: 8.5, minZ: -26, maxZ: 23 }, line: 'the avenue is dark.' }
  ],
  ridge: [
    { id: 'shutter', name: 'Gallery shutter', kind: 'close', trigger: { hold: { x: 17.6, z: 1.4, seconds: 2 } }, prompt: 'Drop the shutter',
      zone: { minX: 18.5, maxX: 22.9, minZ: -.5, maxZ: .3 }, boxes: [{ kind: 'shutter', x: 20.7, z: -.1, w: 4.4, d: .8, y: 0, h: 4.85 }], line: 'the Gallery shutter is down.' },
    { id: 'column', name: 'Water column', kind: 'ice', trigger: { shoot: { x: -4, y: 1.5, z: -8, r: .45, hp: 60 } },
      zone: { minX: -8.5, maxX: .5, minZ: -12.5, maxZ: -3.5, x: -4, z: -8, r: 4.5 }, line: 'the water column has burst. The yard is ice.' },
    { id: 'drift', name: 'Snow ledge', kind: 'close', crush: true, trigger: { shoot: { x: -32, y: 3.4, z: -7.75, r: .4, hp: 50 } },
      zone: { minX: -36, maxX: -27.3, minZ: -9, maxZ: -7.6 }, boxes: [{ kind: 'drift', x: -31.65, z: -8.3, w: 8.7, d: 1.4, y: 0, h: .95 }], line: 'the snow ledge is down on Cliff Walk.' }
  ],
  cape: [
    { id: 'net', name: 'Cargo net', kind: 'close', crush: true, trigger: { shoot: { x: 0, y: 3.2, z: 19.2, r: .35, hp: 60 } },
      zone: { minX: -4, maxX: 4, minZ: 18.5, maxZ: 20 }, boxes: [{ kind: 'crate', x: 0, z: 19.25, w: 8, d: 1.5, y: 0, h: 2.4, tone: 1 }], line: 'the cargo net is down. The Portico is shut.' },
    { id: 'sluice', name: 'Sluice wheel', kind: 'flood', trigger: { hold: { x: 16, z: 13, seconds: 2 } }, prompt: 'Open the sluice',
      zone: { minX: 3, maxX: 15, minZ: 9, maxZ: 16 }, line: 'the sluice is open. The yard is flooding.' },
    { id: 'bond', name: 'Bonded store', kind: 'open', trigger: { shoot: { x: -22.2, y: .7, z: 5.1, r: .5, hp: 40 } },
      zone: { minX: -23.4, maxX: -21, minZ: -2, maxZ: 4.75 }, line: 'they have burned the bonded store open.' }
  ]
}
// The tram is older than this table; campaign saves carry it in the bit after Blackwater's four.
export const TRAM_BIT = 16
export const changed = (mask, map, id) => !!(mask & (1 << CHANGES[map].findIndex(c => c.id === id)))
export const inZone = (zone, p) => !!zone && p.x >= zone.minX && p.x <= zone.maxX && p.z >= zone.minZ && p.z <= zone.maxZ &&
  (!zone.r || Math.hypot(p.x - zone.x, p.z - zone.z) <= zone.r)
// The wheel or winch in reach that has not been worked yet, as an index into the map's list; else -1.
export const HOLD_REACH = 1.4
export const holdAt = (map, mask, p) => (CHANGES[map] ?? []).findIndex((c, i) => !(mask & 1 << i) && !!c.trigger.hold &&
  Math.hypot(p.x - c.trigger.hold.x, p.z - c.trigger.hold.z) <= HOLD_REACH)
