# Prime City | South Beach

[Launch Lite](http://127.0.0.1:5050/?lite&v=10) · [Launch High](http://127.0.0.1:5050/?high&v=10)

Use Ctrl+Shift+R on a previously open game tab. F2 changes quality by restarting the session. F3 shows the frame rate. Choose Lite first on memory-constrained machines.

## What to try

- Open **G → South Beach · Ocean Dr**. Press **Enter**, then **W**. You can also drive east from the northern waterfront crossing. Halfway across, the causeway rises ten metres above the bay. Follow the two branches into the street grid. Use **F4** to see both islands and set a waypoint. The map is north-up.
- Walk through the open doors of **Café Azul**, **Sundown** or **Palma Market** along the original Ocean Drive. Select the venue in F4 to zoom and pin it. Each has a furnished ground floor with solid windows and counters. Transactions and access to upper floors are outside this build.
- At the marina, jump over the parapet. Move with **WASD**, hold **Shift** for faster swimming, face the quay, move towards it and tap **Space** to climb. The sand banks have sloping ground. The standard on-foot model has a procedural swimming pose. Some imported skeletons reuse their existing locomotion.
- For a rolling race select **G → Pacific 01 · Highway race**, press **Enter** and accelerate north. Three computer drivers follow their own corner speeds, acceleration, passing decisions and traffic checks. The live order appears above the car. Finish all 36 gates to record a result. Close rivals have kinematic collision bodies. This is a single-player race. The AI follows a racing line and uses a simplified vehicle model.
- Patrol vehicles follow lanes, slow on approach and remain nonblocking. Damage and arrest still require proximity. Police car paths currently cover the original city and Pacific circuit. The new island has ordinary traffic and pedestrians. Patrol cars do not spawn on the water or airport apron.

## Source data and limitations

The new district uses the City of Miami Beach [Street Maintenance](https://gis.miamibeachfl.gov/public/rest/services/gc/gc_StreetMaintenance/MapServer/0), [Buildings](https://gis.miamibeachfl.gov/public/rest/services/gc/gc_Buildings/MapServer/0) and [Neighborhoods](https://gis.miamibeachfl.gov/public/rest/services/gc/gc_Cadastral/MapServer/12) layers. The offline game includes a clipped 6.04 km² play surface, 835 road paths and 2,354 simplified footprints. Street widths are adjusted for play, and road clearances take priority over exact parcel edges. Elevation, facade styling, street furniture, the connection to Prime City and parts of the coastline are artistic approximations. The district is geographically based and the original island remains fictional. The result is unsuitable for real navigation.

The source snapshots live under analysis/miami. To rebuild from these inputs run **python pipeline/district.py** with Shapely 2.2 installed or available in tools/mapbuild. **python pipeline/beach.py** refreshes the online snapshots if required. The shipped game reads terrain/south-beach.json locally without a Python or internet dependency.

[Asphalt 02](https://polyhaven.com/a/asphalt_02) and [Concrete Wall 001](https://polyhaven.com/a/concrete_wall_001) are local Poly Haven texture sets. The original neighborhood retains its authored art with a weathering overlay. Asphalt and South Beach facades use color, tangent normal and roughness maps. Lite downsamples the new texture sets to 512 pixels. High keeps the 1K maps.

## Performance and checks

The district batches buildings, foliage and markings by block. Collision geometry uses static shared triangle coordinates. Mainland heightfields are loaded once. A small pool retains streamed terrain meshes for return trips. Distant kinematic vehicles leave the active contact set. Optional parked-car loads wait for the driver to stop and exit. The older duplicate waterfront scene is no longer decoded when crossing the bay.

Run **npm run check** from PrimeCity. With the local server running, use the following targeted tests.

| Command | Coverage |
| --- | --- |
| node tests/patrol-live.mjs | Trigger a pursuit, measure approach angle, speed and stopping gap |
| node tests/bay.mjs | Jump at the marina, swim and climb back onto the quay |
| node tests/interiors.mjs | Walk into each venue and back out, verify counters, glazing and footing |
| node tests/race-live.mjs | Three moving opponents, rolling order, gate one, reset |
| node tests/racers.mjs | Full simulated lap, lead changes, stationary traffic and results |
| node tests/beach.mjs | Ocean Dr, causeway drive, WebGL errors and surface queries |
| node tests/route-check.mjs | Ground probes on highway, ramps, runway, both bridges and South Beach roads |
| node analysis/road.mjs phase4 | Short Lite opening-street frame-time sample at 960 × 540 |

The driving sample excludes startup, so read F3 while playing to assess hitching on a longer drive. A road probe checks the collision surface at a point. It does not replace driving every street.
