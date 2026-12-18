import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { isIPv4 } from 'node:net'
import os from 'node:os'
import { join, extname } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { WebSocket, WebSocketServer } from 'ws'

/** @type {Record<string, string>} */
const MIME = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.mjs':'text/javascript', '.hdr':'image/vnd.radiance', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg',
  '.svg':'image/svg+xml', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf',
  '.wasm':'application/wasm', '.glb':'model/gltf-binary', '.task':'application/octet-stream',
  '.txt':'text/plain', '.json':'application/json', '.ico':'image/x-icon'
}

/** @param {string} ip */
const ipv4Bits = ip => ip.split('.').reduce((bits,octet)=>(bits<<8)|Number(octet),0)

/** @param {string} host */
function privateHost(host) {
  if (!isIPv4(host)) return false
  // Only RFC 1918 space. A local mask must stay within the private block.
  const maxHostMask = host.startsWith('10.') ? 0xffffff :
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ? 0xfffff :
    host.startsWith('192.168.') ? 0xffff : -1
  if (maxHostMask<0) return false
  const target=ipv4Bits(host)
  let onLink=false
  for (const nic of Object.values(os.networkInterfaces()).flat()) {
    if (!nic || nic.internal || nic.family!=='IPv4' || !isIPv4(nic.address) || !isIPv4(nic.netmask)) continue
    const mask=ipv4Bits(nic.netmask)
    const hostMask=(~mask)>>>0
    if (hostMask>maxHostMask || (hostMask & (hostMask+1))!==0) continue
    if ((ipv4Bits(nic.address)&mask)!==(target&mask)) continue
    const suffix=target&hostMask
    if (suffix===0 || suffix===hostMask) return false
    onLink=true
  }
  // Both .0 and .255 can be unicast on a /23. Require a local subnet
  // to confirm the destination rather than inferring one from the suffix.
  return onLink
}

/** @param {string} raw */
export function parseInvite(raw) {
  const parts = /^(?:http:\/\/)?([0-9.]+)(?::4783)?\/?(?:\?([a-z=&]+))?$/i.exec(raw.trim())
  const host = parts?.[1]
  if (!host || !privateHost(host)) {
    throw Error('Join the host’s Wi-Fi and enter its local IPv4 address or Parallax link on port 4783.')
  }
  const query = new URLSearchParams(parts[2])
  if ([...query].some(([key,value])=>query.getAll(key).length!==1 ||
        !(key==='mode' && (value==='lan'||value==='trail') || key==='arena' && ['cape','ridge','bay', 'quad'].includes(value)))) {
    throw Error('The link must select a Parallax LAN arena.')
  }
  return { host, arena:query.get('arena') ?? 'cape', ...(query.get('mode')==='trail'?{tour:true}:{}) }
}

// Never expose a filesystem path or a remote HTTP response to the browser.
// Verify and retain the small packaged build in memory for the entire session.
/** @param {string} dir @param {Record<string,string>} manifest */
export async function loadAssets(dir, manifest) {
  const assets = new Map()
  for (const [name, digest] of Object.entries(manifest)) {
    if (!/^[a-zA-Z0-9_./-]+$/.test(name) || name.startsWith('/') || name.includes('..') ||
        !Object.hasOwn(MIME, extname(name))) throw Error('Invalid file in the guest manifest.')
    const bytes = await readFile(join(dir,name))
    if (createHash('sha256').update(bytes).digest('hex') !== digest) {
      throw Error('The game file '+name+' changed. Get a fresh copy of the guest package.')
    }
    assets.set('/'+name,bytes)
  }
  if (!assets.has('/index.html')) throw Error('The Parallax game build is missing.')
  return assets
}

