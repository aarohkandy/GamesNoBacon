import * as THREE from 'three'

// The remote operator shares one material, including the machined edges.
// These turned sections are open at their joints. The next piece closes
// the ring there, keeping the compact receiver below 800 triangles.
const graphite = 0x1c252b, finish = 0x3a4953, phosphated = 0x526168
const worn = 0x848b87, inset = 0x10151a

function ring(p, color, y, z, steps, ...profile) {
  const body = new THREE.LatheGeometry(profile.map(([r,d])=>new THREE.Vector2(r,-d)), steps)
  p.add(body,color,0,y,z,[-Math.PI/2,0,0])
}

function optic(p, {radius:r,y,z,depth,bottom,high}) {
  const front = z - depth/2
  const bore = r - (high ? .013 : .009)
  // Turn the barrel wall into a recessed hood. The returned edge and the
  // darker inner sleeve remain separate to hold the opening at a distance.
  ring(p,graphite,y,front,14,[r,depth],[r,.002])
  ring(p,worn,y,front,14,[r,.002],[r-.003,-.003],[bore,-.003])
  ring(p,inset,y,front,14,[bore,-.003],[bore,depth],[r,depth])
  p.box(graphite,r*1.75,high ? .039 : .032,depth+.024,0,bottom-.012,z)
  if (high) p.box(finish,.101,.028,.207,0,.073,.016)
  p.add(new THREE.CylinderGeometry(.013,.015,.018,6,1,true),phosphated,-r-.006,y,z,[0,0,Math.PI/2])
  p.add(new THREE.CircleGeometry(.015,6),inset,-r-.015,y,z,[0,-Math.PI/2,0])
}

function collar(p,s,gun) {
  const z=s.nose
  const length={pulse:.067,vector:.131,gust:.099,prism:.15}[gun]
  // Keep the original pin recessed behind an open machined lip. Fine
  // ridges and the retaining collar pick up grazing light across the lane.
  ring(p,inset,0,z,10,[.024,-.001],[.018,.009])
  ring(p,worn,0,z,10,[.032,-.001],[.024,-.001])
  ring(p,graphite,0,z,10,[.034,.025],[.034,.002],[.032,-.001])
  ring(p,s.leading,0,z,10,[.031,.032],[.038,.032],[.038,.021],[.034,.018])
  ring(p,finish,0,z,10,[.033,length],[.031,.031])
  p.add(new THREE.CircleGeometry(.019,10),inset,0,0,z+.009,[0,Math.PI,0])
  p.add(new THREE.CircleGeometry(.006,8),new THREE.Color(s.light).multiplyScalar(.22),
    0,0,z+.007,[0,Math.PI,0],'light')
}

// A milled recess and its exposed bottom edge share the housing plane.
// Each side faces outward. No transparent layer or extra material.
function sideCut(p,x,z,y,width,height,tilt,color) {
  for (const side of [-1,1]) {
    const plate=new THREE.PlaneGeometry(width,height)
    plate.rotateY(side*Math.PI/2)
    p.add(plate,color,side*x,y,z,[tilt,0,0])
  }
}

export function fieldHardware(p,s,gun,hood) {
  collar(p,s,gun)
  optic(p,hood)
  const [width,start,step,slant] = {
    pulse: [.056,-.071,.012,.38], gust: [.0695,-.17,.021,-.42],
    vector: [.061,-.313,.031,-.4], prism: [.0735,-.147,.021,-.45],
  }[gun]
  for (let i=0;i<4;i++) {
    const z=start+i*step
    sideCut(p,width,z,.014,step*.55,.03,slant,inset)
    sideCut(p,width+.0003,z+step*.29,.014,.002,.028,slant,worn)
  }
  if (gun==='vector') {
    p.box(graphite,.066,.017,.21,0,.057,-.238)
    sideCut(p,.0685,.054,.02,.082,.026,0,inset)
    sideCut(p,.0688,.058,.032,.072,.003,0,worn)
    sideCut(p,.0614,-.267,.033,.144,.004,0,phosphated)
    p.box(phosphated,.107,.006,.145,0,.061,-.249)
    sideCut(p,.0685,.009,.046,.185,.0028,0,worn)
    sideCut(p,.0714,.012,-.014,.149,.0034,0,phosphated)
  } else if (gun==='pulse') {
    sideCut(p,.0561,.017,.016,.091,.024,0,inset)
    sideCut(p,.0564,.015,.026,.081,.003,0,worn)
    p.box(finish,.088,.009,.024,0,.07,-.083)
    sideCut(p,.056,.004,.041,.16,.0028,0,worn)
    sideCut(p,.056,.052,-.004,.074,.004,0,phosphated)
    p.add(new THREE.CylinderGeometry(.008,.008,.114,8),phosphated,0,.017,.071,[0,0,Math.PI/2])
  }
  if (gun!=='pulse') p.box(inset,.104,.048,.156,0,-.053,-.208)
}
