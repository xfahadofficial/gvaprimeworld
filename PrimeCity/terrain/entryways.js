// Carve an enclosed recess into the longest suitable wall. Project into
// the polygon rather than extending onto sidewalks or into adjacent lots.
export function planEntry(pts, h) {
  if (h < 2.85 || pts.length < 3) return null;
  let edge = -1,
    best = 3.4,
    area = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i],
      [u, v] = pts[(i + 1) % pts.length];
    area += x * v - u * z;
    const length = Math.hypot(u - x, v - z);
    if (length > best) {
      edge = i;
      best = length;
    }
  }
  if (edge < 0) return null;
  const [x, z] = pts[edge],
    [u, v] = pts[(edge + 1) % pts.length],
    dx = (u - x) / best,
    dz = (v - z) / best,
    sign = Math.sign(area);
  const at = (a, b) => [
    (x + u) / 2 + dx * a - sign * dz * b,
    (z + v) / 2 + dz * a + sign * dx * b,
  ];
  // Reject a footprint where a different wall cuts through the room.
  for (const width of [2.5, 1.45, 0.94]) {
    if (best < 2 * width + 0.45) continue;
    let depth = Math.min(best * 0.65, 5);
    for (let i = 0; i < pts.length; i++) {
      if (i === edge) continue;
      const local = ([a, b]) => [
        (a - x) * dx + (b - z) * dz - best / 2,
        ((b - z) * dx - (a - x) * dz) * sign,
      ];
      const [a, b] = local(pts[i]),
        [c, d] = local(pts[(i + 1) % pts.length]);
      if (
        Math.max(a, c) < -width ||
        Math.min(a, c) > width ||
        Math.max(b, d) < 0
      )
        continue;
      const clip = (t) => Math.min(1, Math.max(0, t));
      const from = Math.abs(c - a) < 0.0001 ? 0 : clip((-width - a) / (c - a)),
        to = Math.abs(c - a) < 0.0001 ? 1 : clip((width - a) / (c - a));
      const y = b + (d - b) * from,
        w = b + (d - b) * to;
      if (Math.max(y, w) > 0) depth = Math.min(depth, Math.min(y, w) - 0.22);
    }
    if (depth >= 1.75) return { edge, at, width, depth, half: 0.76 / best };
  }
  return null;
}
export function vestibule(g, entry, vertex, color) {
  const { at, width: w, depth: d } = entry,
    prior = color.clone();
  const wall = (a, b, c, e, h) => {
    const [x, z] = at(a, b),
      [u, v] = at(c, e);
    const len = Math.hypot(a - c, b - e);
    for (const [along, y] of [
      [0, 0],
      [0, h],
      [1, h],
      [0, 0],
      [1, h],
      [1, 0],
    ])
      vertex(g, along ? u : x, y, along ? v : z, (along * len) / 2, y / 3);
  };
  color.setHex(0x968271);
  wall(-0.76, 0, -w, 0.36, 2.65);
  wall(-w, 0.36, -w, d, 2.65);
  color.setHex(0xe5c7a0);
  wall(-w, d, w, d, 2.65);
  color.setHex(0x968271);
  wall(w, d, w, 0.36, 2.65);
  wall(w, 0.36, 0.76, 0, 2.65);
  for (const [a, b] of [
    [-w, 0],
    [w, d],
    [w, 0],
    [-w, 0],
    [-w, d],
    [w, d],
  ]) {
    const [x, z] = at(a, b);
    vertex(g, x, 2.65, z, a, -1000 + b);
  }
  color.copy(prior);
}
