import { Scene } from 'three'
import { buildStreetProps } from '../client/streetprops.js'
for (const quality of ['low', 'high']) {
  const scene = new Scene()
  buildStreetProps(scene, quality)
  const meshes = scene.getObjectByName('Blackwater / street furniture').children
  console.log(quality, meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0), meshes.map(m => m.name.split('/').pop().trim() + ':' + m.geometry.index.count / 3).join(' '))
}
