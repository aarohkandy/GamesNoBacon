import * as T from 'three';

// Left to right, in millimetres, with tool pressure. Mara bears down at
// the point. Teo starts lower, slips, then takes a second run up the brass.
const initials = [
  [[-31,11,.27],[-28,5,1],[-24,-2,1.04],[-20,-10.5,1.54],[-15,-2,1],[-10,5,.9],[-6,9.8,.2]],
  [[4,8,.33],[5,5,.84],[6.2,.6,.81],[10,-5.3,1],[11,-9.3,1.42],
   [18,-2,.85],[20,-.8,.67],[24,5,.96],[30,11,.14]],
];

// Fit a narrow groove to each curved surface. Its lower lip catches the
// work light while the opposite wall holds dirt. Both turn with the prop.
export function vennScratches(surface) {
  const positions = [], colors = [];
  const brass = new T.Color(0xffdc95), dirt = new T.Color(0x24150b);
  function facet(a,b,c,d,color) {
    positions.push(...a,...b,...c,...a,...c,...d);
    for (let i=0;i<6;i++) colors.push(color.r,color.g,color.b);
  }
  for (const path of initials) {
    let previous;
    for (const [i,[x,y,pressure]] of path.entries()) {
      const a = path[Math.max(0,i-1)], b = path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0], dy=b[1]-a[1];
      const width = pressure/Math.hypot(dx,dy);
      const at = (offset,z) => surface((x-dy*width*offset)*.001,(y+dx*width*offset)*.001,z);
      const row = [at(-2.25,.00125),at(-.65,.00032),at(2,.0012)];
      if (previous) {
        facet(previous[0],row[0],row[1],previous[1],brass);
        facet(previous[1],row[1],row[2],previous[2],dirt);
      }
      previous = row;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const marks = new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,metalness:.48,roughness:.4,
  }));
  marks.name = 'Venn scratches';
  return marks;
}
