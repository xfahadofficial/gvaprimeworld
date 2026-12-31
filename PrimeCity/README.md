# GVA Prime World

Double-click **Play Prime City.cmd** or run npm start. Open the [local game](http://127.0.0.1:5050/) with hardware acceleration enabled. Hard-refresh any previously open game tab. Use npm ci only on a fresh install. Run npm run check for the full static and simulation checks.

## Airports and marine travel

- Open **G** on foot and pick a terminal in Prime, South Beach, Dubai, Paris or Tokyo. At departures, press **F** or tap the prompt. Pick a city for gate-to-gate quick travel. **Esc** cancels before arrival. Clear any wanted level first.
- For manual flight, choose a named aircraft in **G** and press **Enter**. Press **V** twice for the cockpit. **J** or a tap on the course display cycles destinations. The bearing points to the runway threshold or port. It does not steer or avoid obstacles.
- Take off on the marked departure strip with **W + ↑**. Release the controls to trim. Use **A/D** to bank, **↓** to descend and **S** to reduce speed. Approach the eastern runway from the south for 36 or the north for 18. Brake with **Space** after touchdown, then stop before exiting with **Enter**.
- Ships and yachts have a wheel, throttle levers and navigation instruments. Speed in the cockpit is in knots. The aircraft altimeter reads feet.
- Run **npm run test:travel** with the local game running and Chrome installed. The tests run the aircraft and yacht in sequence on Lite. **npm run check** includes offline takeoff, taxiway and landing checks.

## Phase 4

[South Beach, walk-in interiors, police and highway racers](docs/PHASE-4.md) · [Launch Lite](http://127.0.0.1:5050/?lite&v=10) · [Launch High](http://127.0.0.1:5050/?high&v=10)

**G → South Beach · Ocean Dr** stages the car in the new district. **G → Pacific 01 · Highway race** stages a race against three AI drivers. Press **Enter** to get in. **F4** opens the expanded atlas.

## Phase 3

[Pacific 01, characters, damage, effects and test instructions](docs/PHASE-3.md) · [Launch Lite](http://127.0.0.1:5050/?lite&v=9) · [Launch High](http://127.0.0.1:5050/?high&v=9)

Press **G** on foot to select a character or stage the highway race. Press **Enter** to take control and drive north. **F4** opens the world map.

## Phase 2

[Vehicle physics, Terrain3D and tests](docs/PHASE-2.md). For the hillside route open **G → Sierra West · hill run** while on foot, then press **Enter** and follow the brown line west. **T** returns your car to Ocean Drive. [Launch Lite](http://127.0.0.1:5050/?lite&v=8) for lower memory use.

## Phase 1

[Drop folders, architecture, rendering and test details](docs/PHASE-1.md). Copy self-contained car or character GLBs to **glbs/cars/** or **glbs/characters/**. Open **G** to equip a model. Use **K** on foot to switch leads and **P → 5 → Enter** for the three chapters of Night Shift.

## Street jobs and police

[Research, build scope and controls](FEATURES.md) covers the three playable jobs and their limitations. Press **P** or **Up** to open the phone, choose with the arrow keys or digits 1–5 and press **Enter**. Reopen the phone to cancel. Cash and completed job counts save locally. Switching graphics mode restarts the world and clears active jobs.

## Graphics and performance

- **Auto** starts with full-size rendering up to 1600 pixels wide. It samples frame intervals and reduces resolution, shadow and reflection updates and the distance at which fine detail appears under load. It increases quality after a sustained recovery. The lowest tier uses sky and neon highlights in place of the extra reflection render.
- [Lite](http://127.0.0.1:5050/?lite) prioritizes frame time with fewer traffic and pedestrian models, smaller textures and no shadow-map or reflection-camera passes. It skips optional parked cars and scenery. The garage stays available.
- [High](http://127.0.0.1:5050/?high) uses antialiasing, higher texture limits and higher-frequency reflections. It needs more GPU memory.
- F2 cycles Auto → Lite → High → Auto and reloads the game. This resets the current session. F3 toggles the live FPS, average frame time, render scale and last sampled draw count. The readout includes loading hitches and is specific to your computer.

## Getting around

Start beside the Ferrari. The orange map dot is your current car. Turquoise dots mark other drivable parked cars. Move close to a vehicle and press **Enter**. Stop and press **Enter** to exit. Taking a different parked car leaves your previous car behind.

| Key | Action |
|---|---|
| P / Up | Phone, story, jobs, route previews and ammo refills |
| K | Switch between Rafi and Dani on foot |
| I | Disable a nearby camera for 45 seconds |
| H / N on foot | Greet or taunt a nearby pedestrian |
| X near pursuing officers | Surrender |
| F1 | Pause and see the controls. F1 or Esc resumes. |
| Z | Toggle first person on foot. Gestures and rolls briefly use an exterior camera. |
| Hold Y | Choose a gesture with the mouse, wheel or 1–6. Release Y to play. Move to cancel. |
| J / X | Wave / hands up. A nearby pedestrian can wave back. |
| E on foot / 0 | Quick punch / holster or draw the current weapon. Left click punches when unarmed. |
| Hold RMB + Space | Roll in the current movement direction. Costs 18 stamina. |
| U | Swap aim shoulder in third person |
| Alt + WASD | Walk |
| V / hold C | Cycle camera distance or vehicle views / look back |
| Mouse | Click the game once to capture. Esc releases. Hold right to aim, left to fire. |
| WASD | Move, steer, accelerate or brake. Hold S after stopping to select reverse. |
| Shift | Run while moving on foot (W alone walks) / boost when driving |
| Ctrl / Q | Toggle stealth stance / take or release nearby cover. Strafe along cover, sprint or jump to break away. |
| Space | Jump or vault a low obstacle on foot. Handbrake while driving. |
| Hold Tab | Pause action, move mouse or scroll to select, release Tab to equip. Esc cancels. |
| Scroll, 1–6 / R | Cycle or directly equip Bizon, AK-47, AWM, AUG, Woodpecker or RPG-7 / reload |
| E / H | Horn in automatic mode / cycle low beams, high beams and lights off |
| M / Q / E | Toggle manual transmission / downshift / upshift |
| T / F6 | Reset the car while driving / toggle HUD |
| G | Cars and characters. Hover to preview, click to select. On touchscreens tap a choice, then confirm. |
| L | Locations and transport. On foot, search Discovery or Burj Khalifa. Press Enter at the shuttle to board. |
| Discovery OV-103 | W launches vertically, Shift accelerates the burn, V cycles cameras (twice from chase for the flight deck), S returns to the pad. O inserts into a simulated 400 km orbit. U toggles 1× and 60× orbital time. J selects a runway or the pad before S begins return. On final approach, A/D steer, arrows adjust pitch and Space brakes. O restores approach guidance. T resets to launch. Side boosters separate at 46 simulated km and the external tank releases at engine cutoff. Escape speed is simulated on a compressed trajectory. |
| B | Local 3D library. Drag a preview to rotate and scroll to zoom. |

## Character and action system

The gesture wheel offers Wave, Salute, Hands up, Cheer, Shrug and Dance. Motion is generated on the supplied model in motion.js. It uses a two-joint arm solve, procedural leg cycles, foot and head motion, recoil and reload poses. The first-person rendering pass in firstPerson.js uses the supplied Leon model's sleeves and gloves and the currently equipped GLB. Replacement character models may need different arm selection and grip offsets. Alternate weapon sights are approximate. Punches cause a brief flinch and raise the wanted level on contact. There is no melee damage or knockout system.

Run node analysis/actiontest.mjs with the server running to check the first-person camera, aim, fire, reload, gesture wheel, salute, melee and roll in Chrome Lite mode.

## More vehicles

Use **G** while on foot to travel to the Bajaj Pulsar, Panzer 08, marina launch or coastal prop plane. Press **Enter** near the vehicle or waterfront boarding sign. On the street, step beside traffic and press **Enter** to take control. Taking an occupied vehicle raises the alert. Stop and press **Enter** to dismount. **V** changes view and **T** returns the vehicle to its start.

- **Bike** uses W/S to accelerate and brake, A/D to steer and lean.
- **Panzer** turns in place with A/D. Q/E traverse the turret and left click fires the arcade cannon. The ray can push dynamic physics bodies.
- **Boat** uses W/S for thrust and A/D for the rudder. Exit at rest to return to the quay.
- **Plane** accelerates with W. Hold Up during the takeoff roll. Lift builds with airspeed. Use Down to descend and A/D to bank. Avoid buildings and mountains. Flight can continue beyond the mapped cities. Press T to return to the departure field. Land and stop to exit. The phone uses P in flight.

Jolt simulates the controlled vehicle. Special vehicles and captured traffic use simplified upright chassis with separate force models. The bike uses the local Bajaj model. The boat, aircraft and tank are original procedural models. The scanner handles cars and character skins. Other vehicle types have explicit registrations in mobility.js.

## Handling

handling.js uses a 60 Hz fixed step, four suspension probes and combined lateral and longitudinal tire forces. All contact velocities are sampled before impulses are applied. Steering lock decreases with speed. Slide recovery, yaw damping, the handbrake ramp and a brake-to-reverse delay make keyboard controls more predictable. The camera follows a damped offset so high speed does not stretch the chase distance. The render loop interpolates between simulation ticks.

## Where the models went

The library lists 44 loose GLBs from the parent folder plus five GLBs extracted to imports from local ZIPs. Run node catalogue.mjs only to refresh the legacy B-key model library. The new drop folders register automatically in G. The original assets and archives stay unchanged. The launcher uses the local server, which serves the project and parent GLBs on loopback only.

- **fleet.js** maps 23 garage choices and six weapons. Car entries contain the source file, length, yaw correction and independent wheel groups in front-left, front-right, rear-left, rear-right order. Independent wheel groups use explicit mappings or detected positions. Fused bodies can still have static wheel graphics. Garage cars use the shared suspension model and vehicle presets in physics/tuning.js. Cockpit visibility, alignment and materials vary by export.
- **streets.js** extracts seven sets of building meshes from neighbourhood_city_modular_lowpoly.glb, reuses the PBR textures and places them on a custom street grid. The source pavement layout is replaced. Traffic, pedestrians and the minimap follow this new layout. city_mapnot_a_scan.glb is scenery across the water. Collision uses simplified shapes. Only the main grid is drivable.
- **city.js** splits source_engine_vehicles.glb into traffic, places parked sports cars, a patrol car and a bike, and spawns officers when shots raise the wanted level. NPCs use two fitted character models and simple waypoint motion. The green health bar drains in close police contact and recovers out of pursuit. Dispatch, response and activities modules handle GPS, witnesses, mission rewards and detention. The blue stamina bar drains when sprinting and rolling, and recovers at rest.
- **rig.js** fits joints and weights to Leon and the Sindh police model in memory. Their source files contain no clips. The procedural walk, aim and entry motions are approximations. For an authored rig, set player, hand, upper and clips in config.js. Keep units in metres and fit the orientation and grip to the replacement model. All weapons currently use raycast hits.
- **weather.js** handles sky, reflection distortion, atmosphere and sunlight. **detail.js** switches parked vehicles to a simplified index buffer at distance. **drive.js** handles the chassis, wheel meshes and a single particle draw for spray and tire smoke. **batch.js** merges repeated rigid parts on the SF90 while keeping wheel groups separate.
- **collection.js** uses the same renderer for the 3D model browser. Supported characters can be equipped. Other unassigned models remain previews. Duplicate files count separately. Previewing does not animate imported clips. Large or unusual exports can take time or show unsupported materials.

## Checks

Run node dispatch.test.mjs to check job and police logic. Run node analysis/jobs.mjs with the local server running for the browser gameplay test.

Run npm test with Chrome installed and the server running. The test captures ocean-drive.png and drive.png, switches weapons, enters the Ferrari, accelerates, resets, selects the Pagani and exits. Run node analysis/browse.mjs to exercise the Lite model browser, select the Porsche and enter it. The tests sample the collection and do not validate every model.


Run node handling.test.mjs for deterministic Rapier tests without a browser. With the server running, node analysis/play.mjs checks the controls and saves gameplay screenshots in analysis.

Use / for music, [ and ] to change tracks and ; to open the player. Add personal tracks under audio/ with subfolders for stations. On touch devices rotate to landscape if orientation lock is unavailable.
