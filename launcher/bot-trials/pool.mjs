import { Worker, workerData } from 'node:worker_threads'

// Allocate the next round on demand: matches at a given difficulty have very
// different durations. Always restore input ordering before computing totals.
export function consume(play) {
  const { work, counter, rounds } = workerData
  const results = []
  for (;;) {
    const index = Atomics.add(counter, 0, 1)
    if (index >= work.length) break
    results.push([index, play(work[index], rounds)])
  }
  return results
}

export async function parallel(url, work, opts, timeoutMs = 400_000) {
  const counter = new Int32Array(new SharedArrayBuffer(4))
  const running = []
  const output = new Array(work.length)
  let timer
  try {
    const tasks = Array.from({ length: Math.min(opts.workers, work.length) }, () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(url, { workerData: { work, counter, rounds: opts.rounds } })
        running.push(worker)
        worker.on('message', batch => {
          for (const [i, value] of batch) output[i] = value
        })
        worker.once('error', reject)
        worker.once('exit', code => {
          if (code) reject(new Error('Simulation thread exited with code ' + code))
          else resolve()
        })
      }))
    await Promise.race([
      Promise.all(tasks),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Benchmark exceeded time limit')), timeoutMs)
      })
    ])
    if (output.includes(undefined)) throw new Error('Worker omitted results')
    return output.flat()
  } finally {
    clearTimeout(timer)
    await Promise.all(running.map(worker => worker.terminate()))
  }
}
