import test from 'node:test';
import assert from 'node:assert/strict';
import { stepCourse, newCourse, dock, channel } from '../src/harbor/route.js';

function crossing(pilot,dt,steer,throttle) {
  const course = newCourse();
  course.pilot = pilot;
  for (let i=0; i<10000; i++) {
    const event = stepCourse(course,dt,steer,throttle,dt*i);
    assert.ok(Number.isFinite(course.vx) && Math.abs(course.x) <= 11);
    if (event==='clear' || event==='ground') {
      assert.equal(course.z,dock);
      assert.equal(course.met.length,channel.length);
      return {course,event};
    }
  }
  assert.fail('did not reach dock');
}

test('Sil pilots all three gaps at a range of frame rates and throttle settings', () => {
  for (const dt of [1/60,1/30,1/19,.09]) {
    for (const throttle of [-1,0,1]) {
      const {event,course}=crossing(true,dt,0,throttle);
      assert.equal(event,'clear');
      assert.deepEqual(course.met,[true,true,true]);
    }
  }
});
test('steering away from the beacons loses the boats without trapping the player', () => {
  for(const dt of [1/60,1/30,.09]) {
    const {event,course} = crossing(false,dt,1,0);
    assert.equal(event,'ground');
    assert.deepEqual(course.met,[false,false,false]);
  }
});
