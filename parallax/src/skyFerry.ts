import * as THREE from 'three'

// A single indexed mesh with baked facet colors shared by the harbor air taxis.
function makeCabin() {
  const positions: number[] = []
  const indices: number[] = []
  const colors: number[] = []
  type Point = [number, number, number]
  const shade = new THREE.Color()
  function quad(a: Point, b: Point, c: Point, d: Point, color: number) {
    const first = positions.length / 3
    positions.push(...a, ...b, ...c, ...d)
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    shade.setHex(color)
    for (let i = 0; i < 4; i++) colors.push(shade.r, shade.g, shade.b)
  }
  // Cross-sections taper towards the cockpit. Keels support the lit boarding decks.
  function section(x: number, bottom: number, top: number, width: number): Point[] {
    return [[x,bottom,-width*.72],[x,bottom,width*.72],[x,bottom+.49,width],
      [x,top-.43,width],[x,top,width*.68],[x,top,-width*.68],
      [x,top-.43,-width],[x,bottom+.49,-width]]
  }
  const hull = [section(-5.8,-.56,.72,1.38), section(-4.2,-1.35,1.54,2.02),
    section(3.4,-1.34,1.59,2.02), section(5.8,-.87,1.19,1.52), section(7.12,-.46,.49,.59)]
  const paint = [0x213040,0x553f51,0x192f48,0xc88061,0xffddaa,0xe2ac78,0x1e3852,0x536075]
  for (let i = 1; i < hull.length; i++) {
    for (let j = 0; j < 8; j++) {
      const k = (j+1)%8
      quad(hull[i-1][j], hull[i][j], hull[i][k], hull[i-1][k], paint[j])
    }
  }
  for (const sign of [-1, 1]) {
    const z = sign * 2.03
    for (let i = 0; i < 8; i++) {
      const x = -3.89+i*.89
      quad([x,.05,z], [x+.75,.05,z], [x+.75,.73,z], [x,.73,z], i%3 ? 0xffeeaf : 0x9aebf1)
    }
    quad([-4.7,.94,z*.69],[-7.2,3.21,z],[-5.22,3.05,z],[-1.9,.93,z*.71],0x334450)
    quad([-5.4,-.44,z*.91],[-6.8,-.65,z*2.31],[-4.6,-.65,z*2.48],[2.8,-.44,z*.95],0x42526a)
    quad([-6.18,-.91,z*1.13],[-5.77,.09,z*1.13],[3.31,-.29,z*1.11],[1.82,-.84,z*1.11],0x2b3b59)
    quad([-6.17,-.84,z*1.14],[-5.91,-.44,z*1.14],[-2.1,-.55,z*1.14],[-2.6,-.78,z*1.14],0x74fffe)
    quad([-3.9,-1.36,z*.59],[2.4,-1.36,z*.59],[2.99,-1.36,z*.29],[-4.49,-1.36,z*.29],0xffb766)
  }
  for (const end of [hull[0],hull[4]]) {
    for (let i = 1; i < 6; i+=2) quad(end[0],end[i],end[i+1],end[i+2],0xffdea1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  return geo
}

export function airTraffic(scene: THREE.Scene) {
  const routes = [
    {phase: -.11, rate: .031, altitude: 55, width: 164, depth: 151, size: 1.31},
    {phase: -1.45, rate: -.024, altitude: 46, width: 146, depth: 126, size: .87},
    {phase: 1.21, rate: .039, altitude: 62, width: 131, depth: 147, size: .79},
    {phase: 2.18, rate: .022, altitude: 85, width: 205, depth: 180, size: 1.47},
    {phase: -2.35, rate: -.037, altitude: 37, width: 188, depth: 133, size: 1.24},
  ]
  const taxis = new THREE.InstancedMesh(makeCabin(),
    new THREE.MeshBasicMaterial({vertexColors:true,side: THREE.DoubleSide}), routes.length)
  taxis.name = 'Bay Air / Night Service'
  taxis.frustumCulled = false
  taxis.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const pose = new THREE.Object3D()
  scene.add(taxis)
  return (time: number) => {
    for (let i = 0; i < routes.length; i++) {
      const line = routes[i]
      const theta = line.phase + time*line.rate
      pose.position.set(Math.sin(theta)*line.width, line.altitude + Math.sin(theta*3)*3,
        -Math.cos(theta)*line.depth-22)
      const heading = Math.atan2(Math.sin(theta)*line.depth*line.rate, Math.cos(theta)*line.width*line.rate)
      pose.rotation.set(.07,-heading,.023*Math.cos(theta*3),'YXZ')
      pose.scale.setScalar(line.size)
      pose.updateMatrix()
      taxis.setMatrixAt(i,pose.matrix)
    }
    taxis.instanceMatrix.needsUpdate = true
  }
}
