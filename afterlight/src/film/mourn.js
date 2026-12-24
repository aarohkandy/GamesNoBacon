// The ending's three held pictures (loss.js says whose): their place with nobody in it, the thing that passed
// between them and Mara, Mara seeing it. In the sets already built for those people; film.mourn() draws it all
// behind a cover first.
import * as T from 'three';
import { LOSSES } from './loss.js';
import { nodes } from '../story/index.js';
import { createLantern } from '../lantern-model.js';
import { createFarewell } from './farewell.js';

const PLACE = {
  oldman:{set:'lane', writing:['TAG: the old woman’s name and photograph'], at:'lantern'},
  watchman:{set:'market', writing:[], at:'watchman'},
  nell:{set:'market', writing:[], at:'table'},
};

/** Where the loss is staged, and how Mara stands there (a stage note, as the scripts write them). */
export function mournScene(who) {
  // Teo begins where the player first saw him: the real scene, his real first line
  if (who === 'teo') return {set:'sump', node:nodes.find(n => n.id === 'little')};
  const place = PLACE[who];
  // the lane hangs the old woman's tag on its lantern, and not her mother's, only for the delivery itself
  return {set:place.set, node:{id:who === 'oldman' ? 'returns' : 'mourn-' + who, time:'05:30', writing:place.writing, lines:[['Mara', LOSSES[who][0]]],
    stage:[`0 | medium:mara | mara: stand-still, grief, >${place.at}`]}};
}

/** A flat thing laid down: an envelope with her name on it, or the family photograph. */
async function flat(who) {
  let map, w = .23, h = .12;
  if (who === 'teo') {
    map = await new T.TextureLoader().loadAsync('./assets/art/family-quay.jpg');
    w = .24; h = .17;
  } else {
    const c = document.createElement('canvas');
    c.width = 460; c.height = 240;
    const g = c.getContext('2d');
    g.fillStyle = '#d9cfb4'; g.fillRect(0, 0, 460, 240);
    g.strokeStyle = '#8d8069'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(230, 92); g.lineTo(460, 0); g.stroke();
    g.fillStyle = '#241d16'; g.textAlign = 'center';
    g.font = '64px serif'; g.fillText('NELL', 230, 158);
    g.font = '34px serif'; g.fillText('ten pounds', 230, 206);
    map = new T.CanvasTexture(c);
  }
  map.colorSpace = T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({map, roughness:.9}));
  mesh.receiveShadow = true;
  return mesh;
}

/** Teo, told without a word about who: him as met, the same frame without him, Mum's light burnt out (or, never
 * played, the family photograph). */
async function teoPictures(set, saw) {
  const data = set.data, v = (x, y, z) => new T.Vector3(x, y, z), teo = set.actors.teo, mara = set.actors.mara;
  const table = set.anchor('table').p.clone();
  let thing;
  if (saw) {
    thing = createLantern({quality:'high'}).group;
    const size = new T.Box3().setFromObject(thing), tall = .34 / (size.max.y - size.min.y);
    thing.scale.setScalar(tall);
    thing.position.set(table.x, table.y - size.min.y * tall, table.z);
    thing.getObjectByName('Living flame')?.removeFromParent();
  } else {
    thing = await flat('teo');
    thing.scale.setScalar(1.6);
    thing.position.copy(table).y += .014;
  }
  set.scene.add(thing);
  const exposure = data.exposure, hidden = [], small = new T.Box3(), middle = new T.Vector3(), span = new T.Vector3();
  const rest = () => { for (const o of hidden.splice(0)) o.visible = true; data.exposure = exposure; thing.visible = false; teo.root.visible = false; };
  /** the bench cleared of the set's own things, so that there is one subject */
  const clear = () => {
    const own = new Set();
    thing.traverse(o => own.add(o));
    set.scene.traverse(o => {
      if (!o.isMesh || !o.visible || own.has(o) || o.getObjectByProperty('isLight', true)) return;
      small.setFromObject(o).getCenter(middle);
      small.getSize(span);
      if (Math.max(span.x, span.y, span.z) < .7 && middle.y > table.y + .012 && middle.y < table.y + .6
        && Math.hypot(middle.x - table.x, middle.z - table.z) < .7) { o.visible = false; hidden.push(o); }
    });
  };
  const met = {from:v(-.98, 1.55, 2.95), to:v(-1, 1.55, 2.75), look:v(-1.34, 1.4, -.55), fov:15.5};
  const near = saw ? {from:v(table.x + .34, table.y + .36, table.z + .9), to:v(table.x + .28, table.y + .31, table.z + .76), look:v(table.x, table.y + .17, table.z), fov:25}
    : {from:v(table.x + .12, table.y + .62, table.z + .52), to:v(table.x + .08, table.y + .52, table.z + .42), look:table.clone(), fov:28};
  const shots = [met, met, near];
  const lines = [['Teo', 'Tell me that water on the stairs is from a tap.'], ['Mara', 'You’re my little brother. You don’t touch that wheel.']];
  return {
    count:shots.length,
    line:i => lines[i] ?? null,
    spot:{stand:v(-.35, 0, -1.2), yaw:0},
    show(i) {
      rest();
      mara.root.visible = false;
      teo.root.visible = i === 0;
      // however the scene now stands him, here his face is to be seen
      if (i === 0) teo.root.rotation.y = .62;
      thing.visible = i === 2;
      if (i === 2) clear();
      data.exposure = (exposure ?? 1) * (i < 2 ? 1.4 : 1);
      return shots[i];
    },
    rest,
    undo() {
      rest();
      teo.root.visible = true;
      thing.removeFromParent();
      thing.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    },
  };
}

