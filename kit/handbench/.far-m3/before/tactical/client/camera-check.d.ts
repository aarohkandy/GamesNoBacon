import type { LightState, Profile } from './fist'
export type CheckStage = 'asking' | 'waking' | 'find' | 'fists' | 'throw' | 'ready' | 'trouble'
export type CheckFault = 'denied' | 'missing' | 'busy' | 'frozen' | 'failed' | 'dark' | 'slow' | 'nohands' | 'onehand' | 'edge' | 'near' | 'far' | 'turned' | 'notclosed' | 'nothrow'
export type CheckAction = 'retry' | 'defaults' | 'mouse' | 'skip'
export type CheckInput = {
  stream: 'asking' | 'on' | 'denied' | 'missing' | 'busy' | 'frozen'
  model: 'loading' | 'ready' | 'failed'
  /** 0..255 */
  luma: number
  /** the screen is lighting the player (camera-light.js) */
  lit?: boolean
  fps: number
  /** shoulder width in picture heights, when the body is seen (follow.ts) */
  span?: number | null
  /** detector.state(now) */
  light: LightState | null
  seen: { left: { o: number; size: number } | null; right: { o: number; size: number } | null }
  burst: boolean
  /** not used by the check: a lost fist does not say which way the palm faced */
  turned: boolean
  /** who blocks a denied camera: the browser's site permission, or the system */
  blocked?: 'site' | 'mac' | 'windows' | 'system'
  /** false when the source cannot ask for the camera again */
  canRetry?: boolean
}
export type CheckView = {
  stage: CheckStage; title: string; line: string; progress: number; fault: CheckFault | null
  actions: CheckAction[]; good: { left: boolean; right: boolean }; profile: Profile | null
  /** a side note that never replaces the instruction */
  note: string
  hands: { left: HandState; right: HandState }
}
export type HandState = 'unseen' | 'open' | 'closed' | 'half' | 'far' | 'near' | 'side' | 'top' | 'low'
export function createFresh(): <T extends object>(side: 'left' | 'right', reading: T | null, t: number, fps?: number) => T | null
export const LIMITS: Record<'dark' | 'slow' | 'far' | 'near' | 'side' | 'top' | 'low' | 'away' | 'close', [number, number]>
export function createCheck(options?: { profile?: Profile | null }): {
  push(input: CheckInput, t: number): CheckView
  retry(): void
  useDefaults(): void
}
