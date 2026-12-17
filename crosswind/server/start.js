import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { startHost } from './host.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const lan = process.argv.includes('--lan')
await build({ root, logLevel: 'error' })
const host = await startHost({ lan, root: fileURLToPath(new URL('../dist', import.meta.url)) })
console.log('\nCrosswind   /   5v5   /   Uplink')
console.log('Play on this computer at http://127.0.0.1:4781')
if (lan) {
  const urls = host.info.urls.filter(url => !url.includes('127.0.0.1'))
  if (!urls.length) console.log('No private network address detected. Connect to Wi-Fi and restart.')
  for (const url of urls) console.log('Join on the same Wi-Fi at ' + url + '/?mode=lan')
  console.log('Choose Private LAN. The first player sets the arena and bot level.')
  console.log('The clock waits for player two. Press Enter to start with bots.')
} else console.log('Solo only. To host a private LAN game stop this process and run npm run lan.')
console.log('Press Ctrl+C to stop.\n')
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => host.close())
