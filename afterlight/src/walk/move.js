import { Vector3 } from 'three';

const radius = .24;
const eye = 1.57;
const level = -.085;
const speed = 3.35;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const heading = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Inflate the scenery once. The camera can slide along its edges, and the
// assisted walk uses precisely the same clearance as manual movement.
function floorPlan({ bounds, blocks, stops }) {
  const [left, right, back, front] = bounds;
  const walls = blocks.map(([l,r,b,f]) => [l-radius,r+radius,b-radius,f+radius]);
  function open({x,z}) {
    return x >= left+radius && x <= right-radius && z >= back+radius && z <= front-radius
      && !walls.some(([l,r,b,f]) => x > l && x < r && z > b && z < f);
  }

  function slide(p, dx, dz) {
    let x = clamp(p.x+dx, left+radius, right-radius);
    let z = clamp(p.z+dz, back+radius, front-radius);
    for (const [l,r,b,f] of walls) {
      if (p.z <= b || p.z >= f) continue;
      if (p.x <= l && x > l) x = l;
      if (p.x >= r && x < r) x = r;
    }
    for (const [l,r,b,f] of walls) {
      if (x <= l || x >= r) continue;
      if (p.z <= b && z > b) z = b;
      if (p.z >= f && z < f) z = f;
    }
    p.x = x;
    p.z = z;
  }

  // Test a segment against the open interior of each rectangle. Tangents
  // are safe, including the route along a wall after a manual collision.
  function clear(a, b) {
    const dx = b.x-a.x, dz = b.z-a.z;
    for (const [x0,x1,z0,z1] of walls) {
      if (Math.max(a.x,b.x) <= x0 || Math.min(a.x,b.x) >= x1 ||
          Math.max(a.z,b.z) <= z0 || Math.min(a.z,b.z) >= z1) continue;
      if (!dx || !dz) return false;
      const u = (x0-a.x)/dx, v = (x1-a.x)/dx, s = (z0-a.z)/dz, t = (z1-a.z)/dz;
      if (Math.max(Math.min(u,v),Math.min(s,t)) < Math.min(Math.max(u,v),Math.max(s,t)) - 1e-9) return false;
    }
    return true;
  }

  let corners;
  function occupant(p, point) {
    walls.length = blocks.length;
    corners = undefined;
    if (!point) return true;
    const [x,z] = point;
    const pad = radius + .27;
    const box = [x-pad,x+pad,z-pad,z+pad];
    const [l,r,b,f] = box;
    if (p.x > l && p.x < r && p.z > b && p.z < f) {
      // A scene change can put an actor right where Mara stopped. Try the
      // nearest point on each side, including where a prop cuts that side.
      const edges = [];
      function consider(x,z) {
        const candidate = {x:clamp(x,l,r),z:clamp(z,b,f)};
        if (open(candidate) && clear(p,candidate)) edges.push(candidate);
      }
      for (const [x0,x1,z0,z1] of [[p.x,p.x,p.z,p.z],box,...walls]) {
        for (const x of [x0,x1]) { consider(x,b); consider(x,f); }
        for (const z of [z0,z1]) { consider(l,z); consider(r,z); }
      }
      if (!edges.length) return false;
      walls.push(box);
      // The closest edge can be a dead end behind a chair or desk.
      edges.sort((a,b) => distance(p,a)-distance(p,b));
      const stop = stops.find(s => s.person?.[0] === x && s.person[1] === z) ?? stops.find(open);
      Object.assign(p,edges.find(edge => stop && path(edge,stop)) ?? edges[0]);
      return true;
    }
    walls.push(box);
    return true;
  }

  // Shortest walk through visible corners. Only build the graph for an
  // obstructed request, never during idle frames or ordinary steering.
  function path(from, to) {
    if (!open(to)) return null;
    if (clear(from,to)) return [to];
    corners ??= walls.flatMap(([l,r,b,f]) => [
      {x:l,z:b}, {x:l,z:f}, {x:r,z:b}, {x:r,z:f},
    ]).filter(open);
    const nodes = [from, ...corners, to];
    const cost = new Float64Array(nodes.length).fill(Infinity);
    const prev = new Int32Array(nodes.length);
    const visited = new Uint8Array(nodes.length);
    cost[0] = 0;
    for (;;) {
      let best = Infinity, at = -1;
      for (let i=0; i<nodes.length; i++) {
        if (!visited[i] && cost[i] < best) { best = cost[i]; at = i; }
      }
      if (at < 0) return null;
      if (at === nodes.length-1) {
        const steps = [];
        for (let i=at; i; i=prev[i]) steps.push(nodes[i]);
        return steps.reverse();
      }
      visited[at] = 1;
      for (let i=1; i<nodes.length; i++) {
        if (visited[i]) continue;
        const next = best + distance(nodes[at],nodes[i]);
        if (next < cost[i] && clear(nodes[at],nodes[i])) {
          cost[i] = next;
          prev[i] = at;
        }
      }
    }
  }
  return { slide, path, occupant };
}

