import { westGates } from '../shared/bay-west.js'
import { westernGulls } from './bay-gulls.js'
import { boatyard } from './bay-boatyard.js'
import { marina, harborTug } from './bay-marina.js'
import { gates } from '../shared/bay-explore.js'
import { terraces } from './bay-terraces.js'
import { headlands } from './bay-headlands.js'
import * as T from 'three'
import { streetscape } from './metro-kit.js'
import { goldenGate } from './bay-bridge.js'
import { bayCoast } from './bay-coast.js'

function shoreline(f) {
  f.box(0,-.72,0,104.1,1.43,104.1,0x615c4d,'stone')
  for(let i=-51;i<52;i+=2.8){
    if(!gates.some(([l,r])=>i>l-.12&&i<r+.12))f.pipe(i,-.53,-52.19,.17,2.76,0x3d3225,'stone',7)
    if(!westGates.some(([a,b])=>i>a-.26&&i<b+.26))f.pipe(-52.2,-.56,i,.19,2.81,0x3c3326,'stone',7)
  }
}

export function baySky(scene,quality) {
  const low=quality==='low'
  const kit=streetscape(low), world=kit.frame()
  goldenGate(kit.frame(-9,-205,-.177,.984),low)
  const {material:terrace,tiles}=terraces(world,low)
  const tideline=headlands(scene,low,world,tiles)
  const sky=bayCoast(scene,low,tideline)
  shoreline(world)
  marina(kit,low)
  const boat=boatyard(low)
  const tug=harborTug(scene,low,boat)
  const gulls=westernGulls(scene,low)
  const material=(roughness,metalness=0)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness})
  const group=kit.finish('San Francisco / Marin',{
    steel:material(.5,.29),light:new T.MeshBasicMaterial({ vertexColors:true }),
    leaf:new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.71}),
    boat,terrace,stone:material(.86),glass:material(.27,.43)
  })
  group.traverse(o=>{o.castShadow=false})
  scene.add(group)
  return (time,camera)=>{
    sky(time,camera)
    tug(time)
    gulls(time)
  }
}
