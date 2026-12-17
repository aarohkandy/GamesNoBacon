import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = 2 * Math.PI;
const clamp01 = x => Math.max(0, Math.min(1, x));
const xyz = (radius, angle, y) => [radius * Math.sin(angle), y, radius * Math.cos(angle)];
const vec = ([x,y,z]) => new T.Vector3(x,y,z);

function generator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(data, size, color = false) {
  const image = new T.DataTexture(data, size, size, T.RGBAFormat);
  if (color) image.colorSpace = T.SRGBColorSpace;
  image.wrapS = image.wrapT = T.RepeatWrapping;
  image.magFilter = T.LinearFilter;
  image.minFilter = T.LinearMipmapLinearFilter;
  image.generateMipmaps = true;
  image.anisotropy = 4;
  image.needsUpdate = true;
  return image;
}

// Seamless, repeatable oxidation. Pack height, roughness and metalness in a
// single linear texture. Verdigris is rougher and less conductive than brass.
function agedMetal(size, random) {
  const pixels = size * size;
  const albedo = new Uint8Array(pixels * 4);
  const relief = new Uint8Array(pixels * 4);
  const tarnish = new Float32Array(pixels);
  const bloom = new Float32Array(pixels);
  for (let n = 4, weight = .49; n <= size / 2; n *= 2, weight *= .64) {
    const lattice = Float32Array.from({length: n*n}, () => random() - .5);
    const ease = t => t * t * (3 - 2 * t);
    const step = n / size;
    for (let y = 0, k = 0; y < size; y++) {
      const row = Math.floor(y * step);
      const next = ((row + 1) % n) * n;
      const v = ease(y * step - row);
      for (let x = 0; x < size; x++, k++) {
        const col = Math.floor(x * step);
        const col2 = (col + 1) % n;
        const u = ease(x * step - col);
        const a = lattice[row*n + col] * (1-u) + lattice[row*n + col2] * u;
        const b = lattice[next + col] * (1-u) + lattice[next + col2] * u;
        const value = a + (b-a) * v;
        tarnish[k] += weight * value;
        if (n >= 16) bloom[k] += value * weight * 2.5;
      }
    }
  }
  for (let k = 0; k < pixels; k++) {
    const i = k * 4;
    const grit = random() - .5;
    const grain = tarnish[k] + bloom[k] * .48 + grit * .1;
    const pit = random() < .032 ? random() : 0;
    const oxide = clamp01((grain - .195) * 7);
    const stain = clamp01((grain + .085) * 2.8);
    const soot = clamp01((-bloom[k] - .18) * 6.5);
    const light = grit * 30 - stain * 93 - pit * 127 - soot * 82;
    albedo[i] = Math.max(25, 212 + light - oxide * 70);
    albedo[i+1] = Math.max(22, 156 + light * .9 + oxide * 13);
    albedo[i+2] = Math.max(16, 89 + light * .55 + oxide * 36);
    albedo[i+3] = 255;
    relief[i] = Math.max(0, Math.min(255, 134 + 76 * grain - pit * 106 + grit * 11 - soot * 26));
    relief[i+1] = Math.min(255, 118 + stain * 104 + grit * 22 + oxide * 23 + soot * 78);
    relief[i+2] = Math.max(10, 250 - oxide * 103 - stain * 51 - soot * 116);
    relief[i+3] = 255;
  }
  // Tangential abrasions and short diagonal nicks left by tools and weather.
  for (let i = 0; i < size * 1.25; i++) {
    const x = random() * size, y = random() * size;
    const length = (random() ** 2 * .12 + .008) * size;
    const angle = i % 5 === 0 ? random() * TAU : (random() - .5) * .17;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    for (let j = 0; j < length; j++) {
      const p = ((Math.floor(x + dx*j + size) % size) + (Math.floor(y + dy*j + size) % size) * size) * 4;
      const glint = Math.round(48 * Math.sin(Math.PI * j / length));
      for (let c = 0; c < 3; c++) albedo[p+c] = Math.min(255, albedo[p+c] + glint);
      relief[p] = Math.max(0, relief[p] - glint);
      relief[p+1] = Math.max(54, relief[p+1] - glint * 2);
    }
  }
  return { map: texture(albedo, size, true), wear: texture(relief, size) };
}

