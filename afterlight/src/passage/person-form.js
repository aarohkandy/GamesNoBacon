import * as T from 'three';
import { hands } from './person-hands.js';

// All coordinates are in metres in a standing bind pose. Each profile,
// strand and fabric panel writes into the same indexed, coloured skin.
export function personForm(low) {
  const positions = [], colors = [], joints = [], weights = [], triangles = [], uv = [];
  const bones = [], pivots = [];
  const armScale = .819;
  function joint(name, parent, x, y, z) {
    const bone = new T.Bone();
    bone.name = name;
    const index = bones.length;
    pivots.push(new T.Vector3(index>=6 ? x*armScale : x,y,z));
    bone.position.copy(pivots[index]);
    if (parent != null) {
      bone.position.sub(pivots[parent]);
      bones[parent].add(bone);
    }
    bones.push(bone);
    return index;
  }
  const root = joint('Feet',null,0,0,0);
  const chest = joint('Chest',root,0,.92,0);
  const head = joint('Head',chest,0,1.495,.018);
  const jaw = joint('Jaw',head,0,1.559,.02);
  const eyes = joint('Eyes',head,0,1.585,.105);
  const gaze = joint('Gaze',eyes,0,1.585,.109);
  const arm = [];
  for (const side of [-1,1]) {
    const shoulder = joint('Shoulder '+side,chest,side*.195,1.39,0);
    const elbow = joint('Elbow '+side,shoulder,side*.247,1.105,side < 0 ? .028 : -.01);
    const wrist = joint('Wrist '+side,elbow,side < 0 ? -.164 : .231,side < 0 ? 1.015 : .861,side < 0 ? .247 : .073);
    arm.push({side,shoulder,elbow,wrist});
  }
  const rig = {root,chest,head,jaw,eyes,gaze,arm};
  const paint = new T.Color();
  let pigment;
  function vertex(bone, color, x, y, z, shade, parent=chest, parentWeight=0) {
    if (pigment !== color) {
      paint.setHex(color);
      pigment = color;
    }
    // Broad warm and cool strokes follow the planes of the cloth and skin.
    if (bone>=6) {
      x*=armScale;
      y-=.024*T.MathUtils.smoothstep(y,1.285,1.462);
    } else if (bone===root || bone===chest) x*=.936;
    const grain = Math.sin(133*x + 39*y - 47*z) * Math.cos(58*y + 85*z);
    const value = shade * (1 + .064*grain);
    colors.push(paint.r*value,paint.g*value,paint.b*value*(1-.036*grain));
    positions.push(x,y,z);
    if (bone===head || bone===jaw || bone===eyes || bone===gaze) uv.push(.2,.24);
    else uv.push((x+.51*z)*4,(y-.27*z)*4);
    const blend = bone === root ? T.MathUtils.smoothstep(y,.31,.91) : parentWeight;
    joints.push(bone,parent,0,0);
    weights.push(1-blend,blend,0,0);
    return positions.length / 3 - 1;
  }
  const count = () => positions.length/3;
  function join(first, sides, rows, capped) {
    for (let row=1; row<rows; row++) {
      const offset = first + (row-1)*sides;
      for (let i=0; i<sides; i++) {
        const a = offset+i, b = offset+(i+1)%sides;
        triangles.push(a,b,a+sides,a+sides,b,b+sides);
      }
    }
    if (capped) {
      const top = first + (rows-1)*sides;
      for (let i=1; i<sides-1; i++) {
        triangles.push(first,first+i+1,first+i,top,top+i,top+i+1);
      }
    }
  }
  // Horizontal sections from the bottom up. Each is [height, half-width,
  // half-depth, centre x, centre z, brightness, crumple, trim colour].
  function profile(bone, color, rows, sides=12, power=.93, shape=null, capped=true) {
    const start = count();
    const curve = x => Math.sign(x)*Math.abs(x)**power;
    for (let r=0; r<rows.length; r++) {
      const [y,w,d,x=0,z=0,shade=1,fold=0,trim=color] = rows[r];
      for (let i=0; i<sides; i++) {
        const angle = Math.PI*2*i/sides, a = Math.sin(angle), b = Math.cos(angle);
        const crease = fold*(.68*Math.sin(3*angle+.8*r)+.32*Math.sin(5*angle-r));
        const p = [x+curve(a)*(w+crease),y+crease*.8,z+curve(b)*(d+crease),shade*(1+4*crease)];
        if (shape) shape(p,a,b,r);
        vertex(bone,trim,p[0],p[1],p[2],p[3]);
      }
    }
    join(start,sides,rows.length,capped);
  }
  function oval(bone, color, x,y,z, w,h,d, sides=8, shade=1) {
    profile(bone,color,[[-.98,.2,.67],[-.62,.79,.85],[0,1,1],[.71,.71,1.1],[.98,.2,1]]
      .map(([v,r,f])=>[y+v*h,w*r,d*r,x,z,shade*f]),sides,1);
  }

  // Transport a tangent frame along a curved centre line. This keeps
  // fingers, curls, knotted cord and rolled cuffs from twisting at bends.
  const along = new T.Vector3(), across = new T.Vector3(), front = new T.Vector3();
  function strand(bone,color,path,sides=low ? 4 : 6,cap=true) {
    const start = count();
    for (let i=0; i<path.length; i++) {
      const [x,y,z,w,d=w,shade=1,trim=color] = path[i];
      const a = path[Math.max(i-1,0)], b = path[Math.min(path.length-1,i+1)];
      along.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      if (!i || Math.abs(along.dot(across))>.97) {
        if (Math.abs(along.x)>.85) across.set(0,1,0);
        else across.set(1,0,0);
      }
      across.addScaledVector(along,-along.dot(across)).normalize();
      front.crossVectors(across,along);
      for (let j=0; j<sides; j++) {
        const angle = Math.PI*2*j/sides;
        const r = Math.sin(angle)*w, t = Math.cos(angle)*d;
        vertex(bone,trim,x+r*across.x+t*front.x,y+r*across.y+t*front.y,z+r*across.z+t*front.z,
          shade*(.94+.11*Math.sin(2*angle+i*.55)));
      }
    }
    join(start,sides,path.length,cap);
  }
  // Paired edge points for a turned lapel, a pocket flap or an eyelid.
  function panel(bone,color,rows) {
    let left=-1, right=-1;
    for (const [x,y,z,u,v,w,shade=1] of rows) {
      const a = vertex(bone,color,x,y,z,shade*.88);
      // The ends of an iris meet at a single point. Two coincident
      // vertices would leave an empty triangle and an unlit normal.
      const b = x===u && y===v && z===w ? a : vertex(bone,color,u,v,w,shade);
      if (left!==right) triangles.push(left,right,a);
      if (right>=0 && a!==b) triangles.push(a,right,b);
      left=a;
      right=b;
    }
  }
  function finish(name) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    const n = 96, data = new Uint8Array(n*n*4);
    let seed=471;
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const a=x*2*Math.PI/n, b=y*2*Math.PI/n;
      const grain = Math.sin(6*a+b+Math.sin(b*4))*Math.sin(5*b-a);
      const wash = Math.sin(3*a+b)*Math.cos(5*a-2*b);
      const stroke = Math.sin(13*a+3*b+.9*Math.cos(4*b));
      const value=Math.min(255,231+grain*20+wash*29+stroke*14-(seed/4294967296)*37);
      data.set([value,value,Math.min(255,value+4*grain),255],4*(x+n*y));
    }
    const map = new T.DataTexture(data,n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    const material = new T.MeshStandardMaterial({
      map,vertexColors:true,roughness:.72,metalness:.025,side:T.DoubleSide,
    });
    const mesh = new T.SkinnedMesh(geometry,material);
    mesh.name = name+' • figure';
    mesh.add(bones[root]);
    mesh.bind(new T.Skeleton(bones));
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0,.89,0),1.15);
    mesh.castShadow = !low;
    mesh.receiveShadow = true;
    return mesh;
  }
  const {hand,gesture} = hands({joint,vertex,count,join,triangles,bones,pivots,low,armScale});
  return {profile,oval,panel,strand,rig,bones,finish,low,hand,gesture};
}
