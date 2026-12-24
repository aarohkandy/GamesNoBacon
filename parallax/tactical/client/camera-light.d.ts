export const GLARE: { on: number, off: number, after: number, gone: number, again: number }
export function createGlare(): (luma: number, t: number) => boolean
export function createScreenLight(root?: HTMLElement): { readonly lit: boolean, tick(luma: number, t: number): boolean, show(on: boolean): void, hand(present: boolean, lostMs: number, asking?: boolean): void, toggle(): void, hold(on: boolean): void, dispose(): void }
export function personLight(luma: number | null | undefined): void
export function personSeen(): number | null
