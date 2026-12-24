import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { PI, cos, sin } = Math;
const { clamp, damp } = T.MathUtils;
const axis = PI / 2;
import { broadcastLines as lines } from '../story/channels.js';

function printed(w,h,draw) {
  const canvas = document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('Cannot engrave the broadcast instruments');
  pen.textAlign='center';
  pen.textBaseline='middle';
  draw(pen,w,h);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

// The two meters are calibrated to the same pivot, scale and sweep as the
// physical needles. Print all the markings once, never during a frame.
function dialArt(round) {
  return printed(640,round?640:320,(g,w,h) => {
    const paper = g.createRadialGradient(w*.5,h*.55,0,w*.5,h*.5,w*.56);
    paper.addColorStop(0,'#fff4c9');
    paper.addColorStop(.64,'#edc27e');
    paper.addColorStop(1,'#82502d');
    g.fillStyle=paper;
    g.fillRect(0,0,w,h);
    const x=w*.5, y=round?320:285, r=round?274:237;
    const max=round?2.26:.99;
    const count=round?60:40;
    for (let i=0;i<=count;i++) {
      const a=(2*i/count-1)*max;
      g.save();
      g.translate(x,y);
      g.rotate(a);
      g.fillStyle=(!round && i>=30) || (round && Math.abs(i-count/2)<4) ? '#ad2213' : '#2b1b11';
      const major=i%5===0;
      const weight=major?5:2;
      g.fillRect(-weight/2,-r,weight,major?32:16);
      if (i%10===0) {
        g.translate(0,-r+58);
        g.rotate(-a);
        g.font=round?'bold 30px Georgia, serif':'bold 29px Georgia, serif';
        g.fillText(round ? String(520+4*i) : ['−20','−10','−5','0','+3'][i/10],0,0);
      }
      g.restore();
    }
    g.fillStyle='#28180b';
    g.font='bold 32px Georgia, serif';
    g.fillText(round?'kHz':'V U',w*.5,round?561:215);
    if (!round) {
      g.strokeStyle='#832117';
      g.lineWidth=4;
      g.beginPath();
      g.arc(x,y,r+8,-axis+.48,-axis+.98);
      g.stroke();
    }
  });
}

function finishes(high) {
  const loader = new T.TextureLoader();
  function stock(name, x=1, y=1) {
    const url = new URL('../../assets/models/'+name+'.jpg',import.meta.url).href;
    const map = loader.load(url,undefined,undefined,error => console.error('Missing studio finish',url,error));
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    map.repeat.set(x,y);
    map.anisotropy=high?4:2;
    return map;
  }
  function worn(name,color,metalness,roughness,map=null,depth=.0019) {
    return new T.MeshStandardMaterial({
      name,color,metalness,roughness,map,bumpMap:high ? map : null,bumpScale:depth,
    });
  }
  function illuminated(name, color, map=null) {
    return new T.MeshBasicMaterial({name,color,map,toneMapped:false});
  }
  function label(text, color=0xffe2ab, font='bold 69px Georgia, serif', w=512) {
    const map = printed(w,112,(g,width,height) => {
      g.fillStyle='#fff';
      g.font=font;
      g.fillText(text,width*.5,height*.52,width*.93);
    });
    const material=illuminated(text,color,map);
    material.transparent=true;
    material.depthWrite=false;
    return material;
  }
  const brassMap=stock('boat-brass',1.5,.75);
  const walnut=stock('boat-lacquer',2,1);
  const brass=worn('Aged brass',0xffdda7,.67,.37,brassMap,.005);
  brass.color.multiplyScalar(1.45);
  brass.emissive.setRGB(.022,.012,.004);
  const gauze=printed(256,256,g=>{
    g.fillStyle='#0c1010';
    g.fillRect(0,0,256,256);
    for (let i=0; i<256; i+=8) {
      g.fillStyle='#4b493f';
      g.fillRect(i,0,2,256);
      g.fillStyle='#686258';
      g.fillRect(0,i,256,1);
    }
  });
  gauze.wrapS=gauze.wrapT=T.RepeatWrapping;
  gauze.repeat.set(2,3);
  const dark = worn('Radio cloth',0xbcb3a5,.42,.67,gauze,.001);
  const pool=printed(128,128,g=>{
    const ramp=g.createRadialGradient(64,64,0,64,64,64);
    ramp.addColorStop(0,'#ffffff');
    ramp.addColorStop(.31,'#ffffffcd');
    ramp.addColorStop(.79,'#ffffff33');
    ramp.addColorStop(1,'#ffffff00');
    g.fillStyle=ramp;
    g.fillRect(0,0,128,128);
  });
  const m={
    brass, dark, pool, label, worn, illuminated,
    gilt:worn('Polished edges',0xeabb71,.79,.22),
    steel:worn('Nickel',0xb5bbb9,.82,.33),
    wood:worn('Oiled walnut',0xd69f73,.09,.48,walnut,.004),
    base:worn('Dark mahogany',0xa26f52,.14,.45,walnut,.003),
    frame:worn('Petrol enamel',0x8eaca4,.39,.43,stock('boat-console',1.4,.8),.003),
    onyx:worn('Bakelite',0x191e20,.13,.32),
    rubber:worn('Plaited cord',0x171514,.06,.71),
    dial:illuminated('Tuning scale',0xffe1af,dialArt(true)),
    vu:illuminated('Monitor meter',0xffdda4,dialArt(false)),
    crystal:new T.MeshStandardMaterial({
      name:'Gauge glass', color:0xbccad2, metalness:.35, roughness:.13,
      transparent:true, opacity:.105, depthWrite:false,
    }),
    needle:illuminated('Needle',0x28140a),
    ruby:illuminated('Frequency cursor',0xa72110),
    cream:illuminated('Selector index',0xffe2ab),
    hot:illuminated('Lamp diffuser',0xffd992),
    amber:worn('Tea glass',0x774124,.39,.22),
  };
  return m;
}

// Group small parts by material in their parent's frame. Needles, levers,
// moving coils and the suspended capsule retain their own local pivots.
function workshop(root,high) {
  const bins=new Map();
  const cords=[];
  const sides=high?44:24;
  const v = ([x,y,z]) => new T.Vector3(x,y,z);
  function group(name, x=0, y=0, z=0, parent=root) {
    const obj=new T.Group();
    obj.name=name;
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function add(parent,mat,geometry,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const subset=bins.get(parent) || new Map();
    const parts=subset.get(mat) || [];
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    parts.push(geometry);
    subset.set(mat,parts);
    bins.set(parent,subset);
  }
  function box(parent,mat,p,w,h,d,r=0) {
    const geo=r ? new RoundedBoxGeometry(w,h,d,high?2:1,r) : new T.BoxGeometry(w,h,d);
    add(parent,mat,geo,p[0],p[1],p[2]);
  }
  function face(parent,mat,p,w,h,rx=0,ry=0,rz=0) {
    add(parent,mat,new T.PlaneGeometry(w,h),p[0],p[1],p[2],rx,ry,rz);
  }
  function post(parent,mat,p,r,h,front=false,n=sides) {
    add(parent,mat,new T.CylinderGeometry(r,r,h,n),p[0],p[1],p[2],front?axis:0);
  }
  function ring(parent,mat,p,r,width,front=false) {
    add(parent,mat,new T.TorusGeometry(r,width,high?9:6,sides),p[0],p[1],p[2],front?0:axis);
  }
  function wire(parent,mat,points,r,segments=points.length*4) {
    const curve=new T.CatmullRomCurve3(points.map(v));
    add(parent,mat,new T.TubeGeometry(curve,segments,r,high?9:6));
    if (parent===root && points.every(p=>p[1]<1)) {
      cords.push({points:curve.getPoints(segments), r});
    }
  }
  function rod(parent,mat,start,end,r,n=12) {
    const a=v(start), b=v(end), direction=b.clone().sub(a);
    const mid=a.clone().lerp(b,.5);
    const geo=new T.CylinderGeometry(r,r,direction.length(),n);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()));
    add(parent,mat,geo,mid.x,mid.y,mid.z);
  }
  function screw(parent,m,p,r=.006) {
    post(parent,m.gilt,p,r,.004,true,10);
    add(parent,m.onyx,new T.BoxGeometry(1.4*r,.0018,.001),p[0],p[1],p[2]+.0025,0,0,p[0]*31+p[1]*23);
  }
  function turned(parent,mat,p,profile) {
    const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides);
    add(parent,mat,geo,p[0],p[1],p[2]);
  }
  function finish() {
    for (const [parent,subset] of bins) {
      for (const [mat,parts] of subset) {
        const flat=parts.map(part=>part.index ? part.toNonIndexed() : part);
        const merged=mergeGeometries(flat);
        if (!merged) throw new Error('Invalid instrument geometry for '+mat.name);
        for (const part of new Set([...parts,...flat])) part.dispose();
        const mesh=new T.Mesh(merged,mat);
        mesh.name=mat.name;
        parent.add(mesh);
      }
    }
    bins.clear();
  }
  return { add, group, box, face, post, ring, wire, rod, turned, screw, finish, high, cords };
}

