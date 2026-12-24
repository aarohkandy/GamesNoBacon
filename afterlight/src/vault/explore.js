import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { icon } from '../ui.js';

const evidence = [
  {
    id: 'living', shelf: 'Intake', short: 'Lantern', object: 'Teo’s tag',
    x: -1.98, z: 1, y: 1.245, size: [.54, .97], close: [1.159, .52],
    title: 'A place for Teo',
    imprint: 'TEO VENN  /  PUMP FITTER  /  01:17',
    text: 'The casing is warm. The glass is empty. There’s a fresh thumbprint in the wax.',
    detail: 'Twelve minutes after they put his name on this shelf, your brother was on the phone asking if the flood was a leaky tap.',
    take: 'Take the name tag',
  },
  {
    id: 'rent', shelf: 'Accounts', short: 'Ledger', object: 'Nell’s account',
    x: 1.98, z: -6, y: 1.112, size: [.94, .68], close: [1.113, .73],
    title: 'Fish on Fridays',
    imprint: 'IVO WARD  /  STORAGE  /  6d A WEEK',
    text: 'Every Friday Nell Ward carries a tray of fish up the hill. You used to think the director liked her soles.',
    detail: 'Four hundred and sixteen red marks. Eight years of rent on a light the city owes her. The clerk has written “Fish accepted on Fridays.”',
    take: 'Take the rent book',
  },
  {
    id: 'receipt', shelf: 'Returns', short: 'Receipt', object: 'Oda’s receipt',
    x: -1.98, z: -13, y: 1.105, size: [.75, .59], close: [1.036, .58],
    title: 'A hand like mine',
    imprint: 'ODA VENN  /  RETURNED  /  YEAR ONE',
    text: 'The pink copy. Two sharp folds. According to this, you signed for your mother’s light eight years ago.',
    detail: 'Someone has dragged the M from right to left to copy your left-handed scrawl. Close. But you sign surname first: Venn, M.',
    take: 'Take the receipt',
  },
];
const exit = { id: 'empty', x: 0, y: 1.66, z: -20.4, short: 'Office' };
const targets = [...evidence, exit];
const { clamp, lerp } = T.MathUtils;
const HALF_PI = Math.PI / 2;
const number = i => '0' + (i + 1);

