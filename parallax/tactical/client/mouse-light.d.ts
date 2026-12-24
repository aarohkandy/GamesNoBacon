export function createMouseSource(options?: object): {
  update(dt: number, now?: number): { events: import("./light-events.js").LightEvent[]; light: import("./fist").LightState }
  reset(): void
  fill(hand: 'left' | 'right' | 'both'): void
  join(on: boolean): void
  dispose(): void
}
