// In every choice and big line the picture shows the one it is about: in the frame, at a size that reads, turned
// no further than profile, on 50 mm, with nobody's back across the picture. Real framing code, stand-in rooms.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { coverage, frameShot, inFrame, MOST, OVER_FACE, overFace, solidFrom } from '../src/film/framing.js';
import { about, whomOf } from '../src/film/moves.js';
import { castFor, peopleIn, setFor, speakerId } from '../src/film/shots.js';
import { nodes } from '../src/story/index.js';

function person(name, x, z, yaw) {
  const root = new T.Group();
  root.position.set(x, 0, z);
  root.rotation.y = yaw;
  root.name = name;
  return {name, root, head:target => target.set(root.position.x, 1.6, root.position.z)};
}

/** A walled room; people round its middle, facing it. `spread` moves who stands where. */
function room(cast, spread) {
  const group = new T.Group();
  for (const [x, z, w, d] of [[0, -6, 12, .2], [0, 6, 12, .2], [-6, 0, .2, 12], [6, 0, .2, 12]]) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, 3.5, d), new T.MeshStandardMaterial());
    mesh.position.set(x, 1.75, z);
    group.add(mesh);
  }
  const spots = [[-.7, 0], [.7, 0], [0, -1], [-1.6, -.6]];
  const actors = {};
  cast.forEach((who, i) => {
    const [x, z] = spots[(i + spread) % 4];
    actors[who] = person(who, x, z, Math.atan2(-x, -z));
  });
  const set = {name:'office', data:{group, anchors:{middle:{p:[0, 0, 0], yaw:0}}, practicals:[]}, actors, props:null,
    anchor:() => ({p:new T.Vector3(), yaw:0})};
  set.solid = solidFrom(group, new T.Vector3(), 0);
  return set;
}

function moments() {
  const list = [];
  for (const node of nodes) {
    if (!node.ending && node.choices.length > 1) list.push({node, when:'choice', line:node.lines.length - 1});
    for (const key of Object.keys(about[node.id] ?? {})) if (key !== 'choice') list.push({node, when:+key, line:+key});
  }
  return list;
}

test('every about entry names a scene and a line that exist', () => {
  for (const [id, entry] of Object.entries(about)) {
    const node = nodes.find(n => n.id === id);
    assert.ok(node, id);
    for (const key of Object.keys(entry)) assert.ok(key === 'choice' || node.lines[+key], `${id}:${key}`);
  }
});

test('the one a choice or a big line is about is in the picture, readable, and behind nobody', () => {
  let checked = 0;
  for (const {node, when, line} of moments()) {
    const art = node.lines[line]?.[2] ?? node.art;
    const words = typeof art === 'string' ? art : '';
    const set = setFor(node, words);
    const cast = peopleIn(node, set, castFor(set, words, node.lines.map(l => l[0])));
    const whom = whomOf(node, when, who => cast.includes(who));
    if (!whom) continue;
    for (const spread of [0, 1, 2, 3]) {
      const stand = room(cast, spread);
      const shot = frameShot(stand, {kind:'about', on:whom, cast, speaker:speakerId(node.lines[line][0]), choosing:when === 'choice', scene:node.id});
      const where = `${node.id}:${when} (${whom}, places ${spread})`;
      const eye = stand.actors[whom].head(new T.Vector3()), seen = inFrame(shot, eye);
      assert.equal(shot.on, whom, where);
      assert.ok(shot.fov >= 17, where + ' lens');
      assert.ok(seen.z > 0 && Math.abs(seen.x) < .8 && Math.abs(seen.y) < .8, where + ' out of frame ' + JSON.stringify(seen));
      const head = .25 / (2 * seen.z * Math.tan(shot.fov * Math.PI / 360));
      assert.ok(head >= .2 && head <= .46, where + ' head is ' + head.toFixed(2) + ' of the picture');
      const facing = new T.Vector3(Math.sin(shot.yaw), 0, Math.cos(shot.yaw));
      const lens = shot.pos.clone().sub(eye).setY(0).normalize();
      assert.ok(facing.angleTo(lens) < 100 * Math.PI / 180, where + ' turned away');
      for (const [who, actor] of Object.entries(stand.actors)) {
        if (who === whom || shot.hide.includes(who)) continue;
        assert.ok(coverage(shot, actor) <= MOST, where + ' ' + who + ' covers ' + coverage(shot, actor).toFixed(2));
        const over = overFace(shot, stand.actors[whom], actor);
        assert.ok(over <= OVER_FACE, where + ' ' + who + ' over the face ' + over.toFixed(2));
      }
      checked++;
    }
  }
  assert.ok(checked > 200, 'only ' + checked);
});
