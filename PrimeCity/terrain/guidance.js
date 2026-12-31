// Coordinates are sorted by 100 m cell, followed by CSR edges. No million-object
// road graph, per-frame network fetch, or dependency on the active city tiles.
let graph,
  count = 0,
  base,
  edges,
  scores,
  parents;
const key = (x, z) => Math.floor(x / 100) * 100000 + Math.floor(z / 100);
const X = (i) => graph[i * 2 + 1],
  Z = (i) => graph[i * 2 + 2];
function lower(k) {
  let l = 0,
    h = count;
  while (l < h) {
    const m = (l + h) >>> 1;
    if (key(X(m), Z(m)) < k) l = m + 1;
    else h = m;
  }
  return l;
}
export function useRoads(data) {
  const n = data[0];
  if (!n || data.length !== 2 + 3 * n + data[1 + 3 * n])
    throw Error("Invalid street index");
  graph = data;
  count = n;
  base = 1 + count * 2;
  edges = base + 1 + count;
  scores = new Float32Array(count);
  scores.fill(Infinity);
  parents = new Int32Array(count);
}
export const roadsReady =
  typeof document === "undefined"
    ? null
    : fetch("/terrain/navigation.gz")
        .then(async (r) => {
          if (!r.ok) throw Error("Street index unavailable");
          const raw = await new Response(
            r.body.pipeThrough(new DecompressionStream("gzip")),
          ).arrayBuffer();
          useRoads(new Int32Array(raw));
          return true;
        })
        .catch((e) => {
          console.warn(e.message);
          return false;
        });
