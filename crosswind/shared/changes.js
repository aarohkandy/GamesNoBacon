// The city remembers. Server-owned map changes that persist for the whole match.
// Data shape (agreed; extend, don't rename):
//   g.city = { mask, hp }  mask bit i = CHANGES[map][i] has happened; hp[i] = remaining hit points.
//   g.events gets { type: 'change', id, by, team } when one fires.
//   activateMap(map, shift, mask) returns the collision boxes for that mask.
// entry: { id, name, kind: 'open'|'close'|'flood'|'ice'|'dark',
//   trigger: { shoot: { x, y, z, r, hp } } | { hold: { x, z, seconds } },
//   boxes?, zone?: { minX, maxX, minZ, maxZ }, line }
export const CHANGES = {
  storm: [
    { id: 'hydrant', name: 'Standpipe', kind: 'flood', trigger: { shoot: { x: -6.6, y: .6, z: 13.2, r: .45, hp: 60 } }, zone: { minX: -8.5, maxX: 8.5, minZ: 7, maxZ: 19 }, line: 'the standpipe is open. The street is flooding.' },
    { id: 'chandlery', name: 'Chandlery', kind: 'open', trigger: { shoot: { x: -13.9, y: .7, z: 8.6, r: .5, hp: 40 } }, zone: { minX: -15.2, maxX: -12.6, minZ: 4.5, maxZ: 8.1 }, line: 'they have burned the chandlery open.' },
    { id: 'crane', name: 'Crane load', kind: 'close', trigger: { shoot: { x: 23.2, y: 4.6, z: 17.9, r: .35, hp: 80 } }, zone: { minX: 21, maxX: 25.35, minZ: 17, maxZ: 18.8 },
      crush: true, boxes: [{ kind: 'crate', x: 23.175, z: 17.9, w: 4.35, d: 1.8, y: 0, h: 2.4, tone: 1 }], line: 'the load is down. Dock Lane is shut.' },
    { id: 'fusebox', name: 'Avenue fusebox', kind: 'dark', trigger: { shoot: { x: -6.9, y: 1.4, z: 5.6, r: .4, hp: 60 } }, zone: { minX: -8.5, maxX: 8.5, minZ: -26, maxZ: 23 }, line: 'the avenue is dark.' }
  ],
  ridge: [],
  cape: []
}
// The tram is older than this table; campaign saves carry it in the bit after Blackwater's four.
export const TRAM_BIT = 16
export const changed = (mask, map, id) => !!(mask & (1 << CHANGES[map].findIndex(c => c.id === id)))
