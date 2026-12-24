import type { FistOptions, Profile } from './fist'

export function startCamera(options?: FistOptions & {
  profile?: Profile | null, onProfile?: (profile: Profile) => void, onMouse?: () => void, root?: HTMLElement
}): Promise<any> // eslint-disable-line @typescript-eslint/no-explicit-any
export function withMirror(source: any, root?: HTMLElement): any // eslint-disable-line @typescript-eslint/no-explicit-any
type Score = { caught: number, false: number }
export function judgeTake(data: { marks: { t: number, prompt: string }[], frames: any[], screen: number[] }): // eslint-disable-line @typescript-eslint/no-explicit-any
  { throws: number, restMinutes: number, standard: Score, own: Score | null, best: Profile | null }
