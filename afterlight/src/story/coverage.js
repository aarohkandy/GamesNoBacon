// A cut list, indexed to lines in the authored script. These are separate
// camera positions. The same performance is never flipped for a reverse shot.
// For a voice on the phone, show the person at their own end of the wire.
export const coverage = {
  little: {0:'teo-phone',1:'mara-phone',3:'mara-phone'},
  truth: {1:'mara-phone',2:'teo-phone'},
  silence: {0:'teo-phone',1:'mara-phone'},
  rent: {1:'ines-office'},
  name: {0:'ines-office',1:'mara-office'},
  number: {2:'ines-office'},
  authority: {2:'ines-office'},
  refusal: {1:'ines-office'},
  signature: {2:'mara-office'},
  switch: {0:'teo-phone'},
  rush: {1:'sil-rescue'},
  line: {1:'sil-rescue'},
  mooring: {1:'sil-helm'},
  cables: {1:'sil-helm'},
  'spire-orders': {3:'teo-phone'},
  'ferry-landings': {1:'teo-phone'},
};

export function frameScene(scene) {
  const cuts = coverage[scene.id];
  if (!cuts) return scene;
  const lines = scene.lines.map((line,i) => cuts[i] ? [line[0],line[1],cuts[i]] : line);
  return {...scene,lines};
}
