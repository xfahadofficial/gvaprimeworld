# GVA Prime World

Launch **Play Prime World.cmd** from the project, or run `npm start` and open http://127.0.0.1:5050/. Use `?lite` on low-memory devices and `?high` to test the higher graphics profile. The sun follows the system clock. To preview a full day in 24 minutes, use `?hour=17&dayMinutes=24`.

## Controls

- P opens the phone in a first-person grip. The live screen includes time, balance, missions and route previews. P closes it. World simulation pauses while it is open.
- Esc opens settings. The console supports help, position, fps, vehicle and resume. F1 opens the full control list.
- G opens the garage and travel menu. Choose a terminal to bring your car or select a vehicle by city and model, then press Enter to board. Stop and press Enter before picking a different ride.
- Use W and S for power and braking, A and D to steer, Shift with W to boost, V for view, R to recover locally. T is the explicit return to the original base. Up and Down control flight. Conventional aircraft need forward airspeed. The helicopters and Discovery have assisted vertical lift.
- F4 opens the atlas. Runways lie east of each terminal. Walk west for the military hangars and marina. Check-in doors open along both sides of the long airport concourse. The launch complex sits 270 m west and 320 m south of each island centre. Choose Dubai / Rocket 01 from G. Press Enter to board and W to launch. Hold Shift for faster ascent. When docked at 640 m, press Enter to walk on the station deck. Return to the berth, press Enter and S for the guided descent.

## Assets and scope

The 21 supplied files are identified in [the manifest](../world/index.json). The loader shares the compact geometry and materials across airports. The intro prepares the vehicles, Earth and starting scene. Large optional garage replacements and alternate character models may still load on selection. For cache generation install the pinned tool dependencies with `npm ci --prefix tools/assetpack`, place originals in the parent directory or Downloads and run `npm run cache:world`. Existing cached entries are reused.

G offers six starting points per city. F4 opens the whole road atlas. Scroll to zoom or choose a district to mark it. The 100.692 km coastal expressway runs east from the South Beach connector past all three regions. From each airport, follow the northbound road over the expressway to the historic core. Ships and aircraft are piloted manually.

The three small city GLB displays have been retired. Roads and buildings outside the central surveys load from local 400 m tiles. Dubai covers a 43.2 × 40.8 km survey window, Paris 23.2 × 16 km and Tokyo 29.2 × 24.4 km. These are rectangular extracts including water, not administrative boundaries. Geography between cities, the airport roads and infrastructure are fictional. Roads are flattened, including stacked interchanges. Heights are estimated where absent. Some building relations and waterways are omitted. Discovery is pilotable and rockets follow guided vertical routes. Earth is a visual backdrop. Vehicle colliders approximate the hull and do not model every wingtip or rotating component. The forward axis and size overrides live in terrain/international.js.

## Walk-in venues

Choose a venue from G while on foot. Walk straight through the opening with W and back out with S. The car parks to one side. The F4 places list includes each entrance. Furniture and walls are physical and these rooms stay in the street scene.

| City | Public ground floors |
| --- | --- |
| Dubai | Pearl Majlis, Dune Gallery, Saffron Coffee, Oasis Suites |
| Paris | Café Lumière, Librairie Voltaire, Maison des Arts, Hôtel Étoile |
| Tokyo | Yoru Arcade, Kissa Neon, Sora Records, Akari Bar |

These are fictional businesses within real map footprints. The city-specific façades are generated, with eight designs per city. Most buildings remain exterior-only. Rebuild terrain/shops.js with `python pipeline/venues.py` after changing the central extracts. The script looks for an unobstructed street approach and enough space inside the footprint.

## Cockpit and sound

From the default car camera, press V three times. The steering badge uses branding/prime.jpeg. In exterior views the active character takes the wheel. Vehicle-specific offsets in seats.js are in local metres and may need adjustments for replacement GLBs or unusually proportioned characters. Some imported cabins have opaque shells.

The traffic pool includes Ferrari F355 and Porsche 992 models alongside ordinary traffic. Stop near one and press Enter for takeover. Main garage cars keep their original suspension settings with added high-speed torque above about 100 km/h. W accelerates and Shift adds boost. Test the main car with `node tests/driver.mjs high`.

A shared cockpit includes a steering wheel linked to steering input and digital instruments. Shift + W engages boost. Smoke uses a sampled 3D density field. Press a key or click to enable browser audio. Esc controls effects volume and voiceovers. English announcements use installed speech synthesis voices where available.

## Map data

Street and building data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). The derived databases terrain/dubai.json, terrain/paris.json and terrain/tokyo.json are available under ODbL 1.0. To regenerate from cached extracts, use `python pipeline/metro.py` with Shapely 2.1. Use --fetch for source downloads.

### Rebuilding the wider regions

The derived databases in terrain/regions are also available under ODbL 1.0. Data © OpenStreetMap contributors. Original regional extracts for [Paris](https://download.bbbike.org/osm/bbbike/Paris/) and [Tokyo](https://download.bbbike.org/osm/bbbike/Tokyo/) are from BBBike. [United Arab Emirates](https://download.openstreetmap.fr/extracts/asia/) is from OpenStreetMap France. No network is needed to play.

Install osmium 4.4 and Shapely 2.1 in your Python environment. Put Paris.osm.pbf, Tokyo.osm.pbf and UAE.osm.pbf under analysis/world-osm and run the following in order.

```
python pipeline/region.py Dubai analysis/world-osm/UAE.osm.pbf
python pipeline/region.py Paris
python pipeline/region.py Tokyo
python pipeline/shore.py
node tests/metro.mjs
```

## Checks

With the game server running, use `npm run test:streets` for the three frontal impacts and all twelve walk-in tests. Run `node tests/cruise.mjs high` for the boosted airport links. These use Chrome at 960 × 540 with adaptive graphics and record browser frame intervals, including slow frames. Use the runs to compare the same machine and routes.

Run `node tests/regions.mjs` with the local server running to check district travel and driving in Chrome.

With the server running, use `npm run test:phase6` to run the Chrome city, launch, audio and cockpit checks in Lite and High sequentially.

Run `npm run check` to parse all 21 optimized GLBs, validate imports and run the physics and gameplay tests. With the server running use `node tests/phase5.mjs lite` and `node tests/phase5.mjs high` sequentially. Screenshots are saved to analysis/p5-*.png. Tests use a local Chrome install.
