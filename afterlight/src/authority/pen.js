import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, sin, cos, exp } = Math;
const TAU = PI * 2;
const LENGTH = 2.38;

function film(bytes, width, height) {
  const map = new T.DataTexture(bytes, width, height);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Chased hard rubber. The chevrons are cut into the surface and show up
// mainly when a narrow specular reflection rolls over the barrel.
function chasing() {
  const w = 192, h = 384;
  const pixels = new Uint8Array(w*h*4);
  let seed = 139;
  const random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  for (let x = 0; x < w; x++) {
    const fold = Math.abs((x % 32) - 16);
    const streak = 11 * sin(x*TAU/w*5) + random()*10;
    for (let y = 0; y < h; y++) {
      const i = (y*w + x)*4;
      const grain = (random() - .5)*14;
      const cut = Math.max(0, 1 - Math.abs((y + fold*.69) % 12 - 6)*.78);
      pixels[i] = 140 + grain - cut*47;
      pixels[i+1] = 178 + streak + grain + cut*39;
      pixels[i+2] = 255;
      pixels[i+3] = 255;
    }
  }
  const map = film(pixels,w,h);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function contactShadow() {
  const w = 512, h = 96, span = LENGTH + .38, depth = .54;
  const pixels = new Uint8Array(w*h*4);
  for (let i = 0; i < w; i++) {
    const x = (i+.5)/w*span - .19;
    const tip = T.MathUtils.smoothstep(x, -.03, .32);
    const body = T.MathUtils.smoothstep(x, .3, .89);
    const end = Math.max(.021-x, 0, x-2.311);
    const density = .18 + .45*tip + .37*body;
    const width = .024 + .021*tip + .009*body;
    for (let j = 0; j < h; j++) {
      const z = (.5-(j+.5)/h)*depth;
      const core = exp(-(z*z+end*end)/(width*width));
      const spread = exp(-((z-.028)**2 + end*end)/.0115);
      const k = (j*w+i)*4;
      pixels[k] = pixels[k+1] = pixels[k+2] = 255;
      pixels[k+3] = 255*density*(.57*core + .32*spread);
    }
  }
  const material = new T.MeshBasicMaterial({
    name:'Soft contact on paper', map:film(pixels,w,h), color:0x160d07,
    transparent:true, depthWrite:false, toneMapped:false,
  });
  const plane = new T.PlaneGeometry(span,depth).rotateX(-PI/2).translate(LENGTH/2,.003,0);
  return new T.Mesh(plane,material);
}

// The upper face of the nib is sprung into an arch. All the die work
// below is laid directly on this surface, including the two shoulder lines.
function crown(x,z) {
  return .047*(1-exp(-7.8*x)) - 7.6*z*z + .002;
}

function tine(sign, high) {
  // Each strip goes up the ink slit, around half the punched vent and
  // back into the unsplit heel. The vent and slit are open through the metal.
  const rows = [
    [.004,.004,.0009],[.009,.006,.0011],[.019,.007,.0013],[.037,.009,.0014],
    [.056,.012,.00145],[.078,.018,.0015],[.1,.026,.00155],[.121,.036,.0016],
    [.141,.048,.0016],
  ];
  const steps = high ? 18 : 10;
  for (let i = 0; i <= steps; i++) {
    const angle = (PI-Math.asin(.16))*(1-i/steps);
    const x = .156 + .01*cos(angle);
    rows.push([x, .048+(x-.141)*.56, .01*sin(angle)]);
  }
  rows.push([.176,.065,0],[.185,.066,0],[.193,.0655,0],[.202,.063,0],
    [.215,.058,0],[.233,.052,0],[.253,.048,0],[.279,.046,0],[.33,.045,0]);
  const positions = [], uvs = [], indices = [];
  const facets = high ? 12 : 7;
  const stride = 2*facets + 6;
  for (const [r,[x,outer,inner]] of rows.entries()) {
    const bevel = inner > 0 ? .0007 : 0;
    function vertex(distance, drop) {
      const z = sign*distance;
      positions.push(x,crown(x,z)-drop,z);
      uvs.push(x*3, .5+z*7);
    }
    vertex(inner,.0033);
    vertex(inner,.0007);
    for (let i = 0; i <= facets; i++) vertex(T.MathUtils.lerp(inner+bevel,outer-.0008,i/facets),0);
    vertex(outer,.0008);
    vertex(outer,.0032);
    for (let i = facets; i >= 0; i--) vertex(T.MathUtils.lerp(inner+bevel,outer-.0008,i/facets),.004);
    if (r === 0) continue;
    for (let i = 0; i < stride; i++) {
      const a = (r-1)*stride+i, b = (r-1)*stride+(i+1)%stride;
      if (sign > 0) indices.push(a,b,a+stride, b,b+stride,a+stride);
      else indices.push(a,a+stride,b, b,a+stride,b+stride);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  shape.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

/** The point of the nib is the writing pivot. The shadow stays on the page. */
export function createPen(group, { quality = 'high' } = {}) {
  const high = quality === 'high';
  const segments = high ? 44 : 28;
  const model = new T.Group(), shadow = new T.Group();
  model.name = 'Bellweather lever-filler';
  shadow.name = 'Pen contact shadow';
  const texture = chasing();
  const resin = new T.MeshPhysicalMaterial({
    name:'Chased black resin', color:0x141314, roughness:.34, roughnessMap:texture,
    bumpMap:high ? texture : null, bumpScale:.00021, clearcoat:.56, clearcoatRoughness:.15,
  });
  const metal = (name,color,metalness,roughness) =>
    new T.MeshStandardMaterial({name,color,metalness,roughness});
  const gold = metal('Rolled brass',0xe8b665,.77,.275);
  const trim = metal('Burnished gold',0xffdf96,.78,.17);
  const etch = metal('Dark die cuts',0x573214,.54,.41);
  const hard = metal('Ebonite feed and threads',0x100f10,.09,.41);
  const point = metal('Iridium writing point',0xc9c3ad,.82,.19);
  const bins = new Map();
  function add(material, geometry) {
    if (!bins.has(material)) bins.set(material,[]);
    bins.get(material).push(geometry);
  }
  function turned(material, profile, count=segments) {
    const shape = new T.LatheGeometry(profile.map(([x,r]) => new T.Vector2(r,x)),count);
    shape.rotateZ(-PI/2);
    // A consistent pitch, independent of the number of bevels in the turning.
    const {position,uv} = shape.attributes;
    for (let i = 0; i < position.count; i++) uv.setY(i,position.getX(i)/.92);
    add(material,shape);
  }
  function band(material, x, width, radius, bevel=.0012, count=segments) {
    const a = x - width/2, b = x + width/2;
    turned(material,[[a,radius-.007],[a,radius-bevel],[a+bevel,radius],
      [b-bevel,radius],[b,radius-bevel],[b,radius-.007]],count);
  }
  function line(material, points, radius, smooth=false) {
    const path = new T.CatmullRomCurve3(points);
    add(material,new T.TubeGeometry(path, (points.length-1)*(smooth ? 3 : 1),radius,high ? 6 : 4,false));
  }

  // Turned finger rest and shoulder. Leave narrow dark breaks between
  // the shoulders of the brass ferrules and the edges of the rubber.
  turned(resin,[[.309,0],[.309,.048],[.311,.056],[.316,.06],[.332,.061],
    [.36,.0575],[.4,.054],[.46,.052],[.55,.053],[.64,.056],[.7,.06],
    [.731,.064],[.743,.064],[.748,.061],[.756,.059],[.84,.061],[.847,.07],
    [.865,.074],[.91,.075],[.958,.074],[1.08,.074],[1.41,.073],[1.8,.0715],
    [2.05,.07],[2.23,.068],[2.258,.067],[2.263,.064],[2.272,.064],
    [2.278,.067],[2.302,.066],[2.324,.062],[2.345,.054],[2.36,.044],
    [2.37,.032],[2.377,.019],[LENGTH,0]]);
  band(gold,.326,.018,.0625);
  band(trim,.336,.0038,.061);
  band(gold,.728,.008,.0645);
  band(trim,.741,.0038,.0645);
  for (let i = 0; i < 5; i++) band(hard,.76+i*.016,.010,.065,.0025);
  band(etch,.844,.012,.072);
  band(trim,.862,.008,.0768);
  band(gold,.906,.064,.078);
  band(trim,.876,.005,.079);
  band(trim,.936,.005,.079);
  band(trim,.95,.005,.0755);
  band(hard,2.267,.009,.065);
  band(gold,2.248,.012,.0695);
  band(trim,2.236,.0038,.069);

  // Linked lozenges chased into the broad gold band around the barrel.
  for (const sign of [-1,1]) {
    const filigree = [];
    for (let i = 0; i <= 96; i++) {
      const theta = i/96*TAU;
      const x = .906 + sign*.019*(Math.abs(i%8 - 4)*.5 - 1);
      filigree.push(new T.Vector3(x,.0778*cos(theta),.0778*sin(theta)));
    }
    line(etch,filigree,.00118);
  }

  // The slim filling lever sits in its own recess instead of standing proud
  // of the barrel. A pin secures the hinge and a lip catches the thumbnail.
  function lever(material, x,y,length,height,width,round) {
    const shape = new RoundedBoxGeometry(length,height,width,2,round).translate(x,y,0);
    // RoundedBoxGeometry expands its faces. All the turned stock is indexed.
    shape.setIndex(Array.from({length:shape.attributes.position.count},(_,i) => i));
    add(material,shape);
  }
  lever(hard,1.729,.070,.526,.005,.033,.0024);
  lever(etch,1.727,.072,.506,.003,.024,.0014);
  lever(gold,1.735,.0735,.47,.0038,.018,.0018);
  lever(trim,1.736,.0752,.45,.0015,.004,.0007);
  function boss(x,y,r,m) {
    add(m,new T.CylinderGeometry(r,r,.0018,24).translate(x,y,0));
  }
  boss(1.493,.0735,.016,gold);
  boss(1.493,.0754,.0118,trim);
  boss(1.493,.0765,.008,etch);
  boss(1.493,.077,.006,gold);
  boss(1.951,.0755,.004,etch);

  // Comb underneath the nib retains a small volume of ink between strokes.
  turned(hard,[[.061,0],[.068,.004],[.104,.011],[.157,.018],[.24,.028],[.32,.033],[.322,0]],24);
  for (let i = 0; i < 12; i++) {
    const x = .167+i*.012;
    band(hard,x,.006,.024 + .00118*i,.0011, high ? 20 : 12);
  }
  for (const side of [-1,1]) add(gold,tine(side,high));
  add(point,new T.SphereGeometry(.004,16,10).scale(1.7,1,1.38).translate(.0068,0,0));

  // A small lighthouse and its rays are stamped into the arch of the nib.
  // The two dark flutes alongside it stop just shy of the slit.
  function stamp(points, radius=.00145, material=etch) {
    line(material,points.map(([x,z]) => new T.Vector3(x,crown(x,z)-.0002,z)),radius,true);
  }
  for (const s of [-1,1]) {
    stamp([[.093,s*.015],[.131,s*.032],[.163,s*.048],[.183,s*.054],
      [.204,s*.049],[.236,s*.038],[.269,s*.033],[.301,s*.031]]);
    stamp([[.137,s*.03],[.171,s*.044],[.188,s*.046],[.21,s*.041]],.001,trim);
    stamp([[.266,s*.012],[.244,s*.009],[.225,s*.007]]);
    stamp([[.225,s*.012],[.222,s*.008],[.205,s*.008],[.196,0]]);
    stamp([[.208,s*.014],[.202,s*.023],[.194,s*.037]],.00165);
    stamp([[.214,s*.015],[.216,s*.03]],.00115);
    stamp([[.199,s*.012],[.185,s*.025]],.0011);
  }
  for (const x of [.208,.222,.265]) stamp([[x,-.012],[x,0],[x,.012]]);
  for (const x of [.275,.287]) {
    stamp(Array.from({length:13},(_,i) => [x+.0028*sin(i*PI/3), (i-6)*.0038]),.00138);
  }
  const vent = [];
  for (let i = 0; i <= 24; i++) {
    const x = .156 + .0116*cos(i*TAU/24), z = .0116*sin(i*TAU/24);
    vent.push(new T.Vector3(x,crown(x,z),z));
  }
  line(trim,vent,.001);

  // One draw per finish, even though the model has dozens of small parts.
  const meshes = [];
  for (const [material,parts] of bins) {
    const geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
    if (parts.length > 1) for (const part of parts) part.dispose();
    const mesh = new T.Mesh(geometry,material);
    mesh.name = material.name;
    mesh.castShadow = true;
    model.add(mesh);
    meshes.push(mesh);
  }
  bins.clear();
  const footprint = contactShadow();
  shadow.add(footprint);
  meshes.push(footprint);
  group.add(model,shadow);
  function dispose() {
    if (!meshes.length) return;
    model.removeFromParent();
    shadow.removeFromParent();
    for (const mesh of meshes) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    meshes.length = 0;
    texture.dispose();
    footprint.material.map.dispose();
  }
  return {model,shadow,dispose};
}
