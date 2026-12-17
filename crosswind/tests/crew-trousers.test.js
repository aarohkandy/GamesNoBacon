import test from 'node:test';
import assert from 'node:assert/strict';
import { createAthlete } from '../client/avatars.js';

for (const team of ['a', 'b']) test(team + ' pockets face outward and knee cups face forward in the athlete skin', () => {
  const actor = createAthlete(team);
  try {
    const body = actor.group.getObjectByName('Athlete');
    const { geometry } = body;
    const { position, normal, skinIndex } = geometry.attributes;
    const bone = name => actor.group.getObjectByName(name).userData.paletteIndex;
    for (const [label, side] of [['L', -1], ['R', 1]]) {
      const thigh = bone('Thigh.' + label), shin = bone('Shin.' + label);
      let triangles = 0, pocket = 0, cup = 0, outward = 0, forward = 0;
      for (let i = 0; i < geometry.index.count; i += 3) {
        const joint = skinIndex.getX(geometry.index.getX(i));
        if (joint === thigh || joint === shin) triangles++;
      }
      // Sample the projected fabric and moulded cup beyond the main
      // trouser silhouette. Mirroring a pocket can invert its winding.
      for (let i = 0; i < position.count; i++) {
        const joint = skinIndex.getX(i), y = position.getY(i);
        if (joint === thigh && y < -0.1 && y > -0.28 && side * position.getX(i) > 0.104) {
          outward += side * normal.getX(i);
          pocket++;
        }
        if (joint === shin && y > -0.106 && position.getZ(i) < -0.103) {
          forward -= normal.getZ(i);
          cup++;
        }
      }
      assert.ok(pocket > 8 && outward / pocket > 0.55);
      assert.ok(cup > 8 && forward / cup > 0.68);
      assert.ok(triangles <= 777, 'leg exceeded the 722 + 55 triangle allocation');
    }
    actor.update({ mapId: 'storm', crouch: true }, 1 / 60);
    assert.equal(body.geometry.attributes.position, position);
    assert.equal(body.geometry.index, geometry.index);
    assert.equal(body.geometry.groups.length, 0);
  } finally {
    actor.dispose();
  }
});
