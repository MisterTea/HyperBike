# HyperBike for Godot

Open this folder in Godot 4.5 or run:

```sh
/Applications/Godot.app/Contents/MacOS/Godot --path Godot
```

Choose a track and click **practice**, **quick race**, **single player** (Festival Circuits), **time trial**, **eliminator**, **stunt jam**, **garage & xp**, **replay**, **options**, or **editor**. Race with **X** to accelerate, **Z** to brake, **Space** to boost, **S** to perform a stunt while level in the air, **F** for a GRID-style Flashback rewind, **C** to bail, **Up/Down** to change lanes, and **Left/Right** to rotate in the air. **R** restarts; **Esc** returns to the main menu; **Tab** selects the next track. Cyan energizers replenish boost and cool your engine.

This Godot 4.5 edition preserves all six original `.trk` tracks plus five new handcrafted tracks (`CoastalRidge`, `CanyonRun`, `SkylineStunts`, `MuddyGauntlet`, `HyperFinale`), four multi-race Festival Circuits, `Landscape.dat` (`motocross1`–`motocross3`), `RandomNames.dat`, `Obstacles.physics`, and `DriverBike.posang` / `Stunt_A.posang` poses. Inspired by *Excitebike*, *Forza Horizon*, and *GRID*, live play includes:
- **Excitebike**: Engine heat & overheat management, cooling energizer strips, and pitch-sensitive landings.
- **Forza Horizon**: Skill Chain & 5x combo multiplier (wheelies, airtime, flips, stunts, near misses, turbo surges, cooling strips), Festival XP & Leveling, Credits (`CR`), 4 unlockable bikes with Performance Index (`C`–`S1`), 4 upgrade tiers, and 10 Accolades.
- **GRID**: Limited Flashback rewinds (`F`) with Clean Racing bonuses, a dynamic **Nemesis** rival system, 3-2-1-GO! start lights with Perfect Launch bonus, slipstream drafting, lap split deltas, and a track progress minimap.
- **Game Modes**: Quick Race, 4 multi-race Championship Circuits, Time Trial (Gold/Silver/Bronze), Eliminator (15s knockout), Stunt Jam (60s freestyle), Practice (with interactive tutorial), Replay, Options (bike count, landscape, difficulty, mute), and Track Editor.

Pass `--mute` (or `HYPERBIKE_MUTE=1` / `--audio-driver Dummy`) to run silently during testing.

Run the full muted test suite with:

```sh
./Godot/tests/run_all.sh
```

Or run individual headless tests (`smoke`, `ride_boost`, `articulated_bike`, `obstacle_physics`, `rider_collision`, `hazards_and_camera`, `game_modes`, `expanded_gameplay`, `netplay`, `native_physics`, `quick_race`) with:

```sh
HYPERBIKE_MUTE=1 /Applications/Godot.app/Contents/MacOS/Godot --headless --audio-driver Dummy --path Godot --fixed-fps 60 --script res://tests/quick_race.gd
```

## Web Export & 100-Player WebRTC Netplay (Cloudflare Workers + Durable Objects + Realtime TURN)

HyperBike exports to single-threaded WebAssembly + WebGL 2 (`export_presets.cfg`) and supports **up to 100 players in a single match** in a star topology (1 Host + up to 99 Clients) using MTU-safe chunked snapshots (`<= 50` riders / `1,107` bytes per packet) and adaptive tick rates.

### Live Cloudflare Deployment
- **Live URL:** `https://hyperbike-netplay.jgmath2000.workers.dev`
- **Worker + Per-Room SQLite Durable Object:** `Godot/cloudflare_worker/src/index.ts` (WebSocket Hibernation API, 1 `RaceRoom` DO per room code, `/index.wasm` served from `8.8 MiB` `index.wasm.gz`, `/api/ice` for Cloudflare Realtime TURN credentials).
- **Enable Cloudflare Realtime TURN (for players behind strict NATs):**
  Create a TURN key in the Cloudflare Dashboard (**Realtime → TURN**), then set the two Worker secrets:
  ```sh
  cd Godot/cloudflare_worker
  npx wrangler secret put TURN_KEY_ID
  npx wrangler secret put TURN_KEY_API_TOKEN
  ```
  `/api/ice` automatically switches from STUN fallback to short-lived Cloudflare Realtime TURN credentials (`X-HyperBike-ICE: cloudflare-turn`) and the Multiplayer Lobby displays **CLOUDFLARE TURN READY**.
- **Re-export and redeploy in one command:**
  ```sh
  ./Godot/cloudflare_worker/sync_and_deploy.sh
  ```

### Local Development Server
```sh
node Godot/web_server/server.mjs --port 8080
```
Open `http://localhost:8080` (or the live Workers URL) in multiple browser tabs, click **MULTIPLAYER**, have one player click **HOST ROOM**, others click **JOIN ROOM**, and click **START RACE**. Unfilled slots are automatically filled by AI riders.

The assets are copied from the original game in the adjacent `HyperBike` directory; retain its asset licensing information when distributing them.

## Original Box2D backend

Godot 4.5 can also run Quick Race with the original bundled Box2D solver. Build the native extension and add `--native-physics` after the Godot argument separator. The build uses CMake and downloads the pinned Godot C++ bindings.

```sh
cmake -S Godot/native -B Godot/native/build -DCMAKE_BUILD_TYPE=Release
cmake --build Godot/native/build --parallel
/Applications/Godot.app/Contents/MacOS/Godot --path Godot -- --native-physics
/Applications/Godot.app/Contents/MacOS/Godot --headless --path Godot --script res://tests/native_physics.gd
```

The native extension runs terrain, obstacle, lane, bike, head, and ragdoll physics. Race controls, AI, recovery decisions, and the interface are still handled by the Godot port. The default launch uses Godot's physics until the native comparison is closer overall.

See [COMPARISON.md](COMPARISON.md) for the Quick Race capture workflow and current equivalence gaps.
