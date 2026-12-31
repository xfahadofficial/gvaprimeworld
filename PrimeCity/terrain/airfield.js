// Local coordinates in metres, north is -Z. Flights start on parallel
// departure strips 70...370. The eastern strip remains clear for arrivals.
export const arrivals = 435;
export const taxiways = [-370, 0, 370];
export const apronEast = 470;

// The South Beach survey includes two waterfront towers on reclaimed airport
// ground. Reject entire footprints, including wall colliders and map fills.
export function occupiesAirfield(points, hubs) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [x, z] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, z);
    bottom = Math.max(bottom, z);
  }
  return hubs.some(
    ([, x, z]) =>
      left < x + apronEast &&
      right > x + 24 &&
      top < z + 550 &&
      bottom > z - 550,
  );
}

// Offset holding pattern on the seaward side. The angle derivative supplies
// heading, bank follows path curvature and height changes over the circuit.
export function circuit(t, position) {
  const phase = t * 0.128;
  const sine = Math.sin(phase),
    cosine = Math.cos(phase);
  const dx = -180 * sine,
    dz = 370 * cosine;
  const ds = Math.hypot(dx, dz);
  position.x = 720 + 180 * cosine;
  position.y = 133 + 32 * cosine;
  position.z = 370 * sine;
  position.yaw = Math.atan2(-dx, -dz);
  position.bank = -Math.atan((0.128 * 0.128 * 180 * 370) / (ds * 9.81));
  position.pitch = Math.atan2(-32 * sine, ds);
}

// All runway props below are surface paint and flush lights. No collision
// geometry extends above the slab, including the center-line markers.
export function arrivalPaint(b) {
  const white = 0xfaf6df,
    amber = 0xffbc41,
    green = 0x35f5ab;
  const stripe = (x, z, w, d, color = white) =>
    b(x, 0.046, z, w, 0.012, d, color);
  const light = (x, z, color) => b(x, 0.074, z, 0.44, 0.1, 0.44, color, true);
  for (const v of taxiways) {
    stripe(219, v, 374, 0.45, amber);
    for (const s of [-1, 1]) {
      stripe(218, v + 12 * s, 370, 0.22, amber);
      for (let x = 48; x < 411; x += 18) light(x, v + 12.5 * s, 0x408dff);
      for (let k = 0; k < 2; k++)
        stripe(397 + k * 0.68, v + 6 * s, 0.26, 11, amber);
      for (let n = 0; n < 3; n++)
        stripe(399.4, v + (2 + 4 * n) * s, 0.38, 2.1, amber);
      for (let k = 0; k < 7; k++) {
        const angle = (k * Math.PI) / 12;
        light(
          arrivals - 29 + 29 * Math.sin(angle),
          v + s * 29 * (1 - Math.cos(angle)),
          green,
        );
      }
    }
    for (let x = 45; x < 406; x += 15) light(x, v, green);
  }
  const digit = { 1: "bc", 3: "abgcd", 6: "afgecd", 8: "abcdefg" };
  const segments = {
    a: [0, 8],
    b: [4, 4],
    c: [4, -4],
    d: [0, -8],
    e: [-4, -4],
    f: [-4, 4],
    g: [0, 0],
  };
  for (const side of [-1, 1]) {
    const number = side === 1 ? "36" : "18";
    for (let j = 0; j < 2; j++) {
      for (const segment of digit[number[j]]) {
        const [x, z] = segments[segment];
        stripe(
          arrivals + side * ((j - 0.5) * 12 + x),
          side * (461 - z),
          x ? 1.65 : 9,
          x ? 9 : 1.65,
        );
      }
    }
    stripe(arrivals, side * 518, 49, 0.94);
    for (let i = -5; i <= 5; i++) {
      light(arrivals + 4.8 * i, side * 520, green);
      light(arrivals + 4.8 * i, side * 531, 0xff4633);
    }
    for (let i = 13; i < 450; i += 20) {
      stripe(arrivals, i * side, 0.63, 11);
      light(arrivals, (i + 7) * side, i < 235 ? white : amber);
    }
    for (const edge of [-1, 1]) {
      stripe(arrivals + edge * 24, side * 260, 0.45, 520);
      for (let j = 0; j < 6; j++)
        stripe(arrivals + edge * (2.5 + j * 3.55), side * 497, 1.72, 29);
      stripe(arrivals + edge * 13, side * 410, 5.7, 26);
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 3 - j; i++)
          stripe(
            arrivals + edge * (11 + i * 3.2),
            side * (337 - j * 67),
            1.66,
            16,
          );
      for (let k = 10; k <= 515; k += 18)
        light(arrivals + edge * 25, k * side, k > 370 ? amber : white);
      // Tire rubber accumulates past the threshold.
      for (let i = 0; i < 10; i++) {
        stripe(
          arrivals + edge * (3.9 + Math.sin(2.21 * i) * 1.3),
          side * (367 + Math.sin(i) * 21),
          0.17,
          27 + ((i * 23) % 56),
          0x272b32,
        );
      }
    }
  }
}