// Bake the contact patch once. The shallow viewing angle makes the front
// edge of the key bank, not the centre of its footprint, the darkest seam.
// The cords use their actual splines, including the low points of the helix.
function contactPrint(root,b) {
  const scale=b.high?850:460, width=2.48, depth=1.1;
  const map=printed(Math.round(width*scale),Math.round(depth*scale),(g,w,h)=>{
    g.translate(w/2,h/2);
    g.scale(scale,scale);
    g.fillStyle=g.strokeStyle='#080403';
    g.lineCap=g.lineJoin='round';
    function blur(spread,opacity) {
      for(let i=10;i>0;i--) {
        const ratio=i/10;
        g.lineWidth=2*spread*ratio;
        g.globalAlpha=opacity*(1.09-ratio);
        g.stroke();
      }
    }
    function foot(x,z,r,spread) {
      g.beginPath();
      g.arc(x,z,r,0,2*PI);
      blur(spread,.27);
      g.globalAlpha=.87;
      g.fill();
    }
    function slab(x,z,w,d,r,spread) {
      g.beginPath();
      g.roundRect(x-w/2,z-d/2,w,d,r);
      blur(spread,.28);
      g.globalAlpha=.93;
      g.fill();
    }
    slab(.087,-.078,1.212,.397,.018,.095);
    slab(.087,.228,1.15,.345,.014,.071);
    foot(-.965,-.025,.157,.076);
    foot(.943,-.132,.146,.068);
    foot(.97,.127,.061,.047);
    for(let i=0;i<3;i++) foot(-.641-i*.047,-.157,.024,.023);
    g.save();
    g.translate(.799,.308);
    g.rotate(.21);
    slab(0,0,.262,.349,.002,.011);
    g.restore();
    for (const {points,r} of b.cords) {
      g.beginPath();
      for (const [i,v] of points.entries()) {
        const height=Math.max(0,v.y-.84-r);
        const x=v.x-.31*height, z=v.z+.23*height;
        if (i===0) g.moveTo(x,z);
        else g.lineTo(x,z);
      }
      blur(3.2*r,.125);
      g.lineWidth=1.65*r;
      g.globalAlpha=.45;
      g.stroke();
    }
  });
  const mat=new T.MeshBasicMaterial({
    name:'Desk contact print',map,transparent:true,depthWrite:false,toneMapped:false,
  });
  b.face(root,mat,[0,.8406,0],width,depth,-axis);
}

