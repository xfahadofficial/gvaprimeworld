import fs from "node:fs";
import assert from "node:assert/strict";
import { hubs, links, metros, onRunway } from "../terrain/hubs.js";
function covered(x, z) {
  return links.some(
    ([u, v, w, d]) => Math.abs(x - u) <= w / 2 && Math.abs(z - v) <= d / 2,
  );
}
for (const [name, x, z] of hubs) {
  for (let i = 0; i < 7; i++)
    assert(onRunway({ x: x + 70 + i * 50, z: z + 290 }), name);
  assert(x - 453 > 127 && z + 260 < 1600);
}
for (const c of metros) {
  const data = JSON.parse(fs.readFileSync("terrain/" + c.id + ".json"));
  assert(data.land.length > 0 && data.land.length % 3 === 0);
  assert(data.roads.length > 600 && data.buildings.length > 300);
  assert(data.spawn.every(Number.isFinite));
  for (const [h, poly] of data.buildings) {
    assert(h >= 3 && poly.length >= 3);
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x, z] = poly[i],
        [u, v] = poly[(i + 1) % poly.length];
      a += x * v - z * u;
    }
    assert(a > 0, c.name + " collider winding");
  }
  assert(
    data.roads.some(
      ([name, w, p]) =>
        name === "Airport Link" && p[0][0] === 0 && p[0][1] === 800,
    ),
  );
  const region = JSON.parse(
    fs.readFileSync("terrain/regions/" + c.id + "/index.json"),
  );
  assert.deepEqual(region.bounds, c.bounds);
  assert(Object.keys(region.places).length >= 5);
  for (const [, x, z] of Object.values(region.places)) {
    const tile = Math.floor(x / 400) + "_" + Math.floor(z / 400);
    assert(
      region.tiles[tile] &&
        fs.existsSync("terrain/regions/" + c.id + "/" + tile + ".gz"),
    );
  }
  console.log(
    c.id,
    region.counts,
    Object.keys(region.tiles).length,
    "stream tiles",
  );
  for (let z = -1600; z <= -540; z++) assert(covered(c.x, z));
  console.log(
    c.name,
    data.roads.length,
    "road sections",
    data.buildings.length,
    "footprints",
  );
}
for (let x = 4324; x <= 105000; x++) assert(covered(x, -1584));
for (const name of ["prime", "sunset"])
  assert(fs.statSync("branding/" + name + ".jpeg").size > 100000);
console.log(
  "PASS intercity links, airport approaches, building winding and branding",
);
