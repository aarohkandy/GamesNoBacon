export const STEPS: { id: string; title: string; line: string }[]
export function createCalibration(): {
  step: string; index: number; size: number; profile: { F: number; O: number } | null
  progress(t: number): number
  push(frame: { left: { o: number; size: number } | null; right: { o: number; size: number } | null; burst: boolean }, t: number): string
  skip(): void
}
export function runCalibration(source: object, root?: HTMLElement): Promise<{ F: number; O: number } | null>
