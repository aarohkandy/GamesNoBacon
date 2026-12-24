// The recorded sounds in public/sound: fetched and decoded together behind the loading screen, never
// during a match. A file that fails is left out with one warning; nothing waits for it.
const set = (stem, n) => Array.from({ length: n }, (_, i) => `${stem}_${i + 1}`)

export const GUN_FILES = { pulse: 'pistol', gust: 'thompson', vector: 'carbine', prism: 'mosin', coach: 'shotgun' }

export const TAKES = {
  ...Object.fromEntries(Object.entries({ pistol: 4, thompson: 3, carbine: 4, mosin: 4, shotgun: 4 }).flatMap(([gun, n]) => [
    [`gun_${gun}_close`, set(`gun_${gun}_close`, n)],
    [`gun_${gun}_distant`, [`gun_${gun}_distant`]],
    [`gun_${gun}_tail`, [`gun_${gun}_tail`]]
  ])),
  casing: set('casing', 3),
  flesh: set('impact_flesh', 3),
  wool: set('impact_wool', 3),
  brick: set('impact_brick', 3),
  wood: set('impact_wood', 3),
  metal: set('impact_metal', 4),
  water: set('impact_water', 3),
  snow: set('impact_snow', 2),
  helmet: set('hit_helmet', 3),
  badge: set('hit_badge', 2),
  ricochet: set('ricochet', 3),
  crack: set('nearmiss_crack', 3),
  whizz: set('nearmiss_whizz', 2),
  hurt: set('voice_man_hurt', 4),
  death: set('voice_man_death', 4),
  womanHurt: set('voice_woman_hurt', 4),
  womanDeath: set('voice_woman_death', 3),
  bodyStone: set('body_stone', 3),
  bodyWood: set('body_wood', 3),
  bodyWet: set('body_wet', 2),
  kit: set('kit_drop', 3)
}

const parts = (gun, names) => names.map(name => `gun_${gun}_${name}`)
const HANDS = [
  ...parts('pistol', ['magout', 'magin', 'slideback', 'slide', 'dry']),
  ...parts('thompson', ['magout', 'magin', 'bolt', 'dry']),
  ...parts('carbine', ['magout', 'magin', 'rack', 'bolt', 'dry']),
  ...parts('mosin', ['boltup', 'boltback', 'boltforward', 'boltdown', 'cycle', 'load', 'round_1', 'round_2']),
  ...parts('shotgun', ['open', 'shut', 'shell_1', 'shell_2', 'dry'])
]
const CITY = ['tram_bell', 'tram_bell_street', 'tram_pass', 'tram_idle', 'tram_motor', 'fire_close', 'fire_far', 'horn_ship',
  'horn_far', 'horn_tug', 'gulls', 'steam_hiss', 'steam_burst', 'hall_doors'].map(name => 'city_' + name)

export const SOUND_FILES = [...new Set([...Object.values(TAKES).flat(), ...HANDS, ...CITY, 'breath'])]

export function createBank(ctx, base) {
  const buffers = new Map(), last = new Map()

  async function one(name, url) {
    try {
      const response = await fetch(url)
      if (!response.ok) throw new Error('HTTP ' + response.status)
      buffers.set(name, await ctx.decodeAudioData(await response.arrayBuffer()))
    } catch (err) {
      console.warn('Sound not loaded: ' + name, err)
    }
  }

  return {
    buffers,
    load: names => Promise.all(names.map(name => one(name, new URL(name + '.m4a', base)))),
    /** A file that lives outside public/sound, kept under its own name. */
    extra: (name, url) => one(name, url),
    get: name => buffers.get(name),
    /** A random take that is not the one played last. */
    pick(group) {
      const names = TAKES[group]
      const before = last.get(group) ?? -1
      let i = Math.floor(Math.random() * (names.length - (before < 0 || names.length < 2 ? 0 : 1)))
      if (before >= 0 && names.length > 1 && i >= before) i += 1
      last.set(group, i)
      return buffers.get(names[i])
    }
  }
}
