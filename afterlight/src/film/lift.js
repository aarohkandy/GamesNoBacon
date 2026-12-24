// The desk's own key (sets/office.js), taken by your own hand (moments.js 'authority:1'): one key, never a copy.
// The hand comes in, pinches the end of the shank and takes it up off the desk; let go and it goes back.
import * as T from 'three';

const PITCH = .85, FAR = .66, HIGH = .15;
const smooth = k => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

export function takeKey({root, tag, ring, home}) {
  const aim = new T.Vector3(home.x - .065, home.y + .075, home.z), at = new T.Vector3(), v = new T.Vector3();
  // the way the card lies from the ring, and the axis that lets it fall from there
  const axis = new T.Vector3(.11, 0, .077).normalize();
  root.updateMatrixWorld(true);
  const low = ring.getWorldPosition(v).y;
  // one card on the ring: the story's copy of it (office-stage.js) is not left behind on the desk
  const written = root.parent?.children.find(o => o.userData.keyTag), shown = written?.visible ?? false;
  function move(k) {
    root.position.set(home.x, home.y + k * HIGH, home.z + k * .03);
    root.rotation.set(k * .2, 0, k * .16); // its face turns up to you, and the ring end hangs
    root.updateMatrixWorld(true);
    // the card stays on the wood until the ring has lifted far enough for it to hang
    tag.quaternion.setFromAxisAngle(axis, Math.min(1.05, Math.asin(Math.min(1, Math.max(0, ring.getWorldPosition(v).y - low) / .16))));
    root.updateMatrixWorld(true);
  }
  return {
    aim,
    /** The camera over the desk, then the key and the hand `k` of the way through it. */
    frame(camera, hand, pose, k, come) {
      const reach = smooth(k / .25);
      move(Math.min(1, Math.max(0, (k - .22) / .78))); // off the wood well before half
      if (written) written.visible = false;
      const far = FAR * (1.1 - .1 * come);
      camera.position.set(0, Math.sin(PITCH), Math.cos(PITCH)).multiplyScalar(far).add(aim);
      camera.lookAt(aim);
      camera.fov = 34;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (!hand) return far;
      // before it closes: just off the key, toward you and a little above, fingers open
      at.copy(root.position);
      at.x += .05 * (1 - reach);
      at.y += .035 * (1 - reach);
      at.z += .045 * (1 - reach);
      hand.root.visible = true;
      pose(hand, at, {grip:'pinch', curl:.1 + .9 * reach, size:.9}, [.95, -2.7]);
      return far;
    },
    rest() { move(0); if (written) written.visible = shown; },
  };
}
