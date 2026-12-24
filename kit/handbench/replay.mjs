// Replays recorded tracker points through the game's fist detector, so a rule change is judged in seconds.
//   node replay.mjs --fist <fist.ts> --lm <dir of landmarks.py output> --truth <dir of clip truth json> [NAME...]
//   node replay.mjs --fist <fist.ts> --lm <dir> --ipn <Annot_List.txt>      real people; only "open twice" opens a fist
//   options: --set key=value (a FIST threshold)  --latency 35 (ms the drawing is behind the camera)  --list
// Run on the server (node 22+). It judges the rules and the predictor, not the tracker's speed.
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = args.indexOf(name)
  return i < 0 ? fallback : args.splice(i, 2)[1]
}
const flag = name => args.includes(name) && !!args.splice(args.indexOf(name), 1)
const config = {}
for (let v; (v = opt('--set'));) { const [k, x] = v.split('='); config[k] = Number(x) }
const list = flag('--list')
const latency = Number(opt('--latency', 35))
const fist = await import(pathToFileURL(resolve(opt('--fist'))).href)
const lmDir = opt('--lm'), truthDir = opt('--truth'), ipn = opt('--ipn')
const names = args.length ? args : readdirSync(lmDir).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort()

const points = h => h.map(([x, y, z]) => ({ x, y, z }))
const pct = (values, q) => values.length ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] : NaN

function run(name) {
  const data = JSON.parse(readFileSync(join(lmDir, name + '.json'), 'utf8'))
  const [width, height] = data.size
  const detector = fist.createFistDetector({ screenAspect: () => width / height, config })
  const frames = []
  const events = []
  data.frames.forEach((f, k) => {
    const time = 1000 + k * 1000 / 30
    for (const e of detector.push({ time, hands: f.h.map(points), world: f.w.map(points), seen: f.n?.map(q => Array.isArray(q) ? { x: q[0], y: q[1], size: q[2], p: q.slice(3) } : q), looks: f.k, sourceWidth: width, sourceHeight: height }))
      if (e.type !== 'give') events.push({ ...e, s: (e.t - 1000) / 1000 })
    const light = detector.state(time + latency)
    frames.push({ s: k / 30, left: snapshot(light.left), right: snapshot(light.right) })
  })
  return { name, events, frames, size: data.size }
}
const snapshot = h => ({ present: h.present, charge: h.charge, at: h.at && h.present ? { x: h.at.x, y: h.at.y } : null })

if (ipn) {
  // IPN Hand: G07 is "open twice". Every other segment is pointing, clicking, swiping, zooming or nothing at all.
  const rows = readFileSync(ipn, 'utf8').trim().split('\n').slice(1).map(l => l.split(','))
  let minutes = 0, falseShots = 0, shields = 0, twice = 0, twiceHit = 0, closes = 0
  const where = {}
  for (const name of names) {
    const segments = rows.filter(r => r[0] === name).map(r => ({ label: r[1], from: (r[3] - 1) / 30, to: (r[4] - 1) / 30 }))
    if (!segments.length) continue
    const r = run(name)
    minutes += r.frames.length / 30 / 60
    for (const g of segments.filter(g => g.label === 'G07')) {
      twice++
      if (r.events.some(e => e.type === 'burst' && e.s >= g.from - .2 && e.s <= g.to + .5)) twiceHit++
    }
    for (const e of r.events) {
      const label = segments.find(g => e.s >= g.from - .2 && e.s <= g.to + .5 && g.label === 'G07')?.label ?? segments.find(g => e.s >= g.from && e.s <= g.to)?.label
      if (e.type === 'close') closes++
      if (label === 'G07') continue
      if (e.type === 'burst') { falseShots++; where[label] = (where[label] || 0) + 1; if (list) console.log('  false shot', name, e.s.toFixed(2), label) }
      if (e.type === 'shield' && e.on) shields++
    }
  }
  console.log(`IPN ${names.length} videos, ${minutes.toFixed(1)} min: false shots ${falseShots} (${(falseShots / minutes * 5).toFixed(2)} per 5 min) by label ${JSON.stringify(where)};`
    + ` shields raised ${shields}; fists armed ${closes}; "open twice" from a raised hand that fired ${twiceHit}/${twice}`)
  process.exit(0)
}

