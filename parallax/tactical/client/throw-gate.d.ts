export type Glance = { t: number; o: number; ratios: number[]; joints: number[] | null; S: number; x: number; y: number; tilt: number }
export function throwFeatures(glances: Glance[], held: number): number[]
export function throwScore(features: number[]): number
