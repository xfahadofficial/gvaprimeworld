import * as T from "three";
import { arrivals } from "./airfield.js";

// Imported aircraft have already been fitted to metres, with forward along -Z.
// Split only the selected triangles of baked models. The shared GLB template
// and its other airport copies must keep their original index buffers.
function splitBlades(group, mesh, hub, axis, select) {
  if (!mesh?.geometry.index) return;
  const g = mesh.geometry,
    indices = g.index.array,
    body = [],
    blades = [];
  const point = new T.Vector3();
  const inside = Array.from({ length: g.attributes.position.count }, (_, i) => {
    point
      .fromBufferAttribute(g.attributes.position, i)
      .applyMatrix4(mesh.matrixWorld);
    return select(point);
  });
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const target = inside[a] && inside[b] && inside[c] ? blades : body;
    target.push(a, b, c);
  }
  if (!blades.length) return;
  const spindle = new T.Group();
  spindle.position.copy(hub);
  spindle.userData.spin = axis;
  group.add(spindle);
  if (!body.length) spindle.attach(mesh);
  else {
    const piece = mesh.clone(false);
    for (const [m, triangles] of [
      [piece, blades],
      [mesh, body],
    ]) {
      const geo = new T.BufferGeometry();
      for (const key in g.attributes) geo.setAttribute(key, g.attributes[key]);
      geo.setIndex(triangles);
      m.geometry = geo;
    }
    mesh.parent.add(piece);
    spindle.attach(piece);
  }
}

const clocks = { time: { value: 0 } };
const beacons = new T.ShaderMaterial({
  uniforms: clocks,
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  vertexShader: `
    attribute vec3 tint;
    attribute float flash;
    uniform float time;
    varying vec3 rgb;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      float blink=fract(time*1.09);
      float intensity=flash==1.?step(blink,.085):flash==2.?step(fract(blink*2.),.14):1.;
      if(flash>=3.)intensity=.21+step(abs(fract(time*1.45)-fract(flash)),.05);
      rgb=tint*intensity;
      gl_PointSize=clamp((flash>=3.?750.:116.)/max(1.,-p.z),3.,18.);
      gl_Position=projectionMatrix*p;
    }`,
  fragmentShader: `
    varying vec3 rgb;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float d=dot(p,p);
      gl_FragColor=vec4(rgb*(exp(-18.*d)+2.*exp(-100.*d)),1.);
      #include <colorspace_fragment>
    }`,
});
function lights(parent, rows) {
  const geo = new T.BufferGeometry();
  for (const [key, start, num] of [
    ["position", 0, 3],
    ["tint", 3, 3],
    ["flash", 6, 1],
  ]) {
    geo.setAttribute(
      key,
      new T.Float32BufferAttribute(
        rows.flatMap((a) => a.slice(start, start + num)),
        num,
      ),
    );
  }
  const dots = new T.Points(geo, beacons);
  dots.name = "Navigation lights";
  parent.add(dots);
  return dots;
}

const cache = new WeakMap();
const tailAxis = new T.Vector3(1, 0, -1).normalize();
function findRotors(group) {
  const axes = [];
  group.traverse((m) => {
    if (m.userData.spin) axes.push(m);
  });
  cache.set(group, axes);
  return axes;
}
export function animateAircraft(group, dt, running) {
  const axes = cache.get(group) || findRotors(group);
  for (const rotor of axes) {
    const u = rotor.userData;
    u.rate = T.MathUtils.damp(
      u.rate || 0,
      running ? (u.spin === "y" ? 15 : 24) : 0,
      running ? 4 : 1.8,
      dt,
    );
    if (u.spin === "diagonal") rotor.rotateOnAxis(tailAxis, u.rate * dt);
    else rotor.rotation[u.spin] += u.rate * dt;
  }
}