/**
 * Dresses the built set for one loss. `saw`: she has been in her mother's eyes, and seen the boat in the window.
 * -> {count, line(i), show(i), undo()}: show puts picture i in place and returns its camera as
 * {from, to, look, fov}; line is what is said over it, [speaker, text] or null.
 */
export async function dressLoss(set, who, saw = false, renderer = null) {
  const own = who === 'teo' ? await teoPictures(set, saw) : await placePictures(set, who);
  const end = await createFarewell(set, renderer, own.spot), n = own.count;
  return {
    count:n + 3,
    line:i => i < n ? own.line(i) : null,
    seconds:i => i < n ? 6 : end.seconds(i - n),
    show(i) {
      if (i < n) { end.rest(); return own.show(i); }
      own.rest();
      return end.show(i - n);
    },
    undo() { end.undo(); own.undo(); },
  };
}

/** For the others: their place with nobody in it, and the thing that passed between them and Mara. */
async function placePictures(set, who) {
  const mara = set.actors.mara, data = set.data, v = (x, y, z) => new T.Vector3(x, y, z);
  const anchor = id => set.anchor(id).p.clone();
  data.group.traverse(o => { if (o.name === 'crowd' || o.name === 'walk-on') o.visible = false; });
  if (set.props) set.props.group.visible = false;
  data.vacate?.(true);
  data.light?.('first');
  let thing = null, shots;
  if (who === 'oldman') {
    data.door(0);
    data.paste(true);
    const step = anchor('step'), end = step.z - .32, lamp = anchor('lantern');
    thing = data.lantern;
    shots = [
      {from:v(0, 1.5, end + 3), to:v(0, 1.42, end + 2.6), look:v(0, .62, end), fov:32},
      {from:v(.95, 1.05, end + 1.75), to:v(.72, .86, end + 1.35), look:v(.34, .46, end + .42), fov:28},
      {stand:v(-.42, 0, end + 1.25), face:lamp},
    ];
  } else if (who === 'watchman') {
    const booth = anchor('watchman'), bell = anchor('bell'), out = v(Math.sin(.32), 0, Math.cos(.32));
    const front = (d, y, side = 0) => booth.clone().setY(y).addScaledVector(out, d).add(v(out.z * side, 0, -out.x * side));
    shots = [
      {from:front(3.1, 1.6, .3), to:front(2.5, 1.55, .2), look:front(0, 1.4), fov:32},
      {from:v(bell.x + .7, 1.55, bell.z + 2), to:v(bell.x + .55, 1.55, bell.z + 1.65), look:v(bell.x, 1.75, bell.z), fov:32},
      {stand:front(1.25, 0, .55), face:booth},
    ];
  } else if (who === 'nell') {
    const stall = anchor('stall'), table = anchor('table');
    thing = await flat(who);
    thing.position.copy(table).y += .012;
    thing.rotation.y = .5;
    set.scene.add(thing);
    shots = [
      {from:v(stall.x + 2.9, 1.65, stall.z + .9), to:v(stall.x + 2.4, 1.55, stall.z + .65), look:v(stall.x, 1, stall.z), fov:34},
      {from:v(table.x + .45, table.y + .62, table.z + .5), to:v(table.x + .3, table.y + .46, table.z + .34), look:table.clone(), fov:30},
      {stand:v(table.x + 1, 0, table.z + .15), face:table},
    ];
  }
  const rest = thing?.position.clone(), exposure = data.exposure;
  const third = shots.pop();
  return {
    count:shots.length,
    line:i => LOSSES[who][i] ? ['Mara', LOSSES[who][i]] : null,
    spot:{stand:third.stand, yaw:Math.atan2(third.face.x - third.stand.x, third.face.z - third.stand.z)},
    show(i) {
      const shot = shots[i];
      // Nell's empty stall read as a dark street: its picture alone is exposed up
      if (who === 'nell') data.exposure = (exposure ?? 1) * (i ? 1 : 1.4);
      // not there in the empty place. The lane's lantern carries a lamp, so it is put out of sight, never hidden:
      // a lamp fewer and every material is built again behind the picture
      if (who === 'oldman') thing.position.y = i ? rest.y : -100;
      else if (thing) thing.visible = i > 0;
      data.shine?.(0);
      mara.root.visible = false;
      return shot;
    },
    rest() { data.exposure = exposure; },
    undo() {
      data.vacate?.(false);
      data.exposure = exposure;
      if (who === 'oldman') { thing.position.copy(rest); data.shine(1); }
      else if (thing) {
        thing.removeFromParent();
        thing.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      }
    },
  };
}
