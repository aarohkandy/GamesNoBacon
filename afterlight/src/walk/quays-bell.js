import * as T from 'three'
import { iron, ivory, oxide } from './quays-craft.js'

// Cast bronze shell, its open mouth, striker, headstock and hand-spliced pull.
export function marketBell(b) {
  const {post,box,ball,add,rod,rope}=b
  const x=-1.36, z=-3.55, mast=-2, bronze=[1.55,1.41,1.21]
  b.shade(mast,z,1.36,1.34)
  box('stone',ivory,mast,.14,z,.51,.28,.55)
  post('iron',iron,mast,1.6,z,.109,2.98,.088,14)
  for(const y of [.32,.46,2.46,2.94,3.1])post('brass',ivory,mast,y,z,.149,.077)
  ball('brass',bronze,mast,3.2,z,.104)
  box('paint',0x365750,-1.57,2.988,z,1.23,.115,.163)
  rod('iron',iron,[mast,2.5,z],[-1.54,2.945,z],.044)
  rod('brass',ivory,[x,2.57,z],[x,2.95,z],.045)
  box('timber',ivory,x,2.745,z,.54,.124,.2)
  for(const dx of [-.19,.19])box('brass',bronze,x+dx,2.745,z,.055,.149,.218)
  const contour=[[.08,.55],[.17,.49],[.245,.22],[.341,.05],[.339,0],[.393,0],[.397,.039],
    [.352,.09],[.337,.132],[.28,.247],[.236,.473],[.213,.535],[.171,.571],[.067,.6],[.055,.652],[.006,.655]]
  const shell=new T.LatheGeometry(contour.map(([r,h])=>new T.Vector2(r,h)),40)
  add('brass',bronze,shell,x,1.956,z)
  for(const [r,h] of [[.39,.043],[.339,.128],[.245,.445],[.232,.49],[.167,.574]]) {
    add('brass',[2.25,1.94,1.45],new T.TorusGeometry(r,.012,6,36),x,1.956+h,z,[Math.PI/2,0,0])
  }
  post('iron',iron,x,2.106,z,.031,.523)
  ball('brass',ivory,x,1.898,z,.083)
  post('cloth',0xc4a774,x,1.78,z,.036,.13)
  return b.assembly('Bell / braided pull',()=>{
    const end=1.456
    post('cloth',0xc4a774,x,(1.72+end)/2,z,.036,1.72-end)
    for(let i=0;i<4;i++)post('cloth',i===1?oxide:ivory,x,end+i*.022,z,.049,.021)
    for(let j=0;j<3;j++) {
      const path=[]
      for(let k=0;k<=66;k++){
        const a=k*Math.PI/33, twist=a*8+j*2.094
        path.push([x+Math.sin(a)*.119+.017*Math.sin(twist),1.247+Math.cos(a)*.216,z+.017*Math.cos(twist)])
      }
      rope('cloth',j===1?0xa58a5b:ivory,path,.017,72)
    }
  })
}
