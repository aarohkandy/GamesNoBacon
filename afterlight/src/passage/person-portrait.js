import * as T from 'three';
import { points, quads, seams } from './person-topology.js';

// Character proportions in the source mesh's decimetre space. The orbits
// and temples stay fixed to keep the eyes fitted and the hairline intact.
const features = {
  Sil:  {jaw:-.012, chin:.01, cheek:.064, nose:-.08, bridge:.011, mouth:.06, corner:.051, tone:0xdfb297},
  Teo:  {jaw:.17, chin:-.031, cheek:.026, nose:.14, bridge:.066, mouth:.072, corner:.009, tone:0xe8b18e},
  Ines: {jaw:.087, chin:-.004, cheek:.085, nose:.28, bridge:-.059, mouth:.158, corner:-.008, tone:0xdbb098},
  Mara: {jaw:-.073, chin:.056, cheek:-.022, nose:-.122, bridge:-.031, mouth:-.04, corner:.029, tone:0xe4bca4},
};
const smooth = T.MathUtils.smoothstep;
const gaussian = (x,r) => Math.exp(-x*x/(r*r));

// Both the skin and each eyebrow fibre follow the same brow bone.
export function browDepth(x,y,teo) {
  return (teo ? .017 : .008)*gaussian(Math.abs(x)-.29,.24)*gaussian(y-7.445,.095);
}

// Preserve shared normals where the original UV islands split at the ears,
// lower lids and lips. Texture coordinates remain independent on each side.
function joinNormals(geometry) {
  geometry.computeVertexNormals();
  const n = geometry.attributes.normal;
  const a = new T.Vector3(), b = new T.Vector3();
  for (let i=0;i<seams.length;i+=2) {
    const p=seams[i], q=seams[i+1];
    a.fromBufferAttribute(n,p).add(b.fromBufferAttribute(n,q)).normalize();
    n.setXYZ(p,a.x,a.y,a.z);
    n.setXYZ(q,a.x,a.y,a.z);
  }
}

// Match the surface lighting to the two poses. In particular a moving
// lower lip must not keep reflecting the rim light at its closed angle.
function normalDelta(base,offset) {
  const posed=new T.BufferGeometry();
  posed.setIndex(base.index);
  const points=offset.map((d,i)=>d+base.attributes.position.array[i]);
  posed.setAttribute('position',new T.BufferAttribute(points,3));
  joinNormals(posed);
  const {normal}=posed.attributes;
  for(let i=0;i<normal.array.length;i++)normal.array[i]-=base.attributes.normal.array[i];
  return normal;
}

