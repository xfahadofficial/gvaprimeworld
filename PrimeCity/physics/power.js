// Road trims use stock limits. "*" means a game estimate for an unspecified
// trim, track gearing, concept or modified vehicle. Units are km/h.
const specs = {
  "Ferrari SF90": 340,
  "Pagani Huayra": 370,
  "Ferrari F355": 295,
  "Shelby Patrol": "322*",
  "BMW Vision": "250*",
  "Porsche 992 GT3 R": "296*",
  "Mercedes SLR Patrol": "337*",
  "Huayra R Evo": "350*",
  "Ford Super Snake": "310*",
  "McLaren P1": 350,
  "Peugeot Onyx": "360*",
  "GTA Spano Patrol": "350*",
  "BMW M4 CSL": 307,
  "McLaren MP4-21": "345*",
  "Audi R26": "350*",
  "Red Bull RB22": "352*",
  "BMW M4 Competition": 250,
  "BMW M4": 250,
  "BMW M4 GT3": "295*",
  "BMW 330i": 250,
  "McLaren 720S GT3": "300*",
  "McLaren P1 GTR": "350*",
  "Super Car": "310*",
  "Toyota Corolla E170 2017": "195*",
  "Honda Civic Type R FL5 Custom": "270*",
  "Toyota Corolla": "180*",
};
export function speedSpec(name) {
  const value = specs[name] ?? "205*";
  return {
    name,
    maxKmh: parseInt(value, 10),
    estimated: typeof value === "string",
  };
}
// A spent bottle must refill before it can fire again, even if Shift is held.
export function nitrous(d, requested, dt) {
  d.nitro ??= 100;
  if (d.empty && d.nitro >= 25) d.empty = false;
  const active = requested && !d.empty && d.nitro > 0;
  if (active) {
    d.nitro = Math.max(0, d.nitro - dt * 10);
    d.cooldown = 2;
    if (!d.nitro) d.empty = true;
  } else {
    d.cooldown = Math.max(0, (d.cooldown || 0) - dt);
    if (!d.cooldown)
      d.nitro = Math.min(100, d.nitro + dt * (d.slip > 0.2 ? 10 : 5));
  }
  return !!active;
}
