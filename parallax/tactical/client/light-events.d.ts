export const TIERS: Readonly<Record<'spark' | 'lance' | 'full' | 'big', { min: number, cone: number, range: number, cooldown: number }>>
export const FRONT_SPEED: number
export const tierFor: (charge: number) => 'full' | 'lance' | 'spark'
export const idleHand: () => { present: boolean, open: number, charge: number, shield: boolean, joined: boolean, aim: { yaw: number, pitch: number } }
