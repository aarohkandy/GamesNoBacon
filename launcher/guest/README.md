# Parallax guest Mac

The guest package runs the trusted local Parallax client on the second Mac. The browser asks for camera permission on its own loopback origin. After a validated join the guest sends match controls or in-game explorer positions, actions and collected recorder flags to the fixed host. Camera frames, landmarks, pose tracking, HTTP requests and files stay local. Guest and host must use the same game release.

The player instructions are in [HOW TO PLAY.txt](HOW%20TO%20PLAY.txt). The archive includes an Apple Silicon Node runtime, its license, the ws library and its license, Three.js notices, and all font and MediaPipe notices from the game. The launcher script is local and unsigned. A quarantined download may require approval under the user's normal macOS policy. The regular host link still supports keyboard play.

## Refresh a release on the build Mac

Build the current Parallax game first. Then in this guest directory run

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run lint
npm run typecheck
npm test
npm run bundle -- --release
```

Use the installed Node.js 24.2 or later, with the Node.js Foundation–signed macOS arm64 distribution, with its original LICENSE beside the bin directory. The packager verifies the signer and checks the copied game, both camera model hashes and the executable bits. It extracts and runs the package on loopback before moving the archive into place. Only the final ZIP goes to the second Mac. Without `--release`, it goes to ignored `out/` for testing.

The tests temporarily bind the real Parallax LAN-mode server to **127.0.0.1 only**, and use two WebSocket clients. They cover the four arena links, sharing a roster, buying, input acknowledgment, reconnecting to the same seat, failed integrity checks, invalid invites, unexpected commands and foreign browser origins. No physical webcam, real Wi-Fi guest or browser permission is required by these tests.

The second player runs the current tactical input sampler, the `pulse` function extracted from the game's entry point and the real browser connection module. Synthetic movement drives the sampler. Tests require the host to acknowledge the camera packet with both timing fields, stay connected after a release and restore the same seat with the production reconnect proof. If the serializer moves or gains a field, review the relay's allowlist before packaging.

## Scope

Only private IPv4 addresses on a directly connected subnet and port 4783 are accepted. The helper checks local subnet masks to reject network and broadcast addresses. On 192.168.20.0/23, for example, both 192.168.20.255 and 192.168.21.0 can be hosts, while 192.168.20.0 and 192.168.21.255 are reserved.

The in-game invitation chooses the arena and either a private match or a shared exploration. In Explore together up to four guests including the host share the same story, with a separate room for each world. Leaving the room keeps solo progress intact. The last exit resets the room. If only a private address is entered, the guest must select the host's arena before joining. A fresh loopback port is allocated on each launch. Any game settings or camera grants stored by the browser can thus reset between sessions. The helper deliberately does not contact a remote HTTP metadata API, publish files or act as a general proxy. Its guest lobby cannot show a live roster or the host's difficulty before the first match snapshot. The LAN transport is unencrypted and should only be used on a trusted network.
