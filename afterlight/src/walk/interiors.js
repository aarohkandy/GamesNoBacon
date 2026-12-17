import { createPlant } from '../finale/plant.js';
import { createTower } from '../finale/tower.js';
import { createValveBank } from '../finale/manifold.js';
import { fittings } from './interiors-kit.js';
import { dressPump } from './interiors-pump.js';
import { dressTower } from './interiors-tower.js';

// Stops are standing positions. The camera can separately frame a prop during
// narration, then cut to the companion's eyeline without moving either actor.
function pumpFloor() {
  return {
    spawn:[-1.70,7.75], bounds:[-3.55,3.55,-1.19,8.66],
    blocks:[
      [-1.96,1.96,-1.22,.583], // Valve bank and spinner handles
      [-3.12,-2.16,3.305,3.945], // Intake gauge
      [2.258,3.47,2.031,2.918], // Lantern bench
    ],
    stops:[
      {x:-1.70,z:4.78,label:'Teo’s mug',person:[-1.02,3.24],look:[-2.497,1.319,3.751]},
      {x:1.45,z:3.50,label:'The brass bench',person:[.74,1.96],look:[2.634,1.181,2.418]},
      {x:-.65,z:2.44,label:'The manifold',person:[-1.35,.96],look:[0,1.258,.31]},
      {x:2.16,z:1.50,label:'The tide wheel',person:[2.95,-.05],look:[1.36,1.302,.23]},
    ],
  };
}

function towerFloor() {
  return {
    spawn:[.65,6.55], bounds:[-2.96,2.96,-1.26,7.17],
    blocks:[
      [1.30,2.87,1.983,2.801], // Exchange
      [-2.91,-1.824,.995,1.835], // Wax recorder
      [-2.45,-1.763,-1.49,-.83], // Receiving rack
      [-.89,.89,-1.17,-.062], // Operator's desk
      [1.747,2.34,-1.13,-.551], // Bentwood chair
    ],
    stops:[
      {x:.65,z:3.72,label:'The patch cords',person:[-.08,2.14],look:[2.08,1.47,2.625]},
      {x:-1.61,z:2.42,label:'The wax disc',person:[-.94,.84],look:[-2.34,1.253,1.432]},
      {x:-1.98,z:.66,label:'The receiving rack',person:[-1.25,-.85],look:[-2.105,1.199,-.96]},
      {x:.82,z:1.30,label:'The witness line',person:[1.36,-.55],look:[.297,.968,-.406]},
    ],
  };
}

export function build(scene,options) {
  const {quality='high',motion=true,room,node}=options;
  const tower=room==='tower' || (room!=='pump' && node?.id?.startsWith('spire-'));
  const set=tower ? createTower(scene,{quality,motion}) : createPlant(scene,{quality,motion});
  // The manifold must be a direct child for the plant's baked deck shadows.
  // Its separate interaction controller stays in the instrument scene.
  const bank=tower ? null : createValveBank(quality);
  if (bank) scene.add(bank.group);
  const kit=fittings(scene,tower,quality==='high');
  const animate=bank ? dressPump(kit,bank) : null;
  if (tower) dressTower(kit);
  kit.finishSet();
  animate?.setBeat({node:node||{},state:options.state,line:options.initial?.line||0});
  animate?.update(0);
  let closed=false;
  return {
    ...(tower?towerFloor():pumpFloor()),
    setBeat:animate?.setBeat,
    update(time,dt) {
      if (closed) return;
      set.update(time,dt);
      if (motion) animate?.update(time);
    },
    dispose() {
      if (closed) return;
      closed=true;
      kit.dispose();
      bank?.dispose();
      set.dispose();
    },
  };
}
