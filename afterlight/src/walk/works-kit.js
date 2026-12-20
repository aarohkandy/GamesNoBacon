import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const up = new T.Vector3(0,1,0);
const tau = Math.PI * 2;

// One sheet for the enamel labels, scale graduations and pieces of evidence.
// The recesses are physical. Only the ink and the mottled paper are printed.
function printShop(high) {
  const page = document.createElement('canvas');
  const w = high ? 2048 : 1024;
  page.width = page.height = w;
  const c = page.getContext('2d');
  c.scale(w/2048,w/2048);
  const map = new T.CanvasTexture(page);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new T.MeshStandardMaterial({
    name:'Enamel and paper',map,emissiveMap:map,emissive:0x968571,roughness:.52,
  });
  let x=0,y=0,row=0;
  const plates = new Map();
  function tile(key,height,paint) {
    if (!plates.has(key)) {
      if (x+512>2048) { x=0; y+=row; row=0; }
      if(y+height>2048) throw new Error('Works lettering exceeded its sheet');
      c.save();
      c.translate(x,y);
      c.beginPath();
      c.rect(0,0,512,height);
      c.clip();
      paint(c);
      c.restore();
      plates.set(key,[x,y,height]);
      x+=512;
      row=Math.max(row,height);
    }
    return plates.get(key);
  }
  function face(text,style,w,h) {
    const round=style==='dial'||style==='rotary';
    const height = round?512:style==='paper'?336:112;
    const [u,v] = tile(style+text,height,ctx=>{
      const dial = style==='dial', paper=style==='paper';
      const gradient = ctx.createLinearGradient(0,0,512,height);
      gradient.addColorStop(0,dial||paper?'#d3b07e':'#142626');
      gradient.addColorStop(.5,dial||paper?'#fff0ca':'#244447');
      gradient.addColorStop(1,dial||paper?'#dbb783':'#172524');
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,512,height);
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.fillStyle=ctx.strokeStyle=dial||paper?'#43291b':'#ffe2a5';
      if(style==='rotary'){
        ctx.translate(256,256);
        ctx.fillStyle='#f6dfae';
        ctx.beginPath(); ctx.arc(0,0,123,0,tau); ctx.fill();
        for(let i=0;i<10;i++){
          const angle=.64+i*.52;
          const x=196*Math.cos(angle),y=-196*Math.sin(angle);
          ctx.fillStyle='#ffeac4';
          ctx.beginPath(); ctx.arc(x,y,39,0,tau); ctx.fill();
          ctx.fillStyle='#312219';
          ctx.font='bold 52px Georgia,serif';
          ctx.fillText(String((i+1)%10),x,y+2);
        }
        ctx.font='bold 33px Georgia,serif';
        ctx.fillText('WORKS',0,-43);
        ctx.font='bold 86px Georgia,serif';
        ctx.fillText(text,0,25);
      } else if(dial){
        ctx.translate(256,256);
        for(let i=0;i<=50;i++) {
          const a=(i-25)*.091;
          ctx.save();
          ctx.rotate(a);
          ctx.fillStyle=i>=43?'#b53721':'#392f22';
          ctx.fillRect(-2.5,-219,5,i%5?16:32);
          ctx.restore();
          if(i%5===0){
            ctx.font='bold 33px Georgia,serif';
            ctx.fillText(String(i/5),159*Math.sin(a),-159*Math.cos(a));
          }
        }
        ctx.font='bold 29px Georgia,serif';
        ctx.fillText(text,0,92,176);
        ctx.font='21px Georgia,serif';
        ctx.fillText('BELLWEATHER',0,140);
        ctx.strokeStyle='#93361d'; ctx.lineWidth=8;
        ctx.beginPath(); ctx.arc(0,0,224,.052,.704); ctx.stroke();
      } else if(paper){
        ctx.lineWidth=3;
        ctx.strokeRect(17,17,478,302);
        ctx.font='bold 32px Georgia,serif';
        ctx.fillText('OFFICE OF RETURNS',256,59);
        ctx.font='bold 38px monospace';
        ctx.fillText(text,256,128,422);
        ctx.fillStyle='#603b23';
        for(let i=0;i<4;i++)ctx.fillRect(49,184+i*29,413,2);
        ctx.translate(361,247);ctx.rotate(-.18);
        ctx.strokeStyle=ctx.fillStyle='#8b2b1b';
        ctx.strokeRect(-83,-26,166,52);
        ctx.font='bold 27px monospace';
        ctx.fillText('LOW BELL',0,2);
      } else {
        ctx.lineWidth=3; ctx.strokeRect(10,10,492,92);
        ctx.font='bold 54px Georgia,serif';
        ctx.fillText(text,256,60,436);
        for(const xx of [23,489]){
          ctx.beginPath();ctx.arc(xx,56,5,0,tau);ctx.fill();
        }
      }
    });
    const geometry = round?new T.CircleGeometry(w/2,48):new T.PlaneGeometry(w,h);
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(u+4+504*uv.getX(i))/2048,1-(v+4+(height-8)*(1-uv.getY(i)))/2048);
    return geometry;
  }
  return {face,material};
}

