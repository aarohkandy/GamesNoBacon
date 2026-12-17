import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { metalMap, wheelFinish } from './wheel-finish.js';
import { vennScratches } from '../venn-scratches.js';
import { icon } from '../ui.js';

const { sin, cos, PI } = Math;
const { lerp, clamp } = T.MathUtils;
const TAU = 2 * PI;
const HALF = PI / 2;
const STROKE = 1.32 * PI;
const HEIGHT = 1.075;
const FACE = .387;
const GRIP = .358;
const LINES = [
  { id:'draw', name:'Vault', slug:'VAULT', color:0xc14325, spokes:6, serial:'B.W.  ·  05-17' },
  { id:'garden', name:'Spillway', slug:'SPILLWAY', color:0xd19b46, spokes:5, serial:'B.W.  ·  07-23' },
  { id:'wheel', name:'Tide wheel', slug:'TIDE WHEEL', color:0x4f9b96, spokes:8, serial:'B.W.  ·  02-04' },
];
const center = i => (i-1)*1.36;
const vector = ([x,y,z]) => new T.Vector3(x,y,z);
const up = new T.Vector3(0,1,0);
const forward = [HALF,0,0];

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// One pressure line can be primed. The ratchet holds between gestures, and
// the bypass unloads the previous branch whenever a different one is chosen.
export class ValveInterlock {
  selected = -1;
  stroke = 0;
  assisted = false;
  holding = false;
  committed = false;

  get ready() { return this.selected >= 0 && this.stroke === 1; }

  select(index) {
    if (this.committed || index === this.selected) return;
    if (!Number.isInteger(index) || index < -1 || index >= LINES.length) {
      throw new RangeError('Unknown manifold branch');
    }
    this.selected = index;
    this.stroke = 0;
    this.holding = this.assisted = false;
  }

  turn(radians) {
    if (this.selected < 0 || this.committed) return;
    this.stroke = clamp(this.stroke + radians / STROKE, 0, 1);
    if (this.ready) this.holding = this.assisted = false;
  }

  tick(dt) {
    if ((!this.assisted && !this.holding) || this.selected < 0 || this.committed) return;
    // Extra resistance at the two detents midway through the stroke.
    this.turn(dt * STROKE * (.78 - .2 * sin(this.stroke * 2 * PI) ** 2));
  }

  commit() {
    if (!this.ready || this.committed) return null;
    this.committed = true;
    return LINES[this.selected].id;
  }
}

export function rotationDelta(from, to) {
  return Math.atan2(sin(to-from), cos(to-from));
}

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw new Error('A canvas is needed to draw the pressure instruments.');
  draw(ctx,width,height);
  const texture = new T.CanvasTexture(canvas);
  texture.anisotropy=4;
  texture.colorSpace=T.SRGBColorSpace;
  return texture;
}

function dialArt(line, high) {
  const size=high?512:256;
  const random=seeded(931+line.spokes);
  return paint(size,size,(c,w)=>{
    c.scale(w/512,w/512);
    c.translate(256,256);
    const ivory=c.createRadialGradient(-27,-3,20,-14,-10,259);
    ivory.addColorStop(0,'#ffe9af');
    ivory.addColorStop(.72,'#dac284');
    ivory.addColorStop(.94,'#bc935f');
    ivory.addColorStop(1,'#513217');
    c.fillStyle=ivory;
    c.fillRect(-256,-256,512,512);
    for(let i=0;i<4600;i++) {
      c.fillStyle=i%4 ? '#61380d16' : '#ffe7a640';
      c.fillRect((random()-.5)*512,(random()-.5)*512,random()*4,random()*4);
    }
    c.lineWidth=2;
    c.strokeStyle='#433322';
    c.beginPath();c.arc(0,0,222,0,TAU);c.stroke();
    c.textAlign='center';
    c.textBaseline='middle';
    for(let i=0;i<=50;i++) {
      const theta=(-.72+1.44*i/50)*PI;
      const mark=i%5===0;
      c.save();
      c.rotate(theta);
      c.strokeStyle=i>=42?'#a3331e':'#322419';
      c.lineWidth=mark?5:2;
      c.beginPath();c.moveTo(0,-216);c.lineTo(0,mark?-177:-197);c.stroke();
      c.restore();
      if(mark){
        c.fillStyle=i>=42?'#902d15':'#231b10';
        c.font='bold 31px Georgia, serif';
        c.fillText(String(i/5),sin(theta)*150,-cos(theta)*150);
      }
    }
    c.lineWidth=9;
    c.strokeStyle='#94391e';
    c.beginPath();c.arc(0,0,226,.48*PI-HALF,.72*PI-HALF);c.stroke();
    c.font='bold 22px Georgia, serif';c.fillStyle='#413221';
    c.fillText('BAR',0,-78);
    c.font='bold 16px monospace';c.fillText(line.serial,0,169);
    c.font='13px monospace';c.fillText('BELLWEATHER',0,190);
    c.strokeStyle='#59432a';c.lineWidth=1.5;
    c.beginPath();c.moveTo(-52,-60);c.lineTo(52,-60);c.stroke();
    if(line.id==='wheel'){
      // Oda's carpenter's pencil, still visible on the wiped instrument.
      c.save();c.translate(-2,92);c.rotate(-.17);
      c.strokeStyle='#a6321e';c.lineWidth=3.3;c.lineCap='round';
      for(let n=0;n<2;n++){
        c.beginPath();c.ellipse(n,0,42-n*2,39+n*2,.19,-.3,6.32);c.stroke();
      }
      for(let i=0;i<8;i++){
        const a=i*TAU/8;
        c.beginPath();c.moveTo(0,0);c.lineTo(44*cos(a)+random()*3,40*sin(a));c.stroke();
      }
      c.beginPath();c.arc(0,0,7,0,TAU);c.stroke();
      c.restore();
    } else {
      c.fillStyle='#483421';c.font='bold 21px Georgia, serif';
      c.fillText('WORKS',0,94);
      c.lineWidth=2;c.beginPath();c.moveTo(-45,111);c.lineTo(45,111);c.stroke();
      c.beginPath();c.moveTo(-25,118);c.lineTo(25,118);c.stroke();
    }
  });
}

