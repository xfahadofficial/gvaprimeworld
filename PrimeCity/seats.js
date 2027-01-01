// Local -Z is forward. X,Y,Z are offsets from the vehicle origin; the last
// value compensates for differences in baked cabin scale between imports.
const driver = [-0.34, -0.46, 0.1, 0.765],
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
// Measured from the left bolster and steering column of each aligned GLB.
// Offsets are shared by the seated skeleton and the driver's camera.
const cockpits = new Map([
  ["Ferrari SF90", [-0.36, -0.46, 0.085, 0.765]],
  ["Pagani Huayra", [-0.33, -0.49, -0.04, 0.735]],
  ["Ferrari F355", [-0.335, -0.46, 0.065, 0.765]],
  ["Shelby Patrol", [-0.38, -0.37, 0.19, 0.845]],
  ["BMW Vision", [-0.415, -0.37, -0.07, 0.845]],
  ["Porsche 992 GT3 R", [-0.3, -0.46, 0.16, 0.735]],
  ["Mercedes SLR Patrol", [-0.385, -0.38, 0.59, 0.8]],
  ["Huayra R Evo", [-0.3, -0.49, -0.13, 0.735]],
  ["Ford Super Snake", [-0.37, -0.37, 0.16, 0.83]],
  ["McLaren P1", [-0.325, -0.235, -0.1, 0.7]],
  ["Peugeot Onyx", [-0.385, -0.49, 0.04, 0.735]],
  ["GTA Spano Patrol", [-0.34, -0.455, -0.1, 0.765]],
  ["BMW M4 CSL", [-0.37, -0.4, 0.02, 0.81]],
  ["BMW M4 Competition", [-0.39, -0.37, 0.02, 0.845]],
  ["BMW M4", [-0.38, -0.4, 0.02, 0.81]],
  ["BMW M4 GT3", [-0.325, -0.4, 0.34, 0.79]],
  ["BMW 330i", [-0.39, -0.33, 0.02, 0.79]],
  ["McLaren 720S GT3", [-0.29, -0.46, 0.06, 0.74]],
  ["McLaren P1 GTR", [-0.315, -0.27, 0.08, 0.755]],
  ["Toyota Corolla E170 2017", [-0.365, -0.34, -0.06, 0.83]],
  ["Honda Civic Type R FL5 Custom", [-0.36, -0.405, 0.01, 0.81]],
  ["Toyota Corolla", [-0.41, -0.33, 0.05, 0.845]],
]);
export function seatFor(r, name) {
  if (!r) return cockpits.get(name) || driver;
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
