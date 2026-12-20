import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Share the actual set finishes. The plant's shadowed grating has a custom
// instancing shader, so only borrow its unmodified ironwork for the furniture.
export function fittings(scene, tower, high) {
  const root = new T.Group();
  root.name = tower ? 'Spire · operator floor' : 'South Sump · work landing';
  const stock = new Map(), parts = new Map(), owned = new Set();
  scene.getObjectByName(tower ? 'Bellweather · broadcast tower' : 'South Sump · engine room')
    .traverse(child => {
      const m = child.material;
      if (m?.name && m.onBeforeCompile === T.Material.prototype.onBeforeCompile) stock.set(m.name,m);
    });
  function own(item) {
    owned.add(item);
    return item;
  }
  const finish = (color, metalness=0, roughness=.55) =>
    own(new T.MeshStandardMaterial({color,metalness,roughness}));
  const lit = color => own(new T.MeshBasicMaterial({color,toneMapped:false}));
  const m = {
    paint:stock.get(tower?'enameled iron':'Harbor green'),
    case:stock.get(tower?'worn walnut':'Salt iron'),
    brass:stock.get(tower?'tarnished brass':'Old bronze'),
    steel:stock.get(tower?'latches':'Machined steel'),
    black:stock.get(tower?'black fittings':'Oil black'),
    wall:stock.get('Cast wall'), stripe:stock.get('Ochre stripe'),
    glow:stock.get('pilot lamps') || lit(0xffd08a),
  };
  function add(mat,g,x,y,z,rx=0,ry=0,rz=0) {
    if (!parts.has(mat)) parts.set(mat,[]);
    const shape = g.index ? g.toNonIndexed() : g;
    if (g !== shape) g.dispose();
    parts.get(mat).push(shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z));
  }
  function box(mat,x,y,z,w,h,d,round=0) {
    add(mat,round ? new RoundedBoxGeometry(w,h,d,1,round) : new T.BoxGeometry(w,h,d),x,y,z);
  }
  function post(mat,x,y,z,r,h,rx=0,top=r) {
    add(mat,new T.CylinderGeometry(top,r,h,high?24:14),x,y,z,rx);
  }
  function ring(mat,x,y,z,r,tube,rx=0) {
    add(mat,new T.TorusGeometry(r,tube,high?7:5,high?38:22),x,y,z,rx);
  }
  function wire(mat,r,points) {
    const curve = new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
    add(mat,new T.TubeGeometry(curve,points.length*(high?6:4),r,high?8:5,false),0,0,0);
  }
  function print(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    draw(canvas.getContext('2d'));
    const map=own(new T.CanvasTexture(canvas));
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=high?4:2;
    return own(new T.MeshStandardMaterial({map,roughness:.8}));
  }
  function light(x,y,z,strength,reach,color=0xffc084) {
    const lamp=own(new T.PointLight(color,strength,reach,2));
    lamp.position.set(x,y,z);
    root.add(lamp);
  }
  function shade(x,y,z,ceiling,power,reach) {
    post(m.black,x,(ceiling+y+.16)/2,z,.016,ceiling-y-.16);
    post(m.brass,x,y+.139,z,.057,.103);
    post(m.paint,x,y+.051,z,.223,.124,0,.068);
    ring(m.brass,x,y-.011,z,.218,.009,Math.PI/2);
    post(m.glow,x,y-.014,z,.214,.012);
    add(m.glow,new T.SphereGeometry(.062,16,10),x,y-.03,z);
    light(x,y-.127,z,power,reach);
  }
  function bench(x,z,w,d,h) {
    box(m.case,x,h-.043,z,w,.086,d,.018);
    box(m.brass,x,h-.048,z+d/2,.96*w,.01,.008);
    box(m.black,x,h-.158,z,w-.09,.154,d-.086,.012);
    for (const dx of [-1,1]) for (const dz of [-1,1]) {
      const a=x+dx*(w/2-.093), b=z+dz*(d/2-.09);
      box(m.case,a,(h-.1)/2,b,.086,h-.1,.086,.009);
      box(m.brass,a,.05,b,.095,.093,.095,.008);
    }
    box(m.case,x,.215,z,w-.14,.048,d-.14);
  }
  function finishSet() {
    for (const [material,batch] of parts) {
      const joined=own(mergeGeometries(batch));
      const mesh=new T.Mesh(joined,material);
      mesh.name=material.name || 'Station fittings';
      root.add(mesh);
      for (const geo of batch) geo.dispose();
    }
    parts.clear();
    scene.add(root);
  }
  function dispose() {
    root.removeFromParent();
    root.clear();
    for (const item of owned) item.dispose();
    owned.clear();
  }
  return {root,own,finish,lit,m,add,box,post,ring,wire,print,light,shade,bench,finishSet,dispose};
}
