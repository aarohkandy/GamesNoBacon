// Eye, look point and vertical field of view for details the characters
// refer to. These are views of the playable sets, including the state of
// each prop. Walking or dragging releases the camera immediately.
const details={
  'returns/2':[[1.03,1.59,3.56],[1.66,1.02,2.47],34],
  'notebook/3':[[1.12,1.38,2.31],[1.65,.925,1.76],34],
  'recording/1':[[-1.16,1.48,2.39],[-.24,1.22,.21],49],
  'recording/2':[[.49,1.43,1.57],[1.36,1.31,.27],36],
  'recording/3':[[.85,1.51,1.75],[1.36,.75,.43],57],
  'recording/4':[[.32,.64,1.56],[1.35,.85,.23],47],
  'recording/5':[[-.77,1.2,2.74],[0,.78,.3],57],
  'wake/2':[[.24,1.46,-1.68],[1.44,1.16,-2.2],40],
  'call/2':[[.54,1.42,-1.68],[1.44,1.16,-2.2],41],
  'archive/1':[[-.64,1.58,1.29],[0,2.67,-20],50],
  'switch/1':[[-.63,1.74,-4.7],[-1.47,1.59,-6.6],38],
  'switch/2':[[.65,1.74,-4.7],[1.47,1.59,-6.6],38],
  'pump-hands/1':[[2.272,1.111,3.02],[2.555,1.022,2.56],22],
  'pump-strap/3':[[2.36,1.28,3.31],[2.993,1.04,2.72],34],
  'pump-ways/3':[[.42,1.44,1.61],[1.36,1.43,.21],32],
  'pump-ways/5':[[.16,1.62,2.77],[0,1.18,.29],48],
  'ferry-landings/2':[[.31,1.53,-2.43],[1.8,1.49,-3.77],41],
  'ferry-landings/3':[[.21,1.42,-1.8],[1.44,1.16,-2.2],43],
};

export function detailFor({view,node,line}) {
  if(view!=='line')return null;
  return details[node.id+'/'+line] || null;
}
