# Parallax

The grid went down at 21:14. Only your hands still hold light. Walk through the rain, wake the lamps and carry the light home to the great lamp at the harbor.

Nobody dies here. People hit by your light sit down, an ember in their hands.

![The harbor street, seen from the title](./preview.jpg)

## Start

Run `npm ci` once, then `npm start`, and open [localhost:4783](http://localhost:4783/) in Chrome with hardware acceleration on. It works offline after installation and needs no account.

Choose **Carry it home** to play with your hands or **Play with mouse**.

## With your hands

Allow the camera. Sit in a lit room with your hands beside your shoulders. The video is processed on this computer and is neither recorded nor sent.

| Action | Hand |
| --- | --- |
| Gather light | Close your whole hand |
| Throw it | Throw the hand open toward the screen |
| Big burst | Close both hands, then open them together |
| Shield | Flat palm toward the camera |
| Give light gently | Close, then open slowly |

The [hand page](http://localhost:4783/hands.html) shows what the camera sees. Known limit: throws to the side with both hands are often missed.

## With the mouse

| Action | Mouse and keys |
| --- | --- |
| Aim | Move the mouse |
| Gather and throw light | Hold the left button, let go |
| Shield, or catch a light | Hold the right button |
| Second hand, for the big burst | Hold Space as well |
| Give light gently | Hold Shift as you let go |
| Pause | Escape |

## Checks

`npm test` runs the game tests. `npm run build` makes the shipped version, which `npm start` also does by itself.

The earlier five against five mode and [Port Meridian](http://localhost:4783/roam.html) are still in the source, but the title no longer leads to them.

Credits also appear in the game under Settings. Sources: [ATTRIBUTION.md](./ATTRIBUTION.md).
