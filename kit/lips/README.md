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
    const {breath} = lips.apply(speech, dt);         // last line of update(); add breath * .03 to the chest if wanted

## Who drives what (agreed with acting)
While a take plays: lips own `jaw* mouth* tongueOut cheekPuff`, and the mood's mouth is turned down underneath, not removed.
Blinks and cheek squint: the stronger of the two. Brows: small accents added on top of acting's. Eyes, gaze, head: acting's.

## What is in the curves
Phones from pocketsphinx (BSD-2, `LICENSE-pocketsphinx.txt`; its en-us model and CMUdict come with it) on the known text.
Overlapping dominance blending, so lips round before a W or OO; m, b, p forced fully shut; f, v lip under teeth.
Unstressed syllables (from loudness, length, pitch) barely open; quiet direction and level make the whole line smaller.
Breaths before lines and in long pauses, blinks at phrase ends and hard sounds, brow lifts on leaned-on syllables.
Sighs, breaths and "uh"s that are no word in the script open the mouth a little by their loudness, with no shape.
`assets/voices/words.json` (the voice director's word times), when present, keeps those out of the alignment.

## Checked by number (345 takes, `report.json`; rerun prints the current figures)
Lips start a median 30 ms before the sound (99% within 0 to 60 ms, all within 60). Inside lines, word starts after a
pause sit a median 30 ms from where sound returns (88% within 60; most of the rest are audible breaths). Every m/b/p
closure reaches a sealed mouth; 94% of p/b land on a real dip in the sound. Nobody has heard it.

## Proof
`node kit/lips/test.mjs` plays every take through `lips.js` (closures, mood handed back).
`python3 kit/slot.py shot node kit/lips/proof/shot.mjs kit/humans/out/mara.glb` renders five takes: `proof/strip.jpg`.
