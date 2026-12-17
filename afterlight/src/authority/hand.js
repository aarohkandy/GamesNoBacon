// Pointer travel and time held advance the same three ink strokes.
// Completing a signature never commits the choice. The key must change hands.
export class Signature {
  mode = 'survey';
  progress = 0;
  #paused = false;
  #held = false;
  #assist = false;

  pickUp() {
    if (this.#paused || this.mode !== 'survey') return;
    this.mode='writing';
  }

  putBack() {
    if (this.#paused) return;
    this.mode='survey';
    this.progress=0;
    this.#held=this.#assist=false;
  }

  pause(value) {
    this.#paused=value;
    if (value) this.#held=false;
  }

  hold(value) {
    this.#held=Boolean(value && !this.#paused && this.mode==='writing');
  }

  assist() {
    if (this.mode==='writing' && !this.#paused) this.#assist=true;
  }

  drag(fraction) {
    if (this.#paused || this.mode!=='writing' || !Number.isFinite(fraction)) return;
    this.progress=Math.min(1,Math.max(this.progress,fraction));
    if (this.progress===1) {
      this.mode='signed';
      this.#held=this.#assist=false;
    }
  }

  update(dt) {
    if (this.#assist || this.#held) this.drag(this.progress+dt/1.95);
  }
}
