# Prime City • Phase 1

Open the [local game](http://127.0.0.1:5050/?v=7) after starting the server with npm start from PrimeCity. The loopback server reads assets from disk. File URLs cannot run the scanner.

## Drop a model into the game

| Directory relative to PrimeCity | Usage |
| --- | --- |
| glbs/cars/ | Self-contained GLB 2.0 car exports |
| glbs/characters/ | Humanoid GLBs with clips or static T-poses |
| ../glbs/cars/ and ../glbs/characters/ | Identical drop folders at the workspace root |
| ../ and imports/ | Original 44 loose files and five imported models. Existing IDs and mappings remain intact. |

Open **G** while stopped. The top row changes the current on-foot lead's model. The vehicle buttons replace the active car. **K** switches between the two story leads on foot. Personal position, heading, health, stamina and holster state stay with each lead. Cash, weapons, the current vehicle and police response are shared. The first-person sleeves follow the lead's original role. Custom skins currently affect the third-person body.

The server checks the selected folders when the client requests the registry. The client polls every four seconds on a visible tab and immediately on opening the garage. Models load when selected. A replacement updates the entry. Select it again to use the new version. Removing a file hides its entry and leaves already loaded models in the scene. Drop folders are flat. Use unique names across roots to avoid confusing duplicate labels.

### Orientation and rigging contract

Use Y-up, with separate tire or wheel nodes. The longest horizontal dimension determines the longitudinal axis. Names on lights, wheel groups, bonnets and exhausts vote for the forward sign. The game normalizes to local **−Z**. If a car has no standalone wheel nodes, pipeline/islands.js finds separate triangle components inside shared indexed geometry, groups tires and rims around four ground-level wheel centers, and leaves the body intact. It skips skinned and morph-target geometry. Wheel pivots use the centers of independent corner assemblies. Steering is around Y and rolling around local X. A single fused body cannot produce independent wheel motion. Four ray probes still drive the physical chassis.

When direction is ambiguous, the import notification says so. Supply a sidecar file such as Sprint.json next to Sprint.glb. Keys are optional. Length is in metres, and the wheel list names the front left, front right, rear left and rear right groups.

```json
{
  "forward": "+Z",
  "length": 4.7,
  "wheels": ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]
}
```

The other valid headings are -Z, +X and -X. Existing garage entries use the measured corrections in fleet.js. For static characters, export a centered humanoid T-pose facing +Z with separate arms and legs. The fitter uses approximate human proportions at 1.84 m. Skinned exports use their own skeletons and recognized idle, walk, run, jump, aim and reload clips. A rig with no clips has limited animation. For best results include a right hand bone and named clips. Deliberately asymmetric shapes, packed scenes, unusual rigs, loose accessories and root motion may require authoring adjustments.

## Runtime boundaries

- **server.mjs and pipeline/scan.mjs** validate GLB headers, declared sizes, mesh lists and embedded resource references. Parsing the GLB JSON avoids loading entire mesh buffers into Node. A new version of a file invalidates its cached metadata.
- **pipeline/registry.js** allocates stable in-session garage IDs and updates both lists. **pipeline/vehicle.js** provides axis normalization, wheel extraction and the fallback car. **core.js** limits simultaneous texture decodes and substitutes a neutral pixel if embedded image decoding fails. Invalid drop-ins use a substitute vehicle or the role's default character. The existing city and default character files are required at boot.
- **rig.js**, **motion.js** and **firstPerson.js** implement the two-bone arms, procedural gait, ankle correction, camera arms and clip playback. Ground probes run at 20 Hz, independent of the 60 Hz movement step.
- **player.js**, **story.js**, **surveillance.js** and **response.js** own character state, checkpoints, eight camera cones and police contact. **P → 5 → Enter** starts Night Shift. The story advances through three chapters. **I** at a camera terminal disables that camera for 45 seconds. The map shows coverage. Fixed geometry blocks detection. Surveillance observes the active lead and stores no video. Completed chapter progress persists locally.
- **main.js** advances fixed-step gameplay, interpolates transforms, updates the HUD and calls the renderer. The first-person layer is drawn after world composition with independent depth.

## Vehicle controls

**Enter** boards and exits. **F** is unbound. **G** on foot offers travel to the bike, tank or either boarding point. **Enter** in the phone confirms the menu selection without boarding. Captured traffic leaves its waypoint loop. It keeps its mesh and its Rapier body, and remains parked after exit. A patrol takeover triggers an immediate police response.

- **mobility.js** controls the bike, tank, motor launch, prop plane and captured traffic. Bike, tank and traffic use kinematic collision sweeps. The launch and plane use bounded water and runway movement. The prop plane needs 19 m/s to lift off. Crossing the city below 155 metres returns it to the runway. The offshore vehicles return the player to the boarding sign on exit.
- **rideModels.js** normalizes the supplied bike to align its axles, and builds the other three models with independent moving parts. These use simpler arcade controls than the four-contact car solver. Gaining control of a traffic vehicle is immediate. There is no animated driver extraction or passenger role.
- **tests/rides.mjs** runs the Enter and F regression, travels to each special vehicle, exercises driving, moving the turret, taking off, resets and exits. It moves one AI vehicle near the player to test takeover and clears the alert to isolate the final cannon test.

## Graphics implementation

Use [High](http://127.0.0.1:5050/?high&v=7) to inspect the full set on a WebGL2 GPU with floating-point color buffers. [Lite](http://127.0.0.1:5050/?lite&v=7) skips the reflection cameras, shadow maps and HDR post chain. Auto reduces resolution, draw distance and refresh frequency before dropping expensive passes. The post chain can bypass unsupported targets. F3 shows live frame time.

| Technique | Implementation and limits |
| --- | --- |
| Procedural noise | weather.js generates cloud and asphalt textures. rendering/shore.js varies sand grain. |
| Normal maps | rendering/materials.js converts tiled heights to normals for cracks, masonry, tire grooves and waves. Shore rocks also use normal detail. Authored normals take priority. |
| Roughness maps | Packed green channel for the road, water and compatible UV surfaces. Material names inform rubber, chrome, glass, matte and paint defaults. |
| Ambient occlusion | rendering/pipeline.js measures paired depth differences in eight directions at quarter resolution. Contact shadows remain on Lite. |
| Soft shadows | Sun-centered PCF depth map with cached updates. A single directional shadow region follows the player. |
| Subsurface scattering | A low-cost wrapped backlighting approximation on warm skin texels, leaf surfaces and flags. No offline diffusion simulation. |
| Planar reflections | weather.js uses a wet street plane and a separately throttled coastline mirror. Mirrors exclude each other to avoid recursion. |
| Water caustics | Animated refracted wave pattern attenuated with distance from the coast. |
| Fresnel | View-angle edge lighting in imported car, weapon and character materials. |
| Volumetric fog | Six depth-limited samples integrate height-dependent extinction, moving haze and neon light along the view ray. |
| Emissive bloom | HDR brightness extraction and two blur radii. Lights, neon signs, boost and gunfire feed the effect. The separately composited first-person flash uses an additive sprite. |
| ACES | Tone mapping and output color conversion occur once in the final world pass. |

## Engine and tooling decisions

Phase 1 runs in the existing Three.js and Rapier browser project. Each vehicle exposes local wheel centers and render poses independently of the physics solver. There is no second solver updating the same body. For a future [Jolt](https://github.com/jrouwe/JoltPhysics) port, transfer the chassis, collision queries and character movement together and repeat the handling tests. [Terrain3D](https://github.com/TokisanGames/Terrain3D) targets Godot 4. Using it live would require a Godot host or an offline terrain export pipeline.

The linked [Effekseer VFX](https://github.com/kanaworksai-hue/effekseer-vfx-skill) authoring workflow, [Voxel Art](https://github.com/omer-metin/skills-for-antigravity/blob/main/skills/voxel-art/SKILL.md) guidance and [Scene Recast Video](https://github.com/vargHQ/skills/blob/main/scene-recast-video/SKILL.md) workflow were reviewed. These are separate tools. The current runtime uses native WebGL effects and camera motion. No external generator, effect package, multiplayer service or paid video job is running. Highway streaming, multiplayer, radio, trunk inventory, fuel and the full six-star investigation remain beyond this phase.

## Reproduce the checks

1. Run **npm run check**. It syntax-checks JavaScript modules, checks import paths and GLB references, writes analysis/assets-report.json and runs geometry, story, incident and handling tests. The project uses native ES modules. There is no TypeScript compilation step.
2. Run **npm start** and leave it running. In a second terminal run **npm run test:browser** with Chrome installed. The tests exercise role switching, a live GLB drop, a deliberately incomplete file, dynamic character selection, a moving Ferrari, wheel pivots, coastal shaders, camera obstruction and an ADS ray. Temporary fixture files use unique names and are removed on completion.
3. Run **node tests/decode.mjs** for full browser decoding of the 49 original models. Inspect analysis/decode-report.json for texture counts and the four hub centers of each garage vehicle. The test checks the expected axle and side and plausible hub height. It does not prove the visual heading of every unlabelled chassis.
4. Run **node analysis/bench.mjs profile "?lite"** for a seven-render sample with GPU readback. The 960 × 540 viewport uses a 710 × 399 drawing buffer on the test machine. This measures a fixed opening view without gameplay updates. It is not a sustained driving FPS test.


## Recorded results for this workspace

- **npm run check** passed for 46 JavaScript modules, 49 base GLBs, all three story state machines, camera cones, the incident logic, wheel fitting and Rapier handling tests. Chapter tests simulate objectives and do not play through every route.
- **node tests/decode.mjs** decoded the 49 local GLBs in Chrome. All 23 garage models had four hub centers within the tested X, Y and Z ranges. See [decode-report.json](../analysis/decode-report.json). The dynamic import test uses copies of the supplied SF90 and character plus a deliberately truncated GLB.
- **node tests/sight.mjs** checked obstruction by a fixed wall and hit a 13 cm radius target 4 metres along the ADS ray. The shot triggered a CCTV report.
- **node analysis/bench.mjs v7start "?lite"** measured 344 draws and 348,682 triangles, compared with 595 draws and 715,334 triangles before the changes. The median of seven static GPU readbacks changed from 30 ms to 16 ms on the AMD Radeon R7 200 Series. See [baseline](../analysis/v5start.json) and [current results](../analysis/v7start.json). Sustained FPS depends on scene complexity and hardware.
- **node tests/rides.mjs** passed car entry and exit with Enter, F unbound, bike, tank, launch and plane movement, takeoff, street traffic takeover and tank firing. **node tests/live.mjs high** passed the High graphics and live asset checks.