// Wax takes the finger ridges of the person who applied it. A worn,
// slightly convex die leaves a dark rim in the soft red surface.
function sealingWax(size, random) {
  const color = new Uint8Array(size*size*4);
  const surface = new Uint8Array(size*size*4);
  for (let i=0; i<size*size; i++) {
    const x = (i%size)/size-.5, y = Math.floor(i/size)/size-.5;
    const radius = Math.hypot(x,y);
    const fold = Math.sin(27*x+4*Math.cos(17*y))+Math.cos(23*y-8*x);
    const grain = random()-.5;
    const ridge = Math.sin(Math.hypot(x+.215,y*.71-.035)*319+fold*1.24);
    const scuff = Math.exp(-Math.abs(radius-.315)*56)*.62 + Math.exp(-Math.abs(radius-.37)*75);
    const nick = random() < .013 ? random() : 0;
    const value = 162+grain*28+fold*10+ridge*5-38*scuff-85*nick;
    const k=i*4;
    color[k]=Math.max(41,value);
    color[k+1]=Math.max(6,value*.22-10+grain*13);
    color[k+2]=Math.max(6,value*.18-10+grain*9);
    color[k+3]=255;
    surface[k]=Math.max(0,123+grain*22+ridge*15+fold*14-64*scuff-72*nick);
    surface[k+1]=Math.min(255,157+grain*30+46*scuff+22*fold);
    surface[k+2]=0;
    surface[k+3]=255;
  }
  return { map:texture(color,size,true), wear:texture(surface,size) };
}

// Salt and soot collect behind lips, seam folds and pivots. Store the
// occlusion in the static mesh so even low settings keep the join detail.
function shadeCastings(geometry) {
  const {position:p, normal:n} = geometry.attributes;
  const shade = new Uint8Array(p.count*3);
  const grooves = [
    [-1.168,.017],[-1.14,.019],[-1.018,.024],[-.96,.013],[-.923,.022],
    [-.87,.023],[-.79,.012],[-.01,.025],[.035,.022],[.112,.013],
    [.222,.032],[.254,.021],[.412,.033],[.449,.016],[.551,.024],
  ];
  const levels = new Float32Array(2048);
  for (const [seam, width] of grooves) {
    for (let j=0;j<levels.length;j++) {
      const d = (j*.001-1.2-seam)/width;
      levels[j]=Math.max(levels[j],clamp01(1-Math.abs(d)));
    }
  }
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const level=levels[Math.round((y+1.2)*1000)] || 0;
    const recess=clamp01((.428-Math.sqrt(x*x+z*z))*13);
    const shadow=level*(.4+recess*.59)+Math.max(-n.getY(i),0)*.23;
    const value=clamp01(1-shadow*.73);
    shade[3*i]=value*255;
    shade[3*i+1]=value*(255-25*shadow);
    shade[3*i+2]=value*(255-37*shadow);
  }
  geometry.setAttribute('color',new T.BufferAttribute(shade,3,true));
}

// The glass is drawn in two passes. A thin reflective skin uses this relief;
// a view-dependent light pass catches the menisci of individual water drops.
function condensation(size, random) {
  const data = new Uint8Array(size * size * 4);
  for (let n = 0; n < size * size; n++) {
    data[n*4] = 32 + random() * 4;
    data[n*4+1] = random() * 5;
    data[n*4+3] = 255;
  }
  for (let i = 0; i < 1750; i++) {
    const cx = Math.floor(random()*size), cy = Math.floor(random()*size);
    const radius = Math.max(.79, (.0011 + .0085 * random() ** 5) * size);
    const height = radius * (1.15 + random() ** 4 * 1.7);
    for (let y = -Math.ceil(height); y <= height; y++) {
      for (let x = -Math.ceil(radius); x <= radius; x++) {
        const nx = x / radius, ny = y / height;
        const d = nx * nx + ny * ny;
        if (d >= 1) continue;
        const k = (((cy+y+size)%size)*size + (cx+x+size)%size)*4;
        data[k] = Math.max(data[k], 35 + 174 * Math.sqrt(1 - d));
        const glint = Math.exp(-9 * ((nx+.37)**2 + (ny-.52)**2));
        data[k+1] = Math.max(data[k+1], glint * 195 + Math.max(0, d-.71) * 170);
        data[k+2] = 210 * Math.sqrt(1 - d);
      }
    }
  }
  return texture(data, size);
}

function diffusion() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const d = ((i % size + .5)/64 - 1)**2 + ((Math.floor(i / size) + .5)/64 - 1)**2;
    pixels[i*4] = pixels[i*4+1] = pixels[i*4+2] = 255;
    pixels[i*4+3] = Math.round(255 * Math.exp(-5*d) * clamp01(1-d));
  }
  return texture(pixels, size);
}

function surfaceOfRevolution(profile, sides) {
  const geometry = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), sides);
  const length = [0];
  let radius = 0;
  for (const [i, [r, y]] of profile.entries()) {
    if (i) length[i] = length[i-1] + Math.hypot(r-profile[i-1][0], y-profile[i-1][1]);
    radius = Math.max(r, radius);
  }
  const repeats = Math.max(1, Math.round(TAU * radius / .71));
  // Map the turner's tool path by arc length. Default lathe UVs stretch wear
  // across tight beads and make consecutive profile sections visibly repeat.
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeats, length[i % profile.length] / .71);
  }
  return geometry;
}

