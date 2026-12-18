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

const bay = {
  setup: 'The last ferry left.\nIts horn is still calling.',
  a: 'The foghorn sounds twice. A second ferry answers.',
  b: 'Shore power restored. The real ferry flashes its lights.'
}

const festival = {
  setup: 'The clock struck thirteen.\nThe campus fell silent.',
  a: 'A thousand petals lift off the lawn. The bell rings again.',
  b: 'The clock winds backwards. Music returns to the Quad.'
}

export function routeStory(mapId) {
  if (mapId === 'quad') return festival
  if (mapId === 'bay') return bay
  return mapId === 'ridge' ? rainDistrict : aphelion
}
