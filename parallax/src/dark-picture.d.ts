export const DARK: { on: number, off: number }
export function personLuma(data: Uint8ClampedArray, width: number, height: number): number
export function createDarkFix(): { judge(luma: number): boolean, readonly dark: boolean, apply(data: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray }
