import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { WebSocket } from 'ws'
import ts from 'typescript'
import { createConnection } from '../../../parallax/tactical/client/network.js'
import { createInput } from '../../../parallax/tactical/client/input.js'
import { activateMap } from '../../../parallax/tactical/shared/arena.js'

// main.js starts a renderer at import time. Isolate its real, unexported
// serializer so a new production field reaches the relay test automatically.
const path=new URL('../../../parallax/tactical/client/main.js',import.meta.url)
const source=ts.createSourceFile('main.js',await readFile(path,'utf8'),ts.ScriptTarget.Latest)
const pulse=source.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='pulse')
assert(pulse,'Update the guest contract test to use the current input serializer in main.js')

// Exercise the real sampler and WebSocket client. Only the local camera,
// browser events and session storage are simulated. No camera or LAN I/O.
export function productionClient(t,appURL) {
  const url=new URL(appURL)
  activateMap(url.searchParams.get('arena'))
  const storage=new Map(), sent=[]
  let socket
  class BrowserSocket extends WebSocket {
    constructor(endpoint) {
      assert.equal(endpoint,'ws://'+url.host+'/match')
      super(endpoint,{origin:url.origin})
      socket=this
    }
    send(text) {
      sent.push(JSON.parse(text))
      super.send(text)
    }
  }
  for(const [key,value] of Object.entries({
    WebSocket:BrowserSocket,location:url,document:new globalThis.EventTarget(),window:new globalThis.EventTarget(),
    sessionStorage:{
      getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)
    }
  })) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{
      if(original) Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  const motion={enabled:true,validForMs:285,apply:sample=>({...sample,forward:.6})}
  const input=createInput(new globalThis.EventTarget(),{blocked:false},{
    motion,hasMatch:()=>true,current:()=>undefined
  })
  const scope={input,motion,performance:globalThis.performance,lastSent:0}
  function update(game) {
    scope.game=game
    scope.received=globalThis.performance.now()
  }
  const connection=scope.connection=createConnection({
    onWelcome(game,id){ update(game); input.orient(game.players.find(p=>p.id===id)) },
    onState:update,onPurchase(){},onEnd(){},onStatus(){}
  })
  t.after(()=>connection.leave())
  const emit=runInNewContext('('+pulse.getText(source)+')',scope)
  return {
    sent,
    join(options){ connection.join(options); return socket },
    send:connection.send,leave:connection.leave,
    pulse({camera=true,release=false}={}){
      motion.enabled=camera
      const count=sent.length
      emit(release)
      assert.equal(sent.length,count+1,'the production client must send an input packet')
      return sent.at(-1)
    }
  }
}
