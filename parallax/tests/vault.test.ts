import { describe, expect, it, vi } from 'vitest'
import * as T from 'three'
import { World, Player } from '../src/world'
import { Navigator } from '../src/navigation'
import { buildVault } from '../src/vault'
import { buildDistricts } from '../src/districts'

function room(withDistricts=false){
  const world=new World()
  world.floor(0,-26,88,148,0)
  const ctx=new Proxy({}, {get:()=>()=>undefined})
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})})
  const cue=vi.fn(),toast=vi.fn()
  try{
    if(withDistricts)buildDistricts(world)
    const quest=buildVault({world,cue,toast})
    world.bake()
    return {world,quest,cue,toast}
  }finally{vi.unstubAllGlobals()}
}

const door={x:42,y:0,z:19.5}, inside={x:49,y:0,z:19.5}
const eye=new T.Vector3(49,1.64,19.5)
const aim=(n:number)=>{
  const position=new T.Vector3(56.7,2.08,[0,19.5,23.5,15.5][n])
  return new T.Ray(eye,position.sub(eye).normalize())
}

describe('Midnight Atlas',()=>{
  it('keeps an open approach from the plaza and a physical barrier until the visitor activates it',()=>{
    const {world,quest}=room(true)
    expect(new Navigator(world).route({x:0,y:0,z:27},door).at(-1)).toMatchObject(door)
    const p=new Player()
    p.reset(door,-Math.PI/2)
    const walk=()=>p.step(world,{forward:1,strafe:0,run:false,jump:false},1/60)
    for(let i=0;i<50;i++)walk()
    expect(p.x).toBeLessThan(44.1)
    expect(quest.prompt(p)).toMatch(/Open/)
    expect(quest.interact(p)).toBe(true)
    for(let i=0;i<42;i++)quest.tick(i/60,1/60,p)
    for(let i=0;i<70;i++)walk()
    expect(p.x).toBeGreaterThan(49)
    expect(world.ground(p.x,p.z)).toBe(0)
    expect(new Navigator(world).route(inside,door).at(-1)).toMatchObject(door)
    expect(quest.prompt(p)).toMatch(/lens/)
    quest.tick(2,.016,p)
    expect(quest.status!()).toContain('0 of 3')
    quest.tick(3,.016,door)
    expect(quest.status!()).toBe('')
  })
  it('requires a real aim ray inside, rejects a blocked or wrong lens, and tolerates a held pinch',()=>{
    const {quest,world,cue}=room()
    expect(quest.tag!(aim(1),inside)).toBe(false)
    expect(quest.interact({x:0,y:0,z:27})).toBe(false)
    quest.interact(door)
    expect(quest.tag!(aim(1),door)).toBe(false)
    expect(quest.tag!(new T.Ray(eye,new T.Vector3(-1,0,0)),inside)).toBe(false)
    world.solid(52,19.5,1,1,0,3)
    expect(quest.tag!(aim(1),inside)).toBe(false)
    world.solids.pop()
    for(const [n,stage] of [[2,1],[1,2],[1,2],[3,1],[1,2],[2,3],[3,4]]){
      quest.tick(stage,.1,inside)
      expect(quest.tag!(aim(n),inside)).toBe(true)
      expect(quest.save()).toBe(stage)
    }
    expect(quest.target!()).toBeNull()
    expect(quest.tag!(aim(3),inside)).toBe(false)
    expect(cue).toHaveBeenCalledWith('secret')
  })
  it('restores progress, moving constellations and shutters without stale or corrupted unlocks',()=>{
    const {quest,world}=room()
    const whale=world.scene.getObjectByName('Atlas • Vale’s star whale')!
    const harbor=world.scene.getObjectByName('Atlas • the harbor constellation')!
    expect(whale.visible).toBe(false)
    quest.restore(3)
    expect(quest.target!()).toEqual(inside)
    expect(world.blocked(44.42,0,19.5)).toBe(false)
    quest.tag!(aim(3),inside)
    quest.tick(3,.05,inside)
    expect(harbor.visible&&whale.visible).toBe(true)
    const start=harbor.position.clone()
    quest.restore(4)
    quest.tick(8,.05,door)
    expect(harbor.position.distanceTo(start)).toBeGreaterThan(1)
    for(const invalid of [0,5,NaN,-1,.5]){
      quest.restore(invalid)
      expect(quest.save()).toBe(0)
      expect(world.blocked(44.42,0,19.5)).toBe(true)
      expect(whale.visible||harbor.visible).toBe(false)
    }
  })
  it('keeps the secret area within a modest draw budget and optical benches in clear sight',()=>{
    const {world,quest}=room()
    quest.restore(1)
    world.scene.updateMatrixWorld(true)
    const geometry=world.scene.children.filter(o=>o.name.startsWith('City / '))
    let triangles=0
    world.scene.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
    })
    expect(triangles).toBeLessThan(29000)
    expect(world.scene.children.length).toBeLessThan(20)
    for(const n of [1,2,3]){
      const ray=aim(n)
      const hits=new T.Raycaster(ray.origin,ray.direction,0,7.7).intersectObjects(geometry)
      expect(hits).toHaveLength(0)
    }
  })
})
