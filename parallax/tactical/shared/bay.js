// A condensed, fictional north waterfront. x east, -z out to the bay.
// Clock and cannery lanes turn into covered routes. Both teams can circle
// behind either site along the continuous seawall and outer service roads.
export const bounds = { minX:-52, maxX:52, minZ:-52, maxZ:52 }
export const sites = [
  { id:'A', x:-30, z:-13, r:4.8 },
  { id:'B', x:29, z:-13, r:4.8 }
]
function start(z,sign,yaw) {
  return [[0,0],[-2.1,1.7],[2.1,1.7],[-4.2,3.6],[4.2,3.6]]
    .map(([x,depth]) => ({ x, z:z+sign*depth, yaw }))
}
export const spawns = { a:start(39,1,0), b:start(-37,-1,Math.PI) }

export const callouts = [
  ['Powell',0,39],['Cable shed',43,33],['Cannery',-30,22],['North Beach',-29,40],
  ['Sea wall',-47,19],['Crabwalk',-39,-6],['Fisherman’s Wharf',-30,-13],
  ['Fish market',-19,1],['Jetty',-45,-43],['Net loft',-22,-29],['Ferry slip',0,-41],
  ['Harbor arcade',1,-21],['Streetcar',0,10],['Hyde',-13,15],['Viaduct',3,26],
  ['Embarcadero',18,27],['Substation',13,8],['Merchants',18,-4],
  ['Clocktower',29,-13],['Mezzanine',40,-3],['Drydock',44,-32],['Pier 43',24,-45],
  ['Customs',13,-30],['Telegraph',47,13],['Turntable',0,48]
].map(([name,x,z]) => ({ name,x,z }))

// These extents also drive the rendered storefronts, tram and dock fittings.
// Lintels and balconies live above actual walkable paths.
export const boxes = []
function block(kind, x0,z0,x1,z1, h, tone=0, y=0) {
  boxes.push({ kind, x:(x0+x1)*.5, z:(z0+z1)*.5, y, w:x1-x0, d:z1-z0, h, tone })
}
const shop = (...args) => block('shop',...args)
const wharf = (...args) => block('wharf',...args)
const goods = (...args) => block('goods',...args)
const palm = (x,z,tone=0) => block('palm',x-.81,z-.81,x+.81,z+.81,.88,tone)
const arch = (x0,z0,x1,z1,h,tone=0) => block('arch',x0,z0,x1,z1,h,tone,4.25)
const van = (x,z,tone=0) => block('van',x-1,z-2.55,x+1,z+2.55,2.28,tone)
const rail = (...args) => block('rail',...args)
rail(-52.24,-52.24,-52,52.24,1.07)
rail(-52,-52.24,52,-52,1.07)
rail(52,-52.24,52.24,52.24,1.07)
rail(-52,52,52,52.24,1.07)

// Powell Street. Five clear spawn slots, then a choice of three exits.
shop(-49,44,-36,52,13.5,2)
shop(-36,42,-25,52,10.4,1)
shop(-25,43,-14,52,13.5,3)
shop(-14,46,-9,52,10.3,6)
shop(9,46,20,52,10.8,5)
shop(20,44,31,52,14,0)
shop(31,45,47,52,10,3)
shop(-28,24,-17,34,13.4,3)
shop(-17,20,-7,33,10.2,0)
shop(7,21,18,33,13.6,2)
shop(18,23,25,35,10.5,4)
shop(30,23,38,35,11.5,1)
wharf(45,19,52,34,6.8,3)
arch(38,26,45,31,1.7,3)
goods(42,19,45,21,1.85,1)
palm(-19,35.4)
palm(9.4,34.25)
palm(26.3,32.2)
van(-5.5,27.4,1)
van(42,38.8,2)
goods(27.4,19,31,21,1.22)
goods(31,20,33,23,2.16,2)
palm(-4.7,46.8,1)
palm(5.5,47,1)

// Western cannery and promenade. The upper trestle is in extensions.js.
wharf(-44,24,-34,36,8,1)
wharf(-52,39,-48,49,5.4,2)
goods(-39.4,20,-36,24,2.2)
goods(-36,21,-34,23,1.18,1)
goods(-51,12,-48,15,1.48,1)
wharf(-51,-4,-45,6,4.2,0)
goods(-47.5,-6,-45,-4,1.4,2)
goods(-48,-24,-46,-20,2.25,1)
goods(-46,-24,-44,-22,1.1)
wharf(-35,1,-26,14,6.4,2)
wharf(-26,4,-22,12,5.2,1)
arch(-22,5,-16,11,2.4,2)
goods(-27,14,-25,16,1.7)
goods(-35,-1,-32,1,.94,2)
goods(-20,13,-17.5,15,1.45,1)
wharf(-16,-4,-8,13,8.25,3)
palm(-12,14.4)
palm(-8,18.5)