function snap({ x, z }, far) {
  let best = Infinity,
    id = -1;
  function check(i) {
    const d = (X(i) - x) ** 2 + (Z(i) - z) ** 2;
    if (d < best) {
      id = i;
      best = d;
    }
  }
  for (const radius of [100, 500]) {
    for (
      let a = Math.floor((x - radius) / 100);
      a <= Math.floor((x + radius) / 100);
      a++
    ) {
      const end = lower(a * 100000 + Math.floor((z + radius) / 100) + 1);
      for (
        let i = lower(a * 100000 + Math.floor((z - radius) / 100));
        i < end;
        i++
      )
        check(i);
    }
    if (best <= radius * radius) return id;
  }
  if (!far) return -1;
  for (let i = 0; i < count; i++) check(i);
  return id;
}
export function streetPoint(p) {
  if (!count) return null;
  const a = snap(p, true);
  if (a < 0) return null;
  let x = X(a),
    z = Z(a),
    yaw = 0,
    best = Infinity;
  for (let j = graph[base + a]; j < graph[base + a + 1]; j++) {
    const b = graph[edges + j],
      dx = X(b) - X(a),
      dz = Z(b) - Z(a);
    const t = Math.max(
      0,
      Math.min(
        1,
        ((p.x - X(a)) * dx + (p.z - Z(a)) * dz) / (dx * dx + dz * dz),
      ),
    );
    const u = X(a) + dx * t,
      v = Z(a) + dz * t,
      d = (u - p.x) ** 2 + (v - p.z) ** 2;
    if (d < best) {
      best = d;
      x = u;
      z = v;
      yaw = Math.atan2(-dx, -dz);
    }
  }
  return { x, z, yaw };
}
// Weighted A* favors forward progress on long journeys. Clear only touched
// distances when done so short police routes stay proportional to local roads.
export function streetRoute(from, to, far = false) {
  if (!count) return [];
  const start = snap(from, far),
    end = snap(to, far);
  if (start < 0 || end < 0) return [];
  const tx = X(end),
    tz = Z(end),
    heap = [],
    touched = [],
    path = [];
  function push(i, d, p) {
    if (scores[i] === Infinity) touched.push(i);
    parents[i] = p;
    scores[i] = d;
    const entry = {
      i,
      d: scores[i],
      f: d + 1.22 * Math.sqrt((X(i) - tx) ** 2 + (Z(i) - tz) ** 2),
    };
    let k = heap.length;
    while (k > 0) {
      const j = (k - 1) >> 1;
      if (heap[j].f <= entry.f) break;
      heap[k] = heap[j];
      k = j;
    }
    heap[k] = entry;
  }
  push(start, 0, -1);
  while (heap.length) {
    const { i, d } = heap[0],
      last = heap.pop();
    if (heap.length) {
      let k = 0;
      while (k * 2 + 1 < heap.length) {
        let j = k * 2 + 1;
        if (j + 1 < heap.length && heap[j + 1].f < heap[j].f) j++;
        if (heap[j].f >= last.f) break;
        heap[k] = heap[j];
        k = j;
      }
      heap[k] = last;
    }
    if (i === end) {
      for (let j = i; j !== -1; j = parents[j]) path.push({ x: X(j), z: Z(j) });
      path.reverse();
      break;
    }
    if (d !== scores[i]) continue;
    for (let k = graph[base + i]; k < graph[base + i + 1]; k++) {
      const j = graph[edges + k];
      const cost = Math.fround(
        d + Math.sqrt((X(j) - X(i)) ** 2 + (Z(j) - Z(i)) ** 2),
      );
      if (cost < scores[j]) push(j, cost, i);
    }
  }
  for (const i of touched) scores[i] = Infinity;
  return path;
}
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function project(p, a, b) {
  const x = b.x - a.x,
    z = b.z - a.z,
    t = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)),
    );
  return { x: a.x + x * t, z: a.z + z * t };
}
export function itinerary(from, target) {
  const line = streetRoute(from, target, true);
  if (!line.length) return null;
  const remaining = new Float64Array(line.length);
  for (let i = line.length - 2; i >= 0; i--)
    remaining[i] = remaining[i + 1] + distance(line[i], line[i + 1]);
  const turns = [];
  // Measure heading across at least 12 metres to reject metre rounding and
  // short bends. Merge successive samples of the same intersection.
  for (let i = 1; i < line.length - 1; i++) {
    let l = i - 1,
      r = i + 1;
    while (l > 0 && remaining[l] - remaining[i] < 12) l--;
    while (r < line.length - 1 && remaining[i] - remaining[r] < 12) r++;
    const a = line[l],
      b = line[i],
      c = line[r];
    const ux = b.x - a.x,
      uz = b.z - a.z,
      vx = c.x - b.x,
      vz = c.z - b.z;
    const angle = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    if (Math.abs(angle) < 0.65) continue;
    const prev = turns.at(-1);
    if (prev && remaining[prev.i] - remaining[i] < 18) {
      if (Math.abs(prev.angle) < Math.abs(angle)) {
        prev.i = i;
        prev.angle = angle;
      }
      continue;
    }
    turns.push({ i, angle });
  }
  return { line, remaining, turns, index: 0, turn: 0, target };
}
export function advanceRoute(plan, p) {
  const { line, remaining, turns } = plan;
  let distanceLeft = remaining[plan.index],
    point = line[plan.index],
    gap = distance(point, p);
  const limit = Math.min(line.length - 1, plan.index + 28);
  for (let i = plan.index; i < limit; i++) {
    const q = project(p, line[i], line[i + 1]),
      d = distance(p, q);
    if (d <= gap) {
      gap = d;
      point = q;
      plan.index = i;
      distanceLeft = remaining[i + 1] + distance(q, line[i + 1]);
    }
  }
  while (
    plan.turn < turns.length &&
    distanceLeft < remaining[turns[plan.turn].i] - 3
  )
    plan.turn++;
  const turn = turns[plan.turn],
    next = turn ? Math.max(0, distanceLeft - remaining[turn.i]) : distanceLeft;
  const action = turn
    ? Math.abs(turn.angle) > 2.58
      ? "↶  U-turn"
      : turn.angle > 0
        ? "↱  Turn right"
        : "↰  Turn left"
    : "◎  Destination";
  return { gap, point, distanceLeft, next, action };
}
