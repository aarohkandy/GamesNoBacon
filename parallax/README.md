# Parallax

Run `npm ci` once, then `npm start`. Open [localhost:4783](http://localhost:4783/) in Chrome with hardware acceleration on. The game builds automatically, works offline after installation and needs no account. Use **Settings → Low** if motion feels sluggish.

## Play your first match

Pick an arena and **Solo vs bots**. The arrows by the arena name switch between Aphelion and Rain District. Choose **Ember** to attack or **Tide** to defend. Start with **Play with keyboard** or **Start with camera**. For untimed practice with two holographic targets, choose **Practice with camera**. No opponents or match clock start until you select **Start match** or hold your left hand on your right shoulder.

Buy during the first 15 seconds. Vector and armor together cost 2,950 of your initial 3,200 credits. Follow A or B on the radar. Ember holds the link command at either site for three seconds, then protects the upload. Tide holds the same command at the active device for four seconds to disconnect it. The first team to five rounds wins.

### Camera

Allow video at localhost. Sit or stand facing the screen with your head and shoulders visible. Knees and relaxed hands can stay out of frame. Center yourself with arms relaxed for about a second. Use a well-lit room and give your hands space to move in front of your body. Adjust your distance if the guide cannot find your shoulders.

| Action | Gesture |
| --- | --- |
| Move | Raise your left hand to walk. Lift it above eye level to run. Lower it to stop. Shift sideways to strafe. |
| Rest your arms | Press T for torso navigation. Lean toward the camera to advance, away to retreat and sideways to turn. Return to center to stop. |
| Aim and tag | Raise your right hand near your shoulder. Move it to steer. Show an open hand, then pinch thumb and index finger. Release and pinch again for single tags. |
| Focus, reload or swap | Show an open left hand on the left, then hold a pinch at your lower chest to focus, at chest height to reload or above your eyes to switch equipment. Rest it at your desk to disengage. |
| Jump or crouch | Dip and rise promptly to jump. Stay lowered to crouch. |
| Buy a kit | During the buy phase, hold your left hand on your right shoulder for 1.2 seconds. The offer shows equipment and cost. |
| Link or unlink | Lower your left hand in view, then hold it on your right shoulder at the site. |

**V** toggles the mirrored view. **H** opens hints. **L** starts a fresh player lock. After an interruption, relax your arms and return to the center. If someone crosses your position or you leave for too long, recalibrate. The lock uses body position, proportions and continuity. It cannot authenticate identity. **Use keyboard** releases the camera. Press **Esc** during a round to change input methods without giving up your seat or purchases.

### Keyboard and mouse

Click to capture the pointer. Move with **WASD**, look with the mouse or arrow keys, tag with left click or **F** and focus with right click. **B** buys gear, **1/2** switch equipment, **R** reloads and **E** links. Hold **Shift** to walk quietly or **C** to crouch. **Space** jumps. Hold **Tab** for scores. **Esc** opens the match menu. Solo play pauses, LAN play continues.

### Private LAN

Stop the local server and run `npm run lan` on one Mac. Open localhost on that Mac. Friends on the same private network use the printed local address. Choose **Private LAN** and the same arena on all devices. The first player sets the map and bot level. Bots fill empty seats. New arrivals during live play enter at the next buy phase. Plain HTTP guest addresses use keyboard and mouse.

## Find the power stations

Follow the lightning bolt on the radar. Stand by the panel and hold **E** or your left hand on your right shoulder for 1.2 seconds. Only one charge is available per round. Either team can use the field for 20 seconds.

- **Aphelion** has the Hull Rail lift by the west stairs. Jump on the cyan pad and move west in the air to land on the upper catwalk.
- **Rain District** has the Relay capacitor outside the club near B. Activation fills your reserves and opens the Arcade passage for the rest of the round. Reload inside the pink field for double speed.

## Explore

In Aphelion, turn around at Arrivals to see the docked Tern. Watch the service skiff sweep through Transfer during the buy phase. Look up from midfield for the Kestrel flyby. Try the upper Hull Rail on the west side. Rain District has a second-storey Relay Club overlooking B. Each arena hides two radio receivers. Aim at one up close and hold the link command.

**Free roam** opens [Port Meridian](http://localhost:4783/roam.html). Walk straight to Iri to begin. Use **E** to talk, **1/2** to answer, **M** for the chart and **J** for the journal. Shift runs in this mode. **C** recalibrates the camera. Progress saves in this browser, and starting over requires confirmation.

## Local data and checks

The browser runs the bundled MediaPipe pose and hand models in a worker. It neither records nor uploads camera frames. The local host receives conventional game input and handles match simulation. Preferences, discovery flags and Free roam saves stay in local browser storage. LAN reconnect tokens use session storage.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. With the local server running, `npm run test:browser` checks both tactical arenas and `node tests/game.browser.mjs` checks Free roam. `node tests/lan.browser.mjs` opens two clients against an isolated loopback host. Run browser checks one at a time.

Optional model integration checks use Chrome’s fake camera and FFmpeg. Run `TACTICAL=1 node tests/fixture.browser.mjs`, then omit the variable for Free roam. The test downloads a checksum-pinned, public Google MediaPipe sample once. It never opens the physical camera. Normal play requires no downloads. MediaPipe and font notices ship beside their files.

The game uses the team's own local tactical simulation and original arenas, characters, spacecraft and audio. Rendering research included the [Afterlight developer notes](https://developers.openai.com/blog/building-afterlight-with-astra), [Black Rain creator post](https://x.com/TokenGremlin/status/2131546330287784256), [Three.js environment filtering](https://threejs.org/docs/pages/PMREMGenerator.html) and [planar reflection documentation](https://threejs.org/docs/pages/Reflector.html).
