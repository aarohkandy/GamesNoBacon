// The second pair of eyes on the hands: a very small convolutional net that looks at the whole camera picture
// (160x120, grey) and says where there is a hand and whether it is a fist, half open or open. MediaPipe's
// finder loses clenched, blurred and dim hands; this was trained for exactly those (kit/handbench/net).
// Pure arithmetic on typed arrays: runs in the inference worker, in node, and anywhere else.

export const NET_W = 160, NET_H = 120
const STRIDE = 4

/** The weights file train.py and crop.py write: header length, JSON header, float32s. */
function load(weights) {
  const headLength = new DataView(weights).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(weights, 4, headLength)))
  const floats = new Float32Array(weights.slice(4 + headLength))
  let at = 0
  const take = n => floats.subarray(at, at += n)
  return head.layers.map(l => {
    const size = l.kind === 'conv' ? l.o * l.i * 9 : l.kind === 'dw' ? l.o * 9 : l.o * l.i
    return { ...l, w: take(size), b: take(l.o), out: null }
  })
}

/** A tensor is {d, c, w, h}: channels, then rows. */
const tensor = (c, w, h) => ({ d: new Float32Array(c * w * h), c, w, h })
const output = (layer, c, w, h) => (layer.out ??= tensor(c, w, h))

/** 3x3, padding 1. `deep`: one filter per channel instead of one per channel pair. */
function conv(layer, x, deep) {
  const s = layer.s, w = Math.floor((x.w - 1) / s) + 1, h = Math.floor((x.h - 1) / s) + 1
  const y = output(layer, layer.o, w, h)
  const out = y.d, inp = x.d, k = layer.w, W = x.w, area = w * h
  // columns whose three taps are all inside the picture
  const last = Math.min(w - 1, Math.floor((W - 2) / s))
  for (let o = 0; o < layer.o; o++) {
    const to = o * area
    out.fill(layer.b[o], to, to + area)
    for (let i = deep ? o : 0; i < (deep ? o + 1 : x.c); i++) {
      const from = i * W * x.h, f = (deep ? o : o * x.c + i) * 9
      for (let ky = 0; ky < 3; ky++) {
        const a = k[f + ky * 3], b = k[f + ky * 3 + 1], c = k[f + ky * 3 + 2]
        for (let row = 0; row < h; row++) {
          const iy = row * s + ky - 1
          if (iy < 0 || iy >= x.h) continue
          const line = from + iy * W, put = to + row * w
          out[put] += b * inp[line] + c * inp[line + 1]
          let p = line + s - 1
          for (let col = 1; col <= last; col++, p += s) out[put + col] += a * inp[p] + b * inp[p + 1] + c * inp[p + 2]
          for (let col = last + 1; col < w; col++) {
            const ix = col * s
            out[put + col] += a * inp[line + ix - 1] + b * inp[line + ix] + (ix + 1 < W ? c * inp[line + ix + 1] : 0)
          }
        }
      }
    }
  }
  return y
}

/** 1x1: four input channels at a time, which is where nearly all the arithmetic is. */
function point(layer, x, relu) {
  const area = x.w * x.h, y = output(layer, layer.o, x.w, x.h), out = y.d, inp = x.d, k = layer.w, n = x.c
  for (let o = 0; o < layer.o; o++) {
    const to = o * area, bias = layer.b[o]
    out.fill(bias, to, to + area)
    let i = 0
    for (; i + 3 < n; i += 4) {
      const a = k[o * n + i], b = k[o * n + i + 1], c = k[o * n + i + 2], d = k[o * n + i + 3]
      const pa = i * area, pb = pa + area, pc = pb + area, pd = pc + area
      for (let p = 0; p < area; p++) out[to + p] += a * inp[pa + p] + b * inp[pb + p] + c * inp[pc + p] + d * inp[pd + p]
    }
    for (; i < n; i++) {
      const a = k[o * n + i], pa = i * area
      for (let p = 0; p < area; p++) out[to + p] += a * inp[pa + p]
    }
    if (relu) for (let p = to; p < to + area; p++) if (out[p] < 0) out[p] = 0
  }
  return y
}

function relu(x) { const d = x.d; for (let i = 0; i < d.length; i++) if (d[i] < 0) d[i] = 0; return x }

