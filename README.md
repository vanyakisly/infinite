# Infinite Island

A lightweight, original 3D battle-royale prototype built for GitHub Pages. The island is now **20x wider** than the original prototype (400x the land area), with its server-side coordinates and storm scaled to match. It uses simple low-poly geometry rather than Fortnite files, models, sounds, or other copyrighted assets.

## What's included

- 20x-wider third-person 3D island with five major landing areas and eight remote outposts.
- Long dirt routes, distant beaches, and thousands of instanced low-poly trees/rocks to make the expanded map explorable without thousands of separate draw calls.
- WASD movement, mouse aiming, jumping, and pointer-lock controls.
- A non-weapon Signal Scanner (`E`) that briefly reveals nearby player signals.
- A 100-slot match that starts with bots filling the open slots.
- Bot movement, a shrinking storm, health, island departures, and a match feed.
- When the remaining player count reaches 50, the server announces **INFINITES ARE INVADING**.
- After that announcement, newly connected real players join as invaders, choose one of five landing zones, and drop in with a Signal Scanner and Drift Glider.
- Local practice mode that runs without a server.
- Live graphics settings, saved in the browser: world mesh detail, foliage density, visual effects, shadow maps, procedural terrain texture quality, view distance, render scale, and mouse sensitivity.
- Low-poly graphics and instanced scenery, with render scale and visibility controls for a range of hardware.

## Important hosting detail

GitHub Pages is static hosting. It serves `index.html`, the styles, and the browser game, but it cannot run a persistent multiplayer server. The Node.js WebSocket server in `server/` must run on a separate host.

## Publish the game on GitHub Pages

1. Create a new GitHub repository.
2. Upload the contents of this folder to the repository's **root**. `index.html` should be visible at the top level.
3. Open **Settings → Pages** in the repository.
4. Under the build/deployment source, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
5. Open the Pages URL after GitHub finishes publishing. Choose **Practice with Bots** to test the 3D game immediately.

## Deploy the multiplayer server

The repository includes `render.yaml` as a starter Blueprint for Render.

1. Push the same repository to GitHub.
2. In Render, create a new **Blueprint** and connect the repository.
3. Confirm the service from `render.yaml` and deploy it.
4. Copy the server's public HTTPS address, for example `https://your-service.onrender.com`.
5. Open the GitHub Pages game, paste that HTTPS address into **Multiplayer Server URL**, and press **Play Online**. The client converts `https://` to `wss://` automatically.

The server exposes `/health` and `/stats` endpoints. `/health` confirms that the process is running; `/stats` shows the current bot/human counts and whether the invasion has started. Render free web services spin down after 15 minutes without inbound HTTP requests or WebSocket messages; a new connection can take about a minute to wake the service. Active gameplay sends input messages over the socket, which count as activity.

A free hosting tier may sleep or have limited CPU/bandwidth. The first connection after sleep may be delayed, and a public 100-player simulation should be load-tested before being treated as production infrastructure.

## Run the server locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

The WebSocket server listens on port `3000` by default. For a local browser test, serve this folder with any static web server, open the local page, and set the server URL to `ws://localhost:3000`.

## Graphics and settings

Open **Graphics & Game Settings** from the start menu, use the **Settings** button in the in-game HUD, or press `P` during a match. Changes take effect immediately and are saved in browser local storage.

| Setting | What it changes |
|---|---|
| World mesh detail | Changes visible instanced rock counts: Low 400, Medium 950, High 1,800. |
| Foliage | Changes visible instanced tree counts: Off 0, Low 2,600, Medium 6,800, High 12,000. |
| Effects | Off disables scanner waves and softens the storm boundary; Low shows one scanner wave; High shows three waves and an animated storm shimmer. |
| Shadows | Turns directional shadow maps off, or enables 512×512 Low / 2048×2048 High shadows. Tree and rock shadows are enabled only on High. |
| Terrain textures | Turns the procedural grass surface texture off, or uses 256×256 Low / 1024×1024 High detail. |
| View distance | Adjusts scene fog and camera clipping distance. |
| Render scale | Adjusts the renderer pixel ratio from 50% to 100% of the device pixel ratio (capped at 1.5). |
| Mouse sensitivity | Camera turning speed from 50% to 200%. |

For lower-end integrated graphics, start with **Low** mesh detail, foliage **Low** or **Off**, effects **Off**, shadows **Off**, textures **Off** or **Low**, view distance **Near**, and render scale around **60–75%**. Enable higher settings one at a time to compare performance.

## Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Aim / look |
| Left click | Lock the mouse for looking around |
| `Space` | Jump |
| `E` | Scan for nearby player signals |
| `P` | Open graphics and game settings |
| `Esc` | Release the mouse / close settings |

## Current prototype scope

This is a playable starter project, not a finished commercial battle royale. The bot population is simulated on the server and bots use simple movement/evacuation logic to advance the match. The server supports one shared match per running process. It does not yet include squads, voice chat, persistence, matchmaking regions, anti-cheat, advanced navigation, custom character skins, or a production-grade moderation system.

The prototype uses non-weapon scouting and survival mechanics. No Fortnite art, audio, branding, maps, or extracted game assets are included.

## Expanded map notes

The original island radius was 112 world units; the expanded island radius is 2,240 units. Landing-zone positions, player spawns, movement boundaries, bot navigation targets, and storm progression use the same 20x coordinate scale. The safe-zone countdown remains roughly the same real-world duration as before. The new remote outposts are Windbreak Farm, Sunset Quarry, Frostline Depot, Canyon Watch, Skywatch Tower, Dune Outpost, Mossy Ruins, and South Shore Camp.
