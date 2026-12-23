// What you carried stays in frame: game state -> things the picture can show. Pure.
// WIRING (film.js, film.state(game.state), after place() on every shot):
//   lantern   flame intensity multiplier: 1 steady (sealed or undecided); .35 played, and let it gutter.
//   ledger    true: red notebook in Mara's pocket, and set.data.ledger?.(true) (office desk). Else ledger?.(false).
//   silDist   metres to add along Mara -> Sil (negative is closer). silTurn: radians to add to her yaw.
//   teoDist, inesDist: same for Teo and Ines; when one is > 0, turn them .7 rad too.
//   boats     number of small boat lamps to put on the water (0 or 6).
//   waiting   true: still figures waiting on the quay and heights.

const apart = bond => bond >= 1 ? -.5 : bond <= -1 ? .5 : 0;

export function inFrame(state) {
  const {flags = {}, bonds = {}} = state ?? {};
  return {
    lantern:flags.light === 'played' ? .35 : 1,
    ledger:flags.ledger === true,
    silDist:apart(bonds.sil),
    silTurn:bonds.sil <= -1 ? 40 * Math.PI / 180 : 0,
    teoDist:apart(bonds.teo),
    inesDist:apart(bonds.ines),
    boats:flags.fleet === true ? 6 : 0,
    waiting:flags.evacuated === false,
  };
}