function nameArt(line, index) {
  const random=seeded(792+index);
  return paint(768,144,c=>{
    c.fillStyle='#142425';c.fillRect(0,0,768,144);
    c.strokeStyle='#bea779';c.lineWidth=3;c.strokeRect(8,8,752,128);
    c.beginPath();c.moveTo(176,14);c.lineTo(176,130);c.stroke();
    c.fillStyle='#f7cf8b';
    c.textAlign='center';c.textBaseline='middle';c.font='bold 74px Georgia,serif';
    c.fillText('0'+(index+1),106,73);
    c.fillStyle='#f1e4c3';c.font='bold 70px sans-serif';
    c.fillText(line.slug,450,75,484);
    for(let i=0;i<1900;i++){
      c.fillStyle=i%3?'#20160844':'#ffd68c29';
      c.fillRect(random()*768,random()*144,random()*6,random()*3);
    }
    for(let i=0;i<38;i++){
      const x=random()*768,y=random()*144;
      c.strokeStyle=i%2?'#0005':'#e1d49e4a';c.lineWidth=random()*1.8;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+random()*52,y+random()*13);c.stroke();
    }
  });
}

// Cast iron, painted handwheels and bronze all share the same fine relief.
// RGB of the linear map encode foundry grain, wet roughness and bare metal.
function foundry(high) {
  const size=high?384:192;
  const color=new Uint8Array(size*size*4);
  const relief=new Uint8Array(color.length);
  const random=seeded(139204);
  const noise=new Float32Array(size*size);
  for(let cells=6, weight=.5; cells<=size; cells*=2,weight*=.74) {
    const field=Float32Array.from({length:cells*cells},()=>random()-.5);
    for(let k=0;k<noise.length;k++){
      const u=k%size/size*cells,v=Math.floor(k/size)/size*cells;
      const a=Math.floor(u),b=Math.floor(v);
      const a2=(a+1)%cells,b2=(b+1)%cells;
      noise[k]+=weight*lerp(lerp(field[b*cells+a],field[b*cells+a2],u-a),
        lerp(field[b2*cells+a],field[b2*cells+a2],u-a),v-b);
    }
  }
  for(let i=0;i<noise.length;i++) {
    const k=4*i,grit=random()-.5;
    const wear=clamp((noise[i]+grit*.11+.055)*3.2,0,1);
    const chip=clamp((wear-.66)*3+grit*.66,0,1);
    const pit=random()<.045 ? random():0;
    color[k]=clamp(243-wear*85+grit*23-89*pit,12,255);
    color[k+1]=clamp(238-wear*106+grit*22-82*pit-chip*36,10,255);
    color[k+2]=clamp(229-wear*114+grit*20-93*pit-chip*43,8,255);
    color[k+3]=255;
    relief[k]=clamp(140+grit*27-chip*55-pit*78,0,255);
    relief[k+1]=clamp(122+wear*89+grit*23+chip*29,0,255);
    relief[k+2]=202+chip*48;
    relief[k+3]=255;
  }
  for(let i=0;i<390;i++){
    const x=random()*size,y=random()*size,angle=random()*TAU,length=random()**3*size*.16;
    for(let j=0;j<length;j++){
      const idx=((Math.floor(y+j*sin(angle)+size)%size)*size+Math.floor(x+j*cos(angle)+size)%size)*4;
      const scratch=Math.sin(j/length*PI);
      for(let c=0;c<3;c++) color[idx+c]=Math.min(255,color[idx+c]+scratch*43);
      relief[idx]=Math.max(0,relief[idx]-30*scratch);
      relief[idx+1]=Math.max(44,relief[idx+1]-75*scratch);
    }
  }
  const map=metalMap(color,size,size,true), wear=metalMap(relief,size,size);
  function cast(name,color,metalness,roughness) {
    return new T.MeshStandardMaterial({
      name,color,map,metalness,roughness,metalnessMap:wear,roughnessMap:wear,bumpMap:wear,
      bumpScale:high?.0041:.0028,
    });
  }
  return {
    iron:cast('Iron',0x48504f,.81,.84),
    enamel:cast('Oil paint',0x356065,.52,.74),
    steel:cast('Bright steel',0xc3c7b6,.94,.54),
    bronze:cast('Bell bronze',0xcd9553,.9,.7),
    dark:cast('Blackened iron',0x2b2927,.79,.72),
    copper:cast('Steam pipe',0xb86137,.86,.67),
    wheels:LINES.map(line=>cast(line.slug+' handwheel',line.color,.58,.69)),
    glass:new T.MeshPhysicalMaterial({
      name:'Gauge glass',color:0xb0c9c7,metalness:.09,roughness:.11,clearcoat:high?.54:0,
      opacity:.19,transparent:true,depthWrite:false,envMapIntensity:1.6,
    }),
  };
}

