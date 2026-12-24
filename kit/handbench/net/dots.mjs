// Reads a practice recording from hands.html (numbers only) and says what was caught, prompt by prompt.
//   node dots.mjs <fist.ts> hand-dots-*.json
// It replays the recorded points and net verdicts through the given detector, so a rule change can be judged
// against the same ten minutes of a real person.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [code, ...files] = process.argv.slice(2)
const { createFistDetector } = await import(pathToFileURL(resolve(code)).href)
for (const file of files) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const detector = createFistDetector({ screenAspect: () => data.screen[0] / data.screen[1] })
  const events = []
  for (const f of data.frames) events.push(...detector.push({ ...f, sourceWidth: f.width, sourceHeight: f.height }))
  let throws = 0, hit = 0, rest = 0, restShots = 0
  const missed = []
  data.marks.forEach((mark, i) => {
    const end = data.marks[i + 1]?.t ?? data.frames.at(-1)?.time ?? mark.t
    const shots = events.filter(e => e.type === 'burst' && e.t >= mark.t && e.t < end + 500)
    if (/^REST/.test(mark.prompt)) { rest += end - mark.t; restShots += shots.length }
    else if (/throw/i.test(mark.prompt) && end > mark.t + 2000) {
      throws++
      if (shots.length) hit++
      else missed.push(mark.prompt)
    }
  })
  const ms = data.timing
  console.log(`${file}: throws caught ${hit}/${throws}; shots while resting ${restShots} in ${(rest / 60000).toFixed(1)} min;`
    + ` tracking ${Math.round(ms.fps)} frames/s, ${Math.round(ms.ageMs)} ms from camera to points`)
  for (const m of missed) console.log('  missed:', m)
}