function roundedOutline(width, height, r, cy = 0) {
  const x = width / 2, top = cy + height/2, bottom = cy - height/2;
  const shape = new T.Shape();
  shape.moveTo(-x+r, bottom);
  shape.lineTo(x-r, bottom);
  shape.quadraticCurveTo(x, bottom, x, bottom+r);
  shape.lineTo(x, top-r);
  shape.quadraticCurveTo(x, top, x-r, top);
  shape.lineTo(-x+r, top);
  shape.quadraticCurveTo(-x, top, -x, top-r);
  shape.lineTo(-x, bottom+r);
  shape.quadraticCurveTo(-x, bottom, -x+r, bottom);
  return shape;
}

function stamped(shape, thickness, bevel, radius = 0, curveSegments = 6) {
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: thickness, curveSegments, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 2, bevelEnabled: bevel > 0,
  });
  if (!radius) return geometry;
  // Bend the stamped strip into the can. Transform normals too, so cuts
  // retain their machined edges and the rolled outer wall stays smooth.
  const { position: p, normal: n } = geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / radius;
    const s = Math.sin(a), c = Math.cos(a), r = radius + p.getZ(i);
    p.setXYZ(i, s*r, p.getY(i), c*r);
    n.setXYZ(i, n.getX(i)*c + n.getZ(i)*s, n.getY(i), n.getZ(i)*c - n.getX(i)*s);
  }
  return geometry;
}

