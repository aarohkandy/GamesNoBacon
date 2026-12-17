import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism, hostname, userInfo } from 'node:os';
import { once } from 'node:events';

if (isMainThread) {
  const runs = await Promise.all([1, 2, 3, 4].map(async workerData => {
    const worker = new Worker(new URL(import.meta.url), { workerData });
    const [value] = await once(worker, 'message');
    return value;
  }));
  if (runs.reduce((a, b) => a + b) !== 30) throw Error('Worker smoke test failed');
  console.log(JSON.stringify({ host: hostname(), user: userInfo().username,
    cpus: availableParallelism(), node: process.version, runs, argument: process.argv[2] }));
} else {
  if (!parentPort) throw Error('Worker missing its communication channel');
  parentPort.postMessage(workerData ** 2);
}