function microphone(root,b,m) {
  // Double-parallelogram boom, tension spring, U-shaped yoke and a hanging
  // ribbon capsule. The cord flexes at a small loop above the pivot.
  const { group,box,face,post,ring,rod,wire,turned,screw }=b;
  const x=-.965,z=-.025;
  turned(root,m.brass,[x,.84,z],[[0,0],[.155,0],[.157,.012],[.139,.027],[.086,.042],[.052,.056],[.04,.104],[0,.104]]);
  ring(root,m.gilt,[x,.867,z],.127,.004);
  post(root,m.onyx,[x,1.192,z],.027,.55);
  for (const y of [.945,1.028,1.35,1.461]) post(root,m.gilt,[x,y,z],.033,.026);
  for (const dz of [-.014,.014]) {
    rod(root,m.brass,[x,1.43,z+dz],[-.779,1.884,.07+dz],.014);
    rod(root,m.brass,[-.779,1.884,.07+dz],[-.604,1.84,.129+dz],.014);
  }
  rod(root,m.steel,[x-.032,1.456,z],[-.833,1.865,.07],.007);
  for (const [px,py,pz] of [[x,1.43,z],[-.779,1.884,.07],[-.604,1.84,.129]]) {
    post(root,m.gilt,[px,py,pz],.037,.07,true);
    screw(root,m,[px,py,pz+.038],.014);
  }
  wire(root,m.rubber,[[-.902,.85,.023],[-1.005,1.2,-.06],[-.994,1.462,-.065],[-.864,1.805,.013],
    [-.78,1.922,.046],[-.565,1.889,.095],[-.553,1.735,.084],[-.604,1.691,.13]],.008);
  const suspended=group('Suspended microphone',-.604,1.84,.129);
  suspended.rotation.y=.31;
  post(suspended,m.onyx,[0,-.077,0],.017,.15);
  const spring=[];
  for (let i=0;i<=144;i++) {
    const a=i*Math.PI/6;
    spring.push([.023*cos(a),-.034-.113*i/144,.023*sin(a)]);
  }
  wire(suspended,m.gilt,spring,.0038,192);
  post(suspended,m.brass,[0,-.168,0],.03,.044);
  wire(suspended,m.brass,[[-.138,-.429,0],[-.138,-.253,0],[-.113,-.207,0],[0,-.194,0],
    [.113,-.207,0],[.138,-.253,0],[.138,-.429,0]],.014,48);
  for (const sign of [-1,1]) {
    rod(suspended,m.gilt,[sign*.103,-.429,0],[sign*.162,-.429,0],.033,24);
    rod(suspended,m.onyx,[sign*.157,-.429,0],[sign*.168,-.429,0],.017);
  }
  const shell=group('Ribbon capsule',0,-.43,0,suspended);
  shell.rotation.x=-.08;
  box(shell,m.brass,[0,0,0],.221,.341,.171,.069);
  box(shell,m.dark,[0,.004,.027],.209,.297,.137,.044);
  // Each grille rib curves into the shell, exposing woven cloth between ribs.
  for (let i=-5;i<=5;i++) {
    const y=i*.024, span=.106-Math.max(0,Math.abs(i)-3)*.005;
    wire(shell,m.brass,[[-span,y,.024],[-span*.94,y,.069],[-span*.72,y,.091],
      [0,y,.099],[span*.72,y,.091],[span*.94,y,.069],[span,y,.024]],.0066,24);
  }
  box(shell,m.gilt,[0,0,.103],.018,.258,.009,.004);
  box(shell,m.onyx,[0,-.026,.109],.069,.046,.009,.004);
  box(shell,m.gilt,[0,-.026,.115],.062,.039,.003);
  face(shell,m.label('BW',0x2b1c10,'bold 96px Georgia,serif',184),[0,-.026,.117],.054,.028);
  for (const sign of [-1,1]) {
    for(let i=-3;i<=3;i++) {
      const px=i*.019;
      wire(shell,m.onyx,[[px,sign*.149,.07],[px,sign*.168,.036],[px,sign*.169,-.037]],.004,10);
    }
  }
  return { suspended, shell };
}

