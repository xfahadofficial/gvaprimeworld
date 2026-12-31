import { apronEast, arrivals, taxiways } from "./airfield.js";
// Metres relative to the landmark origins used by pipeline/region.py.
// The coastal highway follows the southern edge of all three survey areas.
export const metros = [
  ["Dubai", "Downtown", 30000, [-25600, -18400, 17600, 22400]],
  ["Paris", "Champ de Mars", 59000, [-8800, -8000, 14400, 8000]],
  ["Tokyo", "Shibuya", 83000, [-7200, -13600, 22000, 10800]],
].map(([name, label, x, bounds]) => ({
  name,
  label,
  id: name.toLowerCase(),
  x,
  z: -1600 - bounds[3],
  bounds,
}));
export const hubs = [
  ["Prime", 592, -1420],
  ["South Beach", 3330, -920],
  ...metros.map(({ name, x }) => [name, x, 0]),
];
export const highwayZ = -1584;
export const links = [
  [592, -548, 25, 664],
  [3330, -190, 26, 380],
  [3185, 0, 1430, 26],
  [4120, 0, 440, 32],
  [4324, -784, 32, 1568],
  [(4308 + 105000) / 2, highwayZ, 105000 - 4308, 32],
  ...metros.map(({ x }) => [x, -1054, 30, 1028]),
];
export function contains(city, x, z) {
  const [w, n, e, s] = city.bounds;
  return (
    x >= city.x + w && x <= city.x + e && z >= city.z + n && z <= city.z + s
  );
}
export function onRunway(p) {
  return (
    (Math.abs(p.x - 194) < 12 && Math.abs(p.z) < 199) ||
    hubs.some(
      ([, x, z]) =>
        p.x > x + 40 && p.x < x + apronEast - 2 && Math.abs(p.z - z) < 537,
    )
  );
}
export function chart(c) {
  c.fillStyle = "#768592";
  for (const [x, z, w, d] of links) c.fillRect(x - w / 2, z - d / 2, w, d);
  for (const [, x, z] of hubs) {
    c.fillStyle = "#3b5759";
    c.fillRect(x - 400, z - 540, 400 + apronEast, 1080);
    c.fillStyle = "#adb8bc";
    c.fillRect(x - 400, z - 12, 800, 24);
    c.fillRect(x - 12, z - 540, 24, 1080);
    for (let i = 70; i < 400; i += 50)
      c.fillRect(x + i - 13, z - 520, 26, 1040);
    for (const v of taxiways) c.fillRect(x + 32, z + v - 12, arrivals - 32, 24);
    c.fillStyle = "#d3dee3";
    c.fillRect(x + arrivals - 24, z - 520, 48, 1040);
    c.fillStyle = "#435365";
    for (let j = -480; j < 500; j += 48)
      c.fillRect(x + arrivals - 2, z + j, 4, 22);
    c.fillStyle = "#adb8bc";
    for (const u of [-320, -100]) c.fillRect(x + u - 11, z - 513, 22, 500);
    for (const v of [-120, -420]) c.fillRect(x - 397, z + v - 11, 383, 22);
    c.fillStyle = "#64def6";
    c.fillRect(x - 396, z + 80, 16, 210);
    c.fillStyle = "#fcba76";
    c.fillRect(x - 330, z + 260, 120, 120);
  }
}
