// Every spoken line in the story, read from the source text so a reworded line is picked up by itself.
// usage: node scripts/voice/lines.mjs   (prints who | text)
import { readFileSync, readdirSync } from 'node:fs'
import { voiceKey } from '../../tactical/client/voice.js'

const FILES = ['places.js', 'intro.js', 'campaign.js', 'main.js', 'lamp-set.js',
  ...readdirSync(new URL('../../tactical/client/plays/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => 'plays/' + f)]
const STRING = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")`
// iri('..') and pia('..'), say('Who', '..'), and { who: 'Who', text: '..' }
const FORMS = [
  [new RegExp(String.raw`\b(iri|pia)\(\s*${STRING}`, 'g'), m => [m[1] === 'iri' ? 'Iri' : 'Pia', m[2]]],
  [new RegExp(String.raw`\bsay\(\s*${STRING}\s*,\s*${STRING}`, 'g'), m => [unquote(m[1]), m[2]]],
  [new RegExp(String.raw`\bwho:\s*${STRING}\s*,\s*text:\s*${STRING}`, 'g'), m => [unquote(m[1]), m[2]]],
]
const unquote = s => s.slice(1, -1).replace(/\\(.)/g, '$1')

export function collect() {
  const found = new Map()
  for (const file of FILES) {
    const source = readFileSync(new URL('../../tactical/client/' + file, import.meta.url), 'utf8')
    for (const [pattern, read] of FORMS) {
      for (const match of source.matchAll(pattern)) {
        const [who, quoted] = read(match), text = unquote(quoted)
        // Lines with no speaker are captions, not speech.
        if (who && text) found.set(voiceKey(who, text), { id: voiceKey(who, text), who, text })
      }
    }
  }
  return [...found.values()]
}

if (import.meta.url === `file://${process.argv[1]}`) for (const l of collect()) console.log(l.who, '|', l.text)
