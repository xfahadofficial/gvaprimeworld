# Prime City | Pacific 01

[Play Lite](http://127.0.0.1:5050/?lite&v=9) · [Play High](http://127.0.0.1:5050/?high&v=9)

Run **Play Prime City.cmd** from the project folder. To refresh an existing tab, press Ctrl+Shift+R. F2 changes quality and restarts play. F3 shows local timing. Start on Lite for older GPUs. Choose High for wet reflections, full detail cars and moving sun shadows.

## Free roam

| Input | Action |
| --- | --- |
| G on foot | Choose a vehicle, character or starting location |
| B | Inspect the local collection. Select a supported character and choose Use character |
| K on foot | Switch between the two story leads. Each can wear a different character model |
| Enter | Get in or take over nearby traffic. Stop before getting out |
| F4 or click MAP | Pause and view terrain, city streets, highway, harbor and airport. Drag to pan, scroll to zoom, click to pin. F4 or Escape resumes |
| M on foot | Also opens the map. In a car M switches transmission |
| T | Recover and repair the current vehicle |
| X near pursuing officers | Surrender |

In **G**, choose **Pacific 01 · Highway race**, press **Enter** and accelerate north with **W**. The gate starts a 4.59 km time trial with 36 sequential checkpoints. Beat the turquoise pace ghost, which follows the route without collisions. The HUD estimates the gap using distance to the next checkpoint. A positive gap means you are ahead. Personal records save locally. Leaving the vehicle, straying over 270 m from the next gate or exceeding ten simulated minutes ends the attempt. Traffic can still hit your car.

The highway connects to both ends of the main avenue. Use the waterfront crossing at the south end of downtown to reach the airport. The Coastal prop can be boarded by the runway or from its quay marker. Use W and Up to take off. G also offers the Port 07 freighter, Marina launch, bike and tank. The freighter turns more slowly than the launch.

Police can hurt the player on contact, with sustained close contact for 2.8 seconds at a stop or walking on foot leading to arrest. Patrols cannot block the player or apply vehicle impulses. Vehicle damage comes from collision velocity changes. Health and chassis condition are separate. Severe crashes can send the player to hospital.

## Engineering notes

- **terrain/route.js** defines the loop in metres. **highway.js**, **stream.js**, **race.js**, **expansion.js** and **navigation.js** share its positions and grades. The relief overlay reads the same graded height samples as physics. Distant terrain uploads are staggered. Local collision meshes take priority.
- **city.js** reuses a pool of 20 pedestrians on Lite and 32 on higher settings, including two officers. The ambient crowd shares two rigs with clothing, size and gait variations. The 12 selectable local character files include two exports of the same pair. **people.js** lists them separately from new drops in glbs/characters. **retarget.js** maps common humanoid bones. Static models use estimated skin weights. Nonstandard bodies may need manual hand or joint offsets.
- **rendering/effects.js** shares the WebGL context and depth buffer with Three.js. It instances and tints the bundled Blow1 effect for ignition, weapon and impact cues. Smoke and road spray stay in the batched native particle pass. The runtime, WASM, sample and particle texture come from [EffekseerForWebGL](https://github.com/effekseer/EffekseerForWebGL/tree/accb827e32e60d3986fe9924237ebe81d98b55f0). See [the included license](../vfx/LICENSE). If initialization fails, gameplay continues without the extra bursts.
- **damage.js** compares the Jolt velocities around each solve. **physics/world.js** excludes patrols from contact bodies. **response.js** handles pursuit and on-foot contact.
- **detail.js** shares vertex data and switches triangle indices. Lite uses a gentler reduction for the player's car. Higher modes keep full geometry. Fixed simulation steps, render interpolation and limited catch-up reduce visible hitches.

The layout is an original bounded region. The airport terminal, extra aircraft, dock scenery and some towers are exterior landmarks. There are no surveyed geographical data, complete building interiors, network races or physical racing rivals in this phase. A pin indicates direction and straight-line distance.

## Reproduce checks

1. Run **npm run check**. This covers source syntax, module paths, GLB inspection, wheel orientation, driving, damage, police, character hand motion, story triggers and simulated lap order.
2. Start **npm start** on port 5050 and leave it open. In another terminal run **npm run test:browser** with Chrome installed. The live import test makes temporary GLB copies in the drop folders. The phase tests save screenshots to analysis.
3. To isolate the world checks run **node tests/route-check.mjs**. It casts downward queries on four tracks along the loop, both ramp centrelines, the bridge and runway, and checks boarding range by the plane. This samples ground geometry separately from steering a full lap.
4. Run **node analysis/road.mjs local** for an opening-street acceleration sample in a 960 by 540 Lite browser window. Compare analysis/local-road.json on the same machine with the same settings. Median and 95th percentile frame times are in milliseconds. The sample excludes startup and cannot predict a whole session.
