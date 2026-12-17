import { describe,expect,it,vi } from 'vitest'
import { echoes,places } from '../src/story'
import { buildDistricts } from '../src/districts'
import { buildHarbor } from '../src/harbor'
import { buildUpper } from '../src/upper'
import { Navigator } from '../src/navigation'
import { Player,World,type Pos } from '../src/world'

const point=(x:number,z:number,y=0)=>({x,y,z})

function walk(w:World,start:Pos,route:Pos[]) {
  expect(route.length).toBeGreaterThan(0)
  const p=new Player()
  p.reset(start)
  for(const target of route) {
    p.stop()
    for(let i=0;i<2600 && Math.hypot(p.x-target.x,p.z-target.z)>.035;i++) {
      p.step(w,{forward:p.z-target.z,strafe:target.x-p.x,run:false,jump:false},1/60)
    }
    expect(Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z),
      `stopped at ${p.x}, ${p.y}, ${p.z} heading to ${JSON.stringify(target)}`).toBeLessThan(.08)
  }
}

describe('objective route guidance',()=>{
  it('returns one destination on a clear street and omits a zero-length route',()=>{
    const w=new World()
    w.floor(0,0,40,40,0)
    const nav=new Navigator(w)
    expect(nav.route(point(-8,0),point(8,0))).toEqual([point(8,0)])
    expect(nav.route(point(1,0),point(1,0))).toEqual([])
  })

  it('steers around thin walls and reuses a target from different starting points',()=>{
    const w=new World()
    w.floor(0,0,40,40,0)
    w.solid(.38,0,.02,18)
    w.solid(-5,8,11,.05)
    const nav=new Navigator(w)
    for(const start of [point(-9,0),point(-12,16),point(-2,2)]) {
      const route=nav.route(start,point(10,1))
      expect(route.at(-1)).toEqual(point(10,1))
      expect(route.length).toBeLessThan(8)
      walk(w,start,route)
    }
  })

  it('follows a narrow pier to a ramp, then returns to the lower deck',()=>{
    const w=new World()
    w.floor(0,0,15,15,0)
    w.floor(0,-12,3,10,0)
    w.floor(5,-16,10,3,0)
    w.ramp(10,-16,22,-16,3,0,4)
    w.floor(26,-16,8,8,4)
    const nav=new Navigator(w),a=point(-3,4),b=point(28,-14,4)
    for(const [start,end] of [[a,b],[b,a]]) {
      const route=nav.route(start,end)
      expect(route.at(-1)).toEqual(end)
      walk(w,start,route)
    }
  })

  it('keeps separated decks and water gaps impassable',()=>{
    const w=new World()
    w.floor(0,0,12,12,0)
    w.floor(0,0,22,4,4)
    w.floor(15,0,10,10,0)
    const nav=new Navigator(w)
    expect(nav.route(point(2,2),point(0,0,4))).toEqual([])
    expect(nav.route(point(-2,0),point(14,0))).toEqual([])
  })

  it('approaches solid objectives within reach and declines unreachable ones',()=>{
    const w=new World()
    w.floor(0,0,32,32,0)
    w.solid(0,0,1.2,1.2)
    const nav=new Navigator(w)
    const p=point(-11,-2),route=nav.route(p,point(0,0))
    walk(w,p,route)
    const last=route.at(-1)!
    expect(Math.hypot(last.x,last.z)).toBeLessThanOrEqual(1.5)
    expect(nav.route(p,point(0,-40))).toEqual([])
  })
})

it('walks the district route, including interiors, piers, and the sky garden',()=>{
  const w=new World()
  w.floor(0,-26,88,148,0)
  // The district builders paint signs on a canvas. This routes through the real
  // geometry without requiring browser rasterization in the physics test.
  const context=new Proxy({},{get:()=>()=>undefined})
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})})
  try {
    buildDistricts(w)
    buildUpper(w)
    buildHarbor(w)
  } finally {
    vi.unstubAllGlobals()
  }
  const nav=new Navigator(w)
  let a=point(0,27)
  for(const b of [...Object.values(places),...echoes.map(([p])=>p),point(0,27)]) {
    const start=performance.now()
    const route=nav.route(a,b)
    if(process.env.PROFILE_ROUTE) {
      const repeat=performance.now()
      for(let j=0;j<10;j++) nav.route(a,b)
      console.log('navigation',a,b,route.length,(repeat-start).toFixed(2),((performance.now()-repeat)/10).toFixed(3))
    }
    expect(route.length,`route from ${JSON.stringify(a)} to ${JSON.stringify(b)}`).toBeGreaterThan(0)
    const last=route.at(-1)!
    expect(Math.hypot(last.x-b.x,last.z-b.z,last.y-b.y)).toBeLessThanOrEqual(1.5)
    walk(w,a,route)
    a=last
  }
})
