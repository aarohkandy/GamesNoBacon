export function createMouseSource(options?: object): {
  update(dt: number, now?: number): { events: any[]; light: any }
  reset(): void
  fill(hand: 'left' | 'right' | 'both'): void
  dispose(): void
}
