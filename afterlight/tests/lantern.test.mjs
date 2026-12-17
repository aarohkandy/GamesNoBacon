import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { createLantern } from '../src/lantern-model.js';

test('the brass below Oda’s name has two separate, pointed Vs on both presets', t => {
  for (const quality of ['low', 'high']) {
    const model = createLantern({quality});
    t.after(model.dispose);
    model.group.updateMatrixWorld(true);
    // Sample the actual face from the front. Each mark has two upper cuts,
    // a low point between them, and room beneath the engraved name.
    const ray = new T.Raycaster();
    function onCut(x,y) {
      ray.set(new T.Vector3(x*.001,-1.1+y*.001,.45),new T.Vector3(0,0,-1));
      const face = ray.intersectObject(model.group)[0].object;
      return face.name === 'Carbon and enamel' || face.name === 'Venn scratches';
    }
    for (const [left,point,right] of [[-28,-20,-10],[5,11,24]]) {
      assert.ok(onCut(left,5) && onCut(right,5), quality+' missing a high arm');
      assert.equal(onCut(point,5),false,'space between the arms');
      assert.ok(onCut(point,-9),quality+' missing the point');
      assert.equal(onCut(left,-9) || onCut(right,-9),false,'arms should converge');
    }
    assert.equal(onCut(0,0),false,'the initials should be separate');
  }
});
