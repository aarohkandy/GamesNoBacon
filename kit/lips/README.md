# kit/lips: faces that speak the recorded takes

`data/<id>.json` is one voice take as face curves at 60 fps (ARKit names), `<id>` = the `.m4a` name = `dialogueId(speaker, text)`.
`lips.js` plays it on the audio clock. ARKit heads get every channel; MPFB bodies get the ten morphs they have.

**Rebuild after new voices** (about 30 s; reads `GamesNoBacon/afterlight/assets/voices`, runs on render-2, cores 64-79):

    sh kit/lips/rerun.sh

It also refreshes `afterlight/assets/lips/` once that folder exists. New invented words go in `SAY` in `align.py`.

## Hook-up (Afterlight)
Copy `lips.js` to `src/film/kit/lips.js` and `data/` to `assets/lips/`. Then:

`film.js` (director):

    import { loadTrack } from './kit/lips.js';
    // in listen(audio, url), next to envelope(url):
    loadTrack(url.replace('/voices/', '/lips/').replace('.m4a', '.json')).then(t => { take.lips = t; }).catch(() => {});
    // beside mouth(who):
    const speech = who => who === line.who && voiceFor === line.key && voice?.lips && !voice.audio.paused && !voice.audio.ended
      ? {track: voice.lips, time: voice.audio.currentTime} : null;
    // at the actor update:
    actor.update(dt, {look, mouth: mouth(who), mood: line.mood, speech: speech(who)});

`cast.js` (acting):

    import { createLips } from './kit/lips.js';
    const lips = createLips(model);                  // in createActor, after the head is on
    update(dt, {..., speech = null})                 // face.update(.., mouth: speech ? 0 : jaw), no extra pucker while speech
    const cue = lips.motion(speech, dt);             // early in update(): {pitch, yaw, roll, gazeX, gazeY, breath}
    // add pitch/yaw/roll to the head, offset the look target by gazeX/gazeY * distance, breath * .03 on the chest
    lips.apply(speech, dt);                          // last line of update()

## Who drives what (agreed with acting)
While a take plays: lips own `jaw* mouth* tongueOut cheekPuff` and the blinks, and the mood's mouth is turned down
underneath, not removed. Brows, nose, squint, wide eyes: added to or the stronger of the two. Head nods, drift, chest
breath and look-aways come from the take through `motion()`; where the eyes look stays acting's.

## What is in the curves
Phones from pocketsphinx (BSD-2, `LICENSE-pocketsphinx.txt`; its en-us model and CMUdict come with it) on the known text.
Overlapping dominance blending, so lips round before a W or OO; m, b, p forced fully shut; f, v lip under teeth.
Unstressed syllables (from loudness, length, pitch) barely open; quiet direction and level make the whole line smaller.
Breaths in long pauses and before lines that start late enough to hold one; blinks at phrase ends, hard sounds and
gaze jumps; brow lifts on leaned-on syllables; cheeks and nose folds with wide vowels. One feeling per line (angry,
scared, sad, tired, warm, neutral) from the voice director's direction: `FEELING` and `UNDER` in `align.py`.
Head: a dip on stresses, slow drift, lower chin when sad or tired. Eyes: away while finding the words and in long
pauses, back for the word that matters, small jumps in between.
Sighs, breaths and "uh"s that are no word in the script open the mouth a little by their loudness, with no shape.
`assets/voices/words.json` (the voice director's word times), when present, keeps those out of the alignment.

## Checked by number (rerun prints current figures and writes `report.json`)
Lips start a median 30 ms before the sound (99% within 0 to 60 ms, all within 60). Inside lines, word starts after a
pause sit a median 25 ms from where sound returns (89% within 60; most of the rest are audible breaths). Every m/b/p
closure reaches a sealed mouth; 93% of p/b land on a real dip in the sound. Nobody has heard it.

## Proof
`node kit/lips/test.mjs` plays every take through `lips.js` (closures, mood handed back, head and eyes come to rest).
`python3 kit/farm.py run afterlight --scale 1 --no-build -- node kit/lips/proof/live.mjs` films the game's own actor saying
two takes under the b-7 close-up light, with sound, to `proof/live.mp4` (args: who, mood, take ids or `stills` for the
lid check, output). It fails if the white of an open eye ever goes dark, or if bright green behind the head shows
anywhere round the mouth. Name new head files after the output so the job carries them.
Talking opens the jaw at most .4 of its range; only lines at level `s` (shouts) go to .75.
`python3 kit/lips/proof/compose.py --plot ...` draws loudness against jaw and lips for one take.

## Known gaps
No breath before a line that starts at once: the film would have to hold the audio 0.3 s and pass a negative time.
No frame time measured on a Mac. If an eye ever turns black: a lid morph was held more open than skin.js's own blink,
which also shades the eyeball; `lips.js` must never write less than what was underneath.