/** @type {(a:number, b:number) => (v:unknown) => boolean} */
const range = (a,b) => v=>typeof v==='number' && Number.isFinite(v) && v>=a && v<=b
/** @param {unknown} v */
const boolean = v=>typeof v==='boolean'
/** @type {Record<string,Record<string,(value:unknown)=>boolean>>} */
const commands = {
  join: {
    mode:v=>v==='lan'||v==='trail', map:v=>v==='cape'||v==='ridge'||v==='bay'||v==='quad', team:v=>typeof v==='string' && ['a','b','auto'].includes(v),
    name:v=>typeof v==='string' && v.length<=18, level:range(1,10),
    resumeToken:v=>v===null || (typeof v==='string' && /^[\w-]{32}$/.test(v)),
    resumeAttempt:v=>typeof v==='string' && /^[0-9a-f]{48}$/.test(v)
  },
  scout: {
    x:range(-300,300),y:range(-80,80),z:range(-300,300),yaw:range(-3.142,3.142),pitch:range(-1.571,1.571),
    flags:v=>Number.isInteger(v)&&range(0,31)(v), mask:v=>Number.isInteger(v)&&range(0,65535)(v)
  },
  input: {
    seq:range(0,2147483647), forward:range(-1,1), strafe:range(-1,1), validForMs:range(0,285),
    // Fractional milliseconds on the host's monotonic clock. Only the host
    // can compare deadlines. Its separate 285 ms lifetime still caps a hold.
    validUntilMs:range(0,Number.MAX_SAFE_INTEGER),
    yaw:Number.isFinite, pitch:Number.isFinite, focus:boolean, crouch:boolean, walk:boolean,
    wave:boolean, jump:boolean, interact:boolean, fire:boolean, reload:boolean, aim:boolean,
    slot:v=>typeof v==='number' && [0,1,2].includes(v)
  },
  buy:{id:v=>typeof v==='string' && ['armor','gust','vector','prism','pulse'].includes(v)},
  ping:{t:Number.isFinite}, pause:{value:boolean}, leave:{}
}

/** @param {Record<string, unknown> | null} msg */
export function gameCommand(msg) {
  if (!msg || typeof msg!=='object' || Array.isArray(msg) ||
      typeof msg.type!=='string' || !Object.hasOwn(commands,msg.type)) return null
  const rules=commands[msg.type]
  if (msg.type==='join' && (!rules.mode(msg.mode) || !rules.map(msg.map))) return null
  if (msg.type==='join' && msg.mode==='trail' && Object.keys(msg).length!==3)return null
  if (msg.type==='scout' && Object.keys(msg).length!==8)return null
  if (msg.type==='join' && Object.hasOwn(msg,'resumeAttempt') && typeof msg.resumeToken!=='string') return null
  if (msg.type==='input' && Object.hasOwn(msg,'validUntilMs') && !Object.hasOwn(msg,'validForMs')) return null
  for(const [key,value] of Object.entries(msg)) {
    if (key!=='type' && (!Object.hasOwn(rules,key) || !rules[key](value))) return null
  }
  return msg
}

/** @param {import("ws").RawData} data @param {boolean} binary */
function receive(data, binary) {
  if (binary) return null
  try { return JSON.parse(data.toString()) }
  catch { return null }
}

/** @param {WebSocket} local @param {string} endpoint @param {typeof openMatch} dial */
function relay(local, endpoint, dial) {
  /** @type {WebSocket | undefined} */
  let remote
  let tour=false
  const ready = setTimeout(()=>fail('No match response. Check the host address and Private LAN mode.'),4500)
  /** @param {string} message */
  function fail(message) {
    clearTimeout(ready)
    if (local.readyState===WebSocket.OPEN) {
      local.send(JSON.stringify({type:'error',message}))
      local.close(1008)
    }
    remote?.terminate()
  }
  local.on('error',()=>local.terminate())
  local.on('close',()=>{clearTimeout(ready);remote?.terminate()})
  local.on('message',(bytes,binary)=>{
    const msg = gameCommand(receive(bytes,binary))
    if (!msg) return fail('This client only supports Private LAN match commands.')
    if (remote) {
      if (msg.type!=='leave' && tour!==(msg.type==='scout'))return fail('Invalid command for this room.')
      if (msg.type==='join' || remote.readyState!==WebSocket.OPEN || remote.bufferedAmount>65536) {
        return fail('Lost the game connection. Rejoin the match.')
      }
      remote.send(JSON.stringify(msg))
      return
    }
    if (msg.type!=='join') return fail('Choose Private LAN to join the host.')
    tour=msg.mode==='trail'
    const upstream=remote=dial(endpoint)
    upstream.on('open',()=>upstream.send(JSON.stringify(msg)))
    upstream.on('error',()=>{ if (upstream.readyState!==WebSocket.CLOSED) upstream.terminate() })
    remote.on('close',()=>{clearTimeout(ready);local.close()})
    remote.on('message',(payload,isBinary)=>{
      const frame=receive(payload,isBinary)
      if(!['welcome','state','purchase','pong','error'].includes(frame?.type)) {
        return fail('The host did not send a Parallax match response.')
      }
      if (frame.type==='welcome') clearTimeout(ready)
      if (local.readyState===WebSocket.OPEN && local.bufferedAmount<256000) {
        local.send(JSON.stringify(frame))
      }
    })
  })
}

