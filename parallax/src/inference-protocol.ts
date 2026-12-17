import type { TrackingFrame } from './tracking'

export type Capture = { image: ImageBitmap; time: number }
export type InferenceMessage =
  | { type: 'ready' }
  | { type: 'frame'; frame: TrackingFrame }
  | { type: 'error'; message: string }
