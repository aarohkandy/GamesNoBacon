import * as T from 'three';
import { browDepth } from './person-portrait.js';

// Eye centres and brow ridge sampled from MakeHuman hm08 (CC0). All
// measurements below use its decimetre coordinates until conversion to bone
// space. The eyelids themselves are part of the deforming facial surface.
const cx = .30775, cz = 1.24035;
const px = x => .105*x;
const py = y => .09+.1*(y-7.28415);
const pz = z => .105*(z-.48)-.018;

function surface(points, shades, indices) {
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// The front of the cornea is slightly more convex than the sclera. Densely
// sample the limbus and pupil, with a shared radial pattern across the iris.
function globe(look, low) {
  const count = low ? 32 : 64;
  const points=[], shades=[], indices=[];
  const iris = new T.Color(look.iris);
  const rings = [
    [0,.153,0x110f0d],[.026,.152,0x110f0d],[.028,.151,null,.60],
    [.034,.150,null,1.15],[.05,.144,null,.86],[.058,.139,null,.39],
    [.062,.136,null,.27],[.065,.134,0x817266],[.088,.120,0xb09c88],
    [.112,.098,0xa38c79],[.136,.060,0xb69683],[.148,0,0x946858],[0,-.148,0x805748],
  ];
  for (const [row,[radius,depth,tint,strength]] of rings.entries()) {
    for (let i=0;i<count;i++) {
      const a = i*2*Math.PI/count, x=Math.cos(a), y=Math.sin(a);
      const fiber = .93+.22*Math.sin(a*11)+.15*Math.cos(a*19+row*.41);
      const c = tint===null ? iris.clone().multiplyScalar(fiber*strength) : new T.Color(tint);
      c.multiplyScalar(.9-.55*Math.max(0,y)*Math.min(1,radius/.065));
      points.push(radius*x*.105,radius*y*.100,depth*.105);
      shades.push(c.r,c.g,c.b);
      if (row===0) continue;
      const j=(row-1)*count+i, k=(row-1)*count+(i+1)%count;
      if (row>1) indices.push(j,j+count,k);
      if (row<rings.length-1) indices.push(k,j+count,k+count);
    }
  }
  // A very small curved patch in the tear film catches the broad port
  // reflection even when the key light itself lies above the upper lid.
  // Lit with the same material as the eye so it vanishes in the dark.
  const base=points.length/3;
  for (const [dx,dy,gain] of [[0,0,1.64],[-.006,-.003,.11],[.003,-.005,.18],
    [.007,.001,.21],[.004,.005,.28],[-.005,.004,.14]]) {
    points.push((-.019+dx)*.105,(.009+dy)*.1,(.153+.14*dx-.06*dy)*.105);
    shades.push(gain*.84,gain,gain*1.12);
  }
  for (let i=0;i<5;i++) indices.push(base,base+1+i,base+1+(i+1)%5);
  return surface(points,shades,indices);
}

function eyebrows(look,low) {
  const points=[], shades=[], indices=[];
  // Hair follows the changing pitch of the supraorbital arch towards the temple.
  const ridge=[1.489,1.475,1.4635,1.4496,1.4351,1.4199,1.4005,1.3785,1.3481,1.314,1.2671];
  const pigment=new T.Color(look.brow);
  const n=low?36:72;
  let seed=123;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const add=(sign,t,off,thickness,light)=>{
    const s=Math.min(9.999,Math.max(0,t*10)), k=Math.floor(s);
    const x=.116+.426*t;
    const arch=Math.sin(t*Math.PI);
    const raise=(look.older ? .009-.011*arch : look.skipper ? .012*(1-t) :
      look.fitter ? -.011+.005*arch : .014*arch)+.006*sign*(1-t);
    const y=7.409+.031*Math.sin(t*2.75)-.038*t**5+off+raise;
    const z=T.MathUtils.lerp(ridge[k],ridge[k+1],s-k)+thickness+(.39-.49*t)*(off+raise)
      +browDepth(x,y,look.fitter);
    points.push(sign*px(x),py(y),pz(z));
    shades.push(pigment.r*light,pigment.g*light,pigment.b*light);
  };
  const density=look.skipper ? .023 : look.fitter ? .039 : look.older ? .027 : .025;
  const extent=t=>density*Math.sin(Math.PI*t)**.45*(1.17-.79*t);
  for(const sign of [-1,1]) {
    // Dense growth at the root, tapering to individually combed outer hairs.
    for(let i=0;i<=24;i++) {
      const t=i/24;
      const h=extent(t)*.78+.0008;
      const j=points.length/3;
      add(sign,t,-h,.007,1.32);
      add(sign,t,h,.007,1.71);
      if(i) indices.push(j-2,j,j-1,j,j+1,j-1);
    }
    for(let i=0;i<n;i++) {
      const t=(i+random())/n;
      const h=extent(t);
      const base=-h*(.53+random()*.84);
      const dx=.024+.088*t+.015*random();
      const dy=h*(1.24+random()*1.1);
      const width=(low ? .020 : .012)*(.65+.65*random());
      const tone=.69+1.47*random();
      const start=points.length/3;
      for (const f of [0,.48,1]) {
        for(const side of [-1,1]) {
          if (f===1 && side===1) continue;
          const u=t+dx*f*(1-t**4)+side*width*(1-f)*(.95-t*.86);
          const v=base+dy*f+.006*Math.sin(f*Math.PI)-side*width*t*(1-f)*.36;
          add(sign,u,v,.011+.0015*Math.sin(f*Math.PI),tone);
        }
      }
      indices.push(start,start+1,start+2,start+2,start+1,start+3,start+2,start+3,start+4);
    }
  }
  return surface(points,shades,indices);
}

export function eyeDetail(head,look,low) {
  const eyes=new T.Group();
  eyes.name='Gaze';
  const shell=globe(look,low);
  const wet=new T.MeshStandardMaterial({vertexColors:true,roughness:.35});
  const pair=[-1,1].map(sign=>{
    const eye=new T.Mesh(shell,wet);
    eye.position.set(sign*px(cx),py(7.28415),pz(cz));
    eyes.add(eye);
    return eye;
  });
  const brow=new T.Mesh(eyebrows(look,low),new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.91,
  }));
  eyes.add(brow);
  head.add(eyes);
  return {
    update(blink=0,lookX=0,lookY=0) {
      const pitch=-lookY-.018+.045*blink;
      const shade=T.MathUtils.smoothstep(blink,.54,.99);
      wet.color.setScalar(1-.965*shade);
      wet.roughness=.31+.58*shade;
      pair[0].rotation.set(pitch,lookX+.009,0,'YXZ');
      pair[1].rotation.set(pitch,lookX-.009,0,'YXZ');
      brow.position.y=.002*lookY-.00055*blink;
    },
    dispose() {
      eyes.removeFromParent();
      shell.dispose();
      wet.dispose();
      brow.geometry.dispose();
      brow.material.dispose();
    },
  };
}
