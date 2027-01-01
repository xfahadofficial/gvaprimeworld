import { T, V, model } from "./core.js";
// Model yaw, wheelbase-sized envelope and game tuning. Front points to -Z.
export const sports = [
  [
    "Kawasaki Ninja H2R",
    "kawasaki_ninja_h2r",
    Math.PI,
    2.054,
    355,
    14000,
    12.5,
  ],
  ["Yamaha YZF 2021", "yamaha_yzf_2021", 0, 2.06, 285, 13800, 10.6],
  [
    "Suzuki GSX-R 600",
    "2017_suzuki_gsx-r_600",
    Math.PI / 2,
    2.25,
    255,
    15300,
    9.8,
  ],
  ["Suzuki Hayabusa", "suzuki_hayabusa", Math.PI, 2.161, 299, 11000, 11.2],
];
export async function sportBike([
  name,
  file,
  yaw,
  length,
  top,
  redline,
  motor,
]) {
  const g = new T.Group(),
    m = await model("imports/" + file + ".glb", "z", length, yaw);
  g.name = name;
  g.add(m);
  g.updateMatrixWorld(true);
  const tires = [],
    wheels = [],
    combined = [];
  m.traverse((n) => {
    if (!n.isMesh) return;
    const id = n.name + " " + n.material.name;
    if (/bikes_stand/i.test(id)) n.visible = false;
    if (/tyre|tire/i.test(id)) tires.push(n);
    if (/tyre|tire|wheel|rim/i.test(id)) wheels.push(n);
    if (/mat_rim516|mat_brake516/.test(id)) combined.push(n);
  });
  const bounds = (n) => new T.Box3().setFromObject(n, true);
  const center = (n) => bounds(n).getCenter(new V());
  tires.sort((a, b) => center(a).z - center(b).z);
  if (tires.length !== 2) throw Error(name + " wheel pair missing");
  const hubs = tires.map((t) => {
    const hub = new T.Group();
    hub.position.copy(center(t));
    hub.userData.radius = bounds(t).getSize(new V()).y / 2;
    g.add(hub);
    return hub;
  });
  const mid = (hubs[0].position.z + hubs[1].position.z) / 2;
  // The GSX export shares one index buffer across both axles.
  for (const n of combined) {
    const geo = n.geometry,
      idx = geo.index,
      pos = geo.attributes.position;
    const groups = [[], []],
      v = new V();
    for (let i = 0; i < (idx?.count ?? pos.count); i += 3) {
      const a = idx ? idx.getX(i) : i;
      v.fromBufferAttribute(pos, a).applyMatrix4(n.matrixWorld);
      groups[+(v.z > mid)].push(
        a,
        idx ? idx.getX(i + 1) : i + 1,
        idx ? idx.getX(i + 2) : i + 2,
      );
    }
    groups.forEach((indices, i) => {
      const part = n.clone();
      part.geometry = geo.clone();
      part.geometry.setIndex(indices);
      n.parent.add(part);
      hubs[i].attach(part);
    });
    n.visible = false;
  }
  for (const n of wheels)
    if (!combined.includes(n)) hubs[+(center(n).z > mid)].attach(n);
  // Level both tire contact patches, including the GSX paddock stand pose.
  const tilt = Math.atan2(
    hubs[1].position.y -
      hubs[1].userData.radius -
      hubs[0].position.y +
      hubs[0].userData.radius,
    2 * mid - 2 * hubs[0].position.z,
  );
  m.rotation.x = tilt;
  for (const hub of hubs) hub.position.applyAxisAngle(new V(1, 0, 0), tilt);
  const dy = hubs[0].userData.radius - hubs[0].position.y;
  for (const n of [m, ...hubs]) {
    n.position.y += dy;
    n.position.z -= mid;
  }
  return { g, tires: hubs, top, redline, motor, nitro: 100 };
}