function furnishings(root,b,m) {
  const {box,post,wire,rod,face,ring,turned,group,add}=b;
  box(root,m.wood,[0,.788,-.035],3.6,.104,1.23,.026);
  box(root,m.brass,[0,.765,-.035],3.602,.009,1.232,.004);
  box(root,m.base,[0,.49,-.33],3.28,.55,.065);
  for (const side of [-1,1]) {
    box(root,m.base,[side*1.339,.37,-.036],.71,.736,1.16,.018);
    for (let i=0;i<3;i++) {
      const y=.152+i*.225;
      box(root,m.wood,[side*1.339,y,.554],.664,.202,.04,.008);
      rod(root,m.brass,[side*1.339-.078,y,.593],[side*1.339+.078,y,.593],.015);
    }
  }
  // The brass reading lamp throws a pool across the operator's hand.
  const lamp=group('Reading lamp',.943,.84,-.132);
  turned(lamp,m.brass,[0,0,0],[[0,0],[.146,0],[.146,.012],[.139,.017],[.123,.023],
    [.114,.037],[.077,.043],[.049,.052],[.042,.066],[.036,.068],[0,.068]]);
  ring(lamp,m.gilt,[0,.019,0],.137,.004);
  post(lamp,m.gilt,[0,.272,0],.015,.441);
  post(lamp,m.brass,[0,.17,0],.024,.218);
  for (const y of [.083,.27,.435]) post(lamp,m.gilt,[0,y,0],.028,.018);
  wire(lamp,m.brass,[[0,.41,0],[0,.585,0],[-.044,.674,.017],[-.147,.687,.044],[-.194,.624,.051]],.014);
  const shade=group('Enamel shade',-.193,.622,.05,lamp);
  shade.rotation.z=-.2;
  turned(shade,m.frame,[0,0,0],[[.209,-.135],[.209,-.125],[.198,-.114],[.184,-.093],
    [.148,-.05],[.112,-.024],[.068,-.014],[.057,.008],[.033,.018],[0,.018]]);
  ring(shade,m.gilt,[0,-.132,0],.21,.006);
  post(shade,m.hot,[0,-.133,0],.203,.006);
  add(shade,m.hot,new T.SphereGeometry(.053,20,12),0,-.116,0);
  wire(shade,m.brass,[[.146,-.138,0],[.135,-.192,0],[.11,-.31,0]],.0017);
  add(shade,m.gilt,new T.SphereGeometry(.009,10,8),.11,-.31,0);
  const deskLight=new T.PointLight(0xffb968,1.35,2.35);
  deskLight.position.set(0,-.193,0);
  shade.add(deskLight);
  const diffuser=new T.Sprite(new T.SpriteMaterial({
    map:m.pool,color:0xffae48,transparent:true,depthWrite:false,opacity:.25,
    blending:T.AdditiveBlending,toneMapped:false,
  }));
  diffuser.scale.set(.72,.43,1);
  diffuser.position.set(0,-.16,.119);
  shade.add(diffuser);

  // A folded duplicate order, a pencil and the glass from the opening shot.
  const notice=group('The witness line',.799,.845,.308);
  notice.rotation.y=-.21;
  const paper=printed(512,672,g=>{
    g.fillStyle='#dfcfaa';
    g.fillRect(0,0,512,672);
    g.strokeStyle='#867452'; g.lineWidth=4; g.strokeRect(16,16,480,640);
    g.fillStyle='#35281d'; g.font='bold 32px Georgia, serif'; g.fillText('CITY ORDER',256,74);
    g.font='bold 25px monospace'; g.fillText('OUR STREET  /  SEA GATE',256,132);
    for (let i=0;i<10;i++) g.fillRect(58,180+i*24,376-(i%3)*37,4);
    g.fillStyle='#82514a'; g.font='italic 34px Georgia,serif'; g.fillText('Director Voss',303,463);
    g.fillRect(60,499,392,2);
    g.fillStyle='#46301e'; g.font='bold 22px monospace'; g.fillText('WITNESS',111,575);
    g.fillRect(178,585,250,2);
    g.fillStyle='#70432555';g.fillRect(256,0,2,672);
  });
  face(notice,m.worn('Dispatch',0xf6eadb,.01,.89,paper),[0,0,0],.262,.349,-axis);
  rod(notice,m.ruby,[.078,.007,-.111],[.112,.007,.089],.005,6);
  rod(notice,m.wood,[.112,.007,.089],[.114,.007,.102],.003,6);
  const cup=group('Cold tea',.97,.84,.127);
  turned(cup,m.amber,[0,0,0],[[0,0],[.061,0],[.064,.012],[.069,.122],[.069,.128],[.066,.127],[.064,.115],[.063,.085],[0,.085]]);
  post(cup,m.onyx,[0,.088,0],.064,.004);
  ring(cup,m.gilt,[0,.128,0],.068,.0018);
  rod(cup,m.steel,[.017,.089,0],[-.098,.238,-.026],.003);
  return deskLight;
}

function meters(radio,b,m) {
  const {group,box,post,face,ring,screw,add}=b;
  const pivots=[];
  for (const [i,x] of [-.336,.336].entries()) {
    const gauge=group('Level meter '+i,x,.343,.191,radio);
    box(gauge,m.gilt,[0,0,0],.295,.172,.022,.014);
    box(gauge,m.onyx,[0,0,.012],.284,.161,.021,.01);
    face(gauge,m.vu,[0,0,.024],.255,.127);
    const pivot=group('VU '+i,0,-.05,.026,gauge);
    box(pivot,m.needle,[0,.046,0],.0026,.092,.001);
    post(gauge,m.brass,[0,-.05,.028],.008,.004,true,12);
    for (const side of [-1,1]) screw(gauge,m,[side*.134,0,.023],.004);
    face(gauge,m.crystal,[0,0,.031],.256,.13);
    pivots.push(pivot);
  }

  const dial=group('Fine tuner',0,.315,.202,radio);
  post(dial,m.onyx,[0,0,0],.155,.056,true);
  ring(dial,m.brass,[0,0,.027],.146,.011,true);
  add(dial,m.dial,new T.CircleGeometry(.137,64),0,0,.029);
  ring(dial,m.gilt,[0,0,.03],.136,.003,true);
  const hand=group('Frequency pointer',0,0,.034,dial);
  box(hand,m.ruby,[0,.076,0],.004,.103,.003);
  add(dial,m.crystal,new T.CircleGeometry(.135,48),0,0,.036);
  const knob=group('Tuning knob',0,0,.052,dial);
  post(knob,m.onyx,[0,0,0],.069,.04,true);
  post(knob,m.brass,[0,0,.024],.058,.012,true);
  ring(knob,m.gilt,[0,0,.031],.051,.0028,true);
  post(knob,m.onyx,[0,0,.033],.044,.009,true);
  box(knob,m.cream,[0,.031,.038],.004,.021,.002);
  const count=b.high?44:26;
  for (let i=0;i<count;i++) {
    const a=i*2*PI/count;
    post(knob,m.onyx,[.069*cos(a),.069*sin(a),0],.0036,.034,true,6);
  }
  return {pivots,hand,knob};
}