// Batch all fixed parts by material; only the rotors, needles and valve
// stems carry live transforms. Dimensions are in metres, with +Z forward.
function casting(group, high, build) {
  const bins=new Map();
  const n=high?36:20;
  function add(mat, geo, x=0, y=0, z=0, rotation=[0,0,0]) {
    if(typeof mat==='function')mat=mat(geo);
    const g=geo.index?geo.toNonIndexed():geo;
    if(g!==geo) geo.dispose();
    g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.rotateZ(rotation[2]);
    g.translate(x,y,z);
    if(!bins.has(mat))bins.set(mat,[]);
    bins.get(mat).push(g);
  }
  function box(m,x,y,z,w,h,d,bevel=.008) {
    add(m,bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d),x,y,z);
  }
  function rod(m,p,q,r,r2=r,sections=high?12:8) {
    const a=vector(p),b=vector(q),axis=b.clone().sub(a);
    const g=new T.CylinderGeometry(r2,r,axis.length(),sections);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
    a.lerp(b,.5);
    add(m,g,a.x,a.y,a.z);
  }
  function lathe(m,x,y,z,profile,rotation=forward,steps=n) {
    const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),steps);
    add(m,g,x,y,z,rotation);
  }
  function tube(m,points,r,segments=18) {
    const curve=new T.CatmullRomCurve3(points.map(vector));
    add(m,new T.TubeGeometry(curve,high?segments:Math.ceil(segments*.6),r,high?9:6));
  }
  function ring(m,x,y,z,r,t,rotation=[0,0,0],segments=n) {
    add(m,new T.TorusGeometry(r,t,high?9:6,segments),x,y,z,rotation);
  }
  function dome(m,x,y,z,r,h=r,d=r) {
    add(m,new T.SphereGeometry(1,high?14:10,high?9:6).scale(r,h,d),x,y,z);
  }
  build({add,box,rod,lathe,tube,ring,dome,n});
  for(const [material,parts] of bins){
    const geometry=mergeGeometries(parts);
    if(!geometry)throw new Error('Incompatible castings for '+material.name);
    for(const g of parts)g.dispose();
    const mesh=new T.Mesh(geometry,material);
    mesh.name=group.name+' / '+material.name;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}