export function fitAircraft(group, key) {
  group.updateMatrixWorld(true);
  const v = (...args) => new T.Vector3(...args);
  const find = (name) => group.getObjectByName(name);
  if (key === "atr") {
    for (const prop of ["leftProp_14", "rightProp_22"]) {
      const mesh = find(prop);
      if (!mesh) continue;
      const pivot = new T.Group();
      mesh.getWorldPosition(pivot.position);
      pivot.userData.spin = "z";
      group.add(pivot);
      pivot.attach(mesh);
    }
  }
  if (key === "ah-64") {
    splitBlades(group, find("mesh_0_7"), v(0, 3.4, -1.355), "y", () => true);
    splitBlades(
      group,
      find("mesh_0_8"),
      v(-0.53, 3.04, 6.72),
      "x",
      (p) => p.x < -0.44 && p.y > 1.95 && p.z > 5.43,
    );
  }
  if (key === "mh-6") {
    splitBlades(
      group,
      find("mesh_0"),
      v(-0.36, 3.41, -0.55),
      "y",
      (p) => p.y > 2.86 && !(p.z > 2 && p.x > 1.8),
    );
    splitBlades(
      group,
      find("mesh_0"),
      v(3.4, 2.29, 3.96),
      "diagonal",
      (p) => p.x > 3.23 && p.x < 3.53 && p.z > 3.77 && p.z - p.x > 0.43,
    );
    // Correct the diagonal tail boom on the source export.
    group.rotation.y = -Math.PI / 4;
  }
  if (key === "orion")
    splitBlades(
      group,
      find("mesh_0_5"),
      v(0, 1.09, 4.05),
      "z",
      (p) => p.z > 3.955,
    );
  group.updateMatrixWorld(true);
  const heli = key === "mh-6" || key === "ah-64";
  const left = v(),
    right = v(),
    nose = v(),
    tail = v(),
    q = v();
  group.traverse((o) => {
    if (!o.isMesh) return;
    for (let parent = o; parent; parent = parent.parent)
      if (parent.userData.spin) return;
    const a = o.geometry.attributes.position;
    const list = o.geometry.index;
    for (let i = 0; i < (list?.count ?? a.count); i++) {
      q.fromBufferAttribute(a, list ? list.getX(i) : i).applyMatrix4(
        o.matrixWorld,
      );
      if (q.x < left.x) left.copy(q);
      if (q.x > right.x) right.copy(q);
      if (q.z < nose.z) nose.copy(q);
      if (q.z > tail.z) tail.copy(q);
    }
  });
  const rows = [];
  for (const [tip, colour] of [
    [left, [1, 0.015, 0.01]],
    [right, [0.005, 1, 0.15]],
  ]) {
    rows.push(
      [...tip.toArray(), ...colour, 0],
      [tip.x, tip.y + 0.085, tip.z + 0.16, 1, 1, 1, 2],
    );
  }
  rows.push(
    [...tail.toArray(), 1, 0.01, 0.005, 1],
    [nose.x, nose.y, nose.z - 0.08, 1, 1, 0.86, 0],
  );
  const points = lights(group, rows);
  if (heli) points.rotation.y = -group.rotation.y;
  findRotors(group);
}

// Approach light bars are on the extended runway centreline at both ends.
// No physical colliders are introduced across the flight path.
export function approachLights(group) {
  const rows = [],
    papi = [];
  for (const side of [-1, 1]) {
    for (let k = 1; k <= 14; k++) {
      const n = k === 6 || k === 11 ? 6 : 1;
      for (let j = -n; j <= n; j++)
        rows.push([
          arrivals + j * 3,
          0.32,
          side * (530 + 18 * k),
          1,
          0.9,
          0.71,
          3 + (14 - k) / 14,
        ]);
    }
    for (let i = 0; i < 4; i++) {
      papi.push([rows.length, side, i]);
      rows.push([arrivals - side * (33 + i * 4), 0.39, side * 320, 1, 1, 1, 0]);
    }
  }
  const lamp = lights(group, rows);
  const tint = lamp.geometry.attributes.tint;
  return (height, dz, shuttle) => {
    for (const [index, side, i] of papi) {
      const angle = Math.atan2(
        Math.max(0, height),
        Math.max(1, dz * side - 320),
      );
      const white =
        angle >
        (shuttle ? Math.atan(156 / 1170) : Math.PI / 60) + (i - 1.5) * 0.005;
      tint.setXYZ(index, 1, white ? 1 : 0.005, white ? 0.94 : 0.002);
    }
    tint.needsUpdate = true;
  };
}
export function aircraftTick(elapsed, dt, rides) {
  clocks.time.value = elapsed;
  for (const r of rides)
    if (r.kind === "plane" && r.port && r.root.visible)
      animateAircraft(r.g, dt, !!r.dynamics);
}
