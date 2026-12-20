import { Soundscape } from './audio.js';
import { DialogueTrack, createReplay } from './dialogue.js';
import { voiceCatalog } from './voice-catalog.js';

// Each open game starts at zero. Saved settings can remember a preferred
// level, but only the speaker button and volume slider can turn it on.
export function createSoundSession(warn) {
  const sound = new Soundscape();
  const onActivity = active => sound.setSpeaking(active);
  const voice = new DialogueTrack(voiceCatalog, {
    onActivity,
    onError(error) {
      console.warn('Afterlight speech', error);
      if (volume && voices) warn('This line could not be played. The next voice will try again.');
    },
  });
  const replay = createReplay(voiceCatalog, {
    onActivity,
    onError(error) { warn('Could not replay this line. The transcript is still available.',error); },
  });
  let volume = 0;
  let voices = true;

  function setVoices(enabled) {
    voices = enabled;
    const level = voices ? volume / 100 : 0;
    if (!level) voice.stop();
    voice.setVolume(level);
    replay.setVolume(level);
  }

  return {
    sound, voice, setVoices,
    get volume() { return volume; },
    get replay() { return volume && voices && voice.available ? replay : null; },
    speak(speaker, words) {
      if (volume && voices) voice.start(speaker, words);
    },
    async setVolume(value) {
      const enabling = !volume && value > 0;
      volume = value;
      sound.setVolume(volume / 100);
      setVoices(voices);
      if (enabling && !await sound.start() && volume && !document.hidden) {
        warn('Sound is unavailable. Check this browser’s audio permissions.');
      }
    },
    stopReplay() { replay.stop(); },
  };
}
