// Nine years ago, after the wheel: how Mum dies, told without a drowning face. The water takes the hands and the
// wheel that does not turn; it climbs to the red pencil in her collar and the pencil floats away; Mara screams
// with no sound; then nothing. It starts from the camera the action leaves (acts.js, the gate wheel).
import * as T from 'three';
import { redPencil } from './sets/signs.js';

export const WHEEL_AT = 3.4, COLLAR_AT = 7.2, MARA_AT = 9.4; // seconds at which each of the three pictures ends
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * smooth(k);

/** set: the memory set; mara: her actor in it, or null. step(dt) moves the camera and returns true when done. */
export function createDrowning({set, camera, lens, mara}) {
  const data = set.data, hub = set.anchor('wheel').p, oda = set.actors.oda;
  const eye = new T.Vector3(), look = new T.Vector3(), collar = new T.Vector3(), from = new T.Vector3();
  const pencil = set.pencil ?? redPencil(); // made with the place (film.js), so nothing is built here
  pencil.visible = false;
  set.scene.add(pencil);
  const own = set.scene.getObjectByName('oda')?.getObjectsByProperty('isMesh', true).filter(o => o.geometry.type === 'ConeGeometry') ?? [];
  for (const mesh of own) if (mesh.parent) mesh.parent.visible = false; // the one in her fingers: it is in her collar now
  let t = 0, part = '';
  // every frame: the action's own code hides people while its hands are on the wheel
  const only = who => { for (const actor of Object.values(set.actors)) actor.root.visible = actor === who; };
  const frame = (pos, at, fov) => {
    camera.position.copy(pos);
    camera.lookAt(at);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    lens.set({dof:{focus:pos.distanceTo(at), aperture:.3}});
  };

  return {
    step(dt) {
      t += dt;
      data.hold?.(-2.9); // the wheel where one pair of hands left it
      if (t >= WHEEL_AT) { // away from the wheel: a face or a collar, not the hands with no arms
        only(t < COLLAR_AT ? oda : mara);
        for (const hand of set.wheelHands ?? []) hand.root.visible = false;
      }
      if (t < WHEEL_AT) { // over the rim: the hands go under
        data.flood?.(mix(1, hub.y + .34, t / (WHEEL_AT - .2)));
        from.set(hub.x + .25, mix(hub.y + .22, hub.y + .62, t / WHEEL_AT), hub.z + 1.15);
        frame(from, look.set(hub.x, hub.y - .02, hub.z), 30);
      } else if (t < COLLAR_AT && oda) { // her collar and the red pencil; her face is over the top of the picture
        if (part !== 'collar') {
          part = 'collar';
          oda.head(eye);
          const yaw = oda.root.rotation.y;
          collar.set(eye.x + Math.sin(yaw) * .09, eye.y - .23, eye.z + Math.cos(yaw) * .09);
          from.set(collar.x + Math.sin(yaw + 1.7) * .9, collar.y + .12, collar.z + Math.cos(yaw + 1.7) * .9);
          pencil.visible = true;
          pencil.position.copy(collar).lerp(from, .08);
          pencil.rotation.set(0, yaw + 1.7, .9);
        }
        const k = (t - WHEEL_AT) / (COLLAR_AT - WHEEL_AT), water = mix(collar.y - .11, collar.y + .045, k / .8);
        data.flood?.(water);
        if (water > pencil.position.y - .004) { // it floats, lies down and drifts off
          pencil.position.y = water + .004;
          pencil.rotation.z = T.MathUtils.damp(pencil.rotation.z, 0, 3, dt);
          pencil.rotation.y += dt * .5;
          pencil.position.x += Math.cos(oda.root.rotation.y + 1.7) * dt * .045;
          pencil.position.z -= Math.sin(oda.root.rotation.y + 1.7) * dt * .045;
        }
        frame(from, look.copy(collar), 19);
      } else if (t < MARA_AT && mara) { // Mara, who is watching it, with nothing round her and no sound
        if (part !== 'mara') {
          part = 'mara';
          pencil.visible = false;
          data.group.visible = false;
          mara.root.position.set(20, 0, 20);
          mara.root.rotation.y = 0;
          mara.update(.05, {still:true});
          mara.person.feel('fear', 1, .1);
        }
        mara.head(eye);
        from.set(eye.x + Math.sin(1.15) * 1.9, eye.y - .02, eye.z + Math.cos(1.15) * 1.9);
        const right = look.subVectors(eye, from).cross(camera.up).normalize();
        frame(from, look.copy(eye).addScaledVector(right, -.22).setY(eye.y - .05), 17);
        set.key.position.set(eye.x + 1.2, eye.y + .5, eye.z + .2);
        set.key.target.position.copy(eye);
        set.key.intensity = 3;
        set.rim.position.set(eye.x - .8, eye.y + .6, eye.z - 1);
        set.rim.target.position.copy(eye);
        set.rim.intensity = 9;
        mara.person.look(look.set(eye.x + .2, eye.y - .1, eye.z + 3), 1);
        const open = smooth((t - COLLAR_AT) / .7);
        for (const mesh of mara.person.meshes) {
          const jaw = Object.entries(mesh.morphTargetDictionary ?? {}).find(([name]) => /(^|_)jawOpen$/i.test(name))?.[1];
          if (jaw !== undefined) mesh.morphTargetInfluences[jaw] = .75 * open;
        }
      } else return true;
      return false;
    },
    /** Everything back as the set had it. */
    end() {
      pencil.removeFromParent();
      for (const mesh of own) if (mesh.parent) mesh.parent.visible = true;
      data.group.visible = true;
      data.flood?.(null);
      data.hold?.(null);
      if (mara) mara.root.visible = false;
    },
  };
}
