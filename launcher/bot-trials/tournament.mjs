// A seeded schedule independent of thread count and host scheduling.
export function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let n = Math.imul(s ^ (s >>> 15), s | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

export function parseOptions(args) {
  const opts = { workers: 2, pairs: 1, seed: 2718, rounds: 1, mode: 'self', map: 'cape' }
  const limits = { workers: [1, 48], pairs: [1, 100], seed: [0, 4294967295], rounds: [1, 5] }
  const seen = new Set()
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i].slice(2), value = args[i + 1]
    if (seen.has(name) || !args[i].startsWith('--') || !Object.hasOwn(opts, name)) {
      throw new Error('Unexpected flag ' + args[i])
    }
    seen.add(name)
    if (name === 'map') {
      if (!['cape', 'ridge', 'storm', 'bay', 'quad'].includes(value)) throw new Error('Use --map cape, ridge, storm, bay or quad')
      opts.map = value
      continue
    }
    if (name === 'mode') {
      if (!['self', 'paired', 'adjacent'].includes(value)) throw new Error('Use --mode self, paired or adjacent')
      opts.mode = value
      continue
    }
    const [min, max] = limits[name]
    if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max) {
      throw new Error('--' + name + ' must be an integer from ' + min + ' to ' + max)
    }
    opts[name] = Number(value)
  }
  return opts
}

export function schedule({ seed, pairs, mode, map }) {
  const random = seeded(seed)
  const games = []
  for (let i = 0; i < pairs; i++) {
    const first = Math.floor(random() * 2147483646) + 1
    const second = Math.floor(random() * 2147483646) + 1
    for (let level = mode === 'adjacent' ? 2 : 1; level <= 10; level++) {
      if (mode !== 'self') {
        const opponent = mode === 'adjacent' ? level - 1 : 5
        games.push({ map, level, a: level, b: opponent, subject: 'a', seed: first },
          { map, level, a: opponent, b: level, subject: 'b', seed: first })
      } else {
        games.push({ map, level, a: level, b: level, seed: first },
          { map, level, a: level, b: level, seed: second })
      }
    }
  }
  return games
}

function validate(r) {
  if (!['a', 'b'].includes(r.winner) || !Number.isFinite(r.live) || r.live <= 0 ||
    [r.deployed, r.recovered, r.timedOut].some(x => typeof x !== 'boolean')) {
    throw new Error('Invalid round result')
  }
  for (const t of ['a', 'b']) {
    const s = r.stats[t]
    if (!Number.isFinite(s.distance) || s.distance < 0 || s.hits > s.shots ||
        [s.hits, s.shots, s.kills, s.idle].some(x => !Number.isInteger(x) || x < 0)) {
      throw new Error('Invalid team counts')
    }
  }
}

const dec = n => Math.round(n * 10) / 10

export function report(opts, results) {
  const games = schedule(opts)
  if (results.length !== games.length * opts.rounds) throw new Error('Incomplete tournament')
  if (results.some(r => r.map !== opts.map)) throw new Error('Mixed arenas')
  const paired = opts.mode !== 'self'
  const tiers = []
  for (let level = opts.mode === 'adjacent' ? 2 : 1; level <= 10; level++) {
    const rows = results.filter(r => r.level === level)
    if (rows.length !== opts.pairs * 2 * opts.rounds) throw new Error('Incomplete tier ' + level)
    rows.forEach(validate)
    const stats = rows.flatMap(r => paired ? [r.stats[r.subject]] : [r.stats.a, r.stats.b])
    const sum = k => stats.reduce((a, s) => a + s[k], 0)
    const shots = sum('shots'), hits = sum('hits')
    tiers.push({
      level, ...(paired && { opponent: opts.mode === 'adjacent' ? level - 1 : 5, wins: rows.filter(r => r.winner === r.subject).length }),
      attackWins: rows.filter(r => r.winner === 'a').length,
      deployments: rows.filter(r => r.deployed).length,
      recoveries: rows.filter(r => r.recovered).length,
      timeouts: rows.filter(r => r.timedOut).length,
      seconds: dec(rows.reduce((a, r) => a + r.live, 0) / rows.length),
      shots, hits, kills: sum('kills'),
      hitPct: shots ? dec(100 * hits / shots) : null,
      metersPerBot: dec(sum('distance') / (stats.length * 5)),
      idleBots: sum('idle')
    })
  }
  return { map: opts.map, mode: opts.mode, seed: opts.seed, games: games.length, rounds: results.length, tiers }
}
