# Infinite Island — Zero Hour 1.5.0

An original third-person 3D battle-royale prototype built for GitHub Pages, with a separate Node.js WebSocket server for live multiplayer. The art, character models, equipment and mechanics are original procedural creations; Fortnite source assets are not used.

## Gameplay in this update

- Procedural articulated explorer models with distinct color palettes and silhouette variants.
- Animation states for idle breathing, walking, sprinting, aiming, jumping, gliding, sliding, landing and reloading.
- Third-person over-the-shoulder camera with right-click aim zoom and camera smoothing.
- Original Pulse Rifle with left-click firing, muzzle flash, tracer effects, hit feedback, ammo and reload.
- Server-authoritative online damage between real players and bot targets.
- Bot pressure: nearby bots can attack players in online matches and in local practice.
- Loot caches across the island: energy ammo, shield cells and medkits.
- Medkit use, health and shield HUD, and ammo inventory display.
- Battle-bus flyover, five selectable landing zones and a glider descent on spawn.
- Sprinting, sliding, jumping, mouse aiming and scanning.
- Build mode with snapped wall, floor and ramp pieces, online structure synchronization, placement limits and material costs.
- Placeable walls block player movement and Pulse Rifle shots.
- Wood supply caches restore 40 building materials; each structure costs 10.
- Server-filled 100-player match, bot departures, shrinking storm, and the **INFINITES ARE INVADING** event when 50 players remain.
- Late-join human players can choose a landing zone and descend into the live match.
- Practice mode works without a multiplayer server.

## Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Look / aim direction |
| Left click | Fire Pulse Rifle (after mouse lock) |
| Right click (hold) | Aim down sights / zoom |
| `Shift` | Sprint |
| `Ctrl` | Slide while moving |
| `Space` | Jump |
| `R` | Reload |
| `F` | Open a nearby loot cache |
| `2` | Use a medkit |
| `E` | Scan for nearby player signals |
| `B` | Toggle build mode |
| `G` | Cycle wall / floor / ramp |
| `Z` | Rotate the selected piece |
| Left click in build mode | Place a structure |
| `P` | Open graphics and game settings |
| `Esc` | Release mouse lock |

## Hosting

GitHub Pages serves the client files only. It cannot run the live game simulation. The `server/` directory is a Node.js WebSocket server and must be deployed separately.

### Publish on GitHub Pages

1. Create a GitHub repository.
2. Upload the contents of this folder to the repository root (so `index.html` is at the top level).
3. Open **Settings → Pages**.
4. Choose **Deploy from a branch**, then select `main` and `/ (root)`.
5. Open the published Pages URL and choose **Practice with Bots** to test the client.

### Deploy multiplayer

1. Push the repository to GitHub.
2. In Render, create a Blueprint and connect the repository (the included `render.yaml` describes the service).
3. Deploy the Node.js service.
4. Copy its public HTTPS URL, such as `https://your-service.onrender.com`.
5. Paste that URL into **Multiplayer Server URL** in the Pages game and press **Play Online**. The client converts `https://` to `wss://` automatically.

The server exposes `/health` and `/stats`. A public 100-player match is a simulation target, not a guarantee of stable 100-human concurrency. Load testing, anti-cheat, moderation, persistent matchmaking and production hosting are still needed. Free hosting can also sleep when idle.

### Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

The WebSocket server listens on port `3000`. Serve this folder with a static web server, open the page, and enter `ws://localhost:3000` in the multiplayer field.

## Graphics settings

Open **Graphics & Game Settings** from the menu, use **Settings** in the HUD, or press `P`. Settings save in browser local storage.

| Setting | What it changes |
|---|---|
| World mesh detail | Number of instanced rocks. |
| Foliage | Number of instanced trees. |
| Effects | Scanner waves and storm shimmer. |
| Shadows | Directional shadow maps. |
| Terrain textures | Generated ground texture quality. |
| View distance | Fog and camera clipping distance. |
| Render scale | Internal render resolution. |
| Mouse sensitivity | Camera turning speed. |

For lower-end integrated graphics, try Low mesh, Low/Off foliage, Effects Off, Shadows Off, Low/Off textures, Near view distance and 60–75% render scale.

## Project scope

This is an evolving browser prototype, not a finished Fortnite-scale production game. Character rigs and animations are procedural and intentionally lightweight; they are not mocap-quality. Bots use simple navigation and combat heuristics. Building is a compact prototype: walls block movement and shots, while floor and ramp pieces are currently visual traversal pieces without full physics or edit mechanics. Squads, voice chat, advanced weapon variety, save progression, anti-cheat, matchmaking regions and production-scale networking remain future work.
