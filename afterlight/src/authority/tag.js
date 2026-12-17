import * as T from 'three';

// World units are shared with the key bow and steel split ring.
// Positive z runs toward the viewer. Ink is laid on the physical card.
const left = -.22, right = 2.85, half = .88;
const width = right-left, center = (left+right)/2;
const stock = [[left,-.53],[left+.35,-half],[right,-half],[right,half],[left+.35,half],[left,.53]];

function printCard() {
  const card = document.createElement('canvas');
  card.width = 1535;
  card.height = 880;
  const c = card.getContext('2d');
  const paper = c.createLinearGradient(10,30,1460,890);
  paper.addColorStop(0,'#c4ac83');
  paper.addColorStop(.23,'#ede1c6');
  paper.addColorStop(.61,'#e8d9bc');
  paper.addColorStop(1,'#d3c198');
  c.fillStyle = paper;
  c.fillRect(0,0,1535,880);
  let seed = 411;
  const roll = () => (seed = seed * 16807 % 2147483647)/2147483647;
  for (let i=0;i<12800;i++) {
    c.fillStyle=roll()<.5 ? '#5b361414' : '#f9f5d728';
    c.fillRect(roll()*1535,roll()*880,1+roll()*9,.7+roll()*1.7);
  }
  const line = (x,y,X,Y,w=2) => {
    c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.lineWidth=w; c.stroke();
  };
  c.strokeStyle='#49382a77';
  for (let i=8;i<880;i+=12) { c.globalAlpha=.05; line(0,i,1535,i,1.3); }
  c.globalAlpha=1;
  const ink='#173c3e', red='#8b3425';
  c.strokeStyle=ink;
  for(const [margin,weight] of [[30,5],[43,1.6]]) {
    c.beginPath();
    for(const [x,z] of stock) {
      c.lineTo((x-left)*500+(x<center ? margin : -margin), (z+half)*500+(z<0 ? margin : -margin));
    }
    c.closePath(); c.lineWidth=weight; c.stroke();
  }
  c.fillStyle='#92602344';
  c.beginPath(); c.arc(98,440,77,0,Math.PI*2); c.fill();
  c.strokeStyle='#84513395';
  c.lineWidth=3; c.stroke();
  c.save();
  c.translate(309,186);
  c.strokeStyle=ink;
  c.beginPath(); c.arc(0,0,78,0,Math.PI*2); c.lineWidth=5; c.stroke();
  line(-62,-34,62,-34,5);
  for (let x=-34;x<=34;x+=34) {
    c.beginPath(); c.moveTo(x-13,19); c.lineTo(x-13,-6);
    c.arc(x,-6,13,Math.PI,2*Math.PI); c.lineTo(x+13,19);
    c.lineWidth=6; c.stroke();
  }
  for (const y of [28,40]) {
    c.beginPath(); c.moveTo(-47,y);
    for (let x=-47;x<45;x+=24) c.bezierCurveTo(x+8,y+7,x+17,y-7,x+24,y);
    c.lineWidth=4; c.stroke();
  }
  c.restore();
  const type = (words,x,y,font,color=ink) => {
    c.font=font; c.fillStyle=color; c.fillText(words,x,y);
  };
  type('B E L L W E A T H E R     /     O F F I C E   O F   W O R K S',427,144,'bold 24px Georgia');
  type('Emergency Authority',424,233,'bold 78px Georgia');
  line(212,290,1450,290,4);
  line(212,301,1450,301,1.4);
  type('KEY   Nº 04',222,365,'bold 37px "IBM Plex Mono", monospace',red);
  type('NIGHT   /   01 : 45',1007,365,'bold 32px "IBM Plex Mono", monospace');
  type('I accept responsibility for every order',220,447,'48px Georgia');
  type('issued in my name until daybreak.',220,511,'48px Georgia');
  line(225,710,1424,710,3.2);
  type('×',222,691,'52px Georgia',red);
  type('SIGNATURE  OF  BEARER',226,774,'500 28px "IBM Plex Mono", monospace');
  type('WKS   /   04',1170,774,'500 28px "IBM Plex Mono", monospace',red);
  const map = new T.CanvasTexture(card);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// The three gestures of Mara's hand are separate curves. Sampling by arc
// length keeps the pen from leaping ahead halfway through a tight letter.
// The forged receipt puts Mara first. She signs every real notice Venn first.
const handwriting = [
  [[0,19],[16,8],[27,11],[30,41],[33,65],[48,32],[75,0],[89,0],[88,5],[71,24],[55,53],[66,55],[85,44],[82,40],[70,46],[67,60],[82,59],[103,42],[95,60],[119,40],[118,58],[130,56],[151,39],[140,58],[165,37],[165,56],[176,58],[205,48]],
  [[218,63],[224,42],[238,21],[244,11],[235,46],[226,72],[244,39],[271,11],[260,49],[257,59],[279,29],[296,16],[283,56],[286,66],[302,60],[322,41],[319,36],[307,38],[297,57],[301,62],[322,42],[317,59],[325,61],[346,42],[343,38],[329,61],[347,40],[359,43],[368,39],[386,43],[373,39],[356,56],[360,63],[383,44],[378,59],[390,60],[413,48]],
  [[381,71],[288,78],[113,82],[139,79],[317,73],[417,64]],
];
const curves=handwriting.map(stroke=>new T.CatmullRomCurve3(stroke.map(([x,z])=>new T.Vector3(.383+x*.00485,.045,.191+z*.00447)),false));
const total=curves.reduce((n,c)=>n+c.getLength(),0);

export function nibPosition(progress) {
  let distance=T.MathUtils.clamp(progress,0,1)*total;
  for(const curve of curves) {
    const length=curve.getLength();
    if (distance<=length) return curve.getPointAt(distance/length);
    distance-=length;
  }
  return curves.at(-1).getPointAt(1);
}

export function createTag(group) {
  const root=new T.Group();
  group.add(root);
  const map=printCard();
  const shape=new T.Shape(stock.map(([x,z])=>new T.Vector2(x,-z)));
  const cut=new T.Path();
  cut.absarc(-.025,0,.056,0,Math.PI*2,false);
  shape.holes.push(cut);
  const stockGeo=new T.ExtrudeGeometry(shape,{depth:.026,bevelEnabled:false,curveSegments:28});
  const pos=stockGeo.attributes.position, uv=stockGeo.attributes.uv;
  for(let i=0;i<pos.count;i++) uv.setXY(i,(pos.getX(i)-left)/width,(pos.getY(i)+half)/(half*2));
  const stockMat=new T.MeshStandardMaterial({map,roughness:.89});
  const edgeMat=new T.MeshStandardMaterial({color:0xbaa16d,roughness:.93});
  const tag=new T.Mesh(stockGeo,[stockMat,edgeMat]);
  tag.rotation.x=-Math.PI/2;
  tag.position.y=.014;
  root.add(tag);
  const metal=new T.MeshStandardMaterial({color:0xd49b51,metalness:.87,roughness:.34});
  const ferrule=new T.Mesh(new T.TorusGeometry(.076,.022,14,56),metal);
  ferrule.position.set(-.025,.036,0);
  ferrule.rotation.x=-Math.PI/2;
  root.add(ferrule);

  const shade=document.createElement('canvas');
  shade.width=768; shade.height=450;
  const c=shade.getContext('2d');
  c.fillStyle='#070808'; c.shadowBlur=13; c.shadowColor='#000'; c.shadowOffsetX=-4; c.shadowOffsetY=8;
  c.beginPath();
  for(const [x,z] of stock) c.lineTo(384+(x-center)*224,225+z*224);
  c.closePath(); c.fill();
  const shadowMap=new T.CanvasTexture(shade);
  const shadow=new T.Mesh(new T.PlaneGeometry(768/224,450/224),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.76,depthWrite:false}));
  shadow.position.set(center,.004,0);
  shadow.rotation.x=-Math.PI/2;
  root.add(shadow);
  const ink=new T.MeshStandardMaterial({color:0x082544,roughness:.6});
  const strips=curves.map(curve=>{
    const tube = new T.TubeGeometry(curve,Math.ceil(110*curve.getLength()),.0065,5,false);
    tube.setDrawRange(0,0);
    root.add(new T.Mesh(tube,ink));
    return tube;
  });
  return {
    tag,
    update() {
      const lift=Math.max(0,group.position.y);
      shadow.position.y=.004-lift;
      shadow.material.opacity=.76*Math.exp(-17*lift);
    },
    write(progress) {
      let left=total*progress;
      for(const [i,tube] of strips.entries()) {
        const amount=T.MathUtils.clamp(left/curves[i].getLength(),0,1);
        tube.setDrawRange(0,Math.floor(tube.index.count*amount/3)*3);
        left-=curves[i].getLength();
      }
    },
    dispose() {
      root.removeFromParent();
      map.dispose(); shadowMap.dispose();
      for(const material of [stockMat,edgeMat,ink,metal,shadow.material]) material.dispose();
      for(const geo of [stockGeo,ferrule.geometry,shadow.geometry,...strips]) geo.dispose();
    },
  };
}
