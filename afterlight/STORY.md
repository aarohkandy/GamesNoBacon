# Afterlight · story and engine contract

It is one in the morning on the last night of winter. The sea wall breaks at two. An **afterlight** is a brass lantern holding a dead person's last ninety seconds. You can see it once, or burn it for power: a boat, a pump. The city charges storage for every lantern. When the rent goes unpaid it keeps the lantern and quietly burns it for power.

Mara Venn carries the lanterns home. The last one in her bag tonight is her mother's. Mum drowned nine years ago and the whole city says she opened the gate on her own street. Her ninety seconds show Director Voss ordering it, and Mum refusing until the two of them turned the wheel together. Tonight Voss has sent Mara's little brother Teo the same order.

What Mara wants, in order: find out what Mum did; keep Teo's hand off the wheel; get him, and the street, through the night.

## Cast
- Mara Venn · player · courier, quiet and dry. Yellow coat, black bob, Mum's red pencil behind her ear from the first act on.
- Teo Venn · her little brother, pump fitter, red work suit. Alive at the start of every finale.
- Sil Ader · ferry skipper, Mara's ex, grows fruit trees on her deck. Alive at the start of every finale.
- Director Voss (cast id `ines`) · gave the order nine years ago. Grey hair, navy collar, a mole on the left cheek. Her face is on the poster before she ever speaks.
- Mum (Oda Venn, cast id `oda`) · seen only in her ninety seconds and in one photograph.

## Telling rules
1. One invented word: afterlight. Everything else has a plain name: our street, the pumps, the city, the radio, power, Sil's boat, the debt ship, the boat bridge.
2. Speech only. No narrator, no second person, no caption that describes an action. If something happens, it is staged (`stage`) or written in the world (`writing`).
3. A face, a name and a relation come together: Teo is her little brother on the line where he is first shown.
4. One goal (`node.goal`) and one clock (`node.time`, in the world as a clock tower, a wall clock or a tide) on every scene.
5. Show it, then name it.
6. Every choice is two physical things or two people, and its consequence is seen.
7. Never more than 25 seconds without something for the player to do.
8. Spoken lines stay under about 16 words.
9. In the first four minutes, on every path, a new player hears: what an afterlight is, that the city burns unpaid ones, that Teo is her little brother, that Sil is her ex, and that the woman on the poster is Voss.
10. Every ending says aloud what happened at two o’clock to our street and to the hill.
11. Where two choices in a row look alike, each carries a hint that says what is at stake.

## Time
01:00 the delivery. 01:30 Teo's deadline and the one switch. 02:00 the wall breaks. Endings run from 02:00 into the next day, and one a year later.

## Code contract
Chapter files export arrays of nodes: `{ id, chapter, title, place, time, art, mood, lines, choices, seconds?, goal?, writing?, stage? }`. `story/index.js` fills `goal` for route scenes that do not name one.

- `lines`: `[speaker, text | state => text, art?]`. Every line has a speaker and is recorded; the recording's name is a hash of speaker and exact text (`src/dialogue-id.js`), so any edit needs a new take.
- `choices`: `{ id, label, to, hint?, when?, set?, bond?, timeout?, hold? }`. Label at most 40 characters, hint 60. Exactly one hidden `timeout` choice per timed node.
- `writing`: the words the sets must show in the world for this scene (signs, tags, headlines, clocks).
- `stage`: staging notes, `when | shot:subject | actor: hands, feel, >look ; actor: ... | note`. `story/stage.js` parses them into clips, cues and feelings from the shared people kit. A note that is not about an actor says what the picture does, or what the player can do (`player holds: ...`).

State is `{flags, bonds}`. Flags: `light` 'played' | 'sealed', `ledger`, `fleet`, `evacuated`, `key`, `archive`, `teoCarries`, `ferryLoad`, `ferryPromise`, `spireRecord`, `spirePassenger`, `spirePatch`, `spireSigned`. Bonds: `teo`, `sil`, `ines`. At 1 or more that person will trust Mara with something dangerous.

Scene ids and choice ids are what saves are made of. Do not rename them. A rewritten scene may change its number of lines: `progress.js` moves an old save back to the scene's last line.

Chapters 1 to 4 are shared (`opening.js`). Chapters 5 and 6 are three routes: `pump.js` (with Teo), `spire.js` (the tower, with Voss), `ferry.js` (the water, with Sil). Chapter 7 is 81 endings, each with its own lines, stage notes and summary (`*-summaries.js`).
