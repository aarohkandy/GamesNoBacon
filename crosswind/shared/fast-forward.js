// Solo spectating accelerates fixed simulation ticks without scaling physics dt.
function eligible(room, player) {
  const { game } = room
  return game.mode === 'solo' && game.phase === 'live' && !room.paused &&
    player?.alive === false && player.bot === false && !player.waiting && game.players.includes(player)
}

export function setFastForward(room, player, enabled) {
  const active = enabled === true && eligible(room, player)
  const state = room.fastForwardState
  if (!active) room.fastForwardState = null
  else if (state?.player !== player || state.round !== room.game.round) {
    // Repeated held-key packets must not reset the broadcast cadence.
    room.fastForwardState = { player, round: room.game.round, flushNext: true }
  }
  room.fastForward = active
  return active
}

function stillHeld(room, state) {
  return room.fastForward && state && room.fastForwardState === state &&
    room.game.round === state.round && eligible(room, state.player)
}

export function advanceRoom(room, now, stepRoom) {
  const state = room.fastForwardState
  if (!stillHeld(room, state)) {
    if (room.fastForward || state) setFastForward(room, null, false)
    stepRoom(room, now)
    return 1
  }

  // Sending on even simulation ticks would quadruple network traffic. Batch
  // all four steps, then send on alternating host ticks regardless of parity.
  let steps = 0
  do {
    stepRoom(room, now, false)
    steps++
  } while (steps < 4 && stillHeld(room, state))

  const stopped = !stillHeld(room, state)
  if (stopped) setFastForward(room, null, false)
  if (stopped || state.flushNext) {
    for (const client of room.clients) client.flush(now)
  }
  state.flushNext = !state.flushNext
  return steps
}
