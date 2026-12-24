import type { Landmark, TrackingFrame } from './tracking'

export type Capture = { image: ImageBitmap; time: number; campaign?: boolean; body?: boolean }
/** The camera's frames handed to the worker itself, so that tracking never waits for the page to draw.
 *  origin: the page's performance.timeOrigin, so that times are on the page's clock. */
export type Feed = { frames: ReadableStream<VideoFrame>; origin: number; every: number }
/** 3D hand points, which hardware tracked them, how long that took, and how many hands it was looking for. */
export type HandExtras = { world?: Landmark[][]; seen?: { x: number; y: number; size: number; p: number[] }[]; tracker?: string; ms?: number; looked?: number
  /** The campaign's follow zoom (follow.ts): the frame to measure aim and throws in, and how near the player is. */
  reach?: { x: number; y: number; w: number; h: number }; span?: number | null }
export type InferenceMessage =
  | { type: 'ready' }
  | { type: 'frame'; frame: TrackingFrame & HandExtras }
  | { type: 'error'; message: string }
