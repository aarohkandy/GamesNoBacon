import type { LightState } from './fist'
export function createAdvice(): (seen: { luma?: number; fps?: number; light?: LightState; turned?: boolean }, t: number) => string
export function createHelp(video: HTMLVideoElement, root?: HTMLElement): { fizzled(t: number): void; tick(light: LightState, fps: number, t: number): void; hide(): void; dispose(): void }
