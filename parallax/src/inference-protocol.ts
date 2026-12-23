import type { Landmark, TrackingFrame } from './tracking'

export type Capture = { image: ImageBitmap; time: number; campaign?: boolean; body?: boolean }
/** 3D hand points, which hardware tracked them, and how long that took. */
export type HandExtras = { world?: Landmark[][]; tracker?: string; ms?: number }
export type InferenceMessage =
  | { type: 'ready' }
  | { type: 'frame'; frame: TrackingFrame & HandExtras }
  | { type: 'error'; message: string }
