import type { LightState } from './fist'
export function createAdvice(): (seen: { luma?: number; fps?: number; light?: LightState; turned?: boolean; span?: number | null }, t: number) => string
export function createHelp(video: HTMLVideoElement, root?: HTMLElement): { fizzled(t: number): void; tick(light: LightState, fps: number, t: number, span?: number | null): void; hide(): void; dispose(): void }
export function createRings(root?: HTMLElement): { show(light: LightState): void; hide(): void; dispose(): void }
export const ACTS: Record<string, [string, string, string, string]>
export function words(act: string, camera: boolean): string
export function actOf(text: string): string
export function picture(act: string, camera: boolean): string
export const DARK: string
export function missing(act: string, state?: { seen?: boolean; both?: boolean; open?: boolean; dark?: boolean }): string
export const OPEN: string
export const HELP_AT: number
export const GO_AT: number
export const HELP_DARK: string
export const HELP_LIT: string
export function createHelpLamp(doc?: Document): { show(on: boolean): void; mouse(on: boolean): void; line(on: boolean): void; dispose(): void }