// Wharf market. Service doors remain visible on either side of the tackle shop.
wharf(-23,-22,-16,-10,6.8,1)
goods(-25,-13,-23,-10,1.27,2)
goods(-34.4,-9,-31.6,-6,2.25,1)
goods(-31.6,-8.95,-29.5,-6.9,1.14)
goods(-31,-19.5,-28,-17.15,1.86,2)
wharf(-44,-34,-33,-28,5.1,1)
goods(-35,-28,-33,-26,1.45)
wharf(-28,-35,-19,-28,7.2,2)
arch(-33,-34,-28,-29,1.5)
goods(-17,-32,-14.5,-30,2.18,2)
wharf(-38,-49,-31,-41,5.2,3)
goods(-50,-37,-47.5,-35,1.74,2)
goods(-26,-47,-22,-44,2.4)
goods(-24,-44,-22,-42,1.12,1)
goods(-15,-41,-12,-39,1.25,1)

// Median streetcar and turnouts break up both long avenues.
block('tram',-1.36,5.8,1.36,15.5,3.45)
palm(5.25,20)
palm(-5.4,12.3)
palm(5.4,-2)
van(-5.62,-4.55,2)
block('kiosk',-6,-28,5.5,-24,4.8,1)
goods(5.5,-27,7.3,-24.3,1.48)
wharf(-10.8,-20,-4,-12,6.85,1)
arch(-4,-18.5,4,-13.5,2.05,2)
wharf(4,-20,11,-11,7.25,3)
goods(4,-11,6,-9,1.38,2)
goods(-10,-46,-6,-43,2.42,2)
goods(6,-44,8.4,-41,1.3,0)
wharf(13,-49,21,-40,5.44,0)
goods(21,-44,23,-42,1.16)
goods(33,-49,37,-46,2.42,1)
wharf(40,-44,51,-38,6.35,2)
goods(46,-38,49,-35.5,1.32)

// Ferry clock and covered merchants' mezzanine. East arcade connects
// Telegraph to the plaza by the substation. The cloister is open at grade.
shop(9,-3.5,15,5,8,2)
block('kiosk',15,5,19,12,4.4,3)
shop(23,2,34,12,9.6,4)
arch(19,6,23,10,2.6)
palm(14,17)
palm(21.7,3)
van(36,14,0)
shop(45,2,52,13,13.5,2)
shop(45,-10,52,2,10.4,0)
goods(42,-9.7,45,-7.4,1.67,1)
shop(16,-21,22,-8,10,1)
goods(19,-8,21,-6.4,.92)
wharf(13,-34,20,-27,6.8,2)
goods(20,-31,22,-28,1.62)
wharf(26,-36,37,-29,7.6,3)
goods(24,-35,26,-33,1.86,1)
goods(29,-28,32,-26.5,1.21,1)
block('clock',35,-26,42,-19,15.24)
arch(42,-25,47,-19,2.94)
wharf(47,-31,52,-18,6.5,1)
goods(27,-19,30,-17.3,1.37)
goods(31.25,-9,34,-6,2.25,2)
goods(29.25,-8,31.25,-6,1.09,1)
palm(24,-12)
palm(33,-21.4)

export const nav = [
  [0,39],[-9,38],[-22,38],[-31,38],[-43,39],[-47,35],[-47,22],[-44,15],
  [-43,7],[-43,-8],[-43,-18],[-49.5,-26],[-47,-32],[-44,-39],[-41,-48],
  [-30,26],[-31,18],[-24,19],[-20,8],[-18,0],[-21,-6.4],[-26,-3],[-31,-3.1],
  [-37,17],[-36,12],[-37,-14],[-35,-17],[-30,-13],[-28,-10],[-27,-17],[-25,-20],
  [-31,-24],[-30,-31],[-30,-39],[-22,-25],[-15,-36],[-13,-23],[-13,-11],[-12,-7],
  [0,28],[4,19],[-3,11],[-3,2],[4,5],[0,-4],[0,-15],[1,-21.8],[-10,-25],
  [10,-23],[9,-30],[0,-37],[24,-47],[23.5,-38],[39,-36],[44,-29],[44,-21],[47,-15],
  [7,38],[20,39],[28,34],[39,37],[40,28],[40,17],[42,14],[44,17],[40,22],[31,15.5],[27,26],[21,16],
  [8,16],[12.9,8],[21,8],[18,-2],[14,-11],[18,-24],[24,-20],[29,-13],
  [32,-17],[35,-12],[30,-23],[25,-9],[28,-6],[36,-3],[36.5,9],[39,-16.5]
].map(([x,z]) => ({ x,z }))