// Collect each static finish into one draw call. Moving components stay
// separate, as does the seal for independent inspection and ray picking.
function fabricator(parent, high) {
  const batches = new Map();
  const sides = high ? 88 : 52;
  function add(geometry, material, position = [0,0,0], rotation = [0,0,0]) {
    geometry.rotateX(rotation[0]);
    geometry.rotateY(rotation[1]);
    geometry.rotateZ(rotation[2]);
    geometry.translate(position[0],position[1],position[2]);
    if (!batches.has(material)) batches.set(material, []);
    const batch = batches.get(material);
    if (geometry.index) {
      batch.push(geometry.toNonIndexed());
      geometry.dispose();
    } else batch.push(geometry);
  }
  function turn(profile, material, position = [0,0,0], rotation = [0,0,0], divisions = sides) {
    add(surfaceOfRevolution(profile, divisions), material, position, rotation);
  }
  function wire(points, radius, material, steps = points.length * 4, closed = false) {
    const curve = new T.CatmullRomCurve3(points.map(vec), closed);
    add(new T.TubeGeometry(curve, high ? steps : Math.max(points.length, Math.round(steps * .65)), radius,
      high ? 9 : 6, closed), material);
  }
  function ring(radius, thickness, y, material, center = [0,0], rotation = [-Math.PI/2,0,0]) {
    add(new T.TorusGeometry(radius, thickness, high ? 9 : 6,
      radius > .17 ? sides : radius > .05 ? 38 : 18), material, [center[0],y,center[1]], rotation);
  }
  function bead(position, size, material, rotation = [0,0,0]) {
    const scale = typeof size === 'number' ? [size,size,size] : size;
    add(new T.SphereGeometry(1, high ? 12 : 8, high ? 8 : 6).scale(scale[0],scale[1],scale[2]),
      material, position, rotation);
  }
  function finish() {
    for (const [material, pieces] of batches) {
      const geometry = mergeGeometries(pieces);
      if (!geometry) throw new Error('Could not batch lantern material ' + material.name);
      pieces.forEach(piece => piece.dispose());
      if (material.vertexColors) shadeCastings(geometry);
      const mesh = new T.Mesh(geometry, material);
      mesh.name = material.name;
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    batches.clear();
  }
  return { add, turn, wire, ring, bead, finish, sides };
}

function reservoir(shop, metal) {
  const {turn, ring, bead, wire, add} = shop;
  const {brass, bright, dark, iron, black} = metal;
  // A pressed oil font with a crimped foot, folded cap seam and burner tray.
  turn([
    [.0001,-1.168],[.245,-1.168],[.275,-1.173],[.314,-1.187],[.345,-1.199],
    [.375,-1.199],[.39,-1.195],[.399,-1.185],[.4,-1.174],[.393,-1.165],
    [.376,-1.159],[.37,-1.146],[.372,-1.127],[.381,-1.11],[.386,-1.084],
    [.386,-1.026],[.381,-1.011],[.375,-1.002],[.378,-.991],[.395,-.98],
    [.4,-.971],[.396,-.962],[.379,-.954],[.358,-.949],[.339,-.936],
    [.31,-.926],[.236,-.91],[.208,-.902],[.172,-.888],[.001,-.887],
  ], brass);
  ring(.393,.007,-1.178,bright);
  ring(.376,.006,-1.145,dark);
  ring(.385,.005,-1.027,bright);
  ring(.38,.006,-.997,dark);
  ring(.397,.005,-.967,bright);
  turn([[.302,-.952],[.347,-.95],[.365,-.938],[.364,-.921],[.355,-.912],
    [.323,-.911],[.304,-.918],[.302,-.952]], dark);
  ring(.356,.006,-.916,bright);
  for (let i=0;i<20;i++) {
    const a = (i+.5) * TAU/20;
    if (Math.cos(a) < .77) bead(xyz(.386,a,-1.073),[.012,.012,.007],bright,[0,a,0]);
  }
  turn([[.001,-.902],[.181,-.902],[.19,-.894],[.192,-.88],[.178,-.868],
    [.139,-.861],[.105,-.848],[.094,-.836],[.094,-.8],[.108,-.796],[.111,-.785],
    [.105,-.775],[.075,-.772],[.067,-.757],[.045,-.748],[.002,-.746]],dark);
  ring(.185,.009,-.881,bright);
  ring(.103,.006,-.783,brass);
  ring(.093,.005,-.821,brass);
  for (let i=0;i<12;i++) {
    const a = i * TAU/12;
    bead(xyz(.094,a,-.818),[.01,.015,.003],black,[0,a,0]);
  }
  turn([[.001,-.762],[.047,-.758],[.048,-.744],[.03,-.739],[.025,-.725],[.001,-.725]],iron);
  for (let i=-2;i<=2;i++) {
    wire([[i*.008,-.742,0],[i*.009,-.715,.003],[i*.007,-.7+Math.cos(i)*.006,0]],.006,black,6);
  }
  // A knurled thumbwheel drives the wick through a turned side spindle.
  const angle = -1.21;
  const radial = [Math.PI/2,angle,0];
  turn([[.028,0],[.042,.02],[.039,.044],[.017,.052],[.016,.138],[.025,.143],
    [.047,.149],[.052,.153],[.052,.171],[.045,.18],[.021,.182],[.012,.19],[.001,.19]],
    brass,xyz(.292,angle,-.92),radial,36);
  for (let i=0;i<28;i++) {
    const t = i*TAU/28;
    const [x,y,z]=xyz(.453,angle,-.92);
    const dx=.051*Math.cos(t);
    add(new T.CylinderGeometry(.0026,.0026,.019,5),bright,
      [x+dx*Math.cos(angle),y+.051*Math.sin(t),z-dx*Math.sin(angle)],radial);
  }
  // The filler neck is recessed into the back of the reservoir.
  turn([[.063,0],[.066,.014],[.052,.016],[.056,.024],[.059,.03],[.058,.059],
    [.052,.062],[.04,.064],[.037,.072],[.001,.072]],dark,[.086,-1.075,-.36],[Math.PI/2,Math.PI-.19,0],32);
}

const LETTERS = {
  O: [[[.23,1],[.77,1],[1,.79],[1,.21],[.77,0],[.23,0],[0,.21],[0,.79],[.23,1]]],
  D: [[[0,0],[0,1],[.58,1],[1,.76],[1,.24],[.58,0],[0,0]]],
  A: [[[0,0],[.47,1],[.53,1],[1,0]],[[.2,.36],[.8,.36]]],
  V: [[[0,1],[.48,0],[.52,0],[1,1]]],
  E: [[[1,1],[0,1],[0,0],[1,0]],[[0,.5],[.82,.5]]],
  N: [[[0,0],[0,1],[1,0],[1,1]]],
};

function plate(shop, metal) {
  const {add,wire,bead} = shop;
  const {black,bright,brass} = metal;
  const radius=.393, level=-1.071;
  const curved = (x,y,z=0) => xyz(radius+z,x/radius,level+y);
  const plate = new T.PlaneGeometry(.478,.1,36,1);
  const p = plate.attributes.position;
  for(let i=0;i<p.count;i++) {
    const [x,y,z] = curved(p.getX(i),p.getY(i));
    p.setXYZ(i,x,y,z);
  }
  plate.computeVertexNormals();
  add(plate,bright);
  const outline=[];
  for(const sign of [1,-1]) {
    for(let i=0;i<=30;i++) outline.push(curved(sign*(-.232+i*.464/30),sign*.048));
    outline.push(curved(sign*.239,sign*.041),curved(sign*.239,-sign*.041));
  }
  wire(outline,.004,brass,98,true);
  for(const sign of [-1,1]) {
    const a = sign*.211/radius;
    bead(curved(sign*.211,0,.002),[.012,.012,.006],brass,[0,a,0]);
    wire([curved(sign*.211-.006,-.003,.008),curved(sign*.211+.006,.003,.008)],.0014,black,2);
  }
  // Two shallow cuts beneath the name, one steady and one hesitant.
  for (const path of [
    [[-.058,-.041],[-.044,-.035],[-.032,-.036],[-.017,-.029]],
    [[.007,-.041],[.016,-.034],[.031,-.038],[.049,-.031],[.058,-.034]],
  ]) {
    wire(path.map(([x,y])=>curved(x,y,.0006)),.0012,black,12);
    wire(path.map(([x,y])=>curved(x,y-.0017,.0005)),.00065,bright,12);
  }
  // The engraved name is real geometry and remains legible at close range.
  for (const [i,letter] of [...'ODA VENN'].entries()) {
    if (letter === ' ') continue;
    for(const path of LETTERS[letter]) {
      const points = path.map(([x,y]) => curved((i-3.5)*.046+(x-.5)*.03,(y-.5)*.05,.0009));
      for(let j=1;j<points.length;j++) wire([points[j-1],points[j]],.00265,black,2);
    }
  }
}

function crown(shop, metal, high) {
  const {turn,ring,add,wire,bead} = shop;
  const {brass,bright,dark,iron,black} = metal;
  turn([
    [.13,-.023],[.306,-.024],[.334,-.018],[.371,-.015],[.381,-.007],
    [.382,.008],[.374,.019],[.362,.024],[.356,.07],[.352,.105],
    [.344,.137],[.33,.167],[.309,.19],[.278,.211],[.254,.218],
    [.246,.228],[.244,.246],[.204,.252],[.148,.24],[.13,-.023],
  ],brass);
  ring(.377,.008,.004,bright);
  ring(.362,.009,.039,dark);
  ring(.358,.004,.059,bright);
  ring(.351,.004,.109,bright);
  ring(.265,.006,.217,dark);
  ring(.253,.005,.23,bright);
  for(let i=0;i<16;i++) {
    const a=(i+.5)*TAU/16;
    bead(xyz(.356,a,.084),[.011,.011,.007],bright,[0,a,0]);
  }
  // The gallery is hollow. Each rolled brass segment has an actual punched
  // opening, complete with the light-catching bevel around its cut edge.
  const radius = .249;
  const count = 18;
  const strip = roundedOutline(TAU*radius/count - .002,.157,.0015,.332);
  strip.holes.push(roundedOutline(.045,.092,.022,.342));
  const vent = stamped(strip,.012,.0013,radius);
  for(let i=0;i<count;i++) add(vent.clone(),brass,[0,0,0],[0,i*TAU/count,0]);
  vent.dispose();
  turn([[.218,.242],[.218,.41],[.17,.418],[.17,.242],[.218,.242]],black);
  turn([[.237,.224],[.263,.229],[.269,.24],[.269,.256],[.264,.264],[.25,.265],
    [.246,.259],[.241,.258],[.237,.224]],dark);
  ring(.265,.004,.252,bright);
  ring(.263,.004,.276,bright);
  ring(.265,.007,.407,iron);
  // Overhanging chimney cap, rolled edge, fluted hood and acorn finial.
  turn([[.051,.406],[.282,.408],[.302,.41],[.313,.415],[.317,.423],[.311,.434],
    [.292,.441],[.268,.447],[.237,.47],[.199,.495],[.146,.516],[.091,.53],
    [.07,.536],[.058,.547],[.052,.545],[.051,.406]],dark);
  ring(.312,.006,.422,bright);
  ring(.271,.004,.449,brass);
  for(let i=0;i<12;i++) {
    const a = (i+.5)*TAU/12;
    wire([[.273,.446],[.235,.473],[.197,.498],[.145,.519],[.081,.537]]
      .map(([r,y]) => xyz(r,a,y)),.0027,brass,high?16:8);
  }
  turn([[.001,.525],[.085,.53],[.094,.537],[.094,.545],[.08,.551],[.051,.554],
    [.042,.569],[.043,.58],[.058,.592],[.066,.609],[.064,.625],[.056,.639],
    [.04,.65],[.019,.656],[.002,.658]],brass,[0,0,0],[0,0,0],44);
  ring(.083,.005,.543,bright);
  ring(.045,.004,.576,dark);
}

function cage(shop,metal) {
  const {ring,wire,turn,bead,add} = shop;
  const {brass,bright,dark,iron,black,grip} = metal;
  for(const [radius,y] of [[.421,-.455],[.39,-.847]]) {
    ring(radius,.0105,y,dark);
    ring(radius+.002,.003,y+.007,brass);
  }
  for(let i=0;i<6;i++) {
    const a=(i+.5)*TAU/6;
    const top=xyz(.375,a,.009), foot=xyz(.372,a,-.934);
    const rail=[top,...[[.393,-.04],[.405,-.136],[.417,-.31],[.42,-.476],
      [.419,-.631],[.407,-.762],[.39,-.847],[.372,-.902]].map(([r,y])=>xyz(r,a,y)),foot];
    wire(rail,.0117,dark,38);
    for(const point of [top,foot]) {
      bead(point,[.023,.028,.016],brass,[0,a,0]);
      bead([point[0]*1.042,point[1],point[2]*1.042],.009,bright);
    }
    for(const [r,y] of [[.424,-.455],[.392,-.847]]) bead(xyz(r,a,y),.015,brass);
  }
  for(const sign of [-1,1]) {
    const a = sign * Math.PI/2;
    const radial = [Math.PI/2,a,0];
    // The oil font hangs from two reinforced rails, independent of the cage.
    wire([[.322,.122],[.382,.099],[.421,.037],[.447,-.083],[.461,-.389],
      [.459,-.667],[.447,-.793],[.415,-.878],[.367,-.929]]
      .map(([r,y])=>[sign*r,y,0]),.022,brass,48);
    for(const [r,y] of [[.346,.089],[.368,-.929]]) {
      turn([[.012,-.013],[.038,-.01],[.041,.011],[.031,.03],[.019,.038],[.001,.038]],
        dark,[r*sign,y,0],radial,28);
      bead([(r+.038)*sign,y,0],[.007,.016,.016],bright);
    }
    turn([[.032,0],[.042,.006],[.042,.026],[.034,.033],[.022,.038],[.019,.094],
      [.031,.096],[.033,.11],[.03,.115],[.018,.12],[.005,.12]],brass,[.246*sign,.308,0],radial,32);
    const x=.345*sign;
    ring(.046,.014,.308,iron,[x,0],[0,Math.PI/2,0]);
    add(new T.CylinderGeometry(.024,.024,.013,6),bright,[.368*sign,.308,0],radial);
    wire([[.375*sign,.296,-.004],[.375*sign,.32,.004]],.003,black,2);
  }
  // Forged bail, with a wrapped grip and spun ferrules at the crown.
  wire([[-.345,.34,0],[-.349,.458,-.004],[-.34,.727,-.006],[-.321,.921,-.006],
    [-.28,1.038,-.003],[-.218,1.11,0],[-.134,1.15,0],[0,1.168,0],
    [.134,1.15,0],[.218,1.11,0],[.28,1.038,-.003],[.321,.921,-.006],
    [.34,.727,-.006],[.349,.458,-.004],[.345,.34,0]],.019,iron,86);
  const arch = x => [x,1.168-1.04*x*x,0];
  wire([-.147,-.105,-.053,0,.053,.105,.147].map(arch),.029,grip,42);
  for(let i=-12;i<=12;i++) {
    const x=i*.012, [px,y,z]=arch(x);
    ring(.0295,Math.abs(i)===12?.004:.0014,y,Math.abs(i)===12?bright:iron,[px,z],[0,Math.PI/2,-Math.atan(2.08*x)]);
  }
}

function sealAssembly(parent, shop, metal, high) {
  const {wire,ring,bead} = shop;
  const {wax,sealRed,intaglio,bright,dark} = metal;
  const seal = new T.Group();
  seal.name = 'Venn family seal';
  seal.position.set(.235,-.165,.43);
  seal.rotation.set(-.06,.25,-.11);
  parent.add(seal);

  // Two strands of linen threaded through the catch and trapped in hot wax.
  const catchPosition = [.19,-.007,.361];
  ring(.026,.004,-.008,bright,[catchPosition[0],catchPosition[2]],[0,0,0]);
  for(const s of [-1,1]) {
    const tether = [[.19+s*.009,.003,.36],[.191+s*.013,-.023,.378],
      [.215+s*.014,-.07,.412],[.232+s*.017,-.118,.424],[.23+s*.022,-.205,.415],
      [.23+s*.035,-.256,.41],[.231+s*.046,-.304-s*.011,.412]];
    wire(tether,.0055,sealRed,22);
    wire(tether.map(([x,y,z])=>[x-.002,y,z+.004]),.0017,bright,22);
  }
  bead([.19,.013,.347],.013,dark);
  // Independent batches keep the seal raycastable through its entire face.
  const stamp = fabricator(seal,high);
  const contour = [], ridge = [];
  for(let i=0;i<64;i++) {
    const a=TAU*i/64, r=.094+.004*Math.sin(3*a)+.005*Math.cos(5*a)+.0023*Math.sin(11*a);
    contour.push(new T.Vector2(r*Math.cos(a),r*Math.sin(a)));
    ridge.push([r*.925*Math.cos(a),r*.925*Math.sin(a),.014+.0019*Math.sin(6*a)]);
  }
  stamp.add(stamped(new T.Shape(contour),.017,.005),wax,[0,0,-.01]);
  stamp.wire(ridge,.01,wax,86,true);
  stamp.add(new T.CylinderGeometry(.079,.079,.01,54),intaglio,[0,0,.011],[Math.PI/2,0,0]);
  const face = new T.Shape();
  face.absarc(0,0,.077,0,TAU,false);
  const mark = new T.Path([
    [-.049,.039],[-.012,.039],[-.012,.029],[-.021,.027],[.003,-.018],
    [.023,.027],[.014,.029],[.014,.039],[.048,.039],[.048,.029],
    [.038,.025],[.008,-.047],[-.009,-.047],[-.039,.025],[-.049,.029],
  ].map(([x,y])=>new T.Vector2(x,y)));
  face.holes.push(mark);
  stamp.add(stamped(face,.005,.0015,0,24),sealRed,[0,0,.016]);
  stamp.ring(.075,.0027,0,wax,[0,.024],[0,0,0]);
  stamp.ring(.064,.0015,0,wax,[0,.023],[0,0,0]);
  for(let i=0;i<28;i++) {
    const a=i*TAU/28;
    stamp.bead([.069*Math.cos(a),.069*Math.sin(a),.023],.00175,sealRed);
  }
  stamp.finish();
  for (const child of seal.children) {
    if (!(child instanceof T.Mesh)) continue;
    const {position:p, uv}=child.geometry.attributes;
    for (let i=0;i<uv.count;i++) uv.setXY(i,p.getX(i)/.208+.5,p.getY(i)/.208+.5);
  }
  return seal;
}

function glassEnvelope(parent, moisture, power, high) {
  const profile = [[.292,-.925],[.315,-.905],[.342,-.872],[.36,-.832],[.373,-.78],
    [.384,-.707],[.389,-.624],[.389,-.55],[.387,-.419],[.383,-.328],[.373,-.222],
    [.36,-.139],[.345,-.073],[.327,-.029],[.311,.013]];
  const geometry = new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),high ? 96 : 52);
  const {position:p, uv} = geometry.attributes;
  for(let i=0;i<p.count;i++) {
    const a = uv.getX(i)*TAU;
    const y=p.getY(i);
    const ripple = 1+.0025*Math.cos(7*a+6*y)+.002*Math.sin(13*a-3*y);
    p.setXYZ(i,p.getX(i)*ripple,y,p.getZ(i)*ripple);
    uv.setXY(i,uv.getX(i)*2,(y+.935)*.985);
  }
  geometry.computeVertexNormals();
  const glass = new T.MeshPhysicalMaterial({
    name:'Hand-blown amber globe', color:0xf59e57, transparent:true, opacity:.18,
    metalness:0, roughness:.13, clearcoat:high?.52:0, clearcoatRoughness:.1,
    ior:1.49, specularIntensity:1, bumpMap:moisture, bumpScale:.0019,
    envMapIntensity:1.45, depthWrite:false,
  });
  const skin = new T.Mesh(geometry,glass);
  skin.name=glass.name;
  skin.renderOrder=3;
  parent.add(skin);

  const caustics = new T.ShaderMaterial({
    name:'Light in rippled glass', uniforms:{ droplets:{value:moisture}, power },
    transparent:true, blending:T.AdditiveBlending, depthWrite:false,
    vertexShader: `
      varying vec2 st;
      varying vec3 eye, n;
      varying float height;
      void main() {
        vec4 p = modelViewMatrix * vec4(position,1.);
        eye = -p.xyz;
        n = normalMatrix * normal;
        height = position.y;
        st = uv;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform sampler2D droplets;
      uniform float power;
      varying vec2 st;
      varying vec3 eye, n;
      varying float height;
      void main() {
        vec3 bead = texture2D(droplets,st).rgb;
        float edge = 1.-clamp(dot(normalize(eye),normalize(n)),0.,1.);
        float a = st.x*3.141593;
        float h = height+.534;
        float ripple = .008*sin(a*12.+h*11.)+.003*sin(a*31.-h*24.);
        float focus = exp(-13.*h*h);
        float line = exp(-8500.*pow(abs(height+.82+ripple),2.)) +
                     .48*exp(-5300.*pow(abs(height+.102-ripple),2.));
        float rim = pow(edge,2.)*.52+exp(-210.*pow(abs(edge-.52+ripple),2.))*.21;
        float striae = .6+.4*sin(6.*a+sin(9.*h)+1.);
        float amber = (.048+.75*rim+.18*striae*edge+.39*line)*(.36+.64*focus);
        vec3 c = vec3(1.,.17,.011)*amber*power;
        c += min(1.,bead.g*2.8)*mix(vec3(.34,.58,.63),vec3(1.,.53,.085),focus)*(.31+1.15*focus);
        gl_FragColor = vec4(c,.55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const light = new T.Mesh(geometry,caustics);
  light.name=caustics.name;
  light.renderOrder=4;
  parent.add(light);
}

function burner(parent, high, haloTexture, power) {
  const time={value:0};
  const flameGeometry = new T.LatheGeometry([
    [.001,0],[.034,.018],[.068,.062],[.081,.118],[.08,.158],[.071,.202],
    [.054,.247],[.036,.293],[.026,.342],[.013,.398],[.001,.46],
  ].map(([x,y])=>new T.Vector2(x,y)),high?36:20);
  const flameMaterial = new T.ShaderMaterial({
    name:'Oil flame', uniforms:{time,power}, transparent:true, depthWrite:false,
    vertexShader:`
      varying vec3 eye, n;
      varying float h;
      uniform float time, power;
      void main() {
        vec3 p = position;
        h = p.y/.46;
        float wave = sin(time*3.7-7.*h)+.5*sin(6.4*time-12.*h);
        p.x += h*h*(.037*wave-.022);
        p.z += h*h*.017*sin(5.*h-3.1*time);
        p.y *= .96+(.5+power*.5-1.)*.8;
        p.xz *= 1.+.072*wave;
        vec4 v = modelViewMatrix*vec4(p,1.);
        eye=-v.xyz;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 eye,n;
      varying float h;
      uniform float power;
      void main() {
        float facing=clamp(dot(normalize(n),normalize(eye)),0.,1.);
        float hot=pow(facing,3.5)*(1.-smoothstep(.26,.83,h));
        vec3 color=mix(vec3(1.65,.09,.004),vec3(5.1,1.7,.23),hot);
        color=mix(vec3(.17,.078,.038),color,smoothstep(.025,.23,h));
        float alpha=smoothstep(.005,.08,h)*(1.-smoothstep(.77,1.,h))*(.48+.52*facing);
        gl_FragColor=vec4(color*power,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flame=new T.Mesh(flameGeometry,flameMaterial);
  flame.name='Living flame';
  flame.position.y=-.728;
  flame.frustumCulled=false;
  // Composite the flame over its own halo. Additive sprites over the
  // emitter erase the wick and all of the orange-to-white temperature range.
  flame.renderOrder=2;
  parent.add(flame);
  const light = new T.PointLight(0xff8628,.24,1.95,2);
  light.name='Wick light';
  light.position.set(0,-.549,0);
  parent.add(light);
  const glows=[];
  for (const [width,height,color,opacity] of [[1.06,1.23,0xff590b,.41],[.52,.76,0xff941c,.27],[.245,.485,0xffce72,.18]]) {
    const glow = new T.Sprite(new T.SpriteMaterial({
      name:'Wick diffusion', color, map:haloTexture, transparent:true, opacity,
      blending:T.AdditiveBlending, depthWrite:false, toneMapped:false,
    }));
    glow.name='Wick diffusion';
    glow.position.set(0,-.549,.002);
    glow.scale.set(width,height,1);
    glow.renderOrder=1;
    glow.raycast = () => {}; // A halo has no physical surface to inspect.
    parent.add(glow);
    glows.push({glow,opacity});
  }
  return function update(t) {
    time.value=t;
    power.value=1+.044*Math.sin(t*9.17)+.032*Math.sin(t*5.87+.8)+.015*Math.sin(t*19.3);
    light.intensity=.24*power.value;
    light.position.x=.014*Math.sin(t*3.1)+.007*Math.sin(t*7.7);
    light.position.y=-.539+.009*Math.cos(t*8.2);
    for(const {glow,opacity} of glows) {
      glow.material.opacity=opacity*power.value;
      glow.position.x=light.position.x;
      glow.position.y=light.position.y;
    }
  };
}

export function createLantern({ quality = 'high' } = {}) {
  const high = quality === 'high';
  const group = new T.Group();
  group.name = 'Afterlight · Oda Venn';
  const random = generator(140691);
  const {map,wear} = agedMetal(high ? 512 : 256,random);
  const moisture = condensation(high ? 512 : 256,random);
  const halo = diffusion();
  const waxTexture = sealingWax(high ? 256 : 128,random);
  function waxFinish(name, tint) {
    return new T.MeshStandardMaterial({
      name, color:tint, map:waxTexture.map, bumpMap:waxTexture.wear,
      bumpScale:.0015, roughnessMap:waxTexture.wear, roughness:.83, metalness:.035,
    });
  }
  function alloy(name, tint, roughness, metalness = .91) {
    return new T.MeshStandardMaterial({
      name, color:tint, map, vertexColors:true, metalness, roughness, roughnessMap:wear, metalnessMap:wear,
      bumpMap:wear, bumpScale:high?.0058:.003,
    });
  }
  function finish(name, color, roughness, metalness=0) {
    return new T.MeshStandardMaterial({name,color,roughness,metalness,bumpMap:wear,bumpScale:.0008});
  }
  const metal = {
    brass:alloy('Salt-worn brass',0xe9d6bb,.83),
    bright:alloy('Burnished edges',0xffebd0,.59,.93),
    dark:alloy('Bronzed brass',0xb78f72,.9,.83),
    iron:finish('Blued steel',0x49382d,.37,.75),
    grip:finish('Oil-dark leather',0x39231a,.71),
    black:finish('Carbon and enamel',0x1c130e,.73,.28),
    wax:waxFinish('Crimson sealing wax',0xcdb5b0),
    sealRed:waxFinish('Pressed red wax',0xf4dbce),
    intaglio:finish('Recessed monogram',0x2b0604,.74),
  };
  const body = fabricator(group,high);
  reservoir(body,metal);
  plate(body,metal);
  crown(body,metal,high);
  cage(body,metal);
  const seal = sealAssembly(group,body,metal,high);
  body.finish();
  const power={value:1};
  glassEnvelope(group,moisture,power,high);
  const update = burner(group,high,halo,power);
  update(0);
  let released = false;
  function dispose() {
    if (released) return;
    released = true;
    const geometries = new Set(), materials = new Set();
    group.traverse(object => {
      if (object instanceof T.Mesh) geometries.add(object.geometry);
      if (object instanceof T.Mesh || object instanceof T.Sprite) materials.add(object.material);
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    for (const t of [map,wear,moisture,halo,waxTexture.map,waxTexture.wear]) t.dispose();
    group.removeFromParent();
  }
  return { group, update, dispose, seal };
}