function softSpot() {
  const page=document.createElement('canvas');
  page.width=page.height=128;
  const c=page.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
  for(const [radius,alpha] of [[0,1],[.16,.74],[.38,.34],[.72,.07],[1,0]])g.addColorStop(radius,'rgba(255,255,255,'+alpha+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  return new T.CanvasTexture(page);
}

export function workshop(scene, high) {
  const root = new T.Group();
  root.name='Works / night shift';
  scene.add(root);
  const batches=new Map(), resources=new Set(), updates=[];
  let seed=1679;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const keep=value=>{resources.add(value);return value;};
  const loader=new T.TextureLoader();
  const images=new Map();
  function image(file) {
    if(!images.has(file)){
      const path=new URL('../../assets/models/'+file+'.jpg',import.meta.url);
      const map=keep(loader.load(path.href));
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=high?4:2;
      map.colorSpace=T.SRGBColorSpace;
      images.set(file,map);
    }
    return images.get(file);
  }
  function surface(name,color,roughness=.56,metalness=.05,file='',bump=.016) {
    const map=file?image(file):null;
    return keep(new T.MeshStandardMaterial({name,color,map,metalness,roughness,
      bumpMap:map&&high?map:null,bumpScale:bump}));
  }
  const m={
    brass:surface('Worn brass',0xffda96,.34,.65,'vault-bronze'),
    bright:surface('Polished rims',0xeab770,.255,.68),
    black:surface('Bakelite',0x151a1a,.26,.26),
    iron:surface('Oil blackened iron',0x617777,.56,.51,'plant-iron'),
    oak:surface('Stained oak',0xca926a,.49,.04,'cabin-oak'),
    green:surface('Bottle green enamel',0x164441,.29,.37),
    ivory:surface('Cream porcelain',0xede0bf,.3),
    red:surface('Vermilion',0xa4301a,.32,.21),
    lit:keep(new T.MeshBasicMaterial({name:'Hot filaments',color:new T.Color(5,2.3,.76)})),
    glass:keep(new T.MeshStandardMaterial({name:'Gauge glass',color:0x8bdfec,roughness:.15,metalness:.26,
      transparent:true,opacity:.16,depthWrite:false})),
    reflection:keep(new T.MeshBasicMaterial({name:'Glass highlights',color:0xdfffff,
      transparent:true,opacity:.19,depthWrite:false,blending:T.AdditiveBlending})),
  };
  const bloom=keep(softSpot());
  function glow(name,color,opacity,add=true) {
    return keep(new T.MeshBasicMaterial({name,map:bloom,color,opacity,transparent:true,depthWrite:false,
      blending:add?T.AdditiveBlending:T.NormalBlending,side:T.DoubleSide,forceSinglePass:true}));
  }
  const shade=glow('Foot shadows',0x050807,.92,false), amber=glow('Amber haze',0xff9b48,.37);
  const sheet=printShop(high);
  keep(sheet.material);keep(sheet.material.map);
  let basis=new T.Matrix4();
  function at(x,y,z,yaw,build) {
    const last=basis;
    basis=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(last);
    const result=build();
    basis=last;
    return result;
  }
  function add(g,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    if(rx)g.rotateX(rx);
    if(ry)g.rotateY(ry);
    if(rz)g.rotateZ(rz);
    g.translate(x,y,z).applyMatrix4(basis);
    if(!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push(g);
  }
  const box=(mat,x,y,z,w,h,d,r=0)=>add(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),mat,x,y,z);
  const plane=(mat,x,y,z,w,h,rx=0,ry=0)=>add(new T.PlaneGeometry(w,h),mat,x,y,z,rx,ry);
  const cylinder=(mat,x,y,z,r,h,rx=0,n=18,top=r)=>add(new T.CylinderGeometry(top,r,h,n),mat,x,y,z,rx);
  const ring=(mat,x,y,z,r,tube,rx=0,n=24)=>add(new T.TorusGeometry(r,tube,6,n),mat,x,y,z,rx);
  const ball=(mat,x,y,z,r)=>add(new T.SphereGeometry(r,12,8),mat,x,y,z);
  function rod(mat,a,b,r,n=8) {
    const from=new T.Vector3(...a), to=new T.Vector3(...b), delta=to.clone().sub(from);
    const shape=new T.CylinderGeometry(r,r,delta.length(),n,1,true);
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
    const center=from.lerp(to,.5);
    add(shape,mat,center.x,center.y,center.z);
  }
  function curve(mat,points,r,n=18){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    add(new T.TubeGeometry(path,n,r,6),mat);
  }
  function sign(text,x,y,z,w,h=w*.215,style='plate',rx=0){
    add(sheet.face(text,style,w,h),sheet.material,x,y,z,rx);
  }
  const shadow=(x,z,w,d)=>plane(shade,x,.006,z,w,d,-Math.PI/2);
  function mount(item,x=0,y=0,z=0) {
    item.position.set(x,y,z);
    item.applyMatrix4(basis);
    root.add(item);
    return item;
  }
  function light(x,y,z,power,radius,color=0xffb469) {
    return mount(new T.PointLight(color,power,radius,2),x,y,z);
  }
  function pivot(name,g,material,x,y,z,animate) {
    const item=mount(new T.Mesh(keep(g),material),x,y,z);
    item.name=name;
    if(animate)updates.push(time=>animate(item,time));
    return item;
  }
  function finish() {
    for(const [mat,pieces] of batches){
      const list=pieces.map(p=>p.index?p.toNonIndexed():p);
      const merged=mergeGeometries(list);
      const mesh=new T.Mesh(keep(merged),mat);
      mesh.name='Works / '+mat.name;
      root.add(mesh);
      for(const p of new Set([...pieces,...list]))p.dispose();
    }
    batches.clear();
  }
  return {root,m,high,random,surface,keep,glow,amber,at,add,mount,box,plane,cylinder,ring,ball,rod,curve,sign,shadow,light,pivot,finish,
    update(time){for(const run of updates)run(time);},
    dispose(){root.removeFromParent();root.clear();for(const item of resources)item.dispose();resources.clear();},
  };
}
