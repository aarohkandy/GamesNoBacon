// Wall places for the quick-match decals, checked against the real geometry by
// scripts/bake-flat-walls.mjs and stored here as [x, y, z, nx, nz]. Empty means "not baked yet":
// quick-street.js then works them out at load. Run the script again when a house front changes.
/** @type {Record<string, number[][]>} */
export const FLAT_WALLS = {}
