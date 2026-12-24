import type { LightState, Profile } from './fist'
export type CheckStage = 'asking' | 'waking' | 'find' | 'fists' | 'throw' | 'ready' | 'trouble'
export type CheckFault = 'denied' | 'missing' | 'busy' | 'frozen' | 'failed' | 'dark' | 'slow' | 'nohands' | 'onehand' | 'edge' | 'near' | 'far' | 'turned' | 'notclosed' | 'nothrow'
export type CheckAction = 'retry' | 'defaults' | 'mouse' | 'skip'
export type CheckInput = {
  stream: 'asking' | 'on' | 'denied' | 'missing' | 'busy' | 'frozen'
  model: 'loading' | 'ready' | 'failed'
  /** 0..255 */
  luma: number
  fps: number
  /** detector.state(now) */
  light: LightState | null
  seen: { left: { o: number; size: number } | null; right: { o: number; size: number } | null }
  burst: boolean
  turned: boolean
}
export type CheckView = {
  stage: CheckStage; title: string; line: string; progress: number; fault: CheckFault | null
  actions: CheckAction[]; good: { left: boolean; right: boolean }; profile: Profile | null
}
export const LIMITS: Record<'dark' | 'slow' | 'far' | 'near' | 'side' | 'top' | 'low', [number, number]>
export function createCheck(options?: { profile?: Profile | null }): {
  push(input: CheckInput, t: number): CheckView
  retry(): void
  useDefaults(): void
}