function pedestal(m,high) {
  const body=new T.Group();
  body.name='Pressure chest';
  const {iron,enamel,steel,bronze,dark,copper,glass}=m;
  const h=HEIGHT;
  casting(body,high,({box,rod,lathe,tube,ring,dome,n})=>{
    // Cast foot, plinth and thick anchor bolts through the gallery floor.
    box(dark,0,.031,-.014,1.08,.062,.79,.025);
    box(enamel,0,.094,-.015,1.02,.092,.737,.032);
    box(iron,0,.161,-.045,.78,.07,.618,.023);
    for(const s of [-1,1]){
      for(const t of [-1,1]) {
        const x=s*.446,z=t*.277-.013;
        rod(dark,[x,.13,z],[x,.151,z],.045);
        rod(steel,[x,.15,z],[x,.192,z],.033,.033,6);
        rod(iron,[x,.192,z],[x,.202,z],.021);
      }
      // Splayed buttresses, with a bright rib along the front casting.
      rod(enamel,[.306*s,.15,-.04],[.22*s,.78,-.04],.104,.073,8);
      rod(iron,[.316*s,.17,.048],[.228*s,.804,.032],.027);
      rod(iron,[.304*s,.155,-.147],[.238*s,.8,-.124],.04);
    }
    // Rear outlet meets the hall pipe at z=-.75, y=.45.
    rod(iron,[0,.45,-.75],[0,.45,-.05],.13,.13,n);
    for(const z of [-.682,-.623,-.298]) {
      rod(dark,[0,.45,z-.025],[0,.45,z+.024],.188,.188,n);
      ring(bronze,0,.45,z+.023,.157,.009);
      for(let i=0;i<8;i++) {
        const a=i*TAU/8,x=.157*cos(a),y=.45+.157*sin(a);
        rod(steel,[x,y,z-.049],[x,y,z+.047],.016,.016,6);
      }
    }
    lathe(enamel,0,0,-.035,[[.18,.165],[.258,.186],[.272,.203],[.268,.243],[.222,.263],
      [.192,.335],[.196,.609],[.219,.671],[.248,.696],[.246,.76],[.212,.821],[.172,1.01]],[0,0,0]);
    for(const y of [.216,.273,.668,.747]) ring(y===.273?bronze:dark,0,y,-.035,y===.273?.216:.257,.014,forward);
    // Brass nameplate reclaimed from an older pump.
    box(iron,0,.477,.207,.846,.209,.076,.024);
    box(bronze,0,.479,.25,.814,.177,.033,.011);
    for(const s of [-1,1]){
      dome(steel,s*.376,.479,.27,.015,.015,.008);
      rod(dark,[s*.371,.474,.279],[s*.381,.484,.279],.002);
    }
    // Spool body and its flanged cover, with lit gaps between the ribs.
    dome(enamel,0,h,-.009,.355,.354,.251);
    lathe(iron,0,h,0,[[.01,-.262],[.249,-.261],[.301,-.242],[.311,-.173],[.311,-.106],
      [.342,-.093],[.352,-.066],[.349,-.046],[.321,-.025],[.321,.063],[.349,.068],
      [.361,.078],[.363,.112],[.349,.126],[.327,.134],[.308,.15],[.304,.176],[.295,.189],
      [.268,.197],[.255,.201],[.232,.21],[.205,.237],[.16,.251],[.119,.255],[.001,.255]]);
    ring(bronze,0,h,.123,.341,.008);
    ring(dark,0,h,.186,.29,.012);
    ring(steel,0,h,.212,.221,.005);
    for(let i=0;i<14;i++){
      const a=i*TAU/14,r=.319,x=r*cos(a),y=h+r*sin(a);
      rod(dark,[x,y,.126],[x,y,.149],.025);
      rod(steel,[x,y,.145],[x,y,.166],.019,.019,6);
      rod(iron,[x,y,.166],[x,y,.17],.011,.011,8);
    }
    lathe(bronze,0,h,0,[[.001,.23],[.149,.238],[.155,.251],[.154,.266],[.127,.275],
      [.106,.28],[.099,.306],[.079,.314],[.001,.314]]);
    ring(dark,0,h,.272,.119,.008);
    rod(steel,[0,h,.30],[0,h,.418],.058,.058,n);
    for(let i=0;i<7;i++) ring(dark,0,h,.315+i*.009,.058,.0028,[0,0,0],22);

    // The pressure takeoff runs around the chest to a working Bourdon dial.
    for(const s of [-1,1]){
      tube(copper,[[s*.16,.352,-.04],[s*.339,.401,-.05],[s*.402,.56,-.049],
        [s*.407,1.285,-.047],[s*.379,1.447,-.046],[s*.229,1.467,-.038],[s*.068,1.467,-.028]],.023);
      for(const y of [.645,.766,1.271]) rod(bronze,[s*.406,y-.023,-.048],[s*.406,y+.023,-.048],.036,.036,8);
      rod(dark,[s*.18,1.255,-.073],[s*.126,1.589,-.095],.037,.031);
    }
    rod(bronze,[0,1.32,0],[0,1.59,0],.044,.041);
    for(const y of [1.39,1.465,1.52]) rod(iron,[0,y-.025,0],[0,y+.025,0],.068,.068,6);
    const g=1.754;
    lathe(dark,0,g,0,[[.001,-.161],[.189,-.161],[.224,-.146],[.231,-.12],[.231,.046],
      [.247,.053],[.25,.072],[.249,.096],[.244,.102],[.217,.104],[.207,.085],[.206,.052],
      [.193,.038],[.001,.038]]);
    ring(bronze,0,g,.093,.231,.017,[0,0,0],high?64:36);
    ring(steel,0,g,.102,.213,.0045);
    lathe(glass,0,g,0,[[.209,.088],[.179,.099],[.127,.105],[.061,.11],[.0001,.112]],forward,high?56:32);
    for(let i=0;i<4;i++){
      const a=(i+.5)*TAU/4,x=.231*cos(a),y=g+.231*sin(a);
      dome(iron,x,y,.109,.01,.01,.005);
    }

    // Left inspection lamp, armored steam bypass and a spring-loaded latch.
    rod(iron,[-.364,1.313,-.078],[-.364,1.575,-.078],.041);
    rod(bronze,[-.365,1.548,-.08],[-.365,1.548,.092],.069,.069,n);
    ring(dark,-.365,1.548,.095,.061,.01);
    rod(iron,[.349,1.248,-.053],[.349,1.613,-.053],.044);
    for(const y of [1.338,1.562]) rod(bronze,[.349,y-.031,-.053],[.349,y+.031,-.053],.06,.06,8);
    rod(steel,[.349,1.595,-.053],[.349,1.689,-.053],.019);
    rod(iron,[.346,1.654,-.053],[.465,1.73,-.052],.016);
    dome(copper,.469,1.733,-.052,.032);
    tube(copper,[[.355,1.403,.003],[.457,1.405,.062],[.469,1.36,.088],[.466,.75,.096],
      [.423,.662,.12],[.258,.647,.12]],.013);
    box(dark,.43,.89,.135,.09,.474,.075,.018);
    rod(steel,[.43,.673,.177],[.43,1.149,.177],.022);
    for(const y of [.693,1.127]){
      rod(bronze,[.43,y-.027,.178],[.43,y+.027,.178],.047,.047,8);
      ring(dark,.43,y,.178,.047,.004,forward,18);
    }
  });
  return body;
}

function handWheel(m, index, high) {
  const line=LINES[index], paint=m.wheels[index];
  const twist=[.23,-.16,.035][index], marker=HALF+twist;
  const finish=wheelFinish(line,paint,high,marker+.54);
  const rotor=new T.Group();
  rotor.name=line.id+' rotor';
  rotor.position.set(0,HEIGHT,FACE);
  casting(rotor,high,({rod,lathe,tube,ring,dome,n})=>{
    // Cast spokes sweep gently back from the hub. Their shape and number
    // distinguish the three branches even without color.
    ring(finish.rim,0,0,0,GRIP,.034,[0,0,0],high?74:44);
    ring(finish.rim,0,0,-.014,GRIP-.008,.026,[0,0,0],high?74:44);
    const polar=(r,a,z)=>[r*cos(a),r*sin(a),z];
    for(let i=0;i<line.spokes;i++){
      const a=i*TAU/line.spokes+HALF;
      tube(finish.spoke(i),[polar(.055,a,-.012),polar(.13,a+twist*.23,-.02),polar(.237,a+twist*.92,-.024),
        polar(.316,a+twist,-.012),polar(GRIP,a+twist,0)],index===2?.014:.021,14);
      const [x,y]=polar(.337,a+twist,0);
      dome(paint,x,y,-.006,.026,.027,.023);
      if(index===1)rod(paint,polar(.139,a+twist*.23,-.022),polar(.324,a+twist+.22,-.008),.011);
    }
    lathe(finish.hub,0,0,0,[[.001,-.049],[.078,-.046],[.094,-.029],[.099,.024],
      [.091,.038],[.072,.041],[.059,.057],[.034,.059],[.001,.059]]);
    ring(m.bronze,0,0,.041,.074,.006);
    rod(m.steel,[0,0,.052],[0,0,.082],.045,.045,6);
    rod(m.dark,[0,0,.082],[0,0,.091],.028,.028,n);
    rod(m.steel,[-.014,-.006,.092],[.014,.006,.092],.002);
    // Brass witness marks and a spinner handle make the rotation readable.
    for(const offset of [-.041,0,.041]){
      const [x,y]=polar(GRIP,marker+offset,0);
      ring(m.bronze,x,y,0,.0345,.0038,[-HALF,0,marker+offset],16);
    }
    const [x,y]=polar(GRIP,marker+.54,0);
    rod(m.bronze,[x,y,-.015],[x,y,.128],.022,.019);
    lathe(finish.handle,x,y,0,[[.009,.044],[.027,.045],[.031,.052],[.032,.069],[.025,.134],
      [.035,.166],[.032,.179],[.019,.19],[.001,.192]],forward,20);
    ring(m.bronze,x,y,.054,.031,.004,[0,0,0],20);
    dome(m.steel,x,y,.19,.012,.012,.005);
  });
  return rotor;
}

