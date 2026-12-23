// Every throw the rules would let through, as the gate sees it, labelled from the known answers.
//   node gate-data.mjs --fist <fist.ts> --out data.json  SET:<landmarks dir>:<truth dir | IPN Annot_List.txt> ...
// The gate is told to say no, so one motion is seen on each frame the rules still allow it.
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = name => { const i = args.indexOf(name); return args.splice(i, 2)[1] }
const fist = await import(pathToFileURL(resolve(opt('--fist'))).href)
const out = opt('--out')
const points = h => h.map(([x, y, z]) => ({ x, y, z }))
const rows = []
for (const spec of args) {
  const [set, lmDir, answers] = spec.split(':')
  const ipn = statSync(answers).isFile() && readFileSync(answers, 'utf8').trim().split('\n').slice(1).map(l => l.split(','))
  for (const file of readdirSync(lmDir).filter(f => f.endsWith('.json'))) {
    const name = file.slice(0, -5)
    const data = JSON.parse(readFileSync(join(lmDir, file)))
    const [width, height] = data.size
    const truth = ipn ? null : JSON.parse(readFileSync(join(answers, file)))
    const segments = ipn ? ipn.filter(r => r[0] === name).map(r => ({ label: r[1], from: (r[3] - 1) / 30, to: (r[4] - 1) / 30 })) : []
    if (ipn && !segments.length) continue
    let k = 0
    const d = fist.createFistDetector({ screenAspect: () => width / height, config: { gate: 2 }, judged: c => {
      const s = k / 30
      let y, label
      if (ipn) {
        const twice = segments.find(g => g.label === 'G07' && s >= g.from - .1 && s <= g.to + .4)
        label = twice ? 'G07' : segments.find(g => s >= g.from && s <= g.to)?.label ?? ''
        y = twice ? 1 : 0
      } else {
        const action = truth.actions.find(a => a.type !== 'shield' && (a.hand === c.hand || a.hand === 'both') && s >= a.t_start - .02 && s <= a.t_end + .35)
        label = action?.kind ?? 'none'
        y = action ? 1 : 0
      }
      rows.push({ set, name, k, hand: c.hand, y, label, x: c.features.map(v => Math.round(v * 1e4) / 1e4) })
    } })
    for (; k < data.frames.length; k++) {
      const f = data.frames[k]
      d.push({ time: 1000 + k * 1000 / 30, hands: f.h.map(points), world: f.w.map(points), sourceWidth: width, sourceHeight: height })
    }
  }
}
writeFileSync(out, JSON.stringify(rows))
console.log(`${rows.length} candidates, ${rows.filter(r => r.y).length} true`)