const clips = []
let outOfPicture = 0
const total = { shots: 0, found: 0, missed: 0, mixup: 0, false: 0, shields: 0, shieldFound: 0, falseShield: 0 }
const delays = [], glow = [], still = [], moving = [], jitter = [], byKind = {}
let minutes = 0
for (const name of names) {
  const truth = JSON.parse(readFileSync(join(truthDir, name + '.json'), 'utf8'))
  const r = run(name)
  const [W, H] = truth.size
  const lead = truth.lead / 30
  const at = (side, s) => {
    const i = Math.min(Math.max((s - lead) * 30, 0), truth.frames.length - 1), a = Math.floor(i), b = Math.min(a + 1, truth.frames.length - 1), u = i - a
    const p = truth.frames[a][side].palm, q = truth.frames[b][side].palm
    return { x: 1 - (p[0] + (q[0] - p[0]) * u), y: p[1] + (q[1] - p[1]) * u }
  }
  // all distances in percent of the picture's width
  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * H / W) * 100
  const speed = (side, s) => dist(at(side, s - .1), at(side, s + .1)) / .2
  const seen = (side, s) => truth.frames[Math.round((s - lead) * 30)]?.[side].inside >= 18
  minutes += r.frames.length / 30 / 60
  const bursts = r.events.filter(e => e.type === 'burst'), used = new Set(), fails = []
  for (const a of truth.actions) {
    if (a.type === 'shield') {
      total.shields++
      if (r.events.some(e => e.type === 'shield' && e.on && e.hand === a.hand && e.s >= a.t_start - .1 && e.s <= a.t_end + .2)) total.shieldFound++
      else fails.push('shield missed')
      continue
    }
    // a fist the camera could not see (mostly outside the picture) is counted apart, not as a miss
    const times = Array.from({ length: Math.max(1, Math.round((a.t_start - a.t_close) * 30)) }, (_, i) => a.t_close + i / 30)
    const hands = a.hand === 'both' ? ['left', 'right'] : [a.hand]
    if (times.filter(s => hands.every(h => seen(h, s))).length < .8 * times.length) {
      outOfPicture++
      for (const [e, i] of bursts.map((e, i) => [e, i])) if (e.s >= a.t_start - .1 && e.s <= a.t_end + .5) used.add(i)
      continue
    }
    total.shots++
    const kind = a.kind
    byKind[kind] ??= [0, 0]
    byKind[kind][1]++
    const window = bursts.map((e, i) => [e, i]).filter(([e, i]) => !used.has(i) && e.s >= a.t_start - .1 && e.s <= a.t_end + .5)
    const good = window.find(([e]) => e.hand === a.hand)
    // the first glow: from the first frame on which the fingers have plainly started to close
    const from = a.t_close - .2
    if (a.hand !== 'both') {
      const lit = r.frames.find(f => f.s >= a.t_close - .3 && f.s <= a.t_end && f[a.hand].charge > 0)
      if (lit) glow.push((lit.s - from) * 1000)
    }
    if (good) { used.add(good[1]); total.found++; byKind[kind][0]++; delays.push((good[0].s - a.t_open) * 1000) }
    else if (window.length) { window.forEach(([, i]) => used.add(i)); total.mixup++; fails.push(`${a.hand} ${kind} ${a.open_ms}ms @${a.t_start.toFixed(1)} fired ${window.map(([e]) => e.hand).join('+')}`) }
    else { total.missed++; fails.push(`${a.hand} ${kind} ${a.open_ms}ms @${a.t_start.toFixed(1)} missed`) }
  }
  bursts.forEach((e, i) => { if (!used.has(i)) { total.false++; fails.push(`false ${e.hand} @${e.s.toFixed(2)}`) } })
  if (/^(relaxed|face|talk|fists)/.test(name)) total.falseShield += r.events.filter(e => e.type === 'shield' && e.on).length
  for (const side of ['left', 'right']) {
    let run_ = []
    const flush = () => {
      if (run_.length >= 8) {
        const p = run_.slice(3), mx = p.reduce((s, q) => s + q.x, 0) / p.length, my = p.reduce((s, q) => s + q.y, 0) / p.length
        jitter.push(Math.sqrt(p.reduce((s, q) => s + dist(q, { x: mx, y: my }) ** 2, 0) / p.length))
      }
      run_ = []
    }
    for (const f of r.frames) {
      const s = f.s + latency / 1000, shown = f[side].at
      if (!shown || !seen(side, f.s) || !seen(side, s)) { flush(); continue }
      const error = dist(shown, at(side, s))
      if ([0, .15, .3].every(d => speed(side, s - d) < 2)) { still.push(error); run_.push(shown) }
      else { flush(); if (speed(side, s) > 12) moving.push(error) }
    }
    flush()
  }
  clips.push(`  ${name.padEnd(28)}${fails.length ? fails.join('; ') : 'ok'}`)
}
if (list) console.log(clips.join('\n'))
console.log(`shots ${total.found}/${total.shots} (missed ${total.missed}, wrong hand ${total.mixup}), false ${total.false} in ${minutes.toFixed(1)} min, shields ${total.shieldFound}/${total.shields}, false shields ${total.falseShield}${outOfPicture ? `; not counted, fist out of the picture: ${outOfPicture}` : ''}`)
console.log(`by direction ${Object.entries(byKind).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', ')}`)
console.log(`shot after half-open: median ${pct(delays, .5).toFixed(0)} ms, p90 ${pct(delays, .9).toFixed(0)} ms (capture time) | first glow after closing starts: median ${pct(glow, .5).toFixed(0)} ms, p90 ${pct(glow, .9).toFixed(0)}`)
console.log(`position error %width: still median ${pct(still, .5).toFixed(2)} p90 ${pct(still, .9).toFixed(2)}, moving median ${pct(moving, .5).toFixed(2)} p90 ${pct(moving, .9).toFixed(2)} | resting jitter median ${pct(jitter, .5).toFixed(3)} p90 ${pct(jitter, .9).toFixed(3)}`)