function instrument(m, index, high) {
  const line=LINES[index];
  const assembly=new T.Group();
  assembly.name=line.id+' line';
  assembly.position.x=center(index);
  const wheel=handWheel(m,index,high);
  assembly.add(wheel);
  const gauge=new T.Mesh(new T.CircleGeometry(.206,high?64:40),new T.MeshStandardMaterial({
    name:'Fired enamel dial',map:dialArt(line,high),color:0xffedc3,emissive:0xffbd65,
    emissiveIntensity:.32,roughness:.61,
  }));
  gauge.material.emissiveMap=gauge.material.map;
  gauge.name=line.id+' gauge';
  gauge.position.set(0,1.754,.047);
  assembly.add(gauge);
  if(line.id==='wheel'){
    // Oda took this brass bezel back to work. The children signed it
    // just below the place where she drew the tide wheel in pencil.
    assembly.add(vennScratches((x,y,z)=>{
      const a=(x+.16*y)/.231, r=.231-y;
      // Half a millimetre of clearance across the faceted Low bezel.
      return [r*sin(a),1.754-r*cos(a),.0935+Math.sqrt(.017**2-y*y)+z];
    }));
  }
  const name=new T.Mesh(new T.PlaneGeometry(.798,.158),new T.MeshStandardMaterial({
    name:'Stove enamel label',map:nameArt(line,index),color:0xffefce,roughness:.49,emissive:0xffdb9f,emissiveIntensity:.33,
  }));
  name.material.emissiveMap=name.material.map;
  name.name=line.id+' plate';
  name.position.set(0,.479,.268);
  assembly.add(name);
  const needle=new T.Group();
  needle.name=line.id+' needle';
  needle.position.set(0,1.754,.064);
  casting(needle,high,({rod,dome})=>{
    rod(m.dark,[0,-.056,0],[0,.172,0],.008,.002,6);
    dome(m.bronze,0,0,.005,.019,.019,.008);
    dome(m.dark,0,0,.012,.009,.009,.003);
  });
  assembly.add(needle);
  const lamp=new T.Mesh(new T.SphereGeometry(.052,high?18:12,10),new T.MeshStandardMaterial({
    name:'Status lens',color:0x5f2b11,emissive:0xff8f35,roughness:.17,metalness:.26,
  }));
  lamp.scale.z=.63;
  lamp.position.set(-.365,1.548,.099);
  lamp.name=line.id+' lamp';
  assembly.add(lamp);
  const latch=new T.Group();
  latch.name=line.id+' interlock';
  latch.position.set(.43,1.025,.178);
  casting(latch,high,({box,rod})=>{
    rod(m.copper,[0,-.048,0],[0,.048,0],.046,.046,18);
    rod(m.bronze,[0,-.037,0],[0,-.021,0],.048,.048,18);
    box(m.iron,-.046,0,-.004,.128,.048,.087,.01);
    box(m.steel,-.104,0,-.003,.033,.062,.103,.006);
  });
  assembly.add(latch);
  return {assembly,wheel,needle,lamp,latch,gauge,name};
}