function instrument(root,b,m) {
  const {box,face,post,ring,group,screw,wire,rod}=b;
  // The cabinet's local origin is its foot, directly behind the selector bank.
  const radio=group('Bellweather central exchange',.087,.841,-.078);
  box(radio,m.base,[0,.254,0],1.177,.493,.374,.038);
  box(radio,m.brass,[0,.255,.171],1.147,.478,.037,.027);
  box(radio,m.frame,[0,.253,.183],1.116,.456,.021,.017);
  for (const s of [-1,1]) {
    box(radio,m.wood,[s*.584,.25,0],.049,.506,.398,.018);
    box(radio,m.gilt,[s*.576,.25,.197],.009,.468,.004);
    for (const y of [.059,.45]) screw(radio,m,[s*.526,y,.195],.009);
    for (const y of [.093,.114,.135]) box(radio,m.gilt,[s*.411,y,.196],.23,.003,.003);
    for (const y of [.442,.453]) box(radio,m.gilt,[s*.33,y,.196],.342,.003,.003);
  }
  const dials=meters(radio,b,m);
  // Two knurled rotary selectors sit beneath the meters.
  const selectors=[];
  for (const sign of [-1,1]) {
    const x=sign*.348;
    const knob=group(sign<0?'Line selector':'Replay dial',x,.192,.226,radio);
    ring(radio,m.brass,[x,.192,.199],.056,.006,true);
    post(knob,m.onyx,[0,0,0],.047,.054,true);
    post(knob,m.gilt,[0,0,.027],.041,.005,true);
    post(knob,m.onyx,[0,0,.032],.038,.008,true);
    box(knob,m.cream,[0,.027,.037],.004,.017,.002);
    for(let i=0;i<18;i++) {
      const a=2*PI*i/18;
      post(knob,m.onyx,[.046*cos(a),.046*sin(a),0],.004,.043,true,6);
    }
    selectors.push(knob);
    const label=sign<0 ? 'SELECT' : 'REPLAY';
    face(radio,m.label(label,0xffd397,'bold 73px monospace',320),[sign*.459,.193,.195],.104,.036);
  }
  // The pilot box lives on top of the radio. Its opal glass only burns red
  // after the operator deliberately closes the transmit relay.
  const pilot=group('Broadcast lamp',0,.562,-.003,radio);
  for (const s of [-1,1]) post(pilot,m.brass,[s*.114,-.057,0],.016,.063);
  box(pilot,m.onyx,[0,0,0],.357,.112,.098,.019);
  box(pilot,m.brass,[0,0,.04],.342,.104,.027,.011);
  const glass=m.illuminated('On air glass',0x380c08);
  const print=m.label('ON  AIR',0x844431,'bold 88px Georgia, serif',424);
  box(pilot,glass,[0,0,.05],.314,.081,.013,.009);
  face(pilot,print,[0,0,.058],.281,.076);
  for (const sign of [-1,1]) screw(pilot,m,[sign*.166,0,.053],.005);
  const glow=new T.PointLight(0xff2607,0,.64);
  glow.position.set(0,.08,.122);
  pilot.add(glow);

  const deck=group('Switching bank',0,.104,.346,radio);
  deck.rotation.x=-.777;
  box(radio,m.base,[0,.045,.306],1.15,.092,.344,.016);
  box(deck,m.brass,[0,0,-.058],1.142,.217,.109,.016);
  box(deck,m.frame,[0,0,-.01],1.122,.201,.025,.008);
  const buttons=[];
  const keyCenters=[-.417,-.171,.075];
  const spill=new T.PointLight(0xff4316,0,.39,2);
  spill.name='Selected circuit spill';
  deck.add(spill);
  for (const [i,x] of keyCenters.entries()) {
    const channel=lines[i];
    const key=group('Monitor '+channel.id,x,0,.009,deck);
    const cap=m.worn(channel.id+' key',channel.color,.19,.31);
    cap.emissive.setHex(channel.light);
    cap.emissiveIntensity=.025;
    box(deck,m.onyx,[x,0,.001],.224,.155,.02,.012);
    box(key,cap,[0,0,.019],.207,.134,.034,.013);
    const mark=m.label((i+1)+'  '+channel.key,0xfff1c7,'bold 75px Georgia, serif',340);
    face(key,mark,[0,-.011,.037],.183,.068);
    const bulb=m.illuminated(channel.id+' pilot',channel.light);
    post(key,m.gilt,[0,.041,.037],.013,.005,true,14);
    post(key,bulb,[0,.041,.04],.009,.003,true,14);
    buttons.push({key,cap,bulb});
    // Heavy coloured patch cords, with nickel couplers and sagging loops.
    const cable=m.worn(channel.id+' cable',channel.color,.08,.64);
    const px=-.641-i*.047;
    post(root,m.brass,[px,.852,-.157],.025,.021);
    post(root,m.onyx,[px,.874,-.157],.018,.036);
    post(root,m.steel,[px,.894,-.157],.014,.011);
    const bend=-.61-i*.067;
    const socketZ=.194+i*.061;
    rod(root,m.brass,[-.485,.869,socketZ],[-.507,.869,socketZ],.018);
    rod(root,m.onyx,[-.507,.869,socketZ],[-.533,.869,socketZ],.012);
    wire(root,cable,[[px,.897,-.157],[px-.02,.951,-.095],[bend,.873,.048],
      [bend-.008,.85,.111+i*.042],[bend+.013,.8485,.174+i*.055],
      [-.571,.851,socketZ+.011],[-.548,.862,socketZ],[-.526,.869,socketZ]],.0079,44);
  }

  for (const x of [-.544,.538]) for (const y of [-.08,.08]) screw(deck,m,[x,y,.004]);
  const lever=group('Transmit relay',.379,-.004,.006,deck);
  box(deck,m.onyx,[.379,0,0],.253,.164,.017,.009);
  for (const sign of [-1,1]) {
    const x=.379+sign*.125;
    rod(deck,m.gilt,[x,-.071,.014],[x,.071,.014],.008);
    wire(deck,m.brass,[[x,-.069,.005],[x,-.063,.052],[x,.066,.052],[x,.072,.004]],.007);
  }
  const paddle=m.worn('Caution paddle',0xc48b48,.53,.34);
  box(lever,paddle,[0,0,.032],.215,.135,.035,.009);
  face(lever,m.label('SEND',0x25130a,'bold 88px Georgia,serif',275),[0,0,.051],.162,.075);
  const guard=group('Relay safety',.379,.084,.044,deck);
  rod(guard,m.gilt,[-.125,0,0],[.125,0,0],.009);
  for (const sign of [-1,1]) {
    rod(guard,m.onyx,[sign*.106,0,0],[sign*.106,-.142,.021],.006);
  }
  rod(guard,m.onyx,[-.106,-.142,.021],[.106,-.142,.021],.007);

  // A cloth-bound spring lead runs from the mic foot to a front panel jack.
  // Sweep the helix normal to a curved centreline so each turn rests on wood.
  const coil=[];
  const turns = b.high ? 25 : 17;
  for(let i=0;i<=turns*10;i++) {
    const a=i/10*PI*2-axis, t=i/(turns*10);
    const dx=.23+.348*t, dz=.42-.27*t;
    const normal=.019*cos(a)/Math.hypot(dx,dz);
    coil.push([-.959+.23*t+.174*t*t-normal*dz,.865+.019*sin(a),
      .167+.42*t-.135*t*t+normal*dx]);
  }
  post(root,m.gilt,[-.969,.855,.122],.016,.023,true);
  wire(root,m.rubber,[[-.969,.855,.128],[-.968,.852,.147],coil[0]],.006);
  wire(root,m.rubber,coil,.0055,coil.length);
  const jack=group('Microphone input',-.383,.885,.4);
  post(jack,m.onyx,[0,0,0],.032,.007,true);
  post(jack,m.brass,[0,0,.006],.027,.013,true,8);
  ring(jack,m.gilt,[0,0,.013],.021,.003,true);
  post(jack,m.steel,[0,0,.02],.014,.019,true);
  post(jack,m.onyx,[0,0,.042],.013,.031,true);
  for(let i=0;i<4;i++) ring(jack,m.rubber,[0,0,.03+.008*i],.013,.0023,true);
  wire(root,m.rubber,[coil.at(-1),[-.503,.847,.47],[-.433,.853,.491],
    [-.392,.871,.488],[-.383,.884,.467],[-.383,.885,.451]],.0067);
  return { ...dials, selectors, buttons, glass, print, glow, lever, guard, paddle, spill };
}

