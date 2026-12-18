import { boxes } from './ridge.js'
import { block, cutRail } from './walkway.js'

// The commercial blocks lie below a separate railway viaduct. Keep all three
// gates aligned with gaps between the Night Market, Relay Club and Dispatch.
const parapet=boxes.find(b=>b.kind==='curb'&&b.x>36)
export const lanternGates=cutRail(parapet,false,[[-30.56,-24.53],[1.63,3.98],[25.13,30.68]])
const width=79
export const eastLimit=width
export const garden=5.04
export const stairs=[60.52,72.76]
export const rails=[-18,0,18]
export const shops=[
  block('noodles',67.5,17.2,79,30.7,13.36),
  block('vinyl',67.5,4.36,79,17.2,10.29),
  block('laundry',38.64,6.5,43.3,19.34,8.18),
  block('inn',38.64,-21.15,43.3,-6.37,16.52),
  block('cinema',68.7,-3.89,79,4.36,14.31)
]
export const terrace=[
  block('deck',59.2,-33,77.45,-19.2,.43,garden-.43),
  block('fence',59.2,-33,59.38,-19.2,1.18,garden),
  block('fence',59.2,-33,77.45,-32.82,1.18,garden),
  block('fence',77.27,-33,77.45,-19.2,1.18,garden),
  block('fence',59.2,-19.35,stairs[0],-19.2,1.18,garden),
  block('fence',stairs[0]+3.37,-19.35,stairs[1],-19.2,1.18,garden),
  block('fence',stairs[1]+3.37,-19.35,77.45,-19.2,1.18,garden),
  block('grove',65.87,-27.28,70.59,-22.72,.58,garden),
  block('bench',71.65,-32.58,75.12,-31.85,.94,garden),
  block('bench',59.86,-29.32,60.65,-25.26,.94,garden),
  block('grove',61.89,-32.43,65.79,-30.36,.52,garden),
  block('grove',74.12,-28.15,76.93,-25.67,.52,garden)
]
for(const x of [59.48,68.06,77.17]){
  for(const z of [-32.66,-26.27,-19.74])terrace.push(block('timber',x-.22,z-.22,x+.22,z+.22,garden-.43))
}
for(const x of stairs){
  for(let i=0;i<28;i++) {
    const a=-8.56-(i+1)*.38,h=garden*(i+1)/28
    terrace.push(block('stair',x,a,x+3.37,a+.38,h))
    for(const u of [x-.13,x+3.37])terrace.push(block('handrail',u,a,u+.13,a+.38,h+1.08))
  }
}

export const furniture=[
  ...rails.map(z=>block('concrete',46.73,z-.9,49.07,z+.9,4.85)),
  block('grove',39.17,31.57,43.38,34.76,.58),
  block('grove',49.93,30.15,53.32,34.73,.58),
  block('grove',61.55,31.88,65.8,34.77,.58),
  block('grove',38.55,-34.65,43.92,-31.88,.61),
  block('grove',52.04,-34.65,56.19,-31.88,.61),
  block('bench',49.08,30.23,49.88,33.99,.94),
  block('bench',61.85,30.84,65.57,31.7,.94),
  block('pot',66.72,17.53,67.5,18.31,1.17),
  block('pot',66.72,29.72,67.5,30.47,1.17),
  block('arch',55.27,22.21,56.26,23.2,6.84),
  block('arch',55.27,30.74,56.26,31.73,6.84),
  block('pillar',53.89,-6.43,54.86,-5.46,8.34),
  block('pillar',54.89,1.32,55.86,2.29,8.34),
  block('pillar',63.89,-6.43,64.86,-5.46,8.34),
  block('pillar',64.89,1.32,65.86,2.29,8.34)
]
export const lanternWalk=[
  ...lanternGates.sections,...terrace,...shops,...furniture,
  block('parapet',36,-36,width,-35.61,1.28),
  block('parapet',36,35.61,width,36,1.28),
  block('parapet',width-.39,-35.61,width,35.61,1.28)
]
export const corners=[
  ['S King Street',41,27],['Friendship Gate',55,26.6],['Lantern Court',60,20],
  ['Record café',65,10],['East viaduct',45,12],['Maynard Avenue',47,-9],
  ['Upper station',58,-2],['Japantown',47,-26],['Kobe Terrace',67,-25],
  ['Garden steps',63,-13],['Tea garden',74,-16],['Night cinema',67,.22]
].map(([name,x,z])=>({name,x,z}))
