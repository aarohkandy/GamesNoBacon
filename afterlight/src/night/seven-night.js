// Number Seven's own dressing of two sets that other scenes share. Nothing here adds or removes a set light:
// lamps go to zero and come back, so nothing recompiles, and everything is put back by the returned off().
// Used by seven.js only.
import * as T from 'three';

/** A list of undos: set() changes a property and remembers what it was. */
function ledger() {
  const undo = [];
  return {
    set(object, key, value) { const was = object[key]; object[key] = value; undo.push(() => { object[key] = was; }); },
    color(color, value) { const was = color.clone(); color.set(value); undo.push(() => color.copy(was)); },
    undo(fn) { undo.push(fn); },
    off() { while (undo.length) undo.pop()(); },
  };
}

/**
 * Her kitchen at night: no sun, no stove, no lamp on the table. What is left is the night through the window
 * and whatever the piece carries. The day memory (returns:2) uses the same set, so off() puts the day back.
 */
export function nightKitchen(set) {
  const was = ledger();
  set.data.group.traverse(o => {
    if (o.isLight) was.set(o, 'intensity', 0);
    else if (o.isPoints) was.set(o, 'visible', false); // the dust of a sunny morning
    else if (o.isMesh) {
      const material = o.material;
      if (material.name === 'drawing') was.set(o, 'visible', false); // another family's children: not in this house
      else if (material.name === 'curtain') was.color(material.emissive, 0x000000);
      else if (material.isMeshBasicMaterial && material.map) was.color(material.color, new T.Color(.012, .022, .042));
    }
  });
  was.set(set.scene, 'environmentIntensity', .025);
  was.set(set.scene, 'background', new T.Color(0x03060b));
  if (set.scene.fog) was.color(set.scene.fog.color, 0x04070c);
  was.set(set.data, 'exposure', 1.15);
  was.color(set.key.color, 0xffa850);
  was.color(set.rim.color, 0x6f93c4);
  was.set(set.key, 'angle', set.key.angle);
  was.set(set.key, 'penumbra', set.key.penumbra);
  was.set(set.key, 'distance', set.key.distance);
  was.set(set.rim, 'angle', set.rim.angle);
  was.set(set.flame.color, 'r', set.flame.color.r);
  was.set(set.flame.color, 'g', set.flame.color.g);
  was.set(set.flame.color, 'b', set.flame.color.b);
  set.flame.color.set(0xffa45a);
  was.undo(() => { set.key.intensity = set.rim.intensity = 0; set.lamp = null; });

  // rain running down the glass: the only thing that moves outside
  const rain = new T.Mesh(new T.PlaneGeometry(1.5, 1.2), new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{time:{value:0}},
    vertexShader:'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:`uniform float time; varying vec2 v;
      float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
      void main(){
        float column = floor(v.x * 70.), x = fract(v.x * 70.) - .5;
        float y = fract(v.y * (.7 + h(column)) + time * (.12 + .5 * h(column + 3.)) + h(column + 7.));
        float run = smoothstep(.0, .03, y) * smoothstep(.2, .03, y) * smoothstep(.22, .0, abs(x + .12 * sin(v.y * 23. + column)));
        float bead = smoothstep(.985, 1., h(floor(v.x * 190.) + 211. * floor(v.y * 150.)));
        gl_FragColor = vec4(vec3(.14, .22, .34) * (run * .5 * step(.55, h(column + 11.)) + bead * .22), 1.);
      }`,
  }));
  rain.position.set(-.3, 1.62, -2.045);
  set.scene.add(rain);
  was.undo(() => { rain.removeFromParent(); rain.geometry.dispose(); rain.material.dispose(); });
  return {off:() => was.off(), frame:t => { rain.material.uniforms.time.value = t; }};
}

/** Cooper’s Lane tonight: nobody has a lamp on at number seven, and there is no night bag on the step. */
export function darkDoor(set) {
  const was = ledger(), door = set.anchor('door').p;
  set.data.group.traverse(o => {
    if (o.isPointLight && o.position.z < door.z + .6 && o.position.y < 2.3) was.set(o, 'intensity', 0);
    else if (o.isMesh && o.name === 'glassLit') was.set(o, 'visible', false);
  });
  // hidden by moving it: hiding a lamp changes the number of lamps, and every material compiles again
  if (set.props) {
    was.set(set.props.group.position, 'y', set.props.group.position.y - 60);
  }
  set.data.shine?.(0); // the lantern on the step is used up
  return {
    off() {
      was.off();
      set.data.shine?.(1);
      set.data.door?.(0);
    },
  };
}

/**
 * The room as flat faces, for "where is her lantern pointing". The set's own walls are merged for drawing and
 * cannot be asked, so these stand in for them; they are never in the scene.
 */
export function roomProxy() {
  const list = [];
  const face = (w, h, x, y, z, rx = 0, ry = 0) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({side:T.DoubleSide}));
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    mesh.updateMatrixWorld(true);
    list.push(mesh);
  };
  face(5.2, 2.9, 0, 1.4, -1.86); // window wall
  face(4.6, 2.9, -2.48, 1.4, .3, 0, Math.PI / 2);
  face(4.6, 2.9, 2.48, 1.4, .3, 0, Math.PI / 2);
  face(5.2, 4.6, 0, 0, .3, -Math.PI / 2);
  face(1.15, .66, -.3, .775, -.6, -Math.PI / 2); // the table top
  return {list, dispose() { for (const mesh of list) { mesh.geometry.dispose(); mesh.material.dispose(); } }};
}
