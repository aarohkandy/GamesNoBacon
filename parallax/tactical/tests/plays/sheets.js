// The wet sheets in Needle Lane: hold a button until it is aside. (No imports: the whole-night replay skips a player that has any.)
const MIDDLE = [[-7.6, 11.37], [-10.44, -6.51], [-25.4, -10.87]]

export function drive({ stop }) {
  const [x, z] = MIDDLE[stop] || MIDDLE[0]
  return { at: { x, y: 1.5, z }, fist: true, shield: true }
}
