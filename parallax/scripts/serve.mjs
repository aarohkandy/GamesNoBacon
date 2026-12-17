import { fileURLToPath } from 'node:url'
import { startHost } from '../tactical/server/host.js'

const lan=process.argv.includes('--lan')
const root=fileURLToPath(new URL('../dist',import.meta.url))
const host=await startHost({port:4783,lan,root})
console.log('Parallax · Tactical 5v5 and Free roam\nhttp://localhost:4783/')
if(lan){
  const urls=host.info.urls.filter(url=>!url.includes('127.0.0.1'))
  if(!urls.length)console.log('No private address available. Connect to a private network and check the Private LAN menu.')
  for(const url of urls)console.log('Private LAN guests · '+url)
  console.log('Select Private LAN on both computers. Use keyboard on guest devices. Camera needs localhost.')
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await host.close()})
