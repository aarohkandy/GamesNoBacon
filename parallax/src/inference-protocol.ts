import type { Landmark, TrackingFrame } from './tracking'

export type Capture = { image: ImageBitmap; time: number; campaign?: boolean; body?: boolean }
/** The camera's frames handed to the worker itself, so that tracking never waits for the page to draw.
 *  origin: the page's performance.timeOrigin, so that times are on the page's clock.
 *  body: ms between the small pictures handed back for the body model (0: none). One reader feeds both. */
export type Feed = { frames: ReadableStream<VideoFrame>; origin: number; body: number }
/** 3D hand points, which hardware tracked them, how long that took, and how many hands it was looking for. */
export type HandExtras = { world?: Landmark[][]; seen?: { x: number; y: number; size: number; p: number[] }[]; tracker?: string; ms?: number; looked?: number
  /** The campaign's follow zoom (follow.ts): the frame to measure aim and throws in, and how near the player is. */
  reach?: { x: number; y: number; w: number; h: number }; span?: number | null
  /** How light the player is, 0..255 (dark-picture.js personLuma). */
  luma?: number }
export type InferenceMessage =
  | { type: 'ready' }
  | { type: 'body'; image: ImageBitmap; time: number }
  | { type: 'frame'; frame: TrackingFrame & HandExtras }
  | { type: 'error'; message: string }
