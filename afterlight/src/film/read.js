// Reading. A paper is never held up in the air: it lies on a table, crate or sill of the place, under the place's
// lamp, and you lean over it. readPaper finds the surface, lays the sheet there, takes the camera and draws what
// the hand has done to it so far (writing, a signature, a stamp). No arm and no hand is in the picture.
import * as T from 'three';
import { inkSheet } from './things.js';

const FOV = 30, TILT = 1.08; // radians above the table: a reader's head, not a ceiling camera
const desks = new WeakMap();
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const down = V(0, -1, 0);

const solidMeshes = set => {
  const out = [];
  set.scene.updateMatrixWorld(true);
  const skip = new Set([set.props?.group, set.hand?.root, set.tackle, ...Object.values(set.papers ?? {}), ...Object.values(set.actors ?? {}).map(a => a.root)]);
  const walk = o => {
    if (!o.visible || skip.has(o)) return;
    const m = [o.material].flat()[0];
    // glass and glazed tops count: a sheet found under one would be seen through it, or not at all
    if (o.isMesh && !o.isSkinnedMesh && m && !(m.transparent && m.opacity < .3) && m.blending !== T.AdditiveBlending && !/water|sea\b|sky|rain|fog/i.test(o.name + ' ' + (m.name ?? ''))) {
      out.push({o, box:new T.Box3().setFromObject(o)});
    }
    for (const c of o.children) walk(c);
  };
  walk(set.scene);
  return out;
};

// points under a whole sheet, from its middle outwards
const FOOT = [[0, 0], ...[.09, .165].flatMap(r => Array.from({length:8}, (_, i) => [r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]))];

/** The height a sheet at (x, z) would lie at, on top of whatever is there now: null if it would hang over an edge or
    something stands in the way of lying flat. `meshes` as solidMeshes gives them, `from` above the surface. */
function lie(meshes, ray, x, z, from) {
  let low = Infinity, high = -Infinity;
  for (const [dx, dz] of FOOT) {
    const list = meshes.filter(({box}) => x + dx >= box.min.x && x + dx <= box.max.x && z + dz >= box.min.z && z + dz <= box.max.z && box.max.y > from - 1 && box.min.y < from).map(m => m.o);
    ray.set(V(x + dx, from, z + dz), down);
    ray.far = 1;
    const hit = ray.intersectObjects(list, false)[0];
    if (!hit) return null;
    low = Math.min(low, hit.point.y);
    high = Math.max(high, hit.point.y);
    if (high - low > .035) return null;
  }
  return high;
}

/** Where in this place a sheet can lie and be seen from above: {p, az}. Found once per set. */
export function findDesk(set) {
  if (desks.has(set)) return desks.get(set);
  const floor = set.floor ?? 0, meshes = solidMeshes(set), ray = new T.Raycaster();
  const anchors = set.data.anchors ?? {};
  const spots = Object.values(anchors).map(a => V().fromArray(a.p.toArray?.() ?? a.p));
  const near = anchors.table ?? anchors.desk ?? anchors.bench ?? anchors.bag;
  const prefer = near ? V().fromArray(near.p.toArray?.() ?? near.p) : spots[0] ?? V();
  const tries = [];
  for (const s of spots) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const p = V(s.x + i * .24, s.y, s.z + j * .24);
    tries.push({p, far:Math.hypot(p.x - prefer.x, p.z - prefer.z) + Math.abs(i) * .001});
  }
  tries.sort((a, b) => a.far - b.far);
  let rays = 0;
  // the first thing under (x, z), looking down from `from`
  const under = (x, z, from) => {
    rays++;
    const list = meshes.filter(({box}) => x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z && box.max.y > from - 1 && box.min.y < from).map(m => m.o);
    ray.set(V(x, from, z), down);
    ray.far = 1;
    return ray.intersectObjects(list, false)[0];
  };
  const clear = (eye, point) => {
    rays++;
    const way = point.clone().sub(eye), far = way.length();
    ray.set(eye, way.normalize());
    ray.far = far - .015;
    const line = new T.Box3().setFromPoints([eye, point]);
    return !ray.intersectObjects(meshes.filter(({box}) => box.intersectsBox(line)).map(m => m.o), false).length;
  };
  let found = null;
  for (const {p} of tries) {
    if (rays > 900) break;
    const level = p.y > floor + 1.4 ? p.y : floor + 1; // an upper floor keeps its own heights
    const hit = under(p.x, p.z, level + .45);
    // a blocker is an unseen box for the camera, not a top: a thing laid on one hung in the dark (ferry-ward, a black picture)
    if (!hit || hit.object.name === 'blocker' || hit.point.y < level - .55 || hit.point.y > level + .4 || !hit.face) continue;
    if (hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < .96) continue;
    // flat and empty all round, on top of whatever lies there: the sheet is never under anything
    rays += FOOT.length;
    const y = lie(meshes, ray, p.x, p.z, hit.point.y + .4);
    if (y === null || y < hit.point.y - .001) continue;
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const az = (set.data.walk?.yaw ?? 0) + turn * Math.PI / 4;
      const centre = V(p.x, y + .01, p.z);
      const eye = centre.clone().add(V(Math.sin(az) * Math.cos(TILT), Math.sin(TILT), Math.cos(az) * Math.cos(TILT)).multiplyScalar(.7));
      if (![[0, 0], [-.12, -.12], [.12, -.12], [-.12, .12], [.12, .12]].every(([x, z]) => clear(eye, V(p.x + x, y + .012, p.z + z)))) continue;
      found = {p:V(p.x, y, p.z), az, own:false};
      break;
    }
    if (found) break;
  }
  // nothing in this place will take it: an upturned crate where the thing would have been
  found ??= {p:V(prefer.x, floor + .72, prefer.z), az:set.data.walk?.yaw ?? 0, own:true};
  desks.set(set, found);
  return found;
}

