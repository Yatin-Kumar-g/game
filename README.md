# Dustline Runner

A 2.5D runner built with Phaser 3, TypeScript, and Vite. Cross a 600 m desert road divided into three sectors. Collect food and drifting energy cells to transform, or spend coins on a stronger blaster and impact armor.

## Play

If you downloaded the ZIP, extract it and open `play.html` in Chrome, Edge, or Firefox. This is a self-contained production build that works offline. For mobile browser play, serve the build over HTTP or HTTPS. For development from source, use Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Vite prints the local URL. Open that URL in your browser. To test on a phone on the same network, open the network URL from Vite.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer across three lanes | Left/Right or A/D | Drag the joystick left, center, or right |
| Fire the blaster | Hold Space | Hold Fire |
| Pause / resume | Escape | Pause / Resume buttons |
| Upgrade the blaster or armor | Open Garage | Tap Garage |

## Run rules

- The road speeds up at 180 m and 360 m. Cross 600 m with energy left to win.
- You start each run with 18 energy. Food gives 6 energy and a drifting cell gives 10. Your Scout suit unlocks at 25 energy and improves lane switching. The Vanguard suit unlocks at 52 energy and reduces collision damage.
- Crates break in one shot. Drones have three hit points. Barriers block shots and must be dodged. Collisions drain energy, which can cost you your current form. At zero energy the run ends.
- Coins update your wallet immediately. The garage pauses active runs and sells permanent blaster and armor upgrades. Your browser saves your wallet, upgrades, sound setting and best completed or failed run when local storage is available. The offline file and a hosted version can have separate saves.

## Build from source

```sh
npm run check
npm run build
npm run preview
```

The build outputs one self-contained file at `dist/index.html`. It can be hosted on static hosting or opened directly.

## Source layout

- `src/game.ts` holds road layouts, pickup and collision rules, forms, upgrades and saves.
- `src/road-scene.ts` projects the three-lane road in Phaser and draws the runner, enemies and visual effects.
- `src/main.ts` connects controls, sound, menus and stats to the game.
- `src/style.css` styles desktop and mobile layouts.
