// Fictional competition equipment. Time is in seconds and prices are arena credits.
export const ARMOR_PRICE = 650
export const GEAR = {
  pulse: {
    id: 'pulse', name: 'Pulse', price: 0, mag: 14, reserve: 56, damage: 26,
    interval: 0.216, reload: 1.32, spread: 0.006, auto: false, kick: 0.014,
    description: 'Light sidearm. Tap for precise single tags.'
  },
  gust: {
    id: 'gust', name: 'Gust', price: 1350, mag: 32, reserve: 96, damage: 20,
    interval: 0.075, reload: 1.62, spread: 0.012, auto: true, kick: 0.010,
    description: 'Fast automatic tagger. Best in tight spaces.'
  },
  vector: {
    id: 'vector', name: 'Vector', price: 2300, mag: 25, reserve: 75, damage: 31,
    interval: 0.114, reload: 1.94, spread: 0.004, auto: true, kick: 0.017,
    description: 'Balanced automatic tagger. Accurate in short bursts.'
  },
  prism: {
    id: 'prism', name: 'Prism', price: 3050, mag: 8, reserve: 32, damage: 75,
    interval: 0.72, reload: 2.18, spread: 0.0015, auto: false, kick: 0.042,
    description: 'Heavy single tags. Hold focus for a magnified view.'
  }
}