export function createWalker({camera, canvas, layout, motion, onUse}) {
  const floor = floorPlan(layout);
  const p = {x:layout.spawn[0], z:layout.spawn[1]};
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const events = new AbortController();
  const listen = (el, event, fn) => el.addEventListener(event, fn, {signal:events.signal});
  const keys = new Set();
  const fingers = new Map();
  let focus = layout.stops[0], route = null, approach = false;
  let yaw = 0, pitch = level, stride = 0, moving = false;
  let paused = false, closed = false, side = 0, forward = 0;
  const blocked = () => closed || paused || doc.hidden || canvas.closest('[inert]');

  function pose() {
    const bob = moving && motion ? .014*Math.sin(stride*5.8) : 0;
    camera.position.set(p.x,eye+bob,p.z);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    camera.updateMatrixWorld();
  }
  function target(stop, snapLook = false) {
    if (closed) return;
    if (focus !== stop) route = null;
    focus = stop;
    if (snapLook && stop) {
      if (distance(p,stop) > .001) yaw = heading(p,stop);
      pitch = level;
      pose();
    }
  }
  function release() {
    keys.clear();
    side = forward = 0;
    moving = false;
    route = null;
    for (const id of fingers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    fingers.clear();
  }
  function walkTo(stop = focus) {
    if (!stop || blocked()) return false;
    release();
    target(stop);
    approach = true;
    route = floor.path(p,stop);
    return Boolean(route);
  }
  function occupant(point) {
    if (closed) return false;
    const placed = floor.occupant(p,point);
    if (route) route = floor.path(p,route.at(-1));
    pose();
    return placed;
  }
  function tap(x,z) {
    const rect = canvas.getBoundingClientRect();
    const ray = new Vector3(2*(x-rect.left)/rect.width-1, 1-2*(z-rect.top)/rect.height, .5)
      .unproject(camera).sub(camera.position);
    if (ray.y >= 0) return;
    const dest = ray.multiplyScalar(-camera.position.y/ray.y).add(camera.position);
    approach = false;
    route = floor.path(p,dest);
  }

  // Travel only along segments cleared by the planner. Turn the short way
  // at corners and keep the last stop in view without walking through it.
  function follow(dt) {
    const next = route[0];
    const gap = distance(p,next);
    const offset = approach && route.length === 1 ? .30 : 0;
    const turn = gap > .001 ? wrap(heading(p,next)-yaw) : 0;
    yaw = wrap(yaw+clamp(turn,-dt*4.8,dt*4.8));
    pitch += clamp(level-pitch,-dt*2.5,dt*2.5);
    const remaining = Math.max(0,gap-offset);
    const step = speed*dt*Math.max(0,Math.cos(turn));
    if (remaining > step) {
      p.x += (next.x-p.x)*step/gap;
      p.z += (next.z-p.z)*step/gap;
    } else if (gap > offset) {
      p.x = next.x + (p.x-next.x)*offset/gap;
      p.z = next.z + (p.z-next.z)*offset/gap;
    }
    if (remaining <= step && (route.length > 1 || Math.abs(turn) < .01)) {
      route.shift();
      if (!route.length) route = null;
    }
  }

  const held = key => Number(keys.has(key));
  function update(time, dt) {
    if (blocked()) { release(); return; }
    const x = p.x, z = p.z;
    dt = clamp(dt,0,.1);
    if (route) follow(dt);
    else {
      yaw = wrap(yaw+(held('arrowleft')-held('arrowright'))*2.1*dt);
      const f = held('w')+held('arrowup')-held('s')-held('arrowdown')+forward;
      const s = held('d')-held('a')+side;
      if (f || s) {
        const step = speed*dt/Math.max(1,Math.hypot(f,s));
        const dx = (s*Math.cos(yaw)-f*Math.sin(yaw))*step;
        const dz = (-f*Math.cos(yaw)-s*Math.sin(yaw))*step;
        floor.slide(p,dx,dz);
      }
    }
    const travel = Math.hypot(p.x-x,p.z-z);
    moving = travel > 1e-6;
    stride += travel;
    pose();
  }

  const controls = new Set(['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown','e']);
  const field = el => el?.isContentEditable || el?.closest?.('input,textarea,select,[inert],[role="dialog"]');
  listen(win,'keydown',e => {
    if (blocked() || e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey || field(e.target)) return;
    const key = e.key.toLowerCase();
    if (!controls.has(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'e') { onUse(); return; }
    route = null;
    keys.add(key);
  });
  listen(win,'keyup',e => keys.delete(e.key.toLowerCase()));
  listen(doc,'focusin',e => { if (field(e.target)) release(); });
  listen(doc,'visibilitychange',release);
  listen(win,'blur',release);
  listen(win,'pagehide',release);

  const touchAction = canvas.style.touchAction;
  canvas.style.touchAction = 'none';
  listen(canvas,'pointerdown',e => {
    if (blocked() || e.button !== 0 || e.defaultPrevented) return;
    const {left,width,height} = canvas.getBoundingClientRect();
    const stick = e.pointerType === 'touch' && e.clientX-left < width*.44;
    for (const finger of fingers.values()) {
      if (finger.stick === stick) return;
      finger.tap = false;
    }
    route = null;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{
      x:e.clientX, y:e.clientY, prevX:e.clientX, prevY:e.clientY, start:e.timeStamp,
      stick, tap:!fingers.size, scale:clamp(Math.min(width,height)*.16,36,72),
      look:2.9/Math.max(280,width),
    });
  });
  listen(canvas,'pointermove',e => {
    const finger = fingers.get(e.pointerId);
    if (!finger || blocked()) return;
    const dx = e.clientX-finger.x, dy = e.clientY-finger.y;
    const amount = Math.hypot(dx,dy);
    if (amount < 5 && finger.tap) return;
    finger.tap = false;
    route = null;
    if (finger.stick) {
      const gain = clamp((amount-5)/(finger.scale-5),0,1)/Math.max(1,amount);
      side = dx*gain;
      forward = -dy*gain;
    } else {
      yaw = wrap(yaw-(e.clientX-finger.prevX)*finger.look);
      pitch = clamp(pitch-(e.clientY-finger.prevY)*finger.look,-1.1,.84);
      finger.prevX = e.clientX;
      finger.prevY = e.clientY;
      pose();
    }
  });
  function endTouch(e) {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    fingers.delete(e.pointerId);
    if (finger.stick) side = forward = 0;
    if (e.type === 'pointerup' && !blocked() && finger.tap && e.timeStamp-finger.start < 420 &&
        Math.hypot(e.clientX-finger.x,e.clientY-finger.y) < 5) tap(e.clientX,e.clientY);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) listen(canvas,type,endTouch);

  target(focus,true);
  pose();
  return {
    update, target, walkTo, occupant,
    get position() { return {...p}; },
    get distance() { return focus ? distance(p,focus) : Infinity; },
    get moving() { return moving; },
    get yaw() { return yaw; },
    setPaused(value) { paused = value; if (value) release(); },
    dispose() {
      if (closed) return;
      closed = true;
      events.abort();
      release();
      canvas.style.touchAction = touchAction;
    },
  };
}
