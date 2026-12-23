// Morph weights by ARKit name, falling back to the names our MPFB bodies carry.
export const ALIAS = {
  eyeBlinkLeft:'blinkL', eyeBlinkRight:'blinkR', jawOpen:'jawOpen', mouthPucker:'mouthPucker', mouthClose:'mouthClose',
  mouthStretchLeft:'mouthWide', mouthStretchRight:'mouthWide', browInnerUp:'browUp', browDownLeft:'browDown',
  browDownRight:'browDown', mouthSmileLeft:'smile', mouthSmileRight:'smile', mouthFrownLeft:'frown', mouthFrownRight:'frown',
};

/** set(arkitName, value) on every mesh that has it (or its alias); never lowers a weight when `add`. */
export const morpher = meshes => (name, value, add = false) => {
  for (const mesh of meshes) {
    const d = mesh.morphTargetDictionary;
    const i = d[name] ?? d[ALIAS[name]];
    if (i !== undefined) mesh.morphTargetInfluences[i] = add ? Math.max(mesh.morphTargetInfluences[i], value) : value;
  }
};

export const MOODS = {
  storm:{browDownLeft:.35, browDownRight:.3, mouthFrownLeft:.15, mouthFrownRight:.15},
  tension:{browDownLeft:.35, browDownRight:.45}, machine:{browDownLeft:.2, browDownRight:.2},
  grief:{browInnerUp:.45, mouthFrownLeft:.45, mouthFrownRight:.35}, hush:{browInnerUp:.2, mouthFrownLeft:.15, mouthFrownRight:.15},
  warm:{mouthSmileLeft:.3, mouthSmileRight:.22, browInnerUp:.1}, dawn:{mouthSmileLeft:.18, mouthSmileRight:.18},
  rain:{browDownLeft:.1, browDownRight:.14}, fear:{browInnerUp:.6, jawOpen:.1}, resolve:{browDownLeft:.25, browDownRight:.2},
};
