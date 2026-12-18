import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, copyFile, writeFile, mkdir, cp, readdir, rename, mkdtemp, rm, stat, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { loadAssets } from './guest.mjs'

const dir=import.meta.dirname
const parallax=resolve(dir,'../../parallax')
const name='Parallax Guest Mac'
const output=join(dir,'out')
const destination=process.argv.includes('--release')?resolve(dir,'../..'):output
const archive=join(destination,name+'.zip')
/** @param {string} command @param {string[]} args */
const run=(command,args)=>execFileSync(command,args,{stdio:['ignore','pipe','inherit']})
/** @param {string} file */
const verifyNode=file=>run('/usr/bin/codesign',['--verify','--strict','-R=anchor apple generic and certificate leaf[subject.OU] = "HX7739G8FX"',file])
/** @param {Buffer} bytes */
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')

if(process.platform!=='darwin' || process.arch!=='arm64')throw Error('Package on an Apple Silicon Mac.')
verifyNode(process.execPath)
await mkdir(output,{recursive:true})
const temp=await mkdtemp(join(output,'stage-'))
const root=join(temp,name)
const runtime=join(root,'Runtime')
const zip=join(temp,'game.zip')
const game=join(runtime,'game')

async function pack() {
  await mkdir(runtime,{recursive:true})
  for(const file of ['Join Parallax.command','HOW TO PLAY.txt'])await copyFile(join(dir,file),join(root,file))
  await copyFile(process.execPath,join(runtime,'node'))
  verifyNode(join(runtime,'node'))
  await copyFile(resolve(process.execPath,'../../LICENSE'),join(runtime,'Node-LICENSE.txt'))
  await copyFile(join(parallax,'node_modules/three/LICENSE'),join(runtime,'Three-LICENSE.txt'))
  await cp(join(dir,'node_modules/ws'),join(runtime,'node_modules/ws'),{recursive:true})
  await copyFile(join(dir,'guest.mjs'),join(runtime,'guest.mjs'))
  await cp(join(parallax,'dist'),game,{recursive:true,filter:path=>!path.endsWith('/.DS_Store')})
  /** @type {Record<string,string>} */
  const manifest={}
  for(const entry of await readdir(game,{recursive:true,withFileTypes:true})) {
    if(entry.isDirectory()) continue
    if(!entry.isFile())throw Error('Unexpected non-file in game distribution.')
    const file=join(entry.parentPath,entry.name)
    manifest[file.slice(game.length+1)]=digest(await readFile(file))
  }
  const assets=await loadAssets(game, manifest)
  const html=assets.get('/index.html').toString()
  if(!html.includes('id="mode-lan"') || !html.includes('id="play-camera"'))throw Error('Build the current Parallax tactical release first.')
  for(const [,url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)){
    if(!assets.has(url))throw Error('Build changed while copied. Missing '+url)
  }
  for(const required of ['vision/NOTICE.txt','vision/LICENSE.txt','vision/RUNTIME-NOTICE.txt','vision/pose_landmarker_lite.task','vision/hand_landmarker.task','vision/face_landmarker.task']){
    if(!manifest[required])throw Error('Missing '+required)
  }
  for(const model of ['pose_landmarker_lite','hand_landmarker','face_landmarker']){
    if(!assets.get('/vision/NOTICE.txt').toString().includes(manifest['vision/'+model+'.task']))throw Error('Camera model does not match the published checksum.')
  }
  await writeFile(join(runtime,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  run('/usr/bin/ditto',['-c','-k','--norsrc','--keepParent',root,zip])
  const checked=join(temp,'extracted')
  run('/usr/bin/ditto',['-x','-k',zip,checked])
  const unpacked=join(checked,name,'Runtime')
  await access(join(checked,name,'Join Parallax.command'),1)
  verifyNode(join(unpacked,'node'))
  console.log(run(join(unpacked,'node'),[join(dir,'check-package.mjs'),unpacked]).toString().trim())
  await rename(zip,archive)
  console.log(archive, (await stat(archive)).size, 'bytes,',assets.size,'verified local assets')
  console.log('SHA-256',digest(await readFile(archive)))
}
try { await pack() }
finally { await rm(temp,{recursive:true,force:true}) }
