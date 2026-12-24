// One command for the story's voices: renders every line that has no take yet, on a render server, and
// removes takes for lines that are gone. Nothing heavy runs here.
//   node scripts/voice/render.mjs            render what is missing
//   node scripts/voice/render.mjs --check    only say what is missing
//   node scripts/voice/render.mjs --again <key>...   new takes for lines somebody did not like (keys in takes.json)
//   node scripts/voice/render.mjs --remaster  encode every line again from the takes still on the server
//   node scripts/voice/render.mjs --collect <dir>  take in a finished render (a copy of its final/ and refs/) without rendering
// VOICE_BOX (render-2) and VOICE_SSH (ssh config) choose the server. It needs ~/gamesnobacon-voices there
// (Afterlight's Python environment, see afterlight/scripts/voice/); models download again when /dev/shm was cleared.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CAST, DIRECTION, SPOKEN } from './cast.mjs'
import { collect } from './lines.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const takes = join(here, '../../public/audio/voices')
const refs = join(here, 'refs')
const recordPath = join(here, 'takes.json')
const catalog = join(here, '../../tactical/client/voice-takes.js')
const box = process.env.VOICE_BOX || 'render-2'
const conf = process.env.VOICE_SSH || join(here, '../../../../downloads/render-ssh.conf')
const remote = '/dev/shm/gamesnobacon-parallax-voices'
// A busy server drops a connection now and then: try a few times before giving up.
const ssh = (command, tries = 4) => {
  try {
    return execFileSync('ssh', ['-F', conf, box, command], { encoding: 'utf8', maxBuffer: 1 << 26 })
  } catch (error) {
    if (tries > 1) return ssh(command, tries - 1)
    throw error
  }
}
const copy = (from, to) => execFileSync('rsync', ['-a', '-e', `ssh -F ${conf}`, ...from, to], { stdio: 'inherit' })

const lines = collect()
const notes = new Map(DIRECTION.map(([text, level, note]) => [text, { level, note }]))
const record = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, 'utf8')) : {}
const again = process.argv.includes('--again') ? process.argv.slice(process.argv.indexOf('--again') + 1) : []
for (const id of again) delete record[id]
const remaster = process.argv.includes('--remaster')
const collected = process.argv.includes('--collect') ? process.argv[process.argv.indexOf('--collect') + 1] : null
const missing = lines.filter(l => remaster || !record[l.id] || !existsSync(join(takes, l.id + '.m4a')))
console.log(`${lines.length} lines, ${missing.length} without a take`)
for (const l of missing) console.log(`  ${l.who}: ${l.text}`)
for (const l of missing) {
  if (!CAST[l.who]) throw new Error(`No voice for "${l.who}": add one in scripts/voice/cast.mjs`)
  if (!notes.has(l.text)) console.warn(`  no direction for "${l.text}" (add it in cast.mjs); read plainly`)
}
if (process.argv.includes('--check')) process.exit(missing.length ? 1 : 0)

function take(from) {
  mkdirSync(takes, { recursive: true })
  mkdirSync(refs, { recursive: true })
  for (const file of readdirSync(join(from, 'refs'))) if (file.endsWith('.flac')) copyFileSync(join(from, 'refs', file), join(refs, file))
  for (const [id, row] of Object.entries(JSON.parse(readFileSync(join(from, 'final/index.json'), 'utf8')))) {
    copyFileSync(join(from, 'final', id + '.m4a'), join(takes, id + '.m4a'))
    record[id] = row
  }
}

if (collected) take(collected)
else if (missing.length) {
  const jobs = {
    cast: CAST,
    retake: again,
    lines: missing.map(l => ({
      ...l, say: l.text.replace(new RegExp(`\\b(${Object.keys(SPOKEN).join('|')})\\b`, 'g'), word => SPOKEN[word]),
      ...(notes.get(l.text) || { level: 'n', note: 'Speaking to someone close by.' }),
    })),
  }
  const work = mkdtempSync(join(tmpdir(), 'voices-'))
  writeFileSync(join(work, 'jobs.json'), JSON.stringify(jobs))
  // A render already going there (this command was interrupted) is waited for, not doubled.
  const alive = `kill -0 $(cat ${remote}/render.pid 2>/dev/null) 2>/dev/null && echo ALIVE || true`
  if (!ssh(alive).includes('ALIVE')) {
    ssh(`mkdir -p ${remote}/refs ${remote}/hf ${remote}/tmp; rm -rf ${remote}/final`)
    copy([join(here, 'render.py'), join(work, 'jobs.json')], `${box}:${remote}/`)
    if (existsSync(refs)) copy([refs + '/'], `${box}:${remote}/refs/`)
    const env = `HF_HOME=${remote}/hf TMPDIR=${remote}/tmp OMP_WAIT_POLICY=PASSIVE`
    ssh(`cd ${remote} && ${env} setsid nohup $HOME/gamesnobacon-voices/venv-main/bin/python render.py ${remaster ? 'finish' : 'all'} > render.log 2>&1 < /dev/null & echo $! > ${remote}/render.pid`)
  }
  console.log(`rendering on ${box}: ${remote}/render.log`)
  let tail = ''
  for (;;) {
    await new Promise(done => setTimeout(done, 30000))
    const now = ssh(`tail -n 3 ${remote}/render.log; kill -0 $(cat ${remote}/render.pid) 2>/dev/null && echo ALIVE || true`)
    if (now !== tail) console.log((tail = now).trim())
    if (!now.includes('ALIVE')) break
  }
  if (!ssh(`tail -n 3 ${remote}/render.log`).includes('RENDER_DONE')) throw new Error('render stopped early, see render.log')
  copy([`${box}:${remote}/final/`], work + '/final/')
  copy([`${box}:${remote}/refs/`], work + '/refs/')
  take(work)
  rmSync(work, { recursive: true })
}

// Reworded or removed lines leave nothing behind.
const wanted = new Set(lines.map(l => l.id))
for (const id of Object.keys(record)) if (!wanted.has(id)) delete record[id]
if (existsSync(takes)) for (const file of readdirSync(takes)) if (!record[file.replace('.m4a', '')]) rmSync(join(takes, file))
const ids = Object.keys(record).sort()
writeFileSync(recordPath, JSON.stringify(Object.fromEntries(ids.map(id => [id, record[id]])), null, 1) + '\n')
writeFileSync(catalog, `// Written by scripts/voice/render.mjs: line key -> seconds of its take in public/audio/voices.
/** @type {Record<string, number>} */
export const TAKES = {
${ids.map(id => `  '${id}': ${record[id].seconds},`).join('\n')}
}
`)
console.log(`${ids.length} of ${lines.length} lines have a take`)
