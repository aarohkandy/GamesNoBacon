// These details also appear on the Metro departure board, the Arrivals
// manifest and the Spanish harbour notice. A rematch starts a fresh run.
export const routes = {
  storm: {
    service:'Tram 17 · South Pier',
    event:'Tram 17 sits empty. Someone crossed out the 20:09.',
    a:'The driver takes cash. The 20:09 leaves half empty.',
    b:'The driver opens the doors. “20:09. No fare.”'
  },
  ridge: {
    service:'Rescue cabin 02',
    event:'A slide buried the pass. Six need the last cabin.',
    a:'Rosa watches her seat go to the highest bidder.',
    b:'Rosa boards last. She ticks off her own name.'
  },
  cape: {
    service:'Last launch · Jetty A',
    event:'A wreck closed the channel. One launch left.',
    a:'At Jetty A, only people with receipts get aboard.',
    b:'“Two still on Jetty A. Turn us around.”'
  }
}

export function evacuationWinner(game) {
  return game?.phase==='finished' ? game.winner : null
}

export function evacuationResult(arena, game) {
  const winner=evacuationWinner(game)
  return winner ? routes[arena][winner] : ''
}

// Each page owns one arena. Apply the authoritative result to its paper
// list on a snapshot transition, including a reconnect during the countdown.
let manifest
export function bindManifest(update) {
  manifest=update
}

export function syncManifest(game, previous) {
  if (game && game.map!=='ridge') return
  const winner=evacuationWinner(game)
  if (!game || !previous || winner!==evacuationWinner(previous)) manifest?.(winner)
}
