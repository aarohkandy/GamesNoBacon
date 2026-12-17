const aphelion = {
  setup: 'A stolen voice\nkeeps Kestrel circling.',
  a: 'Two taps on Vale’s cup. Kestrel circles again.',
  b: 'Tide hears the taps repeat. Kestrel can land.'
}

const rainDistrict = {
  setup: 'A false order\nseals the port gates.',
  a: 'The whale ticket pops back out. Three rides left.',
  b: 'The gate opens. Two rides left on the whale ticket.'
}

export function routeStory(mapId) {
  return mapId === 'ridge' ? rainDistrict : aphelion
}
