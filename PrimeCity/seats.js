// Local -Z is forward. X,Y,Z are offsets from the vehicle origin; the last
// value compensates for differences in baked cabin scale between imports.
const driver = [-0.34, -0.46, 0.1, 0.765],
  race = [0, -0.47, -0.11, 0.68],
  street = [-0.34, 0.15, 0.04, 0.81],
  tank = [-0.48, 0.68, -0.75, 0.9],
  helm = [-0.33, 1.5, -1, 0.94],
  pilot = [-0.32, 1, -1.6, 0.86],
  rocket = [0, 16, 0, 1];
const profiles = [
  [/Marina launch/, [-0.36, 1.51, 0.22, 0.76]],
  [/freighter/, [-0.55, 7.55, 8.24, 1]],
  [/Coastal prop/, [0, 1.07, -1, 0.87]],
  [/Panzer 08/, [-0.49, 1.41, -0.13, 0.91]],
  [/Marina Yacht/, [-0.46, 1.66, -0.9, 0.94]],
  [/Super Yacht/, [-0.46, 2.39, -4.7, 0.94]],
  [/Zenobia/, [-0.6, 6.2, -15, 1]],
  [/Orion/, [0, 0.74, -2.72, 0.64]],
  [/Little Bird/, [-0.38, 1.19, -1.43, 0.9]],
  [/Apache/, [0, 1.34, -3.2, 0.9]],
  [/CGPT/, [0, 1.04, -4.94, 0.75]],
  [/F\/A-18/, [0, 1.18, -4.94, 0.78]],
  [/F-14/, [0, 1.77, -4.95, 0.79]],
  [/B-2/, [-0.37, 2.03, -4.7, 0.85]],
  [/ATR/, [-0.52, 1.88, -10.7, 0.9]],
  [/737|Boeing|Globemaster|Pegasus/, [-0.52, 3.41, -14.2, 0.9]],
  [/Discovery/, [-0.51, 4.3, -11.8, 0.9]],
  [/BTR/, [-0.5, 0.59, -2, 0.88]],
];
export function seatFor(r, name) {
  if (!r && name === "McLaren P1") return [-0.31, -0.235, 0.06, 0.7];
  if (!r && name === "McLaren P1 GTR") return [-0.31, -0.425, 0.06, 0.755];
  if (!r && name === "BMW 330i") return [-0.36, -0.33, 0.04, 0.79];
  if (!r && name === "Super Car") return [-0.34, -0.4, 0.03, 0.78];
  if (!r && /BMW|Shelby|Ford/.test(name)) return [-0.36, -0.37, 0.04, 0.845];
  if (!r && /P1|Onyx|Huayra/.test(name)) return [-0.32, -0.49, 0.08, 0.735];
  if (!r) return /MP4|R26|RB22/.test(name) ? race : driver;
  if (r.kind === "traffic" && r.supercar) {
    const [x, y, z, k] = seatFor(null, r.name);
    return [x, y + 0.545, z, k];
  }
  if (r.name === "Van") return [-0.43, 0.53, -1.12, 0.9];
  if (r.name === "City bus") return [-0.6, 0.82, -3.08, 0.91];
  if (r.name === "Box truck") return [-0.47, 0.53, -1.49, 0.83];
  if (r.kind === "traffic") return street;
  if (r.kind === "bike") return [0, 0, 0, 1];
  if (r.kind === "rocket") return rocket;
  for (const [match, seat] of profiles) if (match.test(r.name)) return seat;
  return r.kind === "tank" ? tank : r.kind === "boat" ? helm : pilot;
}
