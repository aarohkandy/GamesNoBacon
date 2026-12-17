# Gameplay recordings

These clips come from normal local matches and interactions in the built games. Each take starts from a fresh 1280 × 720 Chrome profile, uses mouse and keyboard, and records only that tab's rendered frames and the game's own Web Audio mix. No webcam, microphone or desktop permissions are needed. The player takes action through the regular controls. Parallax uses its loopback QA readout for timing. Crosswind listens to live snapshots from the player's socket.

Use an Apple Silicon Mac with installed Chrome, Python 3, Node 24, FFmpeg with VideoToolbox, and ffprobe. The game teams' production builds must already be present. The recorder borrows Playwright from the launcher's QA installation and uses the Crosswind dev dependencies for static checks.

From this directory, choose one scene at a time.

```sh
sh check.sh
node capture.mjs crosswind
node capture.mjs orbital
node capture.mjs flypast
node capture.mjs city
node capture.mjs lantern
node capture.mjs helm
```

Each invocation enters the suite's shared browser queue automatically. Do not wrap the command in a second lock. Only the browser phase holds the lock. It binds ephemeral loopback ports and closes the game and browser before encoding. Source timestamps determine frame durations. The 30 fps MP4 container does not measure the game's frame rate. If Chrome or the game stalls, repeat the take when load is lower.

The named MP4 in the workspace's Gameplay directory is replaced only after a complete capture, encoding and verification. A repeat can play out differently because combatants, routes and physics are live. The verifier checks stream format and duration, decodes the entire clip, and rejects silent or frozen takes.

```sh
node verify.mjs ../../Gameplay/*.mp4
```
