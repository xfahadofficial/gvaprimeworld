// The Pacific loop is parameterized by arc length in metres. One definition
// drives road geometry, terrain grading, tyre grip, race logic and navigation.
export const west = -820,
  east = 108,
  extent = 760,
  radius = 180;
const innerX = west + radius,
  outerX = east - radius,
  corner = extent - radius;
const sx = outerX - innerX,
  sz = corner * 2,
  arc = (Math.PI * radius) / 2;
export const length = 2 * (sx + sz) + 4 * arc;
export const gateZ = -348;
export const raceStart = { x: 109, y: 0, z: gateZ + 28, yaw: 0 };
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const rampX = (z) => 108 * ease((Math.abs(z) - 315) / 245);
export const grade = (x) => 23 * ease((-x - 320) / 480);
export function offset(x, z) {
  const dx = Math.abs(x - (east + west) / 2) - sx * 0.5,
    dz = Math.abs(z) - corner;
  return (
    Math.min(0, Math.max(dx, dz)) +
    Math.hypot(Math.max(0, dx), Math.max(0, dz)) -
    radius
  );
}
export function isPaved(x, z) {
  if (x >= -320 && x <= 125 && Math.abs(z) <= 600) return true;
  if (x > 790 || (x >= 125 && Math.abs(z + 216) < 13)) return true;
  if (x > 125 && x < 320 && Math.abs(z) < 225) return true;
  return Math.abs(offset(x, z)) <= 12;
}
export function corridor(x, z, h) {
  if (x >= -320 && Math.abs(z) <= 600) return -0.08;
  const d = Math.abs(offset(x, z)),
    dCity = Math.max(-320 - x, Math.abs(z) - 600, 0);
  return (
    h * ease((d - 19) / 95) * ease(dCity / 128) +
    grade(x) * (1 - ease((d - 19) / 95))
  );
}
export function at(s) {
  // Heading is positive toward -X. Forward is -Z, right is +X.
  let t = (((s - gateZ - corner) % length) + length) % length;
  function point(x, z, yaw) {
    return { x, y: grade(x), z, yaw };
  }
  function turn(x, z, initial) {
    const a = initial + t / radius;
    return point(x + radius * Math.cos(a), z - radius * Math.sin(a), a);
  }
  if (t < arc) return turn(outerX, -corner, 0);
  t -= arc;
  if (t < sx) return point(outerX - t, -extent, Math.PI / 2);
  t -= sx;
  if (t < arc) return turn(innerX, -corner, Math.PI / 2);
  t -= arc;
  if (t < sz) return point(west, -corner + t, Math.PI);
  t -= sz;
  if (t < arc) return turn(innerX, corner, Math.PI);
  t -= arc;
  if (t < sx) return point(innerX + t, extent, -Math.PI / 2);
  t -= sx;
  if (t < arc) return turn(outerX, corner, -Math.PI / 2);
  t -= arc;
  return point(east, corner - t, 0);
}
export const raceRoute = Array.from({ length: 481 }, (_, i) =>
  at((i * length) / 480),
);