// A short puff of condensate leaves the bleed cock when the latch drops.
// Reuse one tiny point cloud across all three lines.
function makeBleedValve(group) {
  const pixels=new Uint8Array(32*32*4);
  for(let i=0;i<32*32;i++){
    const u=(i%32-15.5)/15.5,v=(Math.floor(i/32)-15.5)/15.5;
    const edge=Math.max(0,1-u*u-v*v);
    pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=255;
    pixels[i*4+3]=Math.round(255*edge*edge*edge);
  }
  const texture=new T.DataTexture(pixels,32,32);
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  const geometry=new T.BufferGeometry();
  const steam=new T.BufferAttribute(new Float32Array(18*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',steam);
  const material=new T.PointsMaterial({
    map:texture,color:0xffe2bc,size:.12,transparent:true,depthWrite:false,opacity:.16,
  });
  const mist=new T.Points(geometry,material);
  mist.name='Bleed valve condensate';
  mist.frustumCulled=false;
  mist.visible=false;
  group.add(mist);
  let age=1;
  return {
    release(index) {
      mist.position.set(center(index)+.469,1.754,-.052);
      age=0;
    },
    update(dt) {
      age+=dt*1.36;
      mist.visible=age<1;
      if(!mist.visible)return;
      for(let i=0;i<steam.count;i++){
        const phase=Math.max(0,age-i*.015);
        const swirl=3.82*i+phase*4.7;
        steam.setXYZ(i,(.18+.11*sin(swirl))*phase,(.38+.082*cos(i*2.3))*phase,.12*phase*cos(swirl));
      }
      material.size=.07+.18*age;
      material.opacity=.135*Math.min(1,age*9)*(1-age)**1.6;
      steam.needsUpdate=true;
    },
  };
}

export function createValveBank(quality) {
  const high=quality==='high';
  const group=new T.Group();
  group.name='South Sump manifold';
  const material=foundry(high);
  const bleed=makeBleedValve(group);
  const casting=pedestal(material,high);
  const stations=LINES.map((line,i)=>{
    const unit=instrument(material,i,high);
    unit.assembly.add(i===0 ? casting : casting.clone());
    group.add(unit.assembly);
    return unit;
  });
  let disposed=false;
  function dispose() {
    if(disposed)return;
    disposed=true;
    const geometries=new Set(), materials=new Set(), textures=new Set();
    group.traverse(child=>{
      if(!(child instanceof T.Mesh||child instanceof T.Points))return;
      geometries.add(child.geometry);
      materials.add(child.material);
    });
    for(const m of materials) {
      for(const field of ['map','roughnessMap','metalnessMap','bumpMap','emissiveMap']){
        if(m[field])textures.add(m[field]);
      }
      m.dispose();
    }
    geometries.forEach(g=>g.dispose());
    textures.forEach(t=>t.dispose());
    group.removeFromParent();
    group.clear();
  }
  return {group,stations,bleed,dispose};
}

// Place the selected wheel in the clear half of the frame. Portrait players
// look over the controls instead; the bottom of the screen holds the prompt.
export function manifoldView(aspect, index, orbit=0) {
  const portrait=aspect<1.14;
  const wide=index<0;
  const fov=wide && portrait ? Math.max(57,2*Math.atan(2.06/(6.05*aspect))*180/PI) : 57;
  const lens=Math.tan(fov*PI/360);
  if(wide){
    const z=Math.max(3,.41+2.06/(lens*aspect));
    return {fov,eye:[orbit*.51,1.7,z],look:[0,1.35,0]};
  }
  const x=center(index);
  if(portrait){
    const z=Math.max(2.13,.42+.59/(lens*aspect));
    return {fov,eye:[x+.08,1.51,z],look:[x,1.05-(z-.32)*.166,.13]};
  }
  return {fov,eye:[x+.14+orbit*.32,1.53,1.82],look:[x-Math.min(.53,aspect*.296),1.225,.12]};
}

function overlay() {
  const root=document.createElement('section');
  root.className='mf-ui';
  root.setAttribute('aria-label','South Sump manifold');
  root.innerHTML=`<div class="mf-overview">
      <h2>Choose a valve</h2>
      <p><span class="mf-keys">Click a wheel or press <kbd>1</kbd>, <kbd>2</kbd> or <kbd>3</kbd> to inspect its line.</span>
        <span class="mf-touch">Tap a wheel to inspect its line.</span></p>
    </div>
    <div class="mf-focus" hidden>
      <button class="mf-back" type="button"><span aria-hidden="true">←</span> All valves</button>
      <div aria-live="polite">
        <div class="mf-branch eyebrow"></div>
        <h2></h2>
        <p class="mf-cost"></p>
      </div>
      <div class="mf-meter" role="meter" aria-label="Pressure in bar" aria-valuemin="0" aria-valuemax="8" aria-valuenow="0">
        <div class="mf-measure"><span>Pressure</span><span class="mf-reading"></span></div>
        <div class="mf-rail"><i></i></div>
      </div>
      <p class="mf-guide" role="status"></p>
      <button class="mf-turn" type="button">Turn valve for me</button>
      <button class="action" data-send-pressure type="button" hidden disabled>Send pressure ${icon('arrow')}</button>
    </div>
    <nav class="mf-options" aria-label="Select a pressure line">
      ${LINES.map((line,i)=>`<button type="button" class="mf-option" data-line="${line.id}"
        aria-label="Inspect line ${i+1}, ${line.name}" aria-pressed="false" aria-keyshortcuts="${i+1}">
        <span>${i+1}</span><span>${line.name}</span></button>`).join('')}
    </nav>`;
  return root;
}

export function createManifold(scene, {renderer,camera,quality,motion,container,sound,onChoice,choices}) {
  const bank=createValveBank(quality);
  scene.add(bank.group);
  const canvas=renderer.domElement;
  const root=overlay();
  container.append(root);
  const part=name=>/** @type {HTMLElement} */ (root.querySelector('.mf-'+name));
  const focus=part('focus'),overview=part('overview'),turn=part('turn');
  const send=/** @type {HTMLButtonElement} */ (root.querySelector('[data-send-pressure]'));
  const buttons=[.../** @type {NodeListOf<HTMLButtonElement>} */ (root.querySelectorAll('.mf-option'))];
  const meter=part('meter'), reading=part('reading'), guide=part('guide');
  const events=new AbortController();
  const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:events.signal});
  const interlock=new ValveInterlock();
  const displayed=LINES.map(()=>0);
  const hitBoxes=LINES.map((_,i)=>new T.Box3(
    new T.Vector3(center(i)-.523,.15,-.23),new T.Vector3(center(i)+.523,2.035,.454)));
  const point=new T.Vector2(), hit=new T.Vector3(), ray=new T.Raycaster();
  const focusPoint=new T.Vector3(), target=new T.Vector3(), desired=new T.Vector3();
  const platePoint=new T.Vector3();
  const platePositions=LINES.map(()=>'');
  const touch=window.matchMedia?.('(pointer: coarse)').matches;
  let first=true, paused=false, disposed=false, hover=-1, grip=null, orbit=0;
  let lastState='', lastReading='', previousStop=0, discharge=0, outcome=null;

  function refresh() {
    const active=interlock.selected;
    const primed=interlock.ready;
    const state=[active,primed,interlock.assisted,interlock.committed].join('/');
    if(state!==lastState) {
      lastState=state;
      root.classList.toggle('mf-near',active>=0);
      root.classList.toggle('mf-ready',primed);
      root.classList.toggle('mf-open',interlock.committed);
      focus.hidden=active<0;
      overview.hidden=active>=0;
      buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===active)));
      if(active>=0) {
        const choice=choices.find(c=>c.id===LINES[active].id);
        part('branch').textContent='Line 0'+(active+1)+'  /  '+LINES[active].name;
        part('focus h2').textContent=choice.label;
        part('cost').textContent=choice.hint;
        guide.textContent=primed?'Valve primed. The other two lines are shut.'
          :interlock.assisted?'Turning the handwheel…':touch?'Drag the wheel clockwise to prime.'
          :'Drag clockwise or hold Space to prime.';
        const handOff=primed&&document.activeElement===turn;
        turn.hidden=primed;
        turn.textContent=interlock.assisted?'Stop turning':'Turn valve for me';
        send.hidden=!primed;
        send.disabled=!primed||interlock.committed;
        if(handOff)send.focus({preventScroll:true});
      }
    }
    const bar=(8*interlock.stroke).toFixed(1);
    if(bar!==lastReading) {
      reading.textContent=bar+' / 8 bar';
      meter.setAttribute('aria-valuenow',bar);
      meter.style.setProperty('--mf-pressure',String(interlock.stroke));
      lastReading=bar;
    }
  }

  function releaseGrip() {
    if(grip&&canvas.hasPointerCapture(grip.id))canvas.releasePointerCapture(grip.id);
    grip=null;
    interlock.holding=false;
    canvas.style.cursor='';
  }

  function lightLine(index) {
    if(index===hover)return;
    hover=index;
    buttons.forEach((button,i)=>button.classList.toggle('mf-hover',i===index));
  }

  function examine(index) {
    if(paused||disposed||outcome)return;
    // Enter must not click the previous line and vent the newly primed valve.
    if(index>=0)buttons[index].focus({preventScroll:true});
    if(interlock.selected===index)return;
    releaseGrip();
    sound.cue(index<0?'close':interlock.stroke>0?'brass':'open');
    interlock.select(index);
    previousStop=0;
    orbit=0;
    lightLine(-1);
    refresh();
  }

  function feedback() {
    const stop=Math.floor(interlock.stroke*6);
    if(stop!==previousStop){
      sound.cue(interlock.ready?'brass':'rotate');
      if(interlock.ready&&motion)bank.bleed.release(interlock.selected);
      previousStop=stop;
    }
    refresh();
  }

  function confirm() {
    if(paused||disposed||outcome||!interlock.ready)return;
    releaseGrip();
    outcome=interlock.commit();
    refresh();
    sound.cue('brass');
    sound.cue('reveal');
  }

  function probe(event) {
    const rect=canvas.getBoundingClientRect();
    point.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(point,camera);
    let distance=Infinity,index=-1;
    for(let i=0;i<hitBoxes.length;i++){
      if(!ray.ray.intersectBox(hitBoxes[i],hit))continue;
      const d=ray.ray.origin.distanceToSquared(hit);
      if(d<distance){distance=d;index=i;}
    }
    return index;
  }

  function wheelPoint(event) {
    // Intersect the actual front plane, including when the view is orbiting.
    const rect=canvas.getBoundingClientRect();
    point.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(point,camera);
    ray.ray.at((FACE-ray.ray.origin.z)/ray.ray.direction.z,hit);
    const x=hit.x-center(interlock.selected),y=HEIGHT-hit.y;
    return { angle:Math.atan2(y,x), radius:Math.hypot(x,y) };
  }

  listen(canvas,'pointerdown',event=>{
    if(paused||disposed||outcome||grip||event.button!==0)return;
    event.preventDefault();
    const index=probe(event);
    if(index<0)return;
    const p=wheelPoint(event);
    const turning=interlock.selected===index&&p.radius<.465;
    if(turning){
      interlock.assisted=false;
      canvas.style.cursor='grabbing';
      refresh();
    }
    grip={id:event.pointerId,index,turning,x:event.clientX,y:event.clientY,angle:p.angle,radius:p.radius,moved:false};
    canvas.setPointerCapture(event.pointerId);
  });
  listen(canvas,'pointermove',event=>{
    if(paused||disposed||outcome)return;
    if(grip){
      if(event.pointerId!==grip.id||!grip.turning)return;
      const p=wheelPoint(event);
      const dx=event.clientX-grip.x,dy=event.clientY-grip.y;
      if(!grip.moved&&Math.hypot(dx,dy)<3)return;
      const delta=p.radius<.075||grip.radius<.075
        ? (dx+dy)*.008 : rotationDelta(grip.angle,p.angle);
      interlock.turn(clamp(delta,-1.3,1.3));
      Object.assign(grip,{x:event.clientX,y:event.clientY,angle:p.angle,radius:p.radius,moved:true});
      feedback();
    }else{
      const index=probe(event);
      if(index!==hover&&index>=0)sound.cue('hover');
      lightLine(index);
      if(motion)orbit=clamp(point.x,-1,1);
      canvas.style.cursor=index<0?'default':index===interlock.selected?'grab':'pointer';
    }
  });
  listen(canvas,'pointerup',event=>{
    if(!grip||event.pointerId!==grip.id)return;
    const {index,turning,moved}=grip;
    releaseGrip();
    if(paused||disposed||outcome)return;
    if(turning&&!moved&&!interlock.ready){
      interlock.turn(STROKE/6+.00001);
      feedback();
    }else if(!turning&&probe(event)===index)examine(index);
  });
  listen(canvas,'pointercancel',releaseGrip);
  listen(canvas,'lostpointercapture',()=>{grip=null;canvas.style.cursor='';});
  listen(canvas,'pointerleave',()=>{if(!grip){lightLine(-1);orbit=0;}});
  listen(window,'blur',releaseGrip);
  listen(window,'keyup',event=>{if(event.code==='Space'||event.key===' ')interlock.holding=false;});
  buttons.forEach((button,index)=>{
    listen(button,'click',()=>examine(index));
    listen(button,'pointerenter',()=>lightLine(index));
    listen(button,'pointerleave',()=>lightLine(-1));
  });
  listen(part('back'),'click',()=>examine(-1));
  listen(turn,'click',()=>{
    if(paused||disposed||outcome||interlock.ready)return;
    interlock.assisted=!interlock.assisted;
    sound.cue('rotate');
    refresh();
  });
  listen(send,'click',confirm);

  function key(event) {
    if(paused||disposed||outcome||event.altKey||event.ctrlKey||event.metaKey)return;
    const index=interlock.selected;
    const button=event.target?.closest?.('button');
    if(/^[123]$/.test(event.key))examine(Number(event.key)-1);
    else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      const step=event.key==='ArrowLeft'?-1:1;
      if(!event.repeat)examine(index<0?(step<0?2:0):(index+step+3)%3);
    }else if(event.key==='Home')examine(-1);
    else if(index>=0&&(event.key===' '||event.code==='Space')){
      if(button&&button!==buttons[index])return;
      if(!interlock.ready){
        interlock.assisted=false;
        interlock.holding=true;
        refresh();
      }
    }else if(event.key==='Enter'&&interlock.ready){
      if(button&&button!==send&&button!==buttons[index])return;
      confirm();
    }
    else return;
    event.preventDefault();
  }

  // The wide view uses the actual enamel plates as keyboard and pointer
  // targets. Quantize subpixel camera sway so idle targets stay steady.
  function alignPlates() {
    for(const [i,unit] of bank.stations.entries()) {
      const button=buttons[i];
      const anchor=unit.name.position;
      platePoint.copy(anchor).add(unit.assembly.position).project(camera);
      const x=Math.round((1+platePoint.x)*500)/10;
      const y=Math.round((1-platePoint.y)*500)/10;
      platePoint.copy(anchor).add(unit.assembly.position);
      platePoint.x+=.405;
      const w=Math.round(((1+platePoint.project(camera).x)*50-x)*20)/10;
      const position=x+'/'+y+'/'+w;
      if(platePositions[i]===position)continue;
      platePositions[i]=position;
      button.style.setProperty('--mf-x',x+'%');
      button.style.setProperty('--mf-y',y+'%');
      button.style.setProperty('--mf-w',w+'%');
    }
  }

  function update(time,dt) {
    if(paused||disposed)return;
    interlock.tick(dt);
    feedback();
    bank.bleed.update(dt);
    const active=interlock.selected;
    const view=manifoldView(camera.aspect,active,orbit);
    const easing=!motion||first?1:1-Math.exp(-dt*7.8);
    const sway=motion&&!grip?Math.sin(time*.77)*.008:0;
    camera.position.lerp(desired.set(view.eye[0],view.eye[1]+sway,view.eye[2]),easing);
    focusPoint.lerp(target.set(view.look[0],view.look[1],view.look[2]),easing);
    camera.fov=lerp(camera.fov,view.fov,easing);
    camera.lookAt(focusPoint);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if(active<0)alignPlates();
    first=false;
    if(outcome)discharge+=dt;
    for(const [index,unit] of bank.stations.entries()){
      const selected=index===active;
      const value=selected?interlock.stroke:0;
      const lag=motion?1-Math.exp(-dt*(selected?24:9)):1;
      const p=displayed[index]=lerp(displayed[index],value,lag);
      const flowing=selected&&outcome?Math.min(1,discharge*3):0;
      const tremor=motion?sin(time*(6.1+index)+index)*.018+sin(time*12.3+index)*.006:0;
      unit.wheel.rotation.z=-p*STROKE-flowing*.07;
      unit.wheel.position.z=FACE+.036*p;
      unit.needle.rotation.z=.72*PI-p*.8*1.44*PI+tremor-flowing*.18;
      unit.latch.position.y=1.025-.222*p-.026*flowing;
      unit.lamp.material.emissive.set(selected&&interlock.ready?0x65f7ac:0xff8b26);
      unit.lamp.material.emissiveIntensity=selected?1.05+.91*p:hover===index?.9:.075;
      unit.gauge.material.emissiveIntensity=selected?.53:hover===index?.45:.28;
      unit.name.material.emissiveIntensity=selected?.71:hover===index?.64:.34;
    }
    if(outcome&&(!motion||discharge>=.46)){
      const result=outcome;
      outcome=null;
      paused=true;
      onChoice(result);
    }
  }

  function setPaused(value) {
    if(disposed||paused===value)return;
    paused=value;
    root.inert=value;
    if(value)releaseGrip();
  }
  function dispose() {
    if(disposed)return;
    disposed=true;
    releaseGrip();
    events.abort();
    root.remove();
    bank.dispose();
  }
  refresh();
  return {update,key,setPaused,dispose};
}
