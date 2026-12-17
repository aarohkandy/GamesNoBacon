// Streets are built from a handful of continuous surfaces. Inlaid lines and
// drainage give landmarks at ground level without obscuring player outlines.
export function layStreets(frame, atlas) {
  const world = frame(0,0)
  const palette = [0xd0beaa, 0xe1cbb0, 0xdccbb3, 0xe5d7be, 0xddc9b2]
  const stripe = 0xf4e7cb
  function pad(x0, z0, x1, z1, tone) {
    world.top((x0 + x1)/2, 0, (z0 + z1)/2, x1 - x0, z1 - z0, palette[tone], 'paving')
  }
  pad(-37,-37,-27,37,0)
  pad(-27,-37,-14,37,2)
  pad(-14,-37,14,-21,1)
  pad(-14,-21,14,15,2)
  pad(-14,15,14,37,3)
  pad(14,-37,37,-6,1)
  pad(14,-6,37,37,4)
  function curb(x,z,w,d) {
    world.top(x,.004,z,w,d,0xb7a896,'stone')
    world.top(x,.006,z,w < d ? .047 : w,w < d ? d : .047,0xf4e5cb,'stone')
  }
  curb(-27,0,.37,72)
  curb(-14,0,.28,72)
  curb(14,0,.28,72)
  curb(0,-21,28,.36)
  curb(0,15,28,.36)
  curb(25,-6,22,.26)
  for (let i = 0; i < 24; i++) {
    world.top(-35.49,.007,-34.5 + i * 3,.13,1.53,stripe,'metal')
    world.top(-34.98,.0065,-34.5 + i * 3,.12,.59,0xc08439,'metal')
  }
  function drain(x, z, horizontal) {
    const f = frame(x,z,horizontal ? 0 : 1,horizontal ? 1 : 0)
    f.top(0,.009,0,2.34,.4,0x999188,'metal')
    f.top(0,.012,0,2.25,.303,0x504f4b,'metal')
    for (let i = -12; i <= 12; i++) f.top(i * .088,.015,0,.041,.301,0x99978b,'metal')
  }
  for (const [x,z,h] of [
    [-8,26,0],[11,26,0],[-32,6,1],[-8,-28,0],[-9,-7,1],[6,-4,1],
    [26.75,6,0],[9,14,1],[12,3,0],[29,-17,1],[-19.6,-15,0],[-24,21,1],[21,20,0]
  ]) drain(x,z,h)
  for (const [x,z] of [[-6,26],[7.45,-25],[7.3,10.15],[-11.45,-11.2],[-28.44,-16.2],[28.4,-3.1]]) {
    world.top(x,.018,z,.76,.76,0xb3aba0,'graphics',atlas.hatch)
  }
  // The harbour survey mark identifies Quay even when looking straight down.
  world.top(0,.019,25.64,3.06,3.06,0xf5e7cf,'graphics',atlas.compass)
  // The survey crew painted paired chevrons over the pavers at each fork.
  // Keeping the same stone coordinates carries the grout through the paint.
  function chevrons(x,z,nx,nz,color) {
    const mark = frame(x,z,nx,nz)
    for (const offset of [-.22,.22]) {
      const p = (u,v) => mark.p(u,.011,offset + v)
      mark.quad('paving',color,p(-.54,-.08),p(0,.23),p(0,.057),p(-.54,-.253))
      mark.quad('paving',color,p(0,.23),p(.54,-.08),p(.54,-.253),p(0,.057))
    }
  }
  const jetty = 0xcc6c42, atrium = 0x39858a
  for (const z of [25.64,-25.84]) {
    chevrons(-2.65,z,-1,0,jetty)
    chevrons(2.65,z,1,0,atrium)
  }
  chevrons(-23.26,23.36,0,-1,jetty)
  chevrons(18.27,10.25,0,-1,atrium)
  // Faded double stripes at the portico and passage thresholds.
  for (const [x,z,width] of [[0,22.06,7.95],[0,16.99,7.95],[29,11.4,5.96],[-23.26,21.4,4.43]]) {
    world.top(x,.0125,z,width,.077,0xad8455,'metal')
    world.top(x,.014,z + .137,width,.062,stripe,'metal')
  }
}