function noise(seed) {
  let n = seed * 16807 % 2147483647 || 1;
  return () => (n = n * 16807 % 2147483647) / 2147483647;
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width:w, height:h});

/** Old paper: fibre, a tide mark, grime round the edge. */
function stock(w, h) {
  const c = canvas(w, h), g = c.getContext('2d'), r = noise(23);
  g.fillStyle = '#d8ccae';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = r() < .6 ? `rgba(105,78,36,${r() * .13})` : `rgba(255,248,222,${r() * .2})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 6, 1 + r() * 2);
  }
  g.fillStyle = 'rgba(110,82,38,.1)';
  g.beginPath(); g.ellipse(w * .84, h * .2, w * .13, h * .09, .5, 0, 7); g.fill();
  g.strokeStyle = 'rgba(110,82,38,.26)';
  g.lineWidth = 3;
  g.stroke();
  const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .34, w / 2, h / 2, Math.max(w, h) * .72);
  edge.addColorStop(0, 'rgba(80,55,20,0)');
  edge.addColorStop(1, 'rgba(70,45,14,.42)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  return c;
}

/** What goes over the ink: the paper's tooth showing through it, and the two folds, one side light, one dark. */
function folds(w, h) {
  const c = canvas(w, h), g = c.getContext('2d'), r = noise(57);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(222,210,180,${.15 + r() * .35})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 1.5);
  }
  const crease = (x0, y0, x1, y1, across) => {
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const grade = g.createLinearGradient(mx - across[0], my - across[1], mx + across[0], my + across[1]);
    grade.addColorStop(0, 'rgba(60,40,12,0)');
    grade.addColorStop(.44, 'rgba(60,40,12,.2)');
    grade.addColorStop(.5, 'rgba(255,250,232,.55)');
    grade.addColorStop(.6, 'rgba(255,250,232,.12)');
    grade.addColorStop(1, 'rgba(255,250,232,0)');
    g.fillStyle = grade;
    g.fillRect(0, 0, w, h);
  };
  crease(0, h * .52, w, h * .515, [0, h * .045]);
  crease(w * .5, 0, w * .505, h, [w * .025, 0]);
  return c;
}

// The blank sheet and what lies over the ink are the same for every paper: 14,000 strokes, painted once a size.
const blanks = new Map();
function blank(w, h) {
  if (!blanks.has(w)) blanks.set(w, {base:stock(w, h), over:folds(w, h)});
  return blanks.get(w);
}

/** With the scene, behind its loading picture: the blank sheets are painted and the sheet's programs have something to
    be built from (a sheet far under the floor, never seen), so that taking up a paper does not stop the picture. */
export function warmPaper(scene) {
  blank(1408, 1024);
  blank(1024, 1300);
  const map = new T.CanvasTexture(canvas(4, 4));
  map.colorSpace = T.SRGBColorSpace;
  const sample = new T.Mesh(new T.PlaneGeometry(.3, .2), new T.MeshStandardMaterial({
    map, emissiveMap:map, emissive:0xffffff, emissiveIntensity:.2, color:0xc9c2b4, roughness:.86, side:T.DoubleSide,
  }));
  sample.receiveShadow = true;
  const under = shade(.3, .2);
  under.visible = sample.visible = false;
  under.position.y = sample.position.y = -500;
  scene.add(sample, under);
}

/** A sheet of this size with its two folds still in it, curled at two corners, its edge worn. */
function leaf(width, height) {
  const g = new T.PlaneGeometry(width, height, 40, 48), p = g.attributes.position, r = noise(9);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    const u = x / width + .5, v = y / height + .5;
    if (Math.abs(x) > width * .499) x -= Math.sign(x) * r() * width * .006;
    if (Math.abs(y) > height * .499) y -= Math.sign(y) * r() * height * .006;
    const ridge = Math.max(0, 1 - Math.abs(v - .48) * 7) * .0045 + Math.max(0, 1 - Math.abs(u - .5) * 9) * .0028;
    const curl = .035 * (Math.max(0, u + v - 1.6) ** 1.6 + Math.max(0, .34 - u - v) ** 1.6);
    p.setXYZ(i, x, y, .0016 + ridge + curl);
  }
  g.computeVertexNormals();
  return g;
}

function shade(width, height) {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.shadowColor = 'rgba(0,0,0,.75)';
  g.shadowBlur = 22;
  g.shadowOffsetX = 512;
  g.fillRect(-512 + 28, 28, 200, 200);
  const map = new T.CanvasTexture(c);
  const m = new T.Mesh(new T.PlaneGeometry(width * 1.25, height * 1.25), new T.MeshBasicMaterial({map, transparent:true, depthWrite:false, color:0x000000}));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/**
 * The paper of a moment (moments.js), laid down to be read. want: {paper:'order'|'tag'|'photo'} or
 * {opts:{words, mark, row, wide, move, back, sign}}. Returns {update(k, at), end()}, or null if there is no such paper.
 * update: every frame. k 0..1 is how far the hand has got; `at` receives the point a ring should stand on.
 * @param {any} set
 * @param {any} want
 * @param {{camera?:any, lens?:any}} [view]
 */
export function readPaper(set, want, {camera, lens} = {}) {
  const opts = want.opts ?? {}, kind = want.paper;
  const made = kind ? set.papers?.[kind] : null;
  if (kind && !made) return null;
  const desk = findDesk(set), owned = [], own = o => (owned.push(o), o);
  // something may have been put down here since the place was chosen: lie on top of it
  const top = desk.own ? desk.p.y : lie(solidMeshes(set), new T.Raycaster(), desk.p.x, desk.p.z, desk.p.y + .12) ?? desk.p.y;
  const rest = V(desk.p.x, Math.max(desk.p.y, top), desk.p.z);
  const group = new T.Group(), sheet = new T.Group();
  group.name = 'reading';
  group.position.copy(rest);
  group.rotation.y = desk.az;
  group.add(sheet);
  sheet.rotation.y = .045;

  const wide = Boolean(opts.wide);
  const [width, height] = made ? [made.geometry.parameters.width, made.geometry.parameters.height] : wide ? [.3, .218] : [.22, .28];
  let map, ink = null;
  if (made) map = made.material.map;
  else {
    const w = wide ? 1408 : 1024, h = wide ? 1024 : 1300;
    const page = canvas(w, h), g = page.getContext('2d'), {base, over} = blank(w, h);
    map = own(new T.CanvasTexture(page));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    let was = '';
    ink = k => {
      const turned = opts.move === 'turn' && k > .5;
      const words = turned ? opts.back : opts.words;
      const key = (turned ? 'b' : 'f') + Math.round(Math.min(1, Math.max(0, k)) * 40);
      if (key === was) return ink.pen;
      was = key;
      g.save();
      ink.pen = inkSheet(g, w, h, {words, mark:opts.mark, row:opts.row, sign:opts.sign, base}, k);
      g.restore();
      g.drawImage(over, 0, 0);
      map.needsUpdate = true;
      return ink.pen;
    };
    ink(0);
  }
  const paper = new T.Mesh(own(leaf(width, height)), own(new T.MeshStandardMaterial({
    map, emissiveMap:map, emissive:0xffffff, emissiveIntensity:.2, color:0xc9c2b4, roughness:kind === 'photo' ? .45 : .86, side:T.DoubleSide,
  })));
  paper.rotation.x = -Math.PI / 2;
  paper.receiveShadow = true;
  paper.name = 'read-sheet';
  const under = shade(width, height);
  under.position.set(.006, .0008, -.005);
  owned.push(under.geometry, under.material, under.material.map);
  sheet.add(under, paper);

  // for what is written: her pencil lies beside the sheet, not in anybody's hand
  if (['write', 'sign', 'strike', 'circle'].includes(opts.mark)) {
    const red = own(new T.MeshStandardMaterial({color:0x9c1d10, roughness:.4}));
    const tip = own(new T.MeshStandardMaterial({color:0xd4ab6c, roughness:.7}));
    const stick = new T.Mesh(own(new T.CylinderGeometry(.0048, .0048, .14, 6)), red);
    const point = new T.Mesh(own(new T.ConeGeometry(.0048, .016, 6)), tip);
    point.position.y = -.078;
    point.rotation.x = Math.PI;
    const pencil = new T.Group();
    pencil.add(stick, point);
    pencil.rotation.set(-Math.PI / 2, 0, .34);
    pencil.position.set(width / 2 + .035, .0048, .03);
    group.add(pencil);
  }
  if (desk.own) {
    const wood = own(new T.MeshStandardMaterial({color:0x3d2a19, roughness:.8}));
    const top = desk.p.y - (set.floor ?? 0);
    for (let i = 0; i < 4; i++) {
      const plank = new T.Mesh(own(new T.BoxGeometry(.56, .03, .112)), wood);
      plank.position.set(0, -.016, -.174 + i * .116);
      plank.receiveShadow = plank.castShadow = true;
      group.add(plank);
    }
    const body = new T.Mesh(own(new T.BoxGeometry(.5, Math.max(.05, top - .03), .4)), wood);
    body.position.y = -.03 - Math.max(.05, top - .03) / 2;
    group.add(body);
  }

  // the camera leans over it until it fills the picture
  const distance = Math.max(height / .8, width / (.62 * (camera?.aspect ?? 2.39))) / (2 * Math.tan(FOV * Math.PI / 360));
  const target = rest.clone().add(V(0, .004, 0));
  const eye = V(Math.sin(desk.az) * Math.cos(TILT), Math.sin(TILT), Math.cos(desk.az) * Math.cos(TILT));
  const side = V(Math.cos(desk.az), 0, -Math.sin(desk.az));
  const before = camera && {position:camera.position.clone(), quaternion:camera.quaternion.clone(), fov:camera.fov};
  const mine = V(Infinity);
  const hidden = [...Object.values(set.actors ?? {}), ...Object.values(set.others ?? {})].map(a => a.root).filter(Boolean)
    .concat(set.hand?.root ?? []).map(root => [root, root.visible]);
  set.scene.add(group);
  let started = 0, ended = false;
  const where = V();
  return {
    group, width, height,
    update(k = 0, at) {
      if (ended) return;
      started ||= performance.now();
      const come = Math.min(1, (performance.now() - started) / 700), ease = come * come * (3 - 2 * come);
      for (const [root] of hidden) root.visible = false;
      const pen = ink ? ink(k) : {x:.4, y:-.4};
      // laid, slammed: it arrives. Otherwise it simply lies there.
      sheet.position.set(0, 0, 0);
      if (opts.move === 'slam') sheet.position.y = .09 * (1 - Math.min(1, k * k * 1.6));
      else if (opts.move === 'lay') sheet.position.x = .12 * (1 - Math.min(1, k * 1.4));
      if (camera) {
        const back = distance * (1.14 - .14 * ease);
        camera.position.copy(target).addScaledVector(eye, back);
        camera.lookAt(target);
        camera.fov = FOV;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        mine.copy(camera.position);
        lens?.set({dof:{focus:back, aperture:.05}});
      }
      // the place's own lamp comes down beside it, so one side of each fold is lit and the other is not
      if (set.flame) {
        set.flame.position.copy(target).addScaledVector(side, -.34).addScaledVector(eye, .08);
        set.flame.position.y = target.y + .36;
        set.flame.intensity = .5;
        set.flame.distance = 2.5;
        set.flame.visible = true;
      }
      at?.copy(where.set(pen.x * width, .012, -pen.y * height).applyAxisAngle(V(0, 1, 0), desk.az).add(rest));
    },
    end() {
      if (ended) return;
      ended = true;
      group.removeFromParent();
      owned.forEach(o => o.dispose());
      for (const [root, was] of hidden) root.visible = was;
      // only if nobody has cut to another picture meanwhile
      if (before && camera.position.distanceToSquared(mine) < 1e-6) {
        camera.position.copy(before.position);
        camera.quaternion.copy(before.quaternion);
        camera.fov = before.fov;
        camera.updateProjectionMatrix();
      }
    },
  };
}
