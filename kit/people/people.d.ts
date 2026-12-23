import type { Object3D, Mesh, Bone, Camera, Vector3, WebGLRenderer } from 'three'

export type Lod = 'hero' | 'near' | 'far'
export interface Person {
  name: string; lod: Lod; spec: Record<string, any>
  root: Object3D; model: Object3D; bones: Record<string, Bone>; morphs: Mesh[]; meshes: Mesh[]; acting: any
  update(dt: number, camera?: Camera): void
  play(name: string, options?: { fade?: number; loop?: boolean; speed?: number; at?: number; layer?: string; root?: boolean }): any
  act(cue: string): any
  stop(...args: any[]): any
  feel(mood: string, weight?: number, seconds?: number): any
  look(target: Object3D | Vector3 | null, weight?: number): void
  say(curves: any, time: number): any
  reach(hand: string, target: Object3D | Vector3 | null, weight?: number): any
  hold(object: Object3D | null, hand?: string, grip?: any): any
  hit(...args: any[]): any
  fall(...args: any[]): any
  getUp(clip?: string): any
  walkTo(target: Object3D | Vector3, options?: { speed?: number; run?: boolean; fade?: number; face?: Object3D | Vector3 | null }): any
  face(target: Object3D | Vector3): void
  aim(target: Object3D | Vector3 | null): void
  fire(strength?: number): void
  reload(): any
  shield(on?: boolean): void
  cup(on?: boolean): void
  joint(name: string, out: Vector3): Vector3
  readonly dead: boolean
  readonly state: any
  dispose(): void
}
export function assetBase(): string
export function setAssetBase(url: string): void
export const wetness: { value: number }
export function setWet(value: number): void
export function setRenderer(renderer: WebGLRenderer): void
export function preload(names: string[], options?: { lod?: Lod }): Promise<void>
export function unload(name: string, lod?: Lod): void
export function createPerson(name: string, options?: { lod?: Lod }): Person
