// The last word on a throw: a very small learned judge of the half second before it. The rules in fist.ts
// find every candidate; on real footage of people pointing, clicking and swiping, rules alone cannot tell
// those from a fist thrown open. Weights: throw-gate-weights.ts, made by kit/handbench/gate-train.py from
// rendered hands with known answers and the IPN Hand videos (CC BY 4.0, see ATTRIBUTION.md).
import { WEIGHTS } from './throw-gate-weights.js'

/** @typedef {import('./throw-gate.js').Glance} Glance */

const mean = v => v.reduce((a, b) => a + b, 0) / v.length
const spread = v => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))) }
const sorted = v => [...v].sort((a, b) => a - b)

/** @param {Glance[]} glances @param {number} held seconds the fist was armed */
export function throwFeatures(glances, held) {
  const last = glances[glances.length - 1]
  const before = glances.filter(g => last.t - g.t <= 600)
  const fist = before.reduce((a, b) => b.o < a.o ? b : a)
  const closed = before.filter(g => g.o <= fist.o + .15)
  const joints = g => g.joints ?? g.ratios
  const rise = last.ratios.map((r, i) => r - fist.ratios[i]), turn = joints(last).map((r, i) => r - joints(fist)[i])
  const at = ms => [...before].reverse().find(g => last.t - g.t >= ms) ?? before[0]
  const [a, b, c] = [at(30), at(90), at(200)]
  return [
    ...sorted(last.ratios), ...sorted(rise), ...sorted(joints(last)), ...sorted(turn),
    mean(joints(fist)), Math.max(...joints(fist)), mean(fist.ratios), Math.max(...fist.ratios), fist.o, last.o,
    last.o - a.o, last.o - b.o, last.o - c.o, last.S / a.S, last.S / c.S, last.S / fist.S, last.S,
    Math.log(held + .05), (spread(closed.map(g => g.x)) + spread(closed.map(g => g.y))) / last.S, spread(closed.map(g => g.o)),
    closed.length / before.length, before.filter(g => g.o < 1.34).length / before.length, before.length / 18,
    mean(closed.map(g => mean(joints(g)))), mean(closed.map(g => Math.max(...g.ratios))),
    Math.hypot(last.x - fist.x, last.y - fist.y) / last.S, (fist.y - last.y) / last.S, last.y, last.tilt / 90, fist.tilt / 90
  ]
}

/** 0..1: how sure the judge is that this is a fist thrown open. */
/** @param {number[]} features */
export function throwScore(features) {
  if (!WEIGHTS) return 1
  const { mean: mu, scale, layers } = WEIGHTS
  const x = features.map((v, i) => Math.max(-4, Math.min(4, (v - mu[i]) / scale[i])))
  let out = 0
  // several small nets, trained apart, averaged: one alone is jumpy
  for (const net of layers) {
    let h = x
    for (let l = 0; l < net.length; l++) {
      const { w, b } = net[l]
      h = w.map((row, j) => {
        let sum = b[j]
        for (let i = 0; i < row.length; i++) sum += row[i] * h[i]
        return l < net.length - 1 ? Math.max(0, sum) : sum
      })
    }
    out += 1 / (1 + Math.exp(-h[0]))
  }
  return out / layers.length
}
