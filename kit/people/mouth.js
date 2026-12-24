// mouth.js: stand-in until the new mouth has been accepted. The heads keep their own painted mouths.
// The real module has these three names; taking it in is this file plus assets/mouth/ (build/take.sh).
export async function loadMouth() {}
export function fitMouth() {}
export const liveMouth = () => ({ dispose() {} })
