# Prime City phase 2

Launch the server from PrimeCity with **npm start**. Open [Lite](http://127.0.0.1:5050/?lite&v=8), [Auto](http://127.0.0.1:5050/?auto&v=8) or [High](http://127.0.0.1:5050/?high&v=8). Press F3 to monitor the running game. The server binds only to loopback.

## Try Sierra West

Press **G** on foot and choose **Sierra West · hill run**. Press **Enter** to get in, accelerate with W and follow the trail on the map. You can also drive west through the break in the perimeter rail at Z = 0. T resets the garage car to Ocean Drive. Press Enter after stopping to exit.

## Simulation

- [JoltPhysics.js](https://github.com/jrouwe/JoltPhysics.js) 1.1.2 runs locally as single-threaded WebAssembly. The bridge in **physics/jolt.js** creates a shared world. The game steps at 60 Hz with continuous collision detection for driven bodies. Rendering interpolates poses between steps.
- **physics/world.js** mirrors the collision boxes for parked cars and AI. AI follows waypoints with acceleration and braking limits. Taking a traffic vehicle transfers its speed to the player body. Rapier runs the character controller, world queries and suspension probes. Jolt integrates the vehicle impulses, gravity and crash contacts. Unoccupied traffic remains kinematic, so collisions with AI are one-sided.
- **physics/tuning.js** maps garage models to estimated chassis classes. **handling.js** applies forces at the four contact patches. It models spring travel, damping, brake balance, anti-roll, combined tyre grip and reduced loose-surface traction. Values are game tuning estimates. The defaults also work on unnamed car drops.
- **physics/mounts.js** handles bike lean, tank pivot steering, launch buoyancy, rudder response, plane lift, drag and banking. The special vehicles and captured traffic keep upright Jolt collision boxes. Pitch and roll are visual assists. Flight uses a simplified lift limit and a level-flight assist. The tank uses steering torque and visual track rollers. These are simcade approximations.

## Terrain workflow

**tools/terrain** is a local [Terrain3D](https://github.com/TokisanGames/Terrain3D/releases/tag/v1.1.0-stable) 1.1 project with the Windows x64 editor extension and four saved regions. The terrain source is **bake.gd**. The bake builds a 512 × 512 grid at 4 m spacing, saves and reloads the regions, then samples Terrain3D heights into **terrain/west.bin** as unsigned little-endian centimetres. A bake regenerates those four files from the script and replaces the current export. Preserve manual changes separately.

To regenerate from PrimeCity on this machine, run the following in PowerShell.

```powershell
& .\tools\bin\Godot_v4.6.1-stable_win64_console.exe --headless --path tools/terrain --script res://bake.gd
```

The Three.js browser client consumes the exported data without loading Godot. **terrain/stream.js** loads the 512 KiB grid once, builds one resident Jolt heightfield and streams 128 m render tiles around the player. Rapier triangle queries stay within one tile in each direction. The city footprint and open water are reserved for existing geometry. The terrain is finite. Only the western hill route is dressed for driving. Scattered stones and shrubs are visual details.

## Performance and checks

Lite uses smaller sky and asphalt textures, one optional parked supercar near spawn, simplified PBR layers and a local cache of the opening GLBs. Garage choices remain available. After replacing one of the original startup assets, run **npm run cache:lite** to rebuild derived files. New drop-folder cars and characters load directly. The offline geometry filter is specific to the supplied neighbourhood model.

- **npm run check** checks JS, local assets, story, CCTV, alignment and physics. **tests/vehicles.mjs** covers all five special and takeover controllers, a thin wall at 77 m/s and direct Jolt contact against the Terrain3D export.
- **node tests/hills.mjs** boards a car, crosses a tile boundary and checks the climb, rendering context and reset. The capture is [Sierra West](../analysis/sierra.png).
- **node tests/rides.mjs** checks Enter, F unbound, vehicle selection, movement, takeoff, traffic takeover and cannon firing.
- **node tests/live.mjs high** exercises the High preset, character switching and steering. **node tests/sight.mjs** checks camera obstruction and the aim ray.
- **node analysis/road.mjs sample** measures presentation intervals during the opening straight. **node analysis/bench.mjs sampleStart "?lite"** times seven static render calls with GPU readback. These benchmarks measure different workloads. Results vary with memory pressure and GPU drivers.


## Recorded comparison

The AMD Radeon R7 200 Series test used a 960 × 540 Chrome viewport and a 710 × 399 Lite drawing buffer. Results are individual samples, with different runs subject to background system load.

| Measurement | V7 | V8 |
| --- | ---: | ---: |
| Opening scene draw calls | 344 | 234 |
| Static median, seven reads | 16 ms | 13 ms |
| Driving median | 16.7 ms | 16.6 ms |
| Driving 95th percentile | 17.4 ms | 18.0 ms |

[Original rendering sample](../analysis/v7start.json) and [final rendering sample](../analysis/v8final.json) include draw and triangle counts. The [original drive](../analysis/v7-road.json) and [final drive](../analysis/v8final-road.json) compare presentation intervals only. The original drive did not capture valid draw counts. The static workload fell. Driving frame times are similar and the tail did not improve.
