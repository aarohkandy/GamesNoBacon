import * as T from 'three'
import { cold, gold, iron, ivory, oxide } from './quays-craft.js'

const sides=[-1,1]
const hemp=0xb89c6d

function skiff(b,x,z,index) {
  const {box,rod}=b
  for(const s of sides) {
    box('paint',index%2?oxide:0x336160,x+s*.85,-.33,z,.11,.68,3.4)
    box('timber',ivory,x+s*.64,-.33,z-2.45,.11,.68,1.59,[0,s*.28,0])
    box('timber',ivory,x+s*.216,-.33,z-3.78,.11,.68,1.29,[0,s*.336,0])
  }
  box('iron',iron,x,-.32,z+1.64,1.6,.61,.1)
  box('timber',ivory,x,-.48,z,1.68,.31,3.6)
  box('timber',ivory,x,-.11,z,1.7,.1,.46)
  rod('iron',iron,[x,-.33,z+1.4],[x,1.55,z+1.4],.033)
  b.ball('lit',gold,x,1.54,z+1.4,.1)
}

// The Thread is a fleet of little hulls lashed side by side. Two missing
// boats leave a gap exactly where the last pair of lines falls slack.
function thread(b) {
  for(let j=0;j<8;j++){
    const x=-9.71-1.84*j, z=-3.87
    skiff(b,x,z,j)
    for(let k=-3;k<=3;k++)b.box('planks',ivory,x,.09,z+k*.29,1.813,.138,.277)
    for(const dir of sides){
      const dz=z+dir*.973
      b.post('timber',ivory,x+.81,.681,dz,.054,1.245)
      b.rope('cloth',hemp,[[x+.81,1.176,dz],[x-.11,1.028,dz],[x-1.03,1.176,dz]],.031,6)
      b.rod('iron',iron,[x+.94,.098,dz],[x-1.04,.098,dz],.051)
    }
  }
  for(const z of [-4.84,-2.9])b.rope('cloth',hemp,[[-8.9,1.176,z],[-7.8,.065,z],[-7.95,-.94,z]],.046)
}

function stretcherLift(b){
  const {box,rod,post}=b
  for(const dz of [-6.23,-3.17]){
    rod('iron',iron,[-15.22,5.868,dz],[-10.47,5.868,dz],.099)
    rod('iron',iron,[-12.49,4.63,dz],[-10.72,5.86,dz],.054)
    post('iron',iron,-11.1,4.47,dz,.036,2.79)
    b.add('brass',ivory,new T.TorusGeometry(.173,.037,6,16),-11.1,5.876,dz)
    for(const x of [-11.96,-10.24]) {
      rod('iron',iron,[-11.1,3.19,dz],[x,2.75,dz],.034)
      post('iron',iron,x,2.031,dz,.053,1.52)
      for(const y of [1.68,2.09])rod('iron',iron,[x,y,dz],[x,y,-4.7],.037)
    }
    box('iron',iron,-11.1,1.95,dz,1.78,.074,.059)
  }
  box('timber',ivory,-11.1,1.26,-4.7,1.93,.22,3.34)
  box('cloth',ivory,-11.1,1.51,-4.7,1.15,.31,2.28)
  box('cloth',0x588981,-11.1,1.55,-4.16,1.17,.39,1.28)
  box('cloth',ivory,-11.1,1.74,-5.49,.86,.18,.39,[.16,0,0])
  box('lit',cold,-10.16,1.28,-4.7,.031,.056,3.18)
}

function barge(b,ward) {
  const {box,rod,rope,post,sign}=b
  const finish=ward?0x497170:0x30363a
  // Bulwarks follow the hull into each rounded end, just above the tide.
  for(const [y,h,c] of [[-.622,.93,oxide],[.287,.941,finish],[.809,.112,ivory]]){
    box('paint',c,-15,y,-4.7,5.96,h,11.42)
    for(const s of sides)post('paint',c,-15,y,-4.7+s*5.71,2.968,h,2.968,24)
  }
  for(let j=-6;j<=6;j++){
    const z=-4.7+j*.833
    rod('window',j%3?gold:cold,[-12.024,.34,z],[-11.96,.34,z],.167,12)
    b.add('brass',ivory,new T.TorusGeometry(.18,.026,5,12),-11.957,.34,z,[0,Math.PI/2,0])
    post('iron',iron,-12.17,1.264,z,.025,.81)
  }
  rod('iron',ivory,[-12.17,1.668,-9.731],[-12.17,1.668,.331],.039)
  for(const z of [-10.1,.71]){
    post('iron',iron,-12.39,1.21,z,.128,.79)
    rope('iron',iron,[[-12.39,1.31,z],[-8.8,-.41,z+.12],[-5.03,.84,z<0?-8:.8]],.064)
  }
  const h=ward?5.47:3.53
  box('paint',ward?ivory:0x969189,-15.075,h/2+.42,-4.7,4.72,h-.84,9.62)
  for(const y of (ward?[2.01,4.38]:[2.01])){
    box('paint',finish,-15,y+1.025,-4.7,5.4,.213,10.16)
    for(let j=-4;j<=4;j++){
      const z=-4.7+j*1.035
      box('iron',iron,-12.68,y,z,.161,1.33,.814)
      box('window',ward?cold:gold,-12.587,y,z,.042,1.106,.663)
      box('iron',iron,-12.55,y+.163,z,.068,.064,.673)
      box('iron',iron,-12.55,y,z,.069,1.116,.038)
    }
  }
  if(ward) {
    stretcherLift(b)
    sign('SALT BATHS',-12.26,3.11,-4.7,3.74,.536,Math.PI/2)
    for(const z of [-8,-2.72]){
      post('iron',iron,-13.06,6.35,z,.041,2.01)
      box('cloth',ivory,-13.07,6.97,z-.71,.053,.77,1.39,[.058,.15,0])
    }
  } else {
    sign('MERCY',-12.263,3.129,-4.7,3.46,.639,Math.PI/2)
    post('paint',oxide,-15,4.82,-6.92,.741,3.31)
    post('iron',iron,-15,6.14,-6.92,.782,.699)
    post('brass',ivory,-15,5.717,-6.92,.789,.184)
    post('timber',ivory,-15,4.78,-1.796,.107,5.82,.062)
    rod('iron',iron,[-15,7.31,-1.8],[-13.17,1.18,1.94],.026)
    rod('iron',iron,[-15,7.31,-1.8],[-15,5.54,-6.89],.031)
    b.ball('lit',gold,-15,7.692,-1.79,.119)
  }
}

export function ferryTraffic(b,route){
  const {site,fleet}=route
  if(site==='thread')thread(b)
  if(site==='baths'||site==='mercy')barge(b,site==='baths')
  if(!site || fleet) {
    for(let i=0;i<(fleet?6:2);i++)skiff(b,-10-i*2.3,site?-14.82-.18*(i%3):-6-(i%3)*3.25,i)
  }
}
