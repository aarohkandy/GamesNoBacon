// The path is derived from the authored scene, so a save, a replay and a
// first visit all lead to the same piece of equipment. No second story state.
const deck = {
  returns:0, notebook:1, postage:1, wick:2, sealed:2, wake:3,
  home:4, uniform:4, call:5, answer:5, quiet:5, static:5, passage:6,
  'ferry-entry':7, 'ferry-promise':6, 'ferry-landings':8,
};
const market = {mooring:0, cables:0, stairs:2, rush:3, line:3, undertow:3};
const office = {
  'advance-tag':0, sixpence:0, backhand:0, number:2, name:2,
  authority:3, signature:3, refusal:3,
};
const stations = {
  'pump-entry':0, 'pump-hands':1, 'pump-strap':1, 'pump-ways':2,
  'pump-wheel':3, 'pump-pit':0, 'pump-marks':1, 'pump-breath':2, 'pump-arrows':2,
  'pump-pilot':2, 'pump-lottery':1, 'pump-lift':3,
  'spire-entry':0, 'spire-needle':1, 'spire-jack':2, 'spire-pledge':3,
  'spire-case':1, 'spire-calls':2, 'spire-orders':3,
  'spire-stay':2, 'spire-brother':3, 'spire-claims':0, 'spire-bells':3,
  'spire-shutters':0, 'spire-bridge':1, 'spire-seal':0, 'spire-reserve':1, 'spire-office':2,
};

export function routeFor(node) {
  const {id,place} = node;
  const at = (area, stop, actor = '', room = area) => ({area,stop,actor,room});
  if (id==='recording') return at('interiors',2,'','pump');
  if (id==='rent') return at('works',1,'Ines','vault');
  if (Object.hasOwn(deck,id)) return at('quince',deck[id],'Sil');
  if (Object.hasOwn(market,id)) return at('quays',market[id],'Sil');
  if (['little','truth','silence'].includes(id)) return at('works',id==='little'?0:3,'','landing');
  if (Object.hasOwn(office,id)) return at('works',office[id],'Ines','office');
  if (id==='switch') return at('works',3,'Ines','distribution');
  if (id==='archive' || place==='Municipal vault') {
    const index = {'pump-draw':0,'pump-names':1,'pump-lot':2,'pump-hooks':1}[id] ?? 0;
    return at('works',index,id==='archive'?'':'Teo','vault');
  }
  if (id.startsWith('spire-') && (!node.ending || place.startsWith('Signal tower'))) {
    return at('interiors',stations[id] ?? 2,'Ines','tower');
  }
  if (id==='spire-trickle') return at('interiors',2,'','pump');
  if (id.startsWith('pump-') && /\b(Sump|gallery|wheel|tide house|pit|bench|lift|Sorting|station)\b/i.test(place)) {
    return at('interiors',stations[id] ?? 1,'Teo','pump');
  }
  // These calls are made from the ship, looking across to the ward or store.
  if (['ferry-baths','ferry-customs','ferry-account'].includes(id)) {
    return at('quays',1,'Sil','waterfront/'+id);
  }
  if (/Office|court|Records|Holding|canteen|infirmary|ward|reception|room|vault|desk/i.test(place)) {
    return at('works',node.ending?2:1,'','office');
  }
  const quay = /stair|terrace|roof|hill|school|upper|gate/i.test(place) ? 3
    : /market|garden|house|street|district|orchard|arcade|reservoir|salt|pier/i.test(place) ? 1
    : /bridge|thread|wall|basin|mud|bed|lift|tower|duct/i.test(place) ? 2 : 0;
  const companion = id.startsWith('pump-') ? 'Teo' : id.startsWith('ferry-') ? 'Sil' : 'Ines';
  const here = node.lines.some(line => line[0]===companion);
  return at('quays',quay,here ? companion : '','waterfront/'+id);
}
