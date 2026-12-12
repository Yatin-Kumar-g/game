# Dustline Runner

An original 3D squad shooter built with Three.js, TypeScript, and Vite. Lead your divers along a floating ocean causeway, recruit allies, clear waves of reef creatures, and defeat the Leviathan.

WebGL 2 enables the 3D scene. Browsers without WebGL 2 use the Phaser canvas view with the same rules and controls. Models, animations and effects are generated in code, so the game needs no external art downloads.

## Play

For development from source, use Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Vite prints the local URL. Open that URL in your browser. To test on a phone on the same network, open the network URL from Vite.

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer across three lanes | Left/Right or A/D | Drag horizontally anywhere on the water. Release to keep your position between lanes. |
| Fire blasters | Automatic | Automatic |
| Pause / resume | Escape | Pause / Resume buttons |
| Upgrade the blaster or armor | Open Garage | Tap Garage |

## Run rules

- Stay aligned with a gold blaster icon and fire until its counter reaches zero. Icons require 3, 5 or 7 hits depending on the sector. A missed icon leaves your current blaster equipped.
- Each run starts with Pulse. Unlock Surge, Nova and Eclipse in order. Each adds one damage and 25% of the base firing rate. Garage upgrades carry over between runs.

- Cross +2 and ×2 gates to recruit up to nine divers. Each diver fires independently. Enemy contact can cost a diver and energy.
- The current speeds up at 180 m and 360 m, and enemy waves grow denser. At 530 m, the squad faces the Leviathan. Dodge the glowing red attack zone, defeat the boss, then cross 600 m to win.
- You start each run with 18 energy. Food gives 6 energy and a drifting cell gives 10. Your Scout suit unlocks at 25 energy and improves tracking during fast drags. The Vanguard suit unlocks at 52 energy and reduces collision damage.
- Reef creature health rises from 2 to 4 to 6 across sectors. Clearing enemies earns coins, and defeating the boss earns a bonus. Collisions drain energy, which can cost you your current form. At zero energy the run ends.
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
- `src/models.ts` builds and animates the diver squad, reef crawlers and Leviathan using instanced geometry.
- `src/ocean.ts` creates the ocean shader, sky, islands, lighthouses and causeway.
- `src/battlefield.ts` handles the 3D camera, pickups, hit effects, tracers and boss warnings.
- `src/road-scene.ts` projects the ocean course in Phaser and draws the runner, enemies and visual effects.
- `src/main.ts` connects controls, sound, menus and stats to the game.
- `src/style.css` styles desktop and mobile layouts.
