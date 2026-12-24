// The ending's three held pictures (loss.js says whose): their place with nobody in it, the thing that passed
// between them and Mara, Mara seeing it. In the sets already built for those people; film.mourn() draws it all
// behind a cover first.
import * as T from 'three';
import { LOSSES } from './loss.js';

const PLACE = {
  oldman:{set:'lane', writing:['TAG: the old woman’s name and photograph'], at:'lantern'},
  watchman:{set:'market', writing:[], at:'watchman'},
  nell:{set:'market', writing:[], at:'table'},
  teo:{set:'sump', writing:[], at:'wheel'},
};

/** Where the loss is staged, and how Mara stands there (a stage note, as the scripts write them). */
export function mournScene(who) {
  const place = PLACE[who];
  // the lane hangs the old woman's tag on its lantern, and not her mother's, only for the delivery itself
  return {set:place.set, node:{id:who === 'oldman' ? 'returns' : 'mourn-' + who, time:'05:30', writing:place.writing, lines:[['Mara', LOSSES[who][0]]],
    stage:[`0 | medium:mara | mara: stand-still, grief, >${place.at}`]}};
}

/** The paper boat from our window (the shape in sets/memory.js, toy sized). */
function boat() {
  const group = new T.Group(), paper = new T.MeshStandardMaterial({color:0xd9d2bd, roughness:.9, flatShading:true});
  const hull = new T.Mesh(new T.CylinderGeometry(.34, .2, .2, 4, 1).scale(1, 1, .35), paper);
  const sail = new T.Mesh(new T.ConeGeometry(.17, .38, 4).scale(1, 1, .25), paper);
  hull.position.y = .1;
  sail.position.y = .38;
  hull.castShadow = hull.receiveShadow = sail.castShadow = true;
  group.add(hull, sail);
  group.scale.setScalar(.36);
  return group;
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

/**
 * Dresses the built set for one loss. `saw`: she has been in her mother's eyes, and seen the boat in the window.
 * -> {show(i), undo()}: show puts picture i (0..2) in place and returns
 * its camera as {from, to, look, fov}.
 */
export async function dressLoss(set, who, saw = false) {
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
      {stand:v(-.42, 0, end + 1.25), face:lamp, from:v(1.05, 1.25, end + .75), to:v(.9, 1.22, end + .72), look:v(-.2, 1.3, end + 1.05), fov:40},
    ];
  } else if (who === 'watchman') {
    const booth = anchor('watchman'), bell = anchor('bell'), out = v(Math.sin(.32), 0, Math.cos(.32));
    const front = (d, y, side = 0) => booth.clone().setY(y).addScaledVector(out, d).add(v(out.z * side, 0, -out.x * side));
    shots = [
      {from:front(3.1, 1.6, .3), to:front(2.5, 1.55, .2), look:front(0, 1.4), fov:32},
      {from:v(bell.x + .7, 1.55, bell.z + 2), to:v(bell.x + .55, 1.55, bell.z + 1.65), look:v(bell.x, 1.75, bell.z), fov:32},
      {stand:front(1.25, 0, .55), face:booth, from:front(.5, 1.55, -.95), to:front(.55, 1.54, -.85), look:front(1.1, 1.38, .3), fov:36},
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
      {stand:v(table.x + 1, 0, table.z + .15), face:table, from:v(table.x - .15, 1.5, table.z + 1.3), to:v(table.x - .05, 1.46, table.z + 1.15), look:v(table.x + .7, 1.28, table.z + .1), fov:38},
    ];
  } else {
    const wheel = anchor('wheel'), table = anchor('table');
    // whoever watched that night has seen the boat in our window: it is that, and not the photograph
    thing = saw ? boat() : await flat(who);
    thing.position.copy(table).y += saw ? 0 : .012;
    if (saw) thing.rotation.y = -.35;
    set.scene.add(thing);
    shots = [
      {from:v(wheel.x - .1, wheel.y + .35, wheel.z + 2.45), to:v(wheel.x - .1, wheel.y + .3, wheel.z + 2.15), look:wheel.clone(), fov:34},
      {from:v(table.x + .15, table.y + .6, table.z + .5), to:v(table.x + .08, table.y + .44, table.z + .34), look:table.clone(), fov:30},
      {stand:v(wheel.x + .95, 0, wheel.z + .55), face:wheel, from:v(wheel.x - .1, 1.55, wheel.z + 1.6), to:v(wheel.x, 1.52, wheel.z + 1.45), look:v(wheel.x + .7, 1.35, wheel.z + .4), fov:38},
    ];
  }
  const rest = thing?.position.clone(), exposure = data.exposure;
  return {
    show(i) {
      const shot = shots[i];
      // Nell's empty stall read as a dark street: its picture alone is exposed up
      if (who === 'nell') data.exposure = (exposure ?? 1) * (i ? 1 : 1.4);
      // not there in the empty place. The lane's lantern carries a lamp, so it is put out of sight, never hidden:
      // a lamp fewer and every material is built again behind the picture
      if (who === 'oldman') thing.position.y = i ? rest.y : -100;
      else if (thing) thing.visible = i > 0;
      data.shine?.(0);
      mara.root.visible = Boolean(shot.stand);
      if (shot.stand) {
        mara.place(shot.stand, Math.atan2(shot.face.x - shot.stand.x, shot.face.z - shot.stand.z));
        mara.update(.001, {still:true, look:shot.face});
      }
      return shot;
    },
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