/** weights: the ArrayBuffer train.py wrote. */
export function createLightNet(weights) {
  const layers = load(weights)
  const input = tensor(1, NET_W, NET_H)

  /** The raw 40x30 map: fist, half, open (logits) and log hand size in pixels of the 160x120 picture. */
  function forward(grey) {
    let sum = 0, square = 0
    const n = NET_W * NET_H
    for (let i = 0; i < n; i++) { sum += grey[i]; square += grey[i] * grey[i] }
    const mean = sum / n, std = Math.max(6, Math.sqrt(Math.max(0, square / n - mean * mean)))
    for (let i = 0; i < n; i++) input.d[i] = (grey[i] - mean) / std
    let k = 0
    const next = () => layers[k++]
    const sep = x => { const dw = next(), pw = next(); return point(pw, conv(dw, x, true), true) }
    let x = relu(conv(next(), input, false))
    x = sep(sep(x))
    const skip = x
    for (let i = 0; i < 5; i++) x = sep(x)
    const up = point(next(), x, false)
    const { d: a, c, w, h } = skip
    const sumT = (skip.sum ??= tensor(c, w, h))
    for (let ch = 0; ch < c; ch++) for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
      sumT.d[(ch * h + row) * w + col] = a[(ch * h + row) * w + col] + up.d[(ch * up.h + (row >> 1)) * up.w + (col >> 1)]
    }
    x = sep(sep(sumT))
    return point(next(), x, false)
  }

  /** Hands in a 160x120 grey picture: {x, y, size} in its pixels, p = [fist, half, open]. */
  function detect(grey, least = .25) {
    const { d, w, h } = forward(grey)
    const area = w * h
    const best = new Float32Array(area)
    for (let p = 0; p < area; p++) best[p] = 1 / (1 + Math.exp(-Math.max(d[p], d[area + p], d[2 * area + p])))
    const peaks = []
    for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
      const p = row * w + col, v = best[p]
      if (v < least) continue
      let top = true
      for (let dy = -1; dy <= 1 && top; dy++) for (let dx = -1; dx <= 1; dx++) {
        const y = row + dy, x = col + dx
        if (y >= 0 && y < h && x >= 0 && x < w && best[y * w + x] > v) { top = false; break }
      }
      if (top) peaks.push({ v, col, row, p })
    }
    peaks.sort((a, b) => b.v - a.v)
    const found = []
    for (const k of peaks) {
      const size = Math.exp(Math.max(0, Math.min(5, d[3 * area + k.p])))
      // the position between cells, from the neighbours
      const around = (dx, dy) => k.col + dx >= 0 && k.col + dx < w && k.row + dy >= 0 && k.row + dy < h ? best[k.p + dy * w + dx] : 0
      const off = (before, after) => (after - before) / (before + k.v + after)
      const x = (k.col + .5 + off(around(-1, 0), around(1, 0))) * STRIDE
      const y = (k.row + .5 + off(around(0, -1), around(0, 1))) * STRIDE
      if (found.some(q => Math.hypot(q.x - x, q.y - y) < .9 * Math.max(q.size, size))) continue
      found.push({ x, y, size, p: [0, 1, 2].map(c => 1 / (1 + Math.exp(-d[c * area + k.p]))) })
      if (found.length === 4) break
    }
    return found
  }

  return { forward, detect }
}

// The closer look: one hand cut out of the full-size picture, said to be fist, half, open or nothing
// (kit/handbench/net/crop.py). Its own normalisation makes a dark room look much like a bright one.
export const CROP = 48
/** Crop side in hand sizes (wrist to middle knuckle). */
export const AROUND = 3.2

/** weights: the ArrayBuffer crop.py wrote. */
export function createCropNet(weights) {
  const layers = load(weights)
  const input = tensor(1, CROP, CROP)
  const dense = (layer, d) => {
    const y = (layer.out ??= new Float32Array(layer.o)), k = layer.w, n = layer.i
    for (let o = 0; o < layer.o; o++) {
      let sum = layer.b[o]
      for (let i = 0; i < n; i++) sum += k[o * n + i] * d[i]
      y[o] = sum
    }
    return y
  }

  /** A CROP x CROP grey crop: [fist, half, open, none], adding to one. */
  function look(grey) {
    let sum = 0, square = 0
    const n = CROP * CROP
    for (let i = 0; i < n; i++) { sum += grey[i]; square += grey[i] * grey[i] }
    const mean = sum / n, std = Math.max(2.5, Math.sqrt(Math.max(0, square / n - mean * mean)))
    for (let i = 0; i < n; i++) input.d[i] = (grey[i] - mean) / std
    let k = 0
    let x = relu(conv(layers[k++], input, false))
    while (layers[k].kind === 'dw') {
      const dw = layers[k++], pw = layers[k++]
      x = point(pw, conv(dw, x, true), true)
    }
    const hidden = dense(layers[k++], x.d)
    for (let i = 0; i < hidden.length; i++) if (hidden[i] < 0) hidden[i] = 0
    const out = dense(layers[k], hidden)
    const top = Math.max(...out), e = Array.from(out, v => Math.exp(v - top)), all = e[0] + e[1] + e[2] + e[3]
    return e.map(v => v / all)
  }

  return { look }
}

/** The crop around (cx, cy), `side` pixels wide, of a w x h grey picture, into CROP x CROP (node's way of what
 *  the worker does with drawImage). Outside the picture it is mid grey. */
export function cropGrey(grey, w, h, cx, cy, side, out = new Uint8Array(CROP * CROP)) {
  const step = side / (2 * CROP), x0 = cx - side / 2, y0 = cy - side / 2
  for (let row = 0; row < CROP; row++) for (let col = 0; col < CROP; col++) {
    let sum = 0
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const x = Math.floor(x0 + (2 * col + i + .5) * step), y = Math.floor(y0 + (2 * row + j + .5) * step)
      sum += x >= 0 && x < w && y >= 0 && y < h ? grey[y * w + x] : 119
    }
    out[row * CROP + col] = sum >> 2
  }
  return out
}
