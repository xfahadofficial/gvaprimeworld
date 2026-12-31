import assert from "node:assert/strict";
export async function verifySurface(p) {
  const result = await p.evaluate(async () => {
    const { V, R, world, renderer } = await import("/core.js");
    const { stream } = await import("/terrain/stream.js");
    const { at, length, rampX } = await import("/terrain/route.js");
    const { rides, nearestRide } = await import("/mobility.js");
    renderer.setAnimationLoop(null);
    let tile,
      samples = 0,
      gaps = [];
    function probe(x, y, z, tag) {
      const key = Math.floor(x / 128) + "," + Math.floor(z / 128);
      if (key !== tile) {
        stream(new V(x, y, z));
        world.step();
        tile = key;
      }
      const hit = world.castRay(
        new R.Ray(new V(x, y + 1.8, z), new V(0, -1, 0)),
        4,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
      );
      samples++;
      if (!hit || Math.abs(hit.timeOfImpact - 1.8) > 0.24)
        gaps.push({ tag, x, y, z, toi: hit?.timeOfImpact });
    }
    for (let s = 0; s < length; s += 2) {
      const { x, y, z, yaw } = at(s);
      for (const d of [1.8, -1.8, 5.6, -5.6])
        probe(x + d * Math.cos(yaw), y, z - d * Math.sin(yaw), "loop");
    }
    for (const sign of [-1, 1])
      for (let z = 315; z <= 560; z++) probe(rampX(z), 0, sign * z, "ramp");
    for (let x = 109; x <= 257; x++)
      probe(
        x,
        Math.max(0, Math.min((x - 125) * 0.148, (199 - x) * 0.151, 4.2)),
        216,
        "airport",
      );
    for (let z = 192; z >= -195; z--) probe(187, 0, z, "runway");
    for (let x = 125; x < 800; x += 2) {
      const t = Math.min(1, (x - 125) / 160, (800 - x) / 160);
      probe(x, 10 * t * t * (3 - 2 * t), -216, "causeway");
    }
    const geo = await (await fetch("/terrain/south-beach.json")).json();
    for (const [name, w, path] of geo.roads) {
      for (let j = 1; j < path.length; j++) {
        const [x, z] = path[j - 1],
          [x1, z1] = path[j];
        const n = Math.ceil(Math.hypot(x1 - x, z1 - z) / 6);
        for (let h = 0; h < n; h++)
          probe(x + ((x1 - x) * h) / n, 0, z + ((z1 - z) * h) / n, name);
      }
    }
    const vessel = rides.find((r) => r.ship);
    for (const x of [vessel.home.x - 3.8, vessel.home.x + 3.8]) {
      const obstacle = world.castRay(
        new R.Ray(new V(x, 0.4, vessel.home.z), new V(0, 0, -1)),
        110,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
      );
      if (obstacle) gaps.push({ tag: "harbor clearance", x });
    }
    return {
      samples,
      failed: gaps.length,
      first: gaps.slice(0, 6),
      last: gaps.slice(-3),
      plane: nearestRide(new V(193, 0, 153), [], Infinity)?.kind,
    };
  });
  console.log(result);
  assert.equal(result.plane, "plane");
  assert.equal(result.failed, 0);
}
