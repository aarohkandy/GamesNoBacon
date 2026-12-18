import { build } from 'esbuild'
import { resolve, basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
function insert(code, needle, probe) {
  if (code.split(needle).length !== 2) throw new Error('Audit point changed: ' + needle)
  return code.replace(needle, probe + '; ' + needle)
}

for (const [name, dir, outfile] of [
  ['crosswind', '../../crosswind/shared', 'dist/trials.mjs'],
  ['parallax', '../../parallax/tactical/shared', 'dist/parallax.mjs']
]) {
  await rm(outfile, { force: true })
  const simulation = resolve(dir, 'game.js')
  let wrapped = false
  const built = await build({
    entryPoints: ['trials.mjs'], bundle: true, platform: 'node', target: 'node22',
    format: 'esm', minify: true, outfile, legalComments: 'none', metafile: true,
    define: { GAME_VARIANT: JSON.stringify(name) },
    plugins: [{
      name: 'simulation-audit',
      setup(builder) {
        // Resolve every shared import against one project, including probes.
        builder.onResolve({ filter: /^\.\.\/\.\.\/crosswind\/shared\// }, ({ path }) =>
          ({ path: resolve(dir, basename(path)) }))
        builder.onResolve({ filter: /^\.\/bots\.js$/ }, ({ importer }) => {
          if (importer !== simulation) return
          wrapped = true
          return { path: resolve('team-levels.mjs') }
        })
        builder.onLoad({ filter: /\/(game|bots)\.js$/ }, async ({ path }) => {
          let code = await readFile(path, 'utf8')
          if (path === simulation) {
            // Keep the exact call guard for each game. Powered routes add a
            // fourth argument in Parallax, which the audit must leave intact.
            const move = name === 'parallax'
              ? 'movePlayer(p, input, dt, jumpBoost(g.power, g.map, p))'
              : 'movePlayer(p, input, dt)'
            code = insert(code, move, 'noteMovement(g, p, input)')
            code = insert(code, 'const kill = result.hit ?', 'noteShot(g, p, result)')
          } else if (path === resolve(dir, 'bots.js')) {
            code = insert(code, 'u.fire = true', 'noteAim(game, p, focus, tracked)')
            code = insert(code, '  aim(game, p, b, skill, waypoint, u, dt)', '  noteGoal(game, p, b, waypoint)')
          } else return
          const probes = 'import { noteMovement, noteShot, noteAim, noteGoal } from ' +
            JSON.stringify(resolve('audit.mjs')) + ';\n'
          return { contents: probes + code, loader: 'js' }
        })
      }
    }]
  })
  const modules = Object.keys(built.metafile.inputs).filter(n => n.includes('/shared/'))
  if (!wrapped || modules.length < 5 || modules.some(path => !path.startsWith(dir + '/'))) {
    throw new Error(name + ' simulation source mixup: ' + modules.join(','))
  }
  const size = gzipSync(await readFile(outfile)).length
  console.log('Packaged ' + outfile + ' (' + size + ' bytes compressed) from ' + modules.join(', '))
}
