// The market crowd by its plan: nobody reads as somebody else, nobody is in the air or inside a thing or another
// person, everybody moves when the water comes, walkers keep pace with their clips, and the wide shots are peopled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOLK, CHILDREN, COATS, HOODS, CALM, WEDGED, modeOf, spotOf, poseAt, mixFor } from '../src/film/sets/crowd-plan.js';
import { moves } from '../src/film/moves.js';

// every scene that plays in the market (film/shots.js setFor)
const SCENES = ['mooring', 'stairs', 'rush', 'line', 'undertow', 'pump-arcade', 'pump-terraces', 'pump-scales', 'pump-ice',
  'spire-salt', 'spire-aprons', 'ferry-arcade', 'ferry-carts'];
const TIMES = Array.from({length:600}, (_, i) => i * .2);
const apart = (a, b) => Math.hypot(a.x - b[0], a.z - b[1]);
// stalls, fish crates, booth, gate posts: [x0, x1, z0, z1]
const THINGS = [[-9, -2.97, -3.1, 1.1], [2.97, 9, -4.2, .15], [-1.72, -.88, 1.95, 2.65], [1.45, 2.25, 1.5, 2.2],
  [-2.9, -1.6, -3.9, -2.8], [-1.5, -1.34, -3.23, -3.07], [1.58, 1.74, -3.5, -3.34], [-9, 9, -9, -3.62]];

test('no two people in the market are the same', () => {
  const bodies = FOLK.filter(f => f.id !== 'boy').map(f => f.body);
  assert.equal(new Set(bodies).size, bodies.length, 'a grown body is used twice');
  assert.ok(![...FOLK, ...CHILDREN].some(f => f.body === 'townsfolk_4'), 'townsfolk_4 is the watchman');
  const mixes = [...FOLK, ...CHILDREN].map(f => [f.coat, f.head, f.load ?? 'none', f.tone ?? ''].join());
  assert.equal(new Set(mixes).size, mixes.length);
  for (const f of [...FOLK, ...CHILDREN]) {
    assert.ok(f.coat in COATS, f.id);
    if (f.tone) assert.ok(f.tone in HOODS, f.id);
  }
  const hill = Array.from({length:24}, (_, i) => mixFor(i));
  assert.ok([...FOLK, ...CHILDREN, ...hill].every(f => f.head !== 'bare'), 'it rains: every head is covered');
  assert.equal(new Set(hill.map(m => m.coat + m.head)).size, hill.length, 'two climbers dressed alike');
});

for (const id of SCENES) test(`${id}: everybody stands on the ground, clear of things and of each other`, () => {
  assert.equal(modeOf(id), CALM.has(id) ? 'calm' : 'flood');
  const cast = [[.6, .2], [-.6, 0]];
  if (id === 'rush') cast.push([-1.62, -2.62]);
  if (id === 'spire-salt') cast.push([.95, -1.55]);
  if (id === 'spire-aprons') cast.push([-1.3, -1.45]);
  const who = FOLK.filter(f => f.id !== 'boy').map(f => ({f, spot:spotOf(f, id), i:[...FOLK].indexOf(f)}));
  for (const t of TIMES) {
    const here = who.map(w => ({...poseAt(w.spot, t + w.i * 2.3), id:w.f.id}));
    for (const [k, a] of here.entries()) {
      assert.ok(a.y === 0 || a.y === .32 && a.id === 'takes', `${a.id} is in the air`);
      // the one on the crate is reached up to from in front
      for (const b of here.slice(k + 1)) assert.ok(apart(a, [b.x, b.z]) >= .45, `${a.id} and ${b.id} share a place at ${t.toFixed(1)} s`);
      for (const c of cast) assert.ok(apart(a, c) >= .45, `${a.id} stands in the cast at ${c} at ${t.toFixed(1)} s`);
      for (const [x0, x1, z0, z1] of THINGS) assert.ok(a.x < x0 || a.x > x1 || a.z < z0 || a.z > z1, `${a.id} is inside a thing at ${a.x.toFixed(2)},${a.z.toFixed(2)}`);
      if (CALM.has(id)) assert.ok(apart(a, [.3, -2.7]) >= .42, `${a.id} stands in the brazier`);
      if (WEDGED.has(id)) assert.ok(!(a.x > -.9 && a.x < .7 && a.z < -2.8), `${a.id} stands in the wrecked stall`);
    }
  }
});

test('when the water comes everybody is doing something, and walkers keep pace with their feet', () => {
  for (const f of FOLK) {
    for (const spot of [f.flood, f.calm, f.wedged].filter(Boolean)) {
      assert.ok(spot.route || spot.cue, f.id);
      // acting.js holds a walk between .55 and 1.6 of its clip's speed (walk 1.0-1.22 m/s, walk_slow .82-.89)
      if (spot.route) {
        const clip = spot.speed < .7 ? [.822, .891] : [1.009, 1.222];
        for (const c of clip) assert.ok(spot.speed / c >= .55 && spot.speed / c <= 1.6, `${f.id} would slide at ${spot.speed}`);
      }
    }
  }
  const walkers = FOLK.filter(f => f.flood.route);
  assert.ok(walkers.length >= 4);
  for (const f of walkers) assert.ok(TIMES.filter(t => poseAt(f.flood, t).walking).length > TIMES.length * .3, f.id);
});

test('no walker jumps from one place to another', () => {
  for (const f of FOLK) for (const spot of [f.flood, f.calm]) {
    if (!spot.route) continue;
    let was = poseAt(spot, 0);
    for (let t = .05; t < 90; t += .05) {
      const now = poseAt(spot, t);
      assert.ok(Math.hypot(now.x - was.x, now.z - was.z) <= spot.speed * .05 + 1e-6, `${f.id} at ${t.toFixed(2)}`);
      assert.ok(Math.abs(Math.atan2(Math.sin(now.yaw - was.yaw), Math.cos(now.yaw - was.yaw))) < .5, `${f.id} snaps round at ${t.toFixed(2)}`);
      was = now;
    }
  }
});

// is a point inside a hand-set camera's frame (2.39 wide, fov is the upright angle)
function inView({p, at}, fov, point) {
  const unit = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ahead = unit(at.map((x, i) => x - p[i])), right = unit([-ahead[2], 0, ahead[0]]);
  const up = [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]];
  const to = point.map((x, i) => x - p[i]), far = dot(to, ahead), tall = Math.tan(fov * Math.PI / 360) * far;
  return far > 0 && Math.abs(dot(to, up)) < tall && Math.abs(dot(to, right)) < tall * 2.39;
}

test('the wide shot of the gates holds a crowd', () => {
  const shot = moves.stairs.open;
  for (const t of [0, 3, 6, 9, 12, 20]) {
    const seen = FOLK.filter((f, i) => {
      const a = poseAt(spotOf(f, 'stairs'), t + i * 2.3);
      return inView(shot.from, shot.fov, [a.x, a.y + 1.3 * f.size, a.z]);
    });
    assert.ok(seen.length >= 8, `${seen.length} in view at ${t} s`);
  }
});
