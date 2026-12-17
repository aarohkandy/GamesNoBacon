// A finale is a physical instrument and its surroundings. The instrument
// owns the camera. Reflections in the set need its current pose each frame.
export function stage(createSet, createInstrument) {
  return (scene, options) => {
    const set = createSet(scene, options);
    let instrument;
    try {
      instrument = createInstrument(scene, options);
    } catch (error) {
      set.dispose();
      throw error;
    }
    let closed = false;
    return {
      ...instrument,
      update(t, dt) {
        instrument.update(t, dt);
        if (!closed) set.update(t, dt);
      },
      dispose() {
        if (closed) return;
        closed = true;
        try { instrument.dispose(); }
        finally { set.dispose(); }
      },
    };
  };
}
