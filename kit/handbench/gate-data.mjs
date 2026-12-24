// Every moment the judge of a whole throw is asked about a hand, what it was shown, labelled from the known answers.
//   node gate-data.mjs --fist <fist.ts> --out data.json  SET:<landmarks dir>:<truth dir | IPN Annot_List.txt> ...
// The judge is told to keep quiet, so the rules alone decide what happens. Each clip is also played with frames
// missing, as on a machine whose tracker does not keep up with the camera.
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = name => { const i = args.indexOf(name); return args.splice(i, 2)[1] }
const fist = await import(pathToFileURL(resolve(opt('--fist'))).href)
const out = opt('--out')
const points = h => h.map(([x, y, z]) => ({ x, y, z }))
const rows = []
let seed = 5
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
for (const spec of args) {
  const [set, lmDir, answers] = spec.split(':')
  const ipn = statSync(answers).isFile() && readFileSync(answers, 'utf8').trim().split('\n').slice(1).map(l => l.split(','))
  for (const file of readdirSync(lmDir).filter(f => f.endsWith('.json'))) {
    const name = file.slice(0, -5)
    const data = JSON.parse(readFileSync(join(lmDir, file)))
    const [width, height] = data.size
    const truth = ipn ? null : JSON.parse(readFileSync(join(answers, file)))
    const lead = truth?.lead ?? 0
    const segments = ipn ? ipn.filter(r => r[0] === name).map(r => ({ label: r[1], from: (r[3] - 1) / 30, to: (r[4] - 1) / 30 })) : []
    if (ipn && !segments.length) continue
    for (const [pass, keep] of [['', () => true], ['-half', k => k % 2 === 0], ['-rough', () => random() < .65]]) {
      if (ipn && pass === '-half') continue
      let k = 0
      const d = fist.createFistDetector({ screenAspect: () => width / height, config: { sure: 2, gate: 0 }, judged: c => {
        const s = k / 30
        let y = 0, event = ''
        if (ipn) {
          if (segments.some(g => g.label === 'G07' && s >= g.from - .2 && s <= g.to + .5)) return // open twice: unknown
          event = segments.find(g => s >= g.from && s <= g.to)?.label ?? ''
        } else {
          const f = truth.frames[k - lead]
          if (!f) return
          const near = side => Math.abs(1 - f[side].palm[0] - c.x) + Math.abs(f[side].palm[1] - c.y)
          const side = near('left') < near('right') ? 'left' : 'right'
          for (const [i, a] of truth.actions.entries()) {
            if (a.type === 'shield' || (a.hand !== side && a.hand !== 'both')) continue
            if (s < a.t_start - .03 || s > a.t_end + .4) continue
            // the shot is wanted as the hand opens: not before, and the moments either side teach nothing
            if (s >= a.t_open && s <= a.t_open + .2) { y = 1; event = 'a' + i }
            else return
          }
        }
        rows.push({ set, name: name + pass, k, hand: c.hand, y, event, x: c.features.map(v => Math.round(v * 1e3) / 1e3) })
      } })
      for (; k < data.frames.length; k++) {
        if (!keep(k)) continue
        const f = data.frames[k]
        d.push({ time: 1000 + k * 1000 / 30, hands: f.h.map(points), world: f.w.map(points), looks: f.k,
          seen: f.n?.map(q => Array.isArray(q) ? { x: q[0], y: q[1], size: q[2], p: q.slice(3) } : q), sourceWidth: width, sourceHeight: height })
      }
    }
  }
}
writeFileSync(out, JSON.stringify(rows))
console.log(`${rows.length} moments, ${rows.filter(r => r.y).length} of a throw`)