function buildDesk(scene,high) {
  const root=new T.Group();
  root.name='Municipal radio desk';
  const b=workshop(root,high), material=finishes(high);
  const lamp=furnishings(root,b,material);
  const mic=microphone(root,b,material);
  const radio=instrument(root,b,material);
  contactPrint(root,b);
  const rim=new T.PointLight(0xffd5a4,1.04,2.66,2);
  rim.position.set(-.47,1.83,.653);
  root.add(rim);
  b.finish();
  scene.add(root);
  root.updateMatrixWorld();
  return {
    ...radio, mic, lamp,
    dispose() {
      const materials=new Set(), textures=new Set();
      root.removeFromParent();
      root.traverse(part=>{
        if (part instanceof T.Mesh) part.geometry.dispose();
        if (part instanceof T.Mesh || part instanceof T.Sprite) materials.add(part.material);
        if (part instanceof T.Light) part.dispose();
      });
      for (const mat of materials) {
        if (mat.map) textures.add(mat.map);
        if (mat.bumpMap) textures.add(mat.bumpMap);
        mat.dispose();
      }
      for (const texture of textures) texture.dispose();
      root.clear();
    },
  };
}

const button = (attr,name,key='') => `<button class="broadcast-contact" ${attr}
  aria-label="${name}" title="${name}" ${key?'aria-keyshortcuts="'+key+'"':''}></button>`;
const kbd = key => '<kbd>'+key+'</kbd>';

