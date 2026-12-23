# Crosswind

A northern port, 1947, the night of the tram strike. Five players on each side, two sites, first to five rounds. **Strike Night** is seven matches in one city that remembers what happened in the ones before.

![The avenue on Blackwater, seen from the title](./preview.jpg)

## Start on this Mac

Run `npm start` in this folder, then open [Crosswind](http://127.0.0.1:4781) in a desktop browser with WebGL 2 and hardware acceleration. Choose **Strike Night** for the campaign, **Play** for a single match or **Match setup** for the map, side and bots. The server fills the other places with bots. Press **Q** for a quick buy and **Enter** to skip the wait.

## Play together over Wi-Fi

1. Put both computers on the same trusted private network. Only one computer needs the game installed.
2. Stop any running solo server with Control+C. On the host, run `npm run lan`. Allow incoming connections for Node on your private network if macOS asks.
3. On the host, open [Private LAN](http://127.0.0.1:4781/?mode=lan), choose an arena, a bot level and a team, then select **Host match**. You can shop while waiting.
4. Press **Esc** to copy the invite. Open that exact address on the second computer. Choose the same team to play together or the other team to face off. Select **Join match**. The 15-second purchase clock starts when the second player arrives. The host can instead press **Enter** in the arena to start with bots.

The first player sets the arena and difficulty. **Auto** puts each arriving player on the side with more available places. Later arrivals spectate until the next round. If Wi-Fi briefly drops, keep the tab open. The game retries automatically and reserves your place for 20 seconds. A bot plays your position during an interruption, including taking damage or getting tagged out. Leaving through the menu frees your place immediately.

The invite uses your private IPv4 address. A loopback address only works on the host. If the second computer cannot connect, check the current address in the host's menu, the firewall, and whether your router isolates guest devices. This game is for a trusted LAN. It does not provide internet matchmaking, encrypted transport or a room password.

## Win the round

**Ember** can link at either A or B. Stop inside the site and hold **E** for three seconds. Protect the relay through the 35-second upload. **Tide** can interrupt the upload by standing near the device and holding **E** for four seconds. Tagging out the opposition before a link or defending until time expires also ends the round. A live upload must still be disconnected even if Ember has no players left.

Press **Q** in the arena to buy the suggested kit or **B** to choose individual items. Surviving players keep their equipment. Armor repairs only charge for damage. The round report shows your tags, assists, damage dealt and the credits you actually earned, including any objective bonus. Level 1 is suitable for exploring and level 10 is the extreme challenge.

Use **Z** to call A or **X** to call B before a link begins. Only teammates see your call. A responding bot acknowledges it on the radar. Defenders still leave a player watching the other site when they can.

**Blackwater** has a switch on each approach to the tram. Look for the brass switch marks near the middle of the plan and the switch boxes in the street. Either team can hold **E** beside one to move Tram 17 east once per round. This opens Clock Avenue and changes the cover on the east side. Bots can operate the switches too. Choose **Cape Solis** or **Frostline** in the lobby for alternate layouts and daylight conditions.

| Action | Control |
| --- | --- |
| Look and move | Mouse and WASD |
| Walk, crouch, jump | Shift, C or Control, Space |
| Tag, focus, reload | Left click, hold right click, R |
| Primary, sidearm | 1, 2 |
| Buy, interact | B, hold E while stationary |
| Scoreboard, menu | Hold Tab, Esc |
| Watch the next teammate | Left click after elimination |
| Speed up solo spectating | Hold F for 4× speed |

After the match, press **Enter** to rematch immediately or **M** to return to setup. A new match otherwise starts after ten seconds. The host can also choose **Change match** from the Esc menu to bring everyone back to setup. Guests can choose a side while they wait. When the host picks another arena, use **Switch to** and then **Join match**. **Take over hosting** lets a guest start the next match if the host leaves.

Esc pauses solo play. LAN rounds continue. Click the arena to recapture the pointer if the browser releases it. Graphics, volume and mouse sensitivity are in **Settings**. Medium is the default. Low reduces resolution and reflection cost for tight memory budgets.

## Verification and credits

Run `npm run check`, `npm run typecheck`, `npm run build` and `npm test`. Tests run serially. `npm run test:matches` plays three complete first-to-five matches at 60 simulation steps per second, checks bot movement and purchases, and verifies each rematch. Supply another seed and level with `npm run test:matches -- 123 6`. The browser checks require Google Chrome on macOS or Playwright's Chromium elsewhere. Run `npm run test:browser` for a complete two-client round, `npm run test:browser -- --quick` for solo, or `npm run test:browser -- --tram` to exercise the Blackwater switches during a match. Add `--setup` to the two-client test to switch arenas, sides and difficulty after the round. Use `--ridge --coop` for same-team play and shared calls on Frostline. These checks create their own short-lived local server and write JPEGs under `artifacts/`.

See [STATUS.md](./STATUS.md) for measured results and the headless simulation API. [ATTRIBUTION.md](./ATTRIBUTION.md) lists bundled texture and typeface credits. The arenas, equipment, athletes, sounds and simulation are original. Lighting and movement research included [Counter-Strike 2's public overview](https://www.counter-strike.net/cs2), the [Black Rain demonstration](https://blackrain-last-district-7gz.tokengremlin.chatgpt.site/), [Afterlight's developer notes](https://developers.openai.com/blog/building-afterlight-with-astra) and a [Three.js wet-ground breakdown](https://github.com/ektogamat/threejs-conference/blob/main/docs/techniques/wet-ground.md).
