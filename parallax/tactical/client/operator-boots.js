// The narrow shin disappears into the floating gaiter. Articulating the
// boot at the ankle keeps the heel independent of the knee while running.
const tread = 0x15191a, nubuck = 0x4d4a40, sole = 0x272c2e, eyelet = 0x777262
export const bootSurfaces = { tread, nubuck, sole, eyelet }

export function boot({ loft, box }, k, shin, foot) {
  loft(shin, k.panel, [[-.289,.165,.185,0,.012],[-.258,.168,.187,0,.014]],10)
  // A rolling toe, blunted heel and slightly flared outsole. Keep the
  // bearing surface centred on the same pivot as the foot solver.
  loft(foot, tread, [
    [-.091,.131,.28,0,-.05,.48],[-.077,.151,.309,0,-.056],
    [-.057,.149,.306,0,-.056,.82]
  ],12,.62)
  loft(foot, sole, [[-.061,.15,.307,0,-.056,.58],[-.047,.149,.304,0,-.056]],12,.61,2)
  loft(foot, nubuck, [
    [-.049,.145,.299,0,-.056,.48],[-.017,.144,.294,0,-.06,.85],
    [.003,.14,.261,0,-.05],[.026,.134,.215,0,-.029],
    [.068,.145,.175,0,-.005,.73],[.103,.152,.165,0,.009,.62],
    [.135,.155,.17,0,.014]
  ],12,.74,2)
  loft(foot, sole, [
    [-.049,.147,.112,0,-.157,.66],[-.019,.145,.112,0,-.155],
    [-.004,.127,.091,0,-.148,.89]
  ],8,.73,2)
  box(foot,sole,0,.014,.082,.109,.088,.018,.04)
  box(foot,tread,0,.04,-.113,.096,.121,.01,.71)
  for (let i=0; i<3; i++) {
    const y=.066-.022*i, z=-.102-.024*i
    for (const s of [-1,1]) box(foot,i ? k.panel : eyelet,0,y,z,.092,.007,.008,.72,0,s*.24)
  }
}
