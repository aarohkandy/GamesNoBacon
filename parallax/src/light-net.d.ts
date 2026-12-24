export const NET_W: number
export const NET_H: number
export function createLightNet(weights: ArrayBuffer): {
  forward(grey: Uint8Array): { d: Float32Array; c: number; w: number; h: number }
  detect(grey: Uint8Array, least?: number): { x: number; y: number; size: number; p: number[] }[]
}