// Three pieces of period stationery, printed on the actual meshes. Keep the
// fibres deterministic so a second look reveals the same marks and abrasions.
function stationery(index, high) {
  const dimensions = [[840, 504], [1500, 990], [1260, 820]];
  const [w, h] = dimensions[index];
  const canvas = document.createElement('canvas');
  canvas.width = high ? w : Math.round(w * .68);
  canvas.height = high ? h : Math.round(h * .68);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Cannot print the vault registers without a 2D canvas');
  g.scale(canvas.width / w, canvas.height / h);
  let state = 28471;
  const random = () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296);
  const red = '#9a291c', blue = '#1a4356', ink = '#291e17';
  const print = (text, x, y, style, color = ink, align = 'left') => {
    g.font = style;
    g.fillStyle = color;
    g.textAlign = /** @type {CanvasTextAlign} */ (align);
    g.fillText(text, x, y);
  };
  const rule = (x, y, width, height = 2, color = '#63492d99') => {
    g.fillStyle = color;
    g.fillRect(x, y, width, height);
  };
  const border = (x, y, width, height, color = ink, weight = 3) => {
    g.strokeStyle = color;
    g.lineWidth = weight;
    g.strokeRect(x, y, width, height);
  };
  const paper = g.createLinearGradient(0, 0, w, h);
  const tones = index === 2 ? ['#b36f57','#f2b49e','#d89680'] : ['#bb965f','#f2dfb6','#d5bf91'];
  tones.forEach((value, i) => paper.addColorStop(i * .5, value));
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = random()*w, y = random()*h, r = random() ** 3 * 32 + 3;
    const stain = g.createRadialGradient(x,y,0,x,y,r);
    stain.addColorStop(0, '#712e101b');
    stain.addColorStop(1, '#712e1000');
    g.fillStyle = stain;
    g.fillRect(x-r,y-r,2*r,2*r);
  }

  if (index === 0) {
    border(18,18,w-36,h-36,ink,5);
    rule(41,132,w-82,4);
    print('BELLWEATHER    •    INTAKE', 420, 107, 'bold 37px monospace', ink, 'center');
    print('TEO VENN', 420, 272, 'bold 118px Georgia, serif', ink, 'center');
    print('P U M P   F I T T E R', 420, 340, 'bold 35px monospace', blue, 'center');
    rule(41,376,w-82,3);
    print('PRE-ISSUED', 60, 452, 'bold 48px monospace', red);
    print('01:17', 779, 452, 'bold 60px monospace', ink, 'right');
  } else if (index === 1) {
    for (const left of [40, 802]) {
      border(left,44,656,890,blue,2);
      rule(left+4,149,650,3,blue);
      rule(left+4,158,650,1,blue);
      for (let y=240; y<905; y+=57) rule(left+6,y,644,1,'#29627980');
      rule(left+43,162,2,766,'#a8312788');
    }
    print('BELLWEATHER', 366,113,'bold 56px Georgia, serif',blue,'center');
    print('S T O R A G E    R E N T',1131,110,'bold 36px monospace',blue,'center');
    print('LOW BELL     /     No. 318',106,225,'bold 32px monospace',ink);
    print('Ward, Ivo', 107,391,'italic 94px Georgia, serif',ink);
    print('Family account', 111,501,'bold 33px monospace',blue);
    print('Nell Ward',111,615,'italic 67px Georgia, serif');
    print('Fish porter, South Quay',112,678,'italic 39px Georgia, serif');
    print('Weekly rate',111,844,'bold 32px monospace',blue);
    print('6d',557,848,'bold 68px Georgia, serif',red);
    print('Week of collection',868,223,'bold 34px monospace',blue);
    // One column per week, one line per unpaid year.
    for (let year=0; year<8; year++) {
      const y=283+year*57;
      print(String(year+1),815,y,'bold 28px monospace',blue);
      for (let week=0; week<52; week++) {
        g.save();
        g.translate(867+week*11,y+random()*4);
        g.rotate(.06+random()*.17);
        rule(0,-30,4+random()*2,27+random()*8,red);
        g.restore();
      }
    }
    print('416 weeks', 873,784,'bold 37px monospace',red);
    g.save();
    g.translate(866,890);
    g.rotate(-.06);
    print('Fish accepted on Fridays.',0,0,'italic 46px Georgia, serif',ink);
    g.restore();
    const gutter = g.createLinearGradient(677,0,823,0);
    for (const [p,c] of [[0,'#6b381100'],[.43,'#41272185'],[.5,'#211309ea'],[.57,'#41272185'],[1,'#6b381100']]) {
      gutter.addColorStop(Number(p),String(c));
    }
    g.fillStyle = gutter;
    g.fillRect(677,0,146,h);
  } else {
    border(27,29,w-54,h-58,red,4);
    border(38,40,w-76,h-80,red,1);
    print('OFFICE OF RETURNS', w/2,133,'bold 65px Georgia, serif',ink,'center');
    print('F A M I L Y   C O P Y      /      L O W   B E L L', w/2,193,'bold 31px monospace',red,'center');
    rule(76,226,w-152,3,red);
    print('AFTERLIGHT OF',87,310,'bold 34px monospace');
    print('Oda Venn',84,425,'italic 97px Georgia, serif');
    print('TERM    1 YEAR',88,514,'bold 32px monospace');
    rule(78,558,w-156,2,ink);
    print('RECEIVED BY',88,659,'bold 32px monospace');
    rule(375,713,792,2,ink);
    g.save();
    g.translate(419,714);
    g.rotate(-.046);
    print('Mara Venn',0,0,'italic 104px "Bodoni Moda", Georgia, serif','#122c47');
    g.restore();
    g.save();
    g.translate(938,385);
    g.rotate(-.19);
    border(-242,-78,484,156,red,10);
    border(-226,-62,452,124,red,3);
    print('RETURNED',0,24,'bold 71px Georgia, serif',red,'center');
    g.restore();
    for (const fold of [w/3,2*w/3]) {
      const crease = g.createLinearGradient(fold-33,0,fold+34,0);
      crease.addColorStop(0,'#44170f00');
      crease.addColorStop(.485,'#431e1370');
      crease.addColorStop(.51,'#ffedc8ae');
      crease.addColorStop(1,'#ffffee00');
      g.fillStyle = crease;
      g.fillRect(fold-33,0,67,h);
    }
  }
  const pixels = g.getImageData(0,0,canvas.width,canvas.height);
  for (let i=0; i<pixels.data.length; i+=4) {
    const grain = (random()+random()-1)*21;
    for (let j=0; j<3; j++) pixels.data[i+j] += grain;
  }
  g.putImageData(pixels,0,0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = high ? 4 : 2;
  return map;
}

