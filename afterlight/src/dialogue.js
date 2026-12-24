import { dialogueId } from './dialogue-id.js';

// One short file per utterance. A cut invalidates every delayed play promise
// and every event from the previous speaker, including a late media error.
export class DialogueTrack {
  #catalog;
  #create;
  #clip = null;
  #error;
  #onActivity;
  #speaking = false;
  #paused = false;
  #volume = .72;
  #stamp = 0;
  #watchdog;
  #wire;

  // wire(audio) may give level(value, seconds) for that element (Soundscape.voiceLine): no word is then cut
  // on or off in one sample. Without it the element's own volume is used.
  /** @param {any} catalog
   *  @param {{create?:(url:string) => any, wire?:(audio:any) => any, onActivity?:any, onError?:any}} options */
  constructor(catalog, {create = url => new Audio(url), wire = () => null, onActivity, onError}) {
    this.#catalog = catalog;
    this.#create = create;
    this.#wire = wire;
    this.#onActivity = onActivity;
    this.#error = onError;
  }

  get available() { return Object.keys(this.#catalog).length > 0; }
  get speaking() { return this.#speaking; }
  get remaining() {
    if (!this.#clip) return 0;
    return Math.max(0, this.#clip.duration - this.#clip.audio.currentTime);
  }

  #activity(value) {
    if (this.#speaking === value) return;
    this.#speaking = value;
    this.#onActivity(value);
  }

  setVolume(value) {
    this.#volume = Math.max(0,Math.min(1,value));
    if (this.#clip?.level) this.#clip.level(this.#volume, .03);
    else if (this.#clip) this.#clip.audio.volume = this.#volume;
    this.#activity(Boolean(this.#clip && this.#volume && !this.#paused));
  }

  setPaused(value) {
    if (value === this.#paused) return;
    this.#paused = value;
    if (!this.#clip) return;
    if (value) {
      const stamp = ++this.#stamp;
      clearTimeout(this.#watchdog);
      const {audio, level} = this.#clip;
      if (level) {
        // 20 ms is the shortest change the ear does not hear as a click; the timer waits out the audio clock's lag.
        level(0, .02);
        setTimeout(() => { if (stamp === this.#stamp) audio.pause(); }, 60);
      } else audio.pause();
      this.#activity(false);
    } else this.#play();
  }

  #play() {
    if (!this.#clip || this.#paused) return;
    const stamp = ++this.#stamp;
    this.#activity(this.#volume > 0);
    // An interrupted fetch must never hold the score or auto-play indefinitely.
    // A set compiling can block the page past the limit while the voice plays on: that is no stall.
    const arm = from => this.#watchdog = setTimeout(() => {
      if (stamp !== this.#stamp) return;
      const {audio} = this.#clip;
      if (audio.ended) this.stop();
      else if (audio.currentTime > from) arm(audio.currentTime);
      else {
        this.stop();
        this.#error(new Error('Voice playback stalled'));
      }
    }, Math.ceil(this.remaining * 1000) + 5000);
    arm(this.#clip.audio.currentTime || 0);
    // a resume within the 25 ms of a pause: the element never stopped, so no 'playing' comes
    if (this.#clip.level && this.#clip.audio.paused === false) this.#clip.level(this.#volume, .02);
    this.#clip.audio.play().catch(error => {
      if (stamp !== this.#stamp) return;
      this.stop();
      this.#error(error);
    });
  }

  start(speaker, text) {
    this.stop();
    if (!speaker) return;
    const id = dialogueId(speaker,text);
    const duration = this.#catalog[id];
    if (!(duration > 0)) return;
    const audio = this.#create('./assets/voices/' + id + '.m4a');
    const level = this.#wire(audio);
    this.#clip = {audio,duration,level};
    if (level) audio.onplaying = () => { if (this.#clip?.audio === audio && !this.#paused) level(this.#volume, .02); };
    else audio.volume = this.#volume;
    audio.onended = () => { if (this.#clip?.audio === audio) this.stop(); };
    audio.onerror = () => {
      if (this.#clip?.audio !== audio) return;
      const error = audio.error || new Error('Could not decode line ' + id);
      this.stop();
      this.#error(error);
    };
    this.#play();
  }

  stop() {
    this.#stamp++;
    clearTimeout(this.#watchdog);
    if (!this.#clip) return;
    const {audio, level} = this.#clip;
    this.#clip = null;
    audio.onended = audio.onerror = audio.onplaying = null;
    const release = () => { audio.pause(); audio.removeAttribute('src'); audio.load(); };
    if (level && !audio.paused && !audio.ended) {
      level(0, .02);
      setTimeout(release, 60);
    } else release();
    this.#activity(false);
  }
}

// The story clip stays paused at its exact playback time behind field notes.
// A transcript audition owns a separate track and cannot advance the story.
export function createReplay(catalog,options) {
  let notify = null;
  const preview = new DialogueTrack(catalog,{
    ...options,
    onActivity(active) {
      options.onActivity(active);
      if (!active) finish();
    },
    onError(error) { finish(); options.onError(error); },
  });
  function finish() {
    const callback = notify;
    notify = null;
    callback?.();
  }
  function stop() {
    preview.stop();
    finish();
  }
  const has = (speaker,text) => Boolean(speaker && catalog[dialogueId(speaker,text)] > 0);
  return {
    has,stop,
    play(speaker,text,onFinish) {
      stop();
      if (!has(speaker,text)) { onFinish(); return; }
      notify = onFinish;
      preview.start(speaker,text);
    },
    setVolume(value) {
      if (!value) stop();
      preview.setVolume(value);
    },
  };
}
