import { parentPort } from 'node:worker_threads'
import { consume } from '../pool.mjs'
parentPort.postMessage(consume((x, rounds) => {
  if (x === 'fail') throw new Error('Fixture failure')
  if (x === 'hang') Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10_000)
  return x * rounds
}))
