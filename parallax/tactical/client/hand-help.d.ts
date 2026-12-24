import type { LightState } from './fist'
export function createAdvice(): (seen: { luma?: number; fps?: number; light?: LightState; turned?: boolean; teach?: boolean; span?: number | null }, t: number) => string
export function createHelp(video: HTMLVideoElement, root?: HTMLElement): { fizzled(t: number): void; tick(light: LightState, fps: number, t: number, teach?: boolean, span?: number | null): void; hide(): void; dispose(): void }
export function createRings(root?: HTMLElement): { show(light: LightState): void; hide(): void; dispose(): void }