function faceShape(role) {
  const f = features[role];
  const teo = role==='Teo', ines = role==='Ines';
  const signed = new Int16Array(points.buffer);
  const n = points.length / 5;
  const pos = new Float32Array(n*3);
  const color = new Float32Array(n*3);
  const uv = new Float32Array(n*2);
  const blink = new Float32Array(n*3), speak = new Float32Array(n*3);

  for (let i=0;i<n;i++) {
    const x = signed[i*5]/10000, y = signed[i*5+1]/10000+7, z = signed[i*5+2]/10000;
    const u = points[i*5+3]/65535, v = points[i*5+4]/65535;
    const ax = Math.abs(x);
    const front = smooth(z,.64,1.29);
    const jaw = gaussian(y-6.45,.35)*smooth(z,.06,.95);
    const cheek = gaussian(y-7.025,.217)*smooth(ax,.23,.55)*smooth(z,.3,1);
    const bridge = gaussian(x,.135)*gaussian(y-6.96,.242)*front;
    const nose = gaussian(x,.182)*gaussian(y-6.87,.14)*front;
    const lips = gaussian(y-6.606,.17)*gaussian(x,.31)*front;
    const corner = gaussian(ax-.237,.147)*lips;
    const chin = gaussian(y-6.22,.26)*front;
    // The standing figure supplies the lower neck. Ease the skull base
    // inside that neck before it turns, below the mastoid behind each ear.
    const throat = (1-smooth(y,6.46,7.025))*(1-smooth(z,.35,1.012));

    // Jaw line, cheeks, nose and expression. Make each mouth asymmetric,
    // including the resting pose, to avoid mirroring the smile at the corners.
    const chinSides = gaussian(y-6.304,.2)*gaussian(ax-.26,.22)*front;
    const bridgeTilt = teo ? -.013*bridge : .005*nose;
    const sx = bridgeTilt + x*(1+f.jaw*jaw+f.cheek*cheek+f.nose*nose+f.mouth*lips
      +(teo ? .14 : .018)*chinSides)*(1-.54*throat);
    const sy = y+f.chin*chin+corner*(f.corner+.045*x)
      -(teo ? .055 : ines ? .034 : .007)*chinSides
      -(teo ? .24 : .067)*(y-6.61)*lips+(ines ? -.023*cheek : .009*cheek);
    const cheekPlane = gaussian(ax-.38,.19)*gaussian(y-7.028,.16)*front;
    const sz = z+f.bridge*bridge-(teo ? .082 : .048)*lips+(.66-z)*throat*.72
      +browDepth(x,y,teo)*front+.021*cheekPlane
      +(teo ? .081 : -.009)*chin+(ines ? .058 : .015)*cheek;
    pos[3*i]=.105*sx;
    pos[3*i+1]=.09+.1*(sy-7.28415);
    pos[3*i+2]=.105*(sz-.48)-.018;
    uv[2*i]=u;
    uv[2*i+1]=v;

    // The top lid travels down the cornea to meet the lower one. Leave
    // the upper crease attached and taper the movement at the tear ducts.
    const lid = smooth(z,1.295,1.378)*smooth(ax,.176,.25)*(1-smooth(ax,.386,.474));
    const center = 7.257+.042*(ax-.32)+.016*((ax-.31)/.13)**2;
    const move = (center-y)*(1-smooth(Math.abs(y-7.283),.055,.137));
    // Rest with the upper lid over the top of the iris. Adjust the
    // remaining travel so the blink still reaches the same closing line.
    const upper = smooth(y,7.277,7.312);
    const rest = lid*(.087+(ines ? .17 : teo ? .195 : .182)*upper);
    // Carry the folds around the sides of the iris too. Their shallower
    // depth means reusing the resting lid mask would leave two open slits.
    const shut = smooth(z,1.244,1.336)*smooth(ax,.14,.184)*(1-smooth(ax,.442,.494));
    pos[3*i+1]+=.1*move*rest;
    pos[3*i+2]+=.026*Math.abs(move)*rest;
    const seal=.00034*shut*(1-smooth(Math.abs(y-7.283),.049,.093));
    blink[3*i+1]=.1*move*(shut-rest)+(1-2*upper)*seal;
    blink[3*i+2]=.029*Math.abs(move)*(shut-rest);
    // The lower lip and jaw hinge together. Ease the cheek motion to
    // zero at the ear and the upper lip, retaining the folded mouth lining.
    const lower = 1-smooth(y,6.605,6.608);
    const opening = lower*smooth(z,.25,1.435)*(1-.75*smooth(ax,.081,.287)*lips);
    speak[3*i+1]=-.0082*opening-.0006*jaw;
    speak[3*i+2]=-.0026*opening;
    speak[3*i]=-.003*x*lips;

    const orbit = gaussian(ax-.318,.205)*front;
    const socket = orbit*gaussian(y-7.304,.13);
    const browShadow = orbit*gaussian(y-7.375,.076);
    const rim = lid*gaussian(y-7.328,.014);
    const fold = orbit*gaussian(y-7.173,.038);
    const nostril = gaussian(ax-.091,.049)*gaussian(y-6.835,.031)*smooth(z,1.48,1.58);
    const mouth = y<6.93 && v<.107 && z>.9 ? .14 : 1;
    const beard = teo ? jaw*smooth(z,.36,1.08)*(1-.79*lips) : 0;
    const eyeShade = .25*socket + .19*browShadow + .25*rim + (ines ? .14 : .07)*fold;
    const value = (.98-eyeShade-.46*nostril-.27*throat-.23*beard)*mouth;
    color[3*i]=value*(1-.14*beard);
    color[3*i+1]=value;
    color[3*i+2]=value*(1+.06*beard);
  }
  const triangles = new Uint16Array(quads.length*1.5);
  for (let i=0,j=0;i<quads.length;i+=4) {
    const a=quads[i], b=quads[i+1], c=quads[i+2], d=quads[i+3];
    triangles[j++]=a; triangles[j++]=b; triangles[j++]=c;
    triangles[j++]=a; triangles[j++]=c; triangles[j++]=d;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('color',new T.BufferAttribute(color,3));
  g.setIndex(new T.BufferAttribute(triangles,1));
  joinNormals(g);
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [new T.BufferAttribute(blink,3),new T.BufferAttribute(speak,3)];
  g.morphAttributes.normal = [normalDelta(g,blink),normalDelta(g,speak)];
  return g;
}

// The incisal edge becomes visible in open vowels. Six short crowns
// follow the arch behind the upper lip, batched into the body's skin.
export function incisors({profile,rig:{head}},role) {
  const f=features[role];
  for (const side of [-1,1]) {
    for (const [x,r] of [[.039,.038],[.11,.032],[.17,.027]]) {
      const corner=gaussian(.237-x,.147)*gaussian(x,.31);
      const y=.1*(6.58-7.28415+corner*(f.corner+.045*side*x))+1.585;
      const z=.105*(1.503-.48-2.94*x*x-(role==='Teo' ? .082 : .048)*gaussian(x,.31));
      const center=.105*x*side*(1+f.mouth);
      const radius=.105*r*(1+f.mouth);
      profile(head,0x928077,[[y,radius*.74,.0005,center,z,.61],
        [y+.0008,radius,.0008,center,z,1],[y+.0045,radius,.0009,center,z,.59],
        [y+.007,radius*.85,.0007,center,z-.0004,.4]],6,.67);
    }
  }
}

// One local relief atlas supplies red-channel height and green-channel
// roughness to every high-detail portrait, including reverse angles.
let surface;
const portraits = new Set();
function applyRelief(material) {
  material.bumpMap = surface;
  material.roughnessMap = surface;
  material.roughness = .96;
  material.bumpScale = .14;
  material.needsUpdate = true;
}
function addRelief(material) {
  portraits.add(material);
  if (!surface) {
    const url = new URL('../../assets/models/face-surface.jpg',import.meta.url);
    surface=new T.TextureLoader().load(url.href,loaded=>{
      if (surface===loaded) portraits.forEach(applyRelief);
    });
  } else if (surface.image) {
    applyRelief(material);
  }
}
function releaseRelief(material) {
  if (portraits.delete(material) && !portraits.size) {
    surface.dispose();
    surface=undefined;
  }
}

export function portrait(head,role,look,low) {
  const geometry = faceShape(role);
  const material = new T.MeshStandardMaterial({
    vertexColors:true, color:look.skin, roughness:.62, metalness:0,
  });
  const face = new T.Mesh(geometry,material);
  face.name = role+' • face';
  face.receiveShadow = true;
  head.add(face);
  let disposed = false;
  let map;
  // The same 3D face stays present while its local colour map decodes.
  // On texture failure the warm skin base and vertex shading remain.
  if (typeof document!=='undefined') {
    if (!low) addRelief(material);
    const url = new URL('../../assets/models/face-'+role.toLowerCase()+'.jpg',import.meta.url);
    map = new T.TextureLoader().load(url.href,texture=>{
      if (disposed) return;
      texture.colorSpace = T.SRGBColorSpace;
      material.map = texture;
      const tint = new T.Color(features[role].tone);
      material.color.setHex(look.skin);
      material.color.r /= tint.r;
      material.color.g /= tint.g;
      material.color.b /= tint.b;
      material.needsUpdate = true;
    },undefined,()=>{ /* The mesh remains usable without texture decoding. */ });
  }
  return {
    update(blink,speech) {
      face.morphTargetInfluences[0] = blink;
      face.morphTargetInfluences[1] = speech;
    },
    dispose() {
      disposed=true;
      face.removeFromParent();
      map?.dispose();
      releaseRelief(material);
      geometry.dispose();
      material.dispose();
    },
  };
}