function makeExhibits(scene, high) {
  const root = new T.Group();
  root.name = 'Municipal vault · evidence';
  const path = new URL('../../assets/models/vault-bronze.jpg',import.meta.url).href;
  const patina = new T.TextureLoader().load(path,undefined,undefined,
    error => console.error('Missing brass finish for the municipal vault',path,error));
  patina.wrapS = patina.wrapT = T.MirroredRepeatWrapping;
  patina.repeat.set(2,.66);
  patina.colorSpace = T.SRGBColorSpace;
  const brass = new T.MeshStandardMaterial({
    color:0xffe4c0, map:patina, metalness:.64, roughness:.39, emissive:0x241305,
    bumpMap:high ? patina : null, bumpScale:.004,
  });
  brass.color.multiplyScalar(1.44);
  const burnished = new T.MeshStandardMaterial({ color:0xfad68b, metalness:.69, roughness:.26, emissive:0x3b1a07 });
  const iron = new T.MeshStandardMaterial({ color:0x211d18, metalness:.64, roughness:.34 });
  const cherry = new T.MeshStandardMaterial({ color:0x572819, roughness:.71 });
  const cord = new T.MeshStandardMaterial({ color:0x8c1c10, roughness:.72 });
  const blue = new T.MeshStandardMaterial({ color:0x174454, roughness:.92 });
  const edge = new T.MeshStandardMaterial({ color:0xb69b72, roughness:.86 });
  const groupAt = item => {
    const group = new T.Group();
    group.name = item.object;
    group.position.set(item.x,.822,item.z);
    group.rotation.y = item.x < 0 ? HALF_PI : -HALF_PI;
    root.add(group);
    return group;
  };
  const [lantern, book, receipt] = evidence.map(groupAt);
  const wax = new T.MeshStandardMaterial({ color:0x92191a, roughness:.45 });
  const groove = new T.MeshStandardMaterial({ color:0x4b0b09, roughness:.64 });

  // Bake fixed fittings into a single geometry per surface and exhibit.
  const batches = new Map();
  function piece(parent, geometry, material, position = [0,0,0], rotation = [0,0,0]) {
    const parts = batches.get(parent) || new Map();
    batches.set(parent,parts);
    const list = parts.get(material) || [];
    parts.set(material,list);
    geometry.rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]);
    geometry.translate(position[0],position[1],position[2]);
    list.push(geometry);
  }
  function block(parent, material, w, h, d, x, y, z, radius = .003) {
    piece(parent,new RoundedBoxGeometry(w,h,d,1,radius),material,[x,y,z]);
  }
  function wire(parent, material, radius, points) {
    const line = new T.CatmullRomCurve3(points.map(([x,y,z]) => new T.Vector3(x,y,z)));
    piece(parent,new T.TubeGeometry(line,high?24:14,radius,high?8:6,false),material);
  }
  function page(parent, index, w, h, position, bend) {
    const geometry = new T.PlaneGeometry(w,h,72,16);
    const vertex = geometry.attributes.position;
    for (let i=0; i<vertex.count; i++) {
      vertex.setZ(i,bend(vertex.getX(i)/w,vertex.getY(i)/h));
    }
    geometry.computeVertexNormals();
    const map = stationery(index,high);
    const material = new T.MeshStandardMaterial({
      map, roughness:.88, metalness:0, side:T.DoubleSide,
      emissive:0xffffff, emissiveMap:map, emissiveIntensity:.17,
    });
    piece(parent,geometry,material,position);
  }

  // Contact shadows substitute for a shadow map in the two thousand lamp hall.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 96;
  const ctx = shade.getContext('2d');
  if (!ctx) throw new Error('Unable to prepare contact shadows');
  const falloff = ctx.createRadialGradient(48,48,0,48,48,48);
  falloff.addColorStop(0,'#080100fb');
  falloff.addColorStop(.51,'#070100ce');
  falloff.addColorStop(.78,'#0802004c');
  falloff.addColorStop(1,'#08020000');
  ctx.fillStyle = falloff;
  ctx.fillRect(0,0,96,96);
  const shadow = new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shade), transparent:true, depthWrite:false, toneMapped:false,
  });
  for (const [item, w] of [[lantern,.62],[book,1.24],[receipt,1.04]]) {
    piece(item,new T.PlaneGeometry(Number(w),.65),shadow,[0,0,0],[-HALF_PI,0,0]);
  }

  // A pre-issued casing. The intake filament is warm, but the central glass
  // tube is empty. A waxed cord ties the removable docket to the brass cage.
  const segments = high ? 56 : 32;
  function spin(profile, mat) {
    piece(lantern,new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)),segments),mat);
  }
  function ring(radius,y,material=burnished) {
    piece(lantern,new T.TorusGeometry(radius,.005,7,segments),material,[0,y,0],[HALF_PI,0,0]);
  }
  spin([[0,0],[.16,0],[.183,.012],[.185,.03],[.17,.043],[.17,.09],[.181,.108],[.175,.12],
    [.139,.146],[.1,.16],[.063,.169],[.052,.191],[.074,.196],[.074,.211],[0,.212]],brass);
  spin([[0,.544],[.123,.544],[.158,.56],[.175,.58],[.176,.595],[.14,.607],[.129,.643],
    [.123,.66],[.095,.665],[.074,.696],[.067,.737],[.079,.748],[0,.748]],brass);
  for (const [r,y] of [[.184,.022],[.17,.046],[.171,.091],[.174,.117],[.076,.201],[.175,.582],[.13,.644],[.079,.749]]) ring(r,y);
  ring(.165,.305,iron);
  ring(.162,.486,iron);
  for (let i=0; i<18; i++) {
    const angle = i * Math.PI / 9;
    piece(lantern,new T.SphereGeometry(.008,8,5),burnished,[.171*Math.sin(angle),.069,.171*Math.cos(angle)]);
    piece(lantern,new T.BoxGeometry(.018,.024,.008),iron,[.136*Math.sin(angle),.628,.136*Math.cos(angle)],[0,angle,0]);
  }
  for (const sign of [-1,1]) {
    wire(lantern,brass,.015,[[.128*sign,.117,0],[.19*sign,.189,0],[.195*sign,.506,0],[.15*sign,.582,0]]);
    for (const z of [-.118,.118]) {
      wire(lantern,iron,.005,[[.073*sign,.143,z*.66],[.111*sign,.277,z],[.094*sign,.564,z]]);
    }
    piece(lantern,new T.CylinderGeometry(.027,.027,.04,16),burnished,[.174*sign,.554,0],[0,0,HALF_PI]);
  }
  wire(lantern,iron,.009,[[-.186,.554,0],[-.181,.77,-.008],[-.128,.88,-.004],[0,.905,0],[.128,.88,-.004],[.181,.77,-.008],[.186,.554,0]]);
  piece(lantern,new T.CylinderGeometry(.017,.017,.134,16),cherry,[0,.904,0],[0,0,HALF_PI]);
  for (let j=-6; j<=6; j++) {
    piece(lantern,new T.TorusGeometry(.017,.0016,5,16),Math.abs(j)===6 ? brass : iron,[j*.0105,.904,0],[0,HALF_PI,0]);
  }
  const glass = new T.MeshPhysicalMaterial({
    color:0xfddc9e, emissive:0xe59038, emissiveIntensity:.38, roughness:.11, metalness:.25,
    transparent:true, opacity:.34, clearcoat:.83, clearcoatRoughness:.13, depthWrite:false, side:T.DoubleSide,
  });
  spin([[.067,.169],[.128,.179],[.148,.213],[.154,.28],[.148,.445],[.131,.54],[.128,.553]],glass);
  const filament = new T.MeshBasicMaterial({color:0xffd584,toneMapped:false});
  spin([[0,.21],[.052,.21],[.057,.23],[.046,.25],[.032,.266],[.011,.297],[0,.303]],filament);
  wire(lantern,cord,.003,[[.169,.545,.036],[.116,.512,.14],[.086,.432,.185],[.066,.411,.188]]);
  const tag = new T.Group();
  tag.position.set(.059,.34,.183);
  tag.rotation.z = -.095;
  lantern.add(tag);
  page(tag,0,.275,.165,[0,0,0],(x,y) => .008*x*x + .008*y);
  piece(tag,new T.TorusGeometry(.008,.003,6,18),brass,[0,.071,.005]);
  piece(tag,new T.CylinderGeometry(.021,.024,.009,22),wax,[.128,.073,.002],[HALF_PI,0,0]);
  piece(tag,new T.TorusGeometry(.019,.0028,7,24),wax,[.128,.073,.006]);
  // Compressed whorls left by the registrar's thumb.
  for (let j=0; j<7; j++) {
    const ridge = new T.TorusGeometry(.003+.00175*j,.00044,5,26,5.6).scale(.72,1,1);
    piece(tag,ridge,groove,[.128+j*.00045,.073,.0065],[0,0,.35+j*.09]);
  }
  const lamp = new T.PointLight(0xff9a35,.48,.87,2);
  lamp.position.set(0,.34,.025);
  lantern.add(lamp);

  // Raked wooden lecterns support the book and the single folded receipt.
  function stand(group, w, h) {
    block(group,cherry,w,.043,.43,0,.022,0,.012);
    block(group,brass,w+.006,.006,.432,0,.031,0);
    const frame = new T.Group();
    frame.position.set(0,.055,.123);
    frame.rotation.x = -.54;
    group.add(frame);
    block(frame,cherry,w-.045,h,.027,0,h/2,0);
    block(frame,brass,w-.016,.026,.108,0,.011,.045);
    for (const x of [-1,1]) {
      block(frame,brass,.024,h-.025,.005,x*(w/2-.044),h/2,.015);
      wire(group,iron,.009,[[x*w*.32,.042,-.161],[x*w*.32,.101,-.137],[x*w*.32,.28,-.005]]);
    }
    return frame;
  }
  const ledger = stand(book,.95,.586);
  block(ledger,blue,.873,.555,.037,0,.302,.029,.011);
  block(ledger,edge,.845,.526,.046,0,.303,.061,.009);
  for (let i=0; i<4; i++) block(ledger,cherry,.842,.002,.001,0,.052+i*.004,.082);
  page(ledger,1,.843,.524,[0,.305,.089],x => .022*Math.sin(Math.abs(x)*Math.PI*2) - .005*Math.exp(-85*Math.abs(x)));
  for (const x of [-1,1]) for (const y of [.061,.544]) {
    block(ledger,burnished,.036,.012,.011,x*.417,y,.094);
  }
  wire(ledger,cord,.005,[[-.004,.57,.09],[-.004,.39,.09],[-.003,.08,.092],[-.045,-.015,.129]]);

  const slip = stand(receipt,.735,.551);
  block(slip,iron,.659,.5,.021,0,.286,.022,.01);
  page(slip,2,.622,.405,[0,.275,.048],(x,y) => .018*Math.abs(Math.abs(x)-1/6) + .007*Math.cos(6*Math.PI*x) + .006*y);
  block(slip,brass,.207,.042,.031,0,.488,.052,.008);
  for (const x of [-.078,.078]) piece(slip,new T.CylinderGeometry(.009,.009,.01,10),iron,[x,.49,.071],[HALF_PI,0,0]);
  wire(slip,burnished,.005,[[-.031,.499,.061],[-.034,.54,.089],[.034,.54,.089],[.031,.499,.061]]);

  for (const [parent, materials] of batches) {
    for (const [material, pieces] of materials) {
      const flat = pieces.map(geometry => geometry.index ? geometry.toNonIndexed() : geometry);
      const merged = mergeGeometries(flat);
      if (!merged) throw new Error('Unable to assemble a vault exhibit');
      for (const geometry of new Set([...pieces,...flat])) geometry.dispose();
      const mesh = new T.Mesh(merged, material);
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
  scene.add(root);
  return {
    update(t) {
      const intensity = .455 + .025*Math.sin(t*4.1) + .018*Math.cos(t*8.9);
      // Pendulum pivots at the punched eyelet, with most of the paper's
      // weight below the thread. Reduced motion supplies a fixed time.
      const tilt = -.095 + .024*Math.sin(t*4.4)*Math.cos(t*.42);
      tag.rotation.z = tilt;
      tag.position.set(.066+.071*Math.sin(tilt),.411-.071*Math.cos(tilt),.183);
      lamp.intensity = intensity;
      glass.emissiveIntensity = intensity*.85;
    },
    dispose() {
      root.removeFromParent();
      const materials = new Set();
      root.traverse(object => {
        if (object instanceof T.Mesh) {
          object.geometry.dispose();
          materials.add(object.material);
        }
      });
      for (const mat of materials) {
        mat.map?.dispose();
        mat.dispose();
      }
      lamp.dispose();
    },
  };
}

const keyHint = key => '<kbd>' + key + '</kbd>';
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const angleTo = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
const smooth = t => t*t*(3-2*t);
const walkingView = (x,z) => ({ x, z, pitch:.065, yaw:0, fov:61, sx:0, sy:0 });

// Shift the film gate for reading, keeping the optical axis normal to each
// document. This preserves geometry and leaves room for a text transcription.
function readingView(item, aspect, compact, zoom) {
  const dy = 1.65-item.y;
  const span = Math.max(item.size[0]/((compact?.83:.4)*aspect), item.size[1]/(compact?.39:.67));
  const radius = span / (2*Math.tan(T.MathUtils.degToRad(26)));
  const depth = clamp(Math.sqrt(Math.max(0,radius*radius-dy*dy)),.92,4.08);
  const sign = Math.sign(item.x);
  const y = zoom ? item.close[0] : item.y;
  const lens = Math.max(
    (zoom ? item.close[1] : item.size[0]) / ((compact?.84:.405)*aspect),
    (zoom ? item.close[1]*.65 : item.size[1]) / (compact?.40:.675),
  );
  return {
    x:item.x-sign*depth,z:item.z,
    yaw:-sign*HALF_PI,pitch:-Math.atan2(1.65-y,depth),
    fov:clamp(T.MathUtils.radToDeg(2*Math.atan(lens/(2*Math.hypot(depth,1.65-y)))),17,68),
    sx:compact?0:.201,sy:compact?.209:0,
  };
}

export function createExploration(scene, { camera, renderer, quality, container, sound, onChoice, motion }) {
  const props = makeExhibits(scene,quality === 'high');
  const hud = document.createElement('div');
  const events = new AbortController();
  const { signal } = events;
  const held = new Set(), seen = new Set();
  const worldPoint = new T.Vector3(), pointer = new T.Vector2(), ray = new T.Raycaster();
  const floor = new T.Plane(new T.Vector3(0,1,0),0);
  const view = walkingView(0,6);
  let mode = 'walk', paused = false, closed = false, zoom = false;
  let active = -1, carried = 3, nearest = 0, stride = 0, lastLens = '';
  let trip = null, drag = null;
  let width = container.clientWidth, height = container.clientHeight;
  let compact = width/height <= 1.08;

  hud.className = 'vault-search';
  hud.setAttribute('aria-label','Municipal vault investigation');
  hud.dataset.mode = 'walk';
  hud.dataset.motion = motion ? 'full' : 'reduced';
  hud.innerHTML = `
    <div class="vault-field" aria-hidden="true"></div>
    <div class="vault-walk">
      <span class="vault-sight" aria-hidden="true"></span>
      <div class="vault-pins" aria-hidden="true">
        ${targets.map((item,i) => `<button class="vault-pin" tabindex="-1" data-go="${i}" title="${item.short}">
          <span class="vault-gem">${i===3 ? icon('arrow') : i+1}</span><span>${item.short}</span>
        </button>`).join('')}
      </div>
      <div class="vault-near" hidden></div>
      <div class="vault-dock">
        <div class="vault-status">
          <div class="eyebrow" role="status"></div>
          <h2>Find something to show Voss.</h2>
          <p class="vault-guide">${keyHint('WASD')} Walk <i></i> Drag to look <i></i> ${keyHint('E')} Inspect</p>
        </div>
        <nav aria-label="Go directly to a shelf or the office">
          ${targets.map((item,i)=>`<button class="vault-jump" data-go="${i}" aria-label="${i===3?'Go to the office':'Inspect '+item.short.toLowerCase()}" aria-keyshortcuts="${i+1}">
            ${keyHint(i+1)}<span>${item.short}</span>${i===3?icon('arrow'):''}
          </button>`).join('')}
        </nav>
      </div>
    </div>
    <div class="vault-progress" hidden></div>
    <section class="vault-panel" aria-labelledby="vault-heading" hidden></section>
    <button class="vault-lens" data-action="zoom" aria-keyshortcuts="Z" hidden></button>`;
  container.append(hud);
  const element = query => /** @type {HTMLElement} */ (hud.querySelector(query));
  const buttons = query => /** @type {HTMLButtonElement[]} */ (Array.from(hud.querySelectorAll(query)));
  const field = element('.vault-field');
  const pins = buttons('.vault-pin');
  const jumps = buttons('.vault-jump');
  const near = element('.vault-near');
  const panel = element('.vault-panel');
  const walk = element('.vault-walk');
  const progress = element('.vault-progress');
  const lens = element('.vault-lens');

  function setMode(next) {
    mode = next;
    hud.dataset.mode = next;
    walk.hidden = next !== 'walk';
    panel.hidden = !['inspect','exit'].includes(next);
    progress.hidden = next !== 'travel';
    lens.hidden = next !== 'inspect';
    if (next !== 'walk') resetInput();
    if (next === 'walk') {
      hud.querySelector('.vault-status .eyebrow').textContent = seen.size + ' / 3 inspected';
      hud.querySelector('.vault-status h2').textContent = carried < 3
        ? 'Carrying ' + evidence[carried].object
        : seen.size===3 ? 'Choose what to take to Voss.' : 'Find something to show Voss.';
      for (let i=0; i<3; i++) {
        for (const el of [pins[i],jumps[i]]) {
          el.classList.toggle('examined',seen.has(i));
          el.classList.toggle('carried',carried===i);
        }
      }
    }
  }

  function project(bob=0) {
    camera.position.set(view.x,1.65+bob,view.z);
    camera.rotation.set(view.pitch,view.yaw,0,'YXZ');
    const a = camera.aspect;
    const lensKey = [a,view.sx,view.sy,view.fov].join('/');
    if (lastLens !== lensKey) {
      lastLens = lensKey;
      camera.fov = view.fov;
      camera.setViewOffset(a,1,view.sx*a,view.sy,a,1);
    }
    camera.updateMatrixWorld();
    if (mode !== 'walk') return;

    let best = Infinity;
    for (let i=0; i<targets.length; i++) {
      const target = targets[i];
      const d = distance(view,target);
      const facing = -Math.sin(view.yaw)*(target.x-view.x)-Math.cos(view.yaw)*(target.z-view.z);
      const score = d + (facing < -.3 ? 6 : 0);
      if (score < best) { best = score; nearest = i; }
      worldPoint.set(target.x*.902,target.y+.073,target.z).project(camera);
      const pin = pins[i];
      pin.hidden = facing < 0 || Math.abs(worldPoint.x)>.93 || worldPoint.y>.71 || worldPoint.y<-.53 || (i===3 && d>11);
      if (pin.hidden) continue;
      pin.style.transform = 'translate3d(' + Math.round((worldPoint.x+1)*width*.5) + 'px,' +
        Math.round((1-worldPoint.y)*height*.5) + 'px,0) translate(-50%,-50%)';
      pin.classList.toggle('close',d<7.45);
    }
    near.hidden = best > 3.35;
    if (!near.hidden && near.dataset.for !== String(nearest)) {
      near.dataset.for = String(nearest);
      near.innerHTML = keyHint('E') + (nearest===3 ? 'Enter office' : 'Inspect ' + targets[nearest].short.toLowerCase());
    }
  }

  function finishTrip() {
    if (!trip) return;
    const { to, arrive } = trip;
    trip = null;
    Object.assign(view,to);
    arrive();
    project();
  }
  function ease(to, duration, arrive, travel = true) {
    if (travel) {
      setMode('travel');
      progress.textContent = active===3 ? 'Director Voss’s office' : active<0 ? 'Municipal vault' : evidence[active].shelf;
    }
    trip = { from:{...view}, to, time:0, duration, arrive };
    if (!motion) finishTrip();
  }
  function travel(dt) {
    const { from, to, duration } = trip;
    trip.time += dt;
    if (trip.time >= duration) { finishTrip(); return; }
    const t = trip.time/duration;
    const fraction = smooth(t);
    const aim = distance(from,to)>3 && to.sx+to.sy > 0 ? smooth(clamp((t-.48)/.52,0,1)) : fraction;
    for (const key of ['x','z']) view[key]=lerp(from[key],to[key],fraction);
    for (const key of ['pitch','fov','sx','sy']) view[key]=lerp(from[key],to[key],aim);
    view.yaw = from.yaw + angleTo(from.yaw,to.yaw)*aim;
  }

  function updateLens() {
    const label = zoom ? 'Full view' : 'Look closer';
    lens.innerHTML = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M6 10h8${zoom?'':'M10 6v8'}"/></svg>${label}`;
    lens.setAttribute('aria-pressed',String(zoom));
  }
  function magnify() {
    if (mode !== 'inspect') return;
    zoom = !zoom;
    sound.cue('hover');
    updateLens();
    ease(readingView(evidence[active],camera.aspect,compact,zoom),.38,()=>{},false);
  }
  function showDetails() {
    const item = evidence[active];
    const fresh = !seen.has(active);
    seen.add(active);
    setMode('inspect');
    sound.cue(fresh ? active===0 ? 'lantern' : 'reveal' : 'open');
    updateLens();
    panel.innerHTML = `
      <div class="eyebrow">${number(active)} &nbsp; / &nbsp; ${item.shelf}</div>
      <h2 id="vault-heading" tabindex="-1">${item.title}</h2>
      <div class="vault-imprint">${item.imprint}</div>
      <p>${item.text}</p><p>${item.detail}</p>
      <div class="vault-actions">
        <button data-action="take" class="vault-primary">${keyHint('E')}${item.take}${icon('arrow')}</button>
        <button data-action="back" class="vault-back">${icon('back')} Keep looking</button>
      </div>`;
    panel.scrollTop = 0;
    panel.querySelector('h2').focus({preventScroll:true});
  }

  function showOffice() {
    setMode('exit');
    sound.cue('door');
    panel.innerHTML = `
      <div class="eyebrow">Director Voss’s office</div>
      <h2 id="vault-heading" tabindex="-1">What will you show Voss?</h2>
      <p>${seen.size ? 'You can take one piece of evidence.' : 'You haven’t examined any of the shelves yet.'}</p>
      <div class="vault-evidence" role="group" aria-label="Evidence to carry">
        ${targets.map((item,i) => `<button data-select="${i}" data-ready="${seen.has(i)||i===3}" aria-pressed="${carried===i}">
          ${keyHint(i+1)}<span>${i===3?'Go empty-handed':seen.has(i)?evidence[i].object:'Inspect '+item.short.toLowerCase()}</span>
          ${seen.has(i)||i===3 ? icon('check') : icon('chevron')}
        </button>`).join('')}
      </div>
      <div class="vault-actions">
        <button data-action="commit" class="vault-primary">${keyHint('E')} Go to Voss ${icon('arrow')}</button>
        <button data-action="back" class="vault-back">${icon('back')} Keep looking</button>
      </div>`;
    panel.scrollTop = 0;
    panel.querySelector('h2').focus({preventScroll:true});
  }
  function visit(i) {
    if (paused || closed) return;
    active = i;
    zoom = false;
    const to = i === 3 ? { ...walkingView(0,-17.35), pitch:0, fov:54 }
      : readingView(evidence[i],camera.aspect,compact,false);
    sound.cue('select');
    ease(to,.46+Math.min(1.65,distance(view,to)*.095),i===3 ? showOffice : showDetails);
  }
  function select(i) {
    if (i!==3 && !seen.has(i)) { visit(i); return; }
    sound.cue('select');
    carried = i;
    for (const b of buttons('[data-select]')) {
      b.setAttribute('aria-pressed',String(Number(b.dataset.select)===i));
    }
  }
  function back() {
    const cancel = mode === 'travel';
    const prior = active;
    active = -1;
    zoom = false;
    sound.cue('close');
    const z = cancel ? view.z : prior===3 ? -15.2 : evidence[prior].z-1.12;
    ease(walkingView(0,z),.52,() => {
      setMode('walk');
      if (prior>=0) jumps[prior].focus({preventScroll:true});
    });
  }
  function interact() {
    if (paused || closed) return;
    if (mode === 'travel') finishTrip();
    else if (mode === 'walk') visit(nearest);
    else if (mode === 'inspect') {
      carried = active;
      visit(3);
    } else if (mode === 'exit') {
      closed = true;
      onChoice(targets[carried].id);
    }
  }

  // Keep the point of view in the central aisle, including when walking
  // diagonally against a shelf. Keyboard travel never depends on frame rate.
  function move(dt) {
    const pressed = key => held.has(key) ? 1 : 0;
    view.yaw += (pressed('arrowleft')-pressed('arrowright'))*dt*1.86;
    const forward = pressed('w')+pressed('arrowup')-pressed('s')-pressed('arrowdown');
    const side = pressed('d')-pressed('a');
    if (!forward && !side) return 0;
    const step = dt*2.87 / Math.hypot(forward,side);
    const dx = -Math.sin(view.yaw)*forward+Math.cos(view.yaw)*side;
    const dz = -Math.cos(view.yaw)*forward-Math.sin(view.yaw)*side;
    const x = clamp(view.x+dx*step,-1.35,1.35);
    const z = clamp(view.z+dz*step,-19,6);
    stride += Math.hypot(x-view.x,z-view.z);
    view.x = x;
    view.z = z;
    return motion ? Math.sin(stride*7.2)*.016 : 0;
  }

  function onKey(event) {
    if (paused || closed || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (key === 'escape' || key === 'backspace') {
      if (mode === 'walk') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) back();
    } else if (/^[1-4]$/.test(key)) {
      event.preventDefault();
      if (!event.repeat) {
        if (mode === 'exit') select(Number(key)-1);
        else visit(Number(key)-1);
      }
    } else if (key==='e' || ((key==='enter' || key===' ') && !event.target.closest?.('button'))) {
      event.preventDefault();
      if (!event.repeat) interact();
    } else if (key==='z' && mode==='inspect') {
      event.preventDefault();
      if (!event.repeat) magnify();
    } else if (mode==='walk' && ['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'].includes(key)) {
      event.preventDefault();
      held.add(key);
    }
  }

  function resetInput() {
    drag = null;
    held.clear();
    field.classList.remove('dragging');
  }
  window.addEventListener('keydown',onKey,{capture:true,signal});
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()),{signal});
  window.addEventListener('blur',resetInput,{signal});
  hud.addEventListener('click',event => {
    const button = /** @type {HTMLElement} */ (event.target).closest('button');
    if (!button || paused || closed) return;
    const {go,action,select:index} = button.dataset;
    if (go != null) visit(Number(go));
    else if (index != null) select(Number(index));
    else if (action==='back') back();
    else if (action==='zoom') magnify();
    else if (action==='take' || action==='commit') interact();
  },{signal});
  field.addEventListener('pointerdown',event => {
    if (closed || paused || !event.isPrimary || event.button!==0 || mode==='exit') return;
    field.setPointerCapture(event.pointerId);
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, pitch:view.pitch, yaw:view.yaw, moved:false };
  },{signal});
  field.addEventListener('pointermove',event => {
    if (paused || closed || drag?.id !== event.pointerId || mode!=='walk') return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<5) return;
    drag.moved = true;
    field.classList.add('dragging');
    view.yaw = drag.yaw-dx*2.8/Math.min(width,height);
    view.pitch = clamp(drag.pitch-dy*2.3/height,-1.1,1.07);
  },{signal});
  field.addEventListener('pointercancel',resetInput,{signal});
  field.addEventListener('pointerup',event => {
    if (paused || closed || drag?.id !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    field.classList.remove('dragging');
    if (moved) return;
    if (mode==='travel') { finishTrip(); return; }
    if (mode==='inspect') { magnify(); return; }
    if (mode!=='walk') return;
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)*2/bounds.width-1,1-(event.clientY-bounds.top)*2/bounds.height);
    ray.setFromCamera(pointer,camera);
    for (let i=0; i<targets.length; i++) {
      const item = targets[i];
      worldPoint.set(item.x,item.y,item.z);
      const radius = i===3 ? 1.4 : .6;
      if (ray.ray.distanceSqToPoint(worldPoint)<radius*radius) { visit(i); return; }
    }
    // Tap an uncovered piece of floor to walk there without a virtual stick.
    if (ray.ray.intersectPlane(floor,worldPoint)) {
      const x = clamp(worldPoint.x,-1.35,1.35), z = clamp(worldPoint.z,-19,6);
      const to = {...view,x,z};
      ease(to,.22+Math.min(1.46,distance(view,to)*.136),()=>setMode('walk'));
    }
  },{signal});

  setMode('walk');
  project();

  return {
    update(t,dt) {
      if (paused || closed) return;
      if (container.clientWidth!==width || container.clientHeight!==height) {
        width=container.clientWidth;
        height=container.clientHeight;
        compact=width/height<=1.08;
        if (mode==='inspect' || (mode==='travel' && active>=0 && active<3)) {
          const next=readingView(evidence[active],camera.aspect,compact,zoom);
          if (trip) trip.to=next;
          else Object.assign(view,next);
        }
      }
      props.update(motion ? t : 0);
      if (trip) travel(dt);
      project(mode==='walk' ? move(dt) : 0);
    },
    setPaused(value) {
      paused = value;
      resetInput();
    },
    dispose() {
      if (signal.aborted) return;
      closed = true;
      events.abort();
      hud.remove();
      camera.clearViewOffset();
      props.dispose();
    },
  };
}