// Keys and hit areas are attached to the moving physical parts, including
// while the operator leans towards the glass to read a faint signal.
export function createBroadcast(scene,{camera,container,sound,quality,motion,onChoice,onVoice,choices}) {
  const routes = lines.map(line => choices.find(choice=>choice.id===line.id));
  if (routes.some(route=>!route)) throw new Error('The tower needs city, calls and gates circuits');
  const set=buildDesk(scene,quality==='high');
  const ui=document.createElement('section');
  const events=new AbortController();
  const {signal}=events;
  ui.className='broadcast-desk';
  ui.setAttribute('aria-label','Broadcast desk');
  ui.innerHTML=`
    ${lines.map((line,i)=>button('data-line="'+line.id+'"','Monitor '+line.id+' line · '+line.name,String(i+1))).join('')}
    ${button('data-cycle','Change line')}
    ${button('data-replay','Replay transmission','R')}
    ${button('data-tune','Adjust the tuning dial','ArrowLeft ArrowRight')}
    ${button('data-transmit','Lift the transmit guard','E')}
    ${button('data-mic','Speak into the microphone')}
    <div class="broadcast-caption" role="status" aria-live="polite" aria-atomic="true"></div>
    <div class="broadcast-hints"></div>
    <button class="broadcast-cancel" hidden>Keep listening</button>`;
  container.append(ui);
  const el=selector=>/** @type {HTMLElement} */ (ui.querySelector(selector));
  const caps=el('.broadcast-caption');
  const hints=el('.broadcast-hints');
  const tune=el('[data-tune]');
  const transmit=el('[data-transmit]');
  const cancel=el('.broadcast-cancel');
  const channelKeys=lines.map(line=>el('[data-line="'+line.id+'"]'));
  /** @type {[HTMLElement, T.Object3D, number, number, number][]} */
  const anchors=[
    [tune,set.knob,.214,.211,.043],
    [transmit,set.lever,.222,.147,.053],
    [el('[data-cycle]'),set.selectors[0],.123,.106,.034],
    [el('[data-replay]'),set.selectors[1],.123,.106,.034],
    [el('[data-mic]'),set.mic.shell,.192,.285,.096],
  ];
  set.buttons.forEach((part,i)=>anchors.push([channelKeys[i],part.key,.204,.133,.04]));
  const center=new T.Vector3();
  const target=new T.Vector3();
  const hot=new T.Color();
  let paused=false,disposed=false,finished=false,stage='idle';
  let selected=-1,hovered=-1,drag=null,offset=0,phase=0,liveTime=0;
  let lean=0,turn=0,glow=0,level=0,spun=0;
  const mobile=matchMedia('(pointer: coarse)').matches;
  const tuned = () => Math.abs(offset)<=1;
  const frequency = () => selected<0 ? 640 : lines[selected].frequency+offset;

  function announce() {
    ui.dataset.stage=stage;
    cancel.hidden=stage!=='armed';
    for (let i=0;i<channelKeys.length;i++) {
      channelKeys[i].setAttribute('aria-pressed',String(i===selected));
    }
    const name=stage==='armed'?'Confirm broadcast':'Lift the transmit guard';
    transmit.setAttribute('aria-label',name);
    transmit.title=name;
    if (stage==='idle') {
      caps.innerHTML='<span class="eyebrow">Line monitor</span><h2>Which line will you open?</h2>';
      hints.innerHTML=mobile?'Tap a colored key to listen.':kbd('1 – 3')+' Monitor a line <i></i> '+kbd('← →')+' Tune <i></i> '+kbd('E')+' Send';
      return;
    }
    const line=lines[selected];
    if (stage==='listen') {
      const [voice,words]=tuned() ? line.clear : line.monitor;
      caps.innerHTML=`<span class="eyebrow">${voice} <b>·</b> ${line.name}</span><h2>“${words}”</h2>`;
      hints.innerHTML=`<span class="broadcast-frequency">${frequency()} kHz</span>
        <span class="broadcast-tune-tip">${tuned()?'Signal clear':mobile?'Turn dial to '+line.frequency:'Tune '+kbd(offset>0?'←':'→')+' to '+line.frequency}</span>
        <i></i> ${mobile?'Tap SEND to prepare':kbd('E')+' Prepare to send'}`;
      tune.setAttribute('aria-label','Tune '+frequency()+' kHz to '+line.frequency+' kHz');
    } else if (stage==='armed') {
      caps.innerHTML=`<span class="eyebrow">Ready to broadcast <b>·</b> ${line.name}</span><h2>${routes[selected].label}?</h2>`;
      hints.innerHTML=mobile?'Tap SEND again to go live.':kbd('E')+' Go on air';
    } else {
      caps.innerHTML=`<span class="eyebrow">On air <b>·</b> ${line.name}</span><h2>${routes[selected].label}</h2>`;
      hints.textContent='';
    }
  }
  function monitor(i) {
    if (stage==='live') return;
    drag=null;
    if (selected!==i) offset=[-16,16,-12][i];
    selected=i;
    phase=0;
    stage='listen';
    sound.cue('rotate');
    sound.cue('radio');
    readTransmission();
    announce();
  }
  function readTransmission() {
    const line = lines[selected];
    const [speaker,words] = tuned() ? line.clear : line.monitor;
    onVoice?.(speaker,words);
  }
  function adjust(next) {
    if (stage!=='listen') return;
    const wasClear=tuned();
    const value=clamp(Math.round(next),-32,32);
    // A fine mechanical detent catches the carrier while dragging past it.
    const snapped=(!wasClear && Math.sign(value)!==Math.sign(offset)) || Math.abs(value)<=1 ? 0 : value;
    if (offset===snapped) return;
    offset=snapped;
    if (!wasClear && tuned()) {
      phase=0;
      sound.cue('radio');
    } else sound.cue('rotate');
    if (wasClear !== tuned()) readTransmission();
    announce();
  }
  function keepListening() {
    if (stage!=='armed') return;
    stage='listen';
    sound.cue('close');
    announce();
  }
  function done() {
    if (finished || disposed) return;
    finished=true;
    onChoice(lines[selected].id);
  }
  function send() {
    if (stage==='live') return;
    if (selected<0) {
      sound.cue('warning');
      caps.querySelector('h2').textContent='Select a line before you send.';
      return;
    }
    drag=null;
    if (stage==='armed') {
      stage='live';
      sound.cue('brass');
      announce();
      if (!motion) done();
      return;
    }
    stage='armed';
    onVoice?.('','');
    sound.cue('open');
    announce();
  }

  function onKey(e) {
    if (paused || disposed || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || stage==='live') return;
    const key=e.key.toLowerCase();
    if (key==='escape' && stage==='armed') {
      e.preventDefault();
      e.stopImmediatePropagation();
      keepListening();
    } else if (/^[1-3]$/.test(key)) {
      e.preventDefault();
      if (!e.repeat) monitor(Number(key)-1);
    } else if (key==='e' || ((key==='enter' || key===' ') && !e.target.closest?.('button'))) {
      e.preventDefault();
      if (!e.repeat) send();
    } else if (key==='r' && selected>=0) {
      e.preventDefault();
      if (!e.repeat) monitor(selected);
    } else if (key==='arrowleft' || key==='arrowright') {
      e.preventDefault();
      if (selected===-1) monitor(0);
      else adjust(offset+(key==='arrowleft'?-4:4));
    }
  }
  window.addEventListener('keydown',onKey,{capture:true,signal});
  ui.addEventListener('click',event=>{
    if (disposed || paused || stage==='live') return;
    const control=/** @type {HTMLElement} */ (event.target).closest('button');
    if (!control) return;
    const data=control.dataset;
    if (data.line) monitor(lines.findIndex(line=>line.id===data.line));
    else if (data.transmit!=null || data.mic!=null) send();
    else if (data.cycle!=null) monitor((selected+1)%3);
    else if (data.replay!=null) monitor(Math.max(0,selected));
    else if (control===cancel) keepListening();
    else if (control===tune && event.detail===0) {
      if (selected<0) monitor(0);
      else adjust(0);
    }
  },{signal});
  for (const [i,key] of channelKeys.entries()) {
    key.addEventListener('pointerenter',()=>{hovered=i;},{signal});
    key.addEventListener('pointerleave',()=>{hovered=-1;},{signal});
  }
  tune.addEventListener('pointerdown',e=>{
    if (paused || disposed || !e.isPrimary || e.button!==0 || stage==='live') return;
    if (stage==='armed') keepListening();
    if (selected<0) monitor(0);
    tune.setPointerCapture(e.pointerId);
    drag={id:e.pointerId, x:e.clientX, y:e.clientY, start:offset, moved:false};
  },{signal});
  tune.addEventListener('pointermove',e=>{
    if (paused || disposed || drag?.id!==e.pointerId) return;
    const change=(e.clientX-drag.x)-(e.clientY-drag.y);
    if (Math.abs(change)<3 && !drag.moved) return;
    drag.moved=true;
    const next=drag.start+change*42/Math.max(tune.clientWidth,64);
    if (tuned() && Math.abs(next)<7) return;
    adjust(next);
  },{signal});
  tune.addEventListener('pointerup',e=>{
    if (drag?.id!==e.pointerId) return;
    if (!drag.moved) adjust(0);
    drag=null;
  },{signal});
  tune.addEventListener('pointercancel',()=>{drag=null;},{signal});
  tune.addEventListener('wheel',e=>{
    if (paused || disposed || stage!=='listen') return;
    e.preventDefault();
    adjust(offset-Math.sign(e.deltaY)*4);
  },{signal,passive:false});
  window.addEventListener('blur',()=>{drag=null;hovered=-1;},{signal});

  function frameCamera() {
    // At phone aspect ratios, widen vertically to fit the whole control bank.
    const fov=Math.max(51,T.MathUtils.radToDeg(2*Math.atan(.745/(1.315*camera.aspect))));
    if (camera.fov!==fov) {
      camera.fov=fov;
      camera.updateProjectionMatrix();
    }
    const landscape=camera.aspect>1.05;
    const movement=motion ? (landscape ? lean : .14*lean) : 0;
    camera.position.set(.042*movement,1.46-.024*movement,1.45-.114*movement);
    target.set(.044*movement,1.18-.02*movement,0);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const w=container.clientWidth,h=container.clientHeight;
    const pixels=h/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
    for (const [control,object,w0,h0,localZ] of anchors) {
      center.set(0,0,localZ);
      object.localToWorld(center);
      const scale=pixels/camera.position.distanceTo(center);
      center.project(camera);
      control.style.left=(w*(1+center.x)/2).toFixed(1)+'px';
      control.style.top=(h*(1-center.y)/2).toFixed(1)+'px';
      control.style.width=Math.max(36,w0*scale).toFixed(1)+'px';
      control.style.height=Math.max(38,h0*scale).toFixed(1)+'px';
    }
  }
  function update(time,dt) {
    if (disposed || paused || finished) return;
    const t=motion?time:0;
    const armed=stage==='armed', live=stage==='live';
    const ease=(current,to,speed)=>motion?damp(current,to,speed,dt):to;
    phase+=dt;
    if (live) liveTime+=dt;
    const energy=selected<0 ? .085 : live ? .93 : armed ? .19 : phase<4.5 ? .76 : .34;
    const fluctuation=.62+.18*sin(t*16.2)+.125*sin(t*27.3+1)+.087*sin(t*32.1);
    level=ease(level,energy*fluctuation,22);
    lean=ease(lean,armed?1:live?.76:selected>=0?.42:0,6.5);
    turn=ease(turn,-(frequency()-640)*2.26/120,14);
    spun=ease(spun,selected<0?0:(1-selected)*.99,13);
    glow=ease(glow,live?1:armed?.26:0,17);
    set.mic.suspended.rotation.z=.007*sin(t*1.72);
    set.mic.suspended.rotation.x=.004*sin(t*1.24+.4);
    set.lamp.intensity=1.35+.013*sin(t*7.71);
    set.hand.rotation.z=turn;
    set.knob.rotation.z=turn*2.08;
    set.selectors[0].rotation.z=spun;
    set.selectors[1].rotation.z=ease(set.selectors[1].rotation.z,selected<0?0:motion&&phase<.25?1.52:-.36,12);
    set.pivots[0].rotation.z=.91-1.88*level;
    set.pivots[1].rotation.z=.92-1.96*level*(live?1:armed?.48:.78+.16*cos(t*18.2));
    for (let i=0;i<set.buttons.length;i++) {
      const part=set.buttons[i], pushed=i===selected;
      part.key.position.z=ease(part.key.position.z,pushed?-.003:.009,26);
      part.cap.emissiveIntensity=ease(part.cap.emissiveIntensity,pushed?.27:hovered===i?.15:.014,13);
      const brightness=pushed ? 1.2 : hovered===i?.95:selected<0?.54+.29*sin(t*2.3-i*2):.16;
      part.bulb.color.setHex(lines[i].light).multiplyScalar(brightness);
    }
    if (selected>=0) {
      set.spill.position.set(set.buttons[selected].key.position.x,.034,.106);
      set.spill.color.setHex(lines[selected].light);
      set.spill.intensity=live ? .003 : .009 + .002*level;
    }
    set.guard.rotation.x=ease(set.guard.rotation.x,armed||live?-1.89:0,12);
    set.lever.position.z=ease(set.lever.position.z,live?-.012:.006,25);
    set.paddle.emissive.setRGB(armed?.42:.066,armed?.17:.032,armed?.042:.011);
    set.glow.intensity=glow*.23;
    set.glass.color.setHex(0x370b07).lerp(hot.setHex(0xfe2b09),glow);
    set.print.color.setHex(0xa55c40).lerp(hot.setHex(0xfff4bf),glow);
    frameCamera();
    if (live && liveTime>=.66) done();
  }
  announce();
  update(0,0);
  return {
    update,
    setPaused(value) { paused=value; drag=null; hovered=-1; },
    dispose() {
      if (disposed) return;
      disposed=true;
      events.abort();
      ui.remove();
      set.dispose();
    },
  };
}