/** @param {string} url */
const openMatch = url=>new WebSocket(url,{
  followRedirects:false, perMessageDeflate:false, maxPayload:256000, handshakeTimeout:4000
})

/** @param {ReturnType<typeof parseInvite>} invite @param {Map<string, Buffer>} assets */
export async function startGuest(invite, assets, { dial=openMatch }={}) {
  const {host}=parseInvite(invite.host)
  const endpoint='ws://'+host+':4783/match'
  const match=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false})
  const server=createServer()
  /** @type {string} */
  let address
  /** @param {import("node:http").IncomingMessage} req */
  const allowed=req=>req.headers.host===address &&
    (!req.headers.origin || req.headers.origin==='http://'+address) &&
    (!req.headers['sec-fetch-site'] || ['same-origin','none'].includes(req.headers['sec-fetch-site']))
  server.on('request',(req,res)=>{
    if (!allowed(req)) return res.writeHead(403).end()
    if (req.method!=='GET' && req.method!=='HEAD') return res.writeHead(405).end()
    const path=(req.url ?? '/').split('?')[0] || '/'
    if(path==='/api/info') {
      // Local discovery only. The invite selects the map and the game server
      // sends the actual roster and difficulty in the first match snapshot.
      return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
        .end(JSON.stringify({lan:true,urls:['http://'+host+':4783/']}))
    }
    const key=path==='/'?'/index.html':path
    const body=assets.get(key)
    if(!body) return res.writeHead(404).end()
    res.writeHead(200,{
      'Content-Type':MIME[extname(key)],'Content-Length':body.length,
      'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(self), microphone=(), geolocation=()',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self' blob: ws://"+address+
        "; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    }).end(req.method==='HEAD'?undefined:body)
  })
  server.on('upgrade',(req,socket,head)=>{
    if(!allowed(req) || req.headers.origin!=='http://'+address || req.url!=='/match' ||
       match.clients.size>=3) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    match.handleUpgrade(req,socket,head,ws=>relay(ws,endpoint,dial))
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',()=>resolve(undefined))
  })
  const addressInfo=server.address()
  if (!addressInfo || typeof addressInfo==='string') throw Error('Local guest listener failed.')
  const {port}=addressInfo
  address='127.0.0.1:'+port
  return {
    port, url:'http://'+address+'/?mode='+(invite.tour?'trail':'lan')+'&arena='+invite.arena,
    async close(){
      for(const ws of match.clients)ws.terminate()
      match.close()
      await new Promise(resolve=>server.close(resolve))
    }
  }
}

/** @param {ReturnType<typeof parseInvite>} invite */
export function guestInstructions(invite) {
  return invite.tour
    ? 'Keep Explore together selected, then choose Explore with camera.'
    : 'Choose Private LAN and the host’s arena, then Join with camera.'
}

async function main() {
  const root=import.meta.dirname
  const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'))
  const assets=await loadAssets(join(root,'game'),manifest)
  const consoleInput=createInterface({input:process.stdin,output:process.stdout})
  console.log('\nPARALLAX   /   JOIN FROM A SECOND MAC\nUse a trusted private Wi-Fi network. Your camera stays on this Mac.')
  let invite
  while(!invite){
    const response=await consoleInput.question('Paste the host’s LAN link or IP address and press Return\n> ')
    try {invite=parseInvite(response)} catch(error){console.error(error instanceof Error ? error.message : error)}
  }
  consoleInput.close()
  const app=await startGuest(invite,assets)
  console.log('\n'+guestInstructions(invite)+'\n'+app.url+'\n\nKeep this window open to play. Press Control-C here to stop.')
  const open=spawn('/usr/bin/open',[app.url])
  open.on('error',err=>console.error('Open the printed address in your browser.',err.message))
  for(const signal of ['SIGTERM','SIGINT','SIGHUP']) process.once(signal,()=>app.close())
}

if (import.meta.main) main().catch(error=>{console.error(error.message);process.exitCode=1})
