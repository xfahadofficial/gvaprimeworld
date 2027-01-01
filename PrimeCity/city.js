import {spawnClear,shouldYield} from "./terrain/clearance.js";
import { beachPopulation } from "./terrain/coastalLife.js";
import { patrolStart, patrolTick } from "./patrol.js";
import { detail, lod } from "./detail.js";
import { chaseTarget } from "./response.js";
import { heat } from "./dispatch.js";
import { quality } from "./quality.js";
import {
  T,
  V,
  R,
  raw,camera,
  scene,
  world,
  shadow,
  low,
  model,
  solid,
} from "./core.js";
import { assets } from "./config.js";
import { character } from "./rig.js";
import { car } from "./drive.js";
import { park, lots, vehicle } from "./fleet.js";
import { build, halo } from "./streets.js";
export const actors = [];
const trafficRange = [170, 189, 225, 255],
  pedestrianRange = [91, 105, 120, 145];
const targets = [
  [-2, 106],
  [-106, 106],
  [-106, 2],
  [-2, 2],
];
let cops,
  clock = 0;
function spawn(m, type, path, speed, offset = 0) {
  const traffic = type === "traffic",
    p = path[0],
    to = path[1];
  const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
  const collider = world.createCollider(
    traffic
      ? R.ColliderDesc.cuboid(0.92, 0.64, 2.13).setTranslation(0, 0.67, 0)
      : R.ColliderDesc.capsule(0.59, 0.28).setTranslation(0, 0.9, 0),
    body,
  );
  m.position.set(p[0], traffic ? 0.017 : 0.153, p[1]);
  m.position.lerp(new V(to[0], m.position.y, to[1]), offset);
  body.setTranslation(m.position, true);
  scene.add(m);
  shadow(m, traffic ? 3.45 : 1.23, traffic ? 6.1 : 0.92);
  if (traffic) {
    m.rotation.y = Math.atan2(p[0] - to[0], p[1] - to[1]);
    body.setRotation(m.quaternion, true);
  }
  const actor = {
    m,
    type,
    path,
    body,
    collider,
    speed,
    index: 1,
    offset,
    cruise: traffic ? speed : 0,
    delta: new V(),
  };
  actors.push(actor);
  return actor;
}
async function traffic() {
  const group = await raw(assets.traffic);
  // Individual meshes in this file are different cars, not parts of one car.
  const templates = [13, 10, 3, 6, 12, 5].map((n, i) => {
    const src = group.getObjectByName("Object_" + n),
      g = src.geometry.clone().applyMatrix4(src.matrixWorld);
    g.computeBoundingBox();
    const c = g.boundingBox.getCenter(new V()),
      s = g.boundingBox.getSize(new V());
    g.translate(-c.x, -g.boundingBox.min.y, -c.z);
    const scale = [4.35, 4.65, 4.95, 6.1, 9, 5.8][i] / s.z;
    g.scale(scale, scale, scale);
    const m = new T.Mesh(g, src.material.clone());
    m.name = [
      "Sedan",
      "Street coupe",
      "Van",
      "Trailer",
      "City bus",
      "Box truck",
    ][i];
    m.castShadow = m.receiveShadow = true;
    return m;
  });
  const routes = [
    targets,
    [
      [2, 106],
      [2, -106],
      [106, -106],
      [106, 106],
    ],
    [
      [-2, -106],
      [-2, 106],
      [-102, 106],
      [-102, -106],
    ],
    [
      [110, 214],
      [110, -214],
      [114, -214],
      [114, 214],
    ],
  ];
  const tints = [0x6397ad, 0xddd5b4, 0xfffbef, 0xee7058, 0xbab6cb, 0x61708b];
  // Replace a minority of the existing AI slots, keeping the same traffic
  // and physics budget. Clones share geometry, textures and material data.
  const sports = [];
  for (const id of [2, 5, 4, 1]) {
    const coupe = await vehicle(id, true);
    if (coupe.userData.fallback) continue;
    detail(coupe, true);
    sports.push(coupe);
  }
  for (let i = 0; i < (low ? 14 : 23); i++) {
    const m = templates[[0, 1, 2, 0, 1, 0, 4, 2, 5][i % 9]].clone();
    m.material = m.material.clone();
    m.material.color.set(tints[(i * 5) % 6]);
    const path = routes[i % 4].slice();
    for (let j = 0; j < Math.floor(i / 4) % 4; j++) path.push(path.shift());
    const slot = [1, 4, 7, 9, 10, 13, 14, 16].indexOf(i);
    const coupe =
      sports.length && slot >= 0
        ? sports[slot % sports.length].clone(true)
        : null;
    const a = spawn(
      coupe || m,
      "traffic",
      path,
      coupe ? 12.5 + (i % 3) : 8 + (i % 4),
      [0.28, 0.49, 0.57, 0.61, 0.37, 0.26, 0.78][i % 7],
    );
    if (coupe) {
      a.supercar = true;
      a.wheels = wheelPivots(coupe);
      a.collider.setHalfExtents(
        new V(0.96, 0.64, /Porsche/.test(coupe.name) ? 2.31 : 2.125),
      );
    }
  }
}
// Tint jacket fabric in bind space, keeping faces and hands unchanged.
function outfit(mat, i) {
  const base = mat.onBeforeCompile,
    color = new T.Color(
      [0xf5eadd, 0x18b69f, 0xffb546, 0x8565d8, 0xf34855, 0x6b8c52, 0x498de9][
        i % 7
      ],
    );
  mat.customProgramCacheKey = () => "pedestrian-jacket";
  mat.onBeforeCompile = (shader, ...rest) => {
    base(shader, ...rest);
    shader.uniforms.jacket = { value: color };
    shader.vertexShader =
      "varying float cloth;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
  cloth=smoothstep(.93,1.02,position.y)*(1.-smoothstep(1.57,1.62,position.y))*(1.-smoothstep(.68,.75,abs(position.x)));`,
      );
    shader.fragmentShader =
      "varying float cloth;uniform vec3 jacket;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  float fabric=dot(diffuseColor.rgb,vec3(.3,.55,.15));
  diffuseColor.rgb=mix(diffuseColor.rgb,jacket*(.085+1.8*sqrt(fabric)),cloth);`,
      );
  };
}
async function people() {
  const count = low ? 28 : 42;
  const locals = [
    assets.npc,
    "imports/local-woman.glb",
    "motu_patlu (1).glb",
    "imports/local-man.glb",
    assets.npc,
    "imports/local-woman.glb",
    "imports/local-man.glb",
  ];

  await Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const f = (((i * 13) % count) + 0.3) / count;
      const police = i === 3 || i === 10 || i === 16 || i === 24;
      const person = await character(
        police ? assets.police : locals[i % locals.length],
        police,
      );
      const x = (i % 2 ? 1 : -1) * (10.05 + (i % 3) * 0.76);
      const path = [
        [x, 12],
        [x, 96],
      ];
      if (i % 4 >= 2) path.reverse();
      // A few pairs use the two zebra crossings, separated from the curb flow.
      if (i >= count - 4) {
        const z = i < count - 2 ? 8 : 100;
        path.splice(0, 2, [-11, z + (i % 2)], [11, z + (i % 2)]);
        if (i % 2) path.reverse();
      }
      const surfaces = [];
      person.traverse((n) => {
        if (!n.isSkinnedMesh) return;
        n.frustumCulled = true;
        n.boundingSphere = new T.Sphere(new V(0, 1, 0), 1.63);
        const mesh = n.geometry;
        surfaces.push({ n, mesh, light: lod(mesh) });
        if (!police && n.material.emissive) n.material.emissive.setScalar(0.16);
      });
      if (!police)
        person.traverse((n) => {
          if (!n.isMesh) return;
          if (person.userData.source === assets.npc) outfit(n.material, i);
          else if (/shirt|pants/i.test(n.material.name)) {
            n.material = n.material.clone();
            n.material.color.setHSL(
              (i * 0.618 + (n.material.name === "Pants" ? 0.4 : 0)) % 1,
              0.47,
              n.material.name === "Pants" ? 0.18 : 0.46,
            );
          }
        });
      const height = 0.92 + (i % 4) * 0.035;
      person.scale.set(height * (0.92 + (i % 3) * 0.09), height, height);
      const npc = spawn(
        person,
        police ? "officer" : "npc",
        path,
        1.08 + (i % 5) * 0.16,
        f,
      );
      npc.surfaces = surfaces;
    }),
  );
}
// Two shared patrol cars move with the streamed road network. A patrol
// never participates in the player's blocking collision set.
const districtCars = [];
async function preparePatrol() {
  const model = await vehicle(3, true);
  detail(model, true);
  for (let i = 0; i < 2; i++) {
    const m = model.clone(true);
    const a = spawn(
      m,
      "traffic",
      [
        [0, -460 - i * 24],
        [0, -400],
      ],
      10 + i * 2,
    );
    actors.pop();
    a.regional = true;
    a.supercar = true;
    a.wheels = wheelPivots(m);
    a.siren = [
      halo(m, 0xff1230, -0.26, 1.5, 0.06, 1.5),
      halo(m, 0x328aff, 0.26, 1.5, 0.06, 1.5),
    ];
    m.visible = false;
    a.body.setEnabled(false);
    districtCars.push(a);
  }
}
function regionalPatrol(p) {
  for (const a of districtCars) {
    if (a.taken) continue;
    const index = actors.indexOf(a);
    const enabled = p.x > 475 && Math.abs(p.z + 1584) > 23;
    if (!enabled && index >= 0) {
      actors.splice(index, 1);
      a.body.setEnabled(false);
      a.m.visible = false;
    } else if (enabled && index < 0) {
      a.body.setEnabled(true);
      a.m.visible = false;
      a.m.position.set(-1200, 0, 0);
      a.repath = 0;
      a.returning = false;
      actors.unshift(a);
    }
  }
}
export async function city() {
  await Promise.all([
    build(),
    traffic(),
    preparePatrol(),
    people(),
    park(1, -6.9, 48, Math.PI - 0.14),
    !low && park(3, -6.85, 38, Math.PI),
  ]);
  cops = await character(assets.police, true);
}
export async function extras() {
  if (low || (navigator.deviceMemory || 8) <= 8) return;
  for (const task of [
    () => park(4, 6.88, 37, 0.04),
    () => park(2, 6.9, 19),
    () => park(5, -7, -18, Math.PI),
  ]) {
    try {
      await task();
    } catch (e) {
      console.warn(e);
    }
  }
}

// Keep the same cruiser through incidents. In particular, its visible
// position must never jump to the player when a sighting changes.
let pursuing = false,
  patrolModel,
  retryDispatch = 0;
function wheelPivots(car) {
  car.updateMatrixWorld(true);
  return (car.userData.wheelNames || [])
    .map((name, i) => {
      if (!name) return;
      const wheel = car.getObjectByName(name);
      if (!wheel) return;
      const center = car.worldToLocal(
        new T.Box3().setFromObject(wheel).getCenter(new V()),
      );
      if (!Number.isFinite(center.x) || Math.abs(center.x) < 0.45) return;
      const pivot = new T.Group();
      car.add(pivot);
      pivot.position.copy(center);
      pivot.attach(wheel);
      return { pivot, front: i < 2, radius: Math.max(0.28, center.y) };
    })
    .filter(Boolean);
}
async function dispatch() {
  pursuing = true;
  retryDispatch = clock + 0.6;
  try {
    if (!patrolStart(heat.last)) return;
    patrolModel ??= await vehicle(6);
    // Model decoding can overlap an arrest, a respawn or a vehicle switch.
    const start = patrolStart(heat.last);
    if (!heat.stars || !start || !spawnClear(lastTarget,start.x,start.z,sight)) return;
    const cruiser = patrolModel;
    patrolModel = null;
    const wheels = wheelPivots(cruiser);
    const { x, y, z, yaw, driver, speed } = start;
    const a = spawn(
      cruiser,
      "traffic",
      [
        [x, z],
        [x - Math.sin(yaw), z - Math.cos(yaw)],
      ],
      speed,
    );
    cruiser.position.y = y;
    a.body.setTranslation(cruiser.position, true);
    a.driver = driver;
    a.wheels = wheels;
    a.siren = [
      halo(cruiser, 0xff0631, -0.31, 1.35, 0.55, 1.8),
      halo(cruiser, 0x257bff, 0.31, 1.35, 0.55, 1.8),
    ];
  } finally {
    pursuing = false;
  }
}
function cruiserStep(a, dt, wanted, target) {
  const { m, body } = a,
    p = m.position,
    yaw = m.rotation.y;
  // Slow the patrol itself for a lead vehicle. Patrols never write the
  // player's velocity or feed an obstacle into the driver's Jolt world.
  const dx = -Math.sin(yaw),
    dz = -Math.cos(yaw);
  let clearance = Infinity;
  for (const other of actors) {
    if (other === a || other.type !== "traffic") continue;
    const x = other.m.position.x - p.x,
      z = other.m.position.z - p.z;
    const along = x * dx + z * dz;
    if (along <= 0 || along > 50 || Math.abs(x * dz - z * dx) > 1.8) continue;
    if (Math.cos(yaw - other.m.rotation.y) > 0.7)
      clearance = Math.min(clearance, along);
  }
  const next = patrolTick(a.driver, dt, heat.last, wanted, clearance);
  a.cruise = next.speed;
  const turn = Math.atan2(Math.sin(next.yaw - yaw), Math.cos(next.yaw - yaw));
  m.rotation.y += turn;
  p.set(next.x, next.y, next.z);
  a.steer =
    (a.steer || 0) * 0.8 +
    Math.max(
      -0.52,
      Math.min(0.52, (turn * 2.66) / Math.max(0.05, next.speed * dt)),
    ) *
      0.2;
  for (const { pivot, front, radius } of a.wheels) {
    pivot.rotation.set(
      pivot.rotation.x - (next.speed * dt) / radius,
      front ? a.steer : 0,
      0,
      "YXZ",
    );
  }
  a.siren.forEach(
    (light, i) => (light.visible = !!wanted && Math.floor(clock * 9) % 2 === i),
  );
  m.visible =
    p.distanceToSquared(target) < [90, 112, 140, 180][quality.level] ** 2;
  body.setNextKinematicTranslation(p);
  body.setNextKinematicRotation(m.quaternion);
}
// Reuse hidden pedestrian rigs instead of loading new GLBs on each block.
let nextBlockCheck = 0,
  placement = 0;
function streamPedestrians(p) {
  const road = Math.max(-216, Math.min(108, Math.round(p.x / 108) * 108));
  const base = Math.max(-540, Math.min(432, Math.floor(p.z / 108) * 108));
  if (p.x < -256 || p.x > 136 || Math.abs(p.z) > 566) return;
  let budget = 3;
  for (const a of actors) {
    if (
      a.type !== "npc" ||
      a.flee ||
      a.timer ||
      a.m.visible ||
      a.m.position.distanceToSquared(p) < 110 ** 2
    )
      continue;
    const side = ++placement % 2 ? 1 : -1;
    const coastal = road === 108 && Math.abs(base + 54) > 290;
    if (coastal && side < 0 && Math.abs(base + 54) > 400) continue;
    const x = road + side * (coastal ? 14 : 11.3);
    const z = base + 12 + ((placement * 19) % 84);
    if (!spawnClear(p,x,z,sight)||Math.hypot(x - p.x, z - p.z) < 32) continue;
    a.path = [
      [x, base + 12],
      [x, base + 96],
    ];
    a.index = Number(z < base + 54);
    a.mood = 0;
    a.health = 100;
    a.m.position.set(x, coastal ? 0.01 : 0.153, z);
    a.body.setTranslation(a.m.position, true);
    if (!--budget) return;
  }
}
// Kinematic bodies follow routes, so the solver cannot stop them by itself.
// Sweep their actual collider ahead of the step. Use the existing physics
// broadphase, limited to residents around the player.
const lastTarget = new V(),
  approach = new V(),
  sweepOrigin = new V();
function react(a, p, target) {
  if (a.timer || a.flee || a.alertUntil > clock) return;
  const dx = p.x - target.x,
    dz = p.z - target.z,
    distance = dx * dx + dz * dz;
  if (Math.abs(p.y - target.y) > 2.4 || distance > 100) return;
  const speed = approach.length();
  const closing = dx * approach.x + dz * approach.z;
  const pathOffset = Math.abs(dx * approach.z - dz * approach.x);
  const danger =
    speed > (target === car.position ? 0.6 : 6) &&
    closing > 0 &&
    pathOffset < 1.8 * speed &&
    distance < (2.5 + speed * 0.4) ** 2;
  if (!danger && (speed < 0.3 || distance > 0.85 ** 2)) return;
  a.alertUntil = clock + 3;
  a.reaction = danger || speed > 2 ? "Flinch" : "Shrug";
  a.timer = a.duration = danger ? 0.24 : 0.65;
  if (danger || speed > 2) a.flee = 2.8;
}
function blockedAhead(a, p, direction, step) {
  const vehicle = a.type === "traffic";
  sweepOrigin.copy(p);
  sweepOrigin.y += vehicle ? 0.67 : 0.9;
  return world.castShape(
    sweepOrigin,
    a.m.quaternion,
    direction,
    a.collider.shape,
    0.03,
    step,
    false,
    0,
    undefined,
    a.collider,
  );
}
const obstacles = [],
  gap = new V(),
  rel = new V();
const vehicleInverse=new T.Quaternion();
const sight={velocity:approach,view:new V(),driving:false};
export function populate(target, wanted, dt,driving=false,mount=null,length=4.6) {
 sight.driving=driving;camera.getWorldDirection(sight.view);sight.view.setY(0).normalize();
  approach
    .subVectors(target, lastTarget)
    .setY(0)
    .multiplyScalar(1 / dt);
  if (approach.lengthSq() > 200 ** 2) approach.setScalar(0);
  lastTarget.copy(target);
  obstacles[0] = car;
  if (clock >= nextBlockCheck) {
    nextBlockCheck = clock + 0.35;
    regionalPatrol(target);
    if (!beachPopulation(target, actors,sight)) streamPedestrians(target);
  }
  clock += dt;
  obstacles.length = 1;
  for (const l of lots) obstacles.push(l.m);
  if (
    wanted &&
    heat.last.x >= -241 &&
    heat.last.x <= 125 &&
    Math.abs(heat.last.z) < 544 &&
    !actors.some((a) => a.type === "police") &&
    cops
  ) {
    const x =
        Math.max(-216, Math.min(108, Math.round(heat.last.x / 108) * 108)) + 5,
      z = heat.last.z + (heat.last.z > 0 ? -22 : 22);
    if(spawnClear(target,x,z,sight)){spawn(
      cops,
      "police",
      [
        [x, z],
        [x, z + 2],
      ],
      3.9,
    );
    cops = null;
    character(assets.police, true).then((m) => (cops = m));}
  }
  if (
    wanted &&
    !pursuing &&
    clock >= retryDispatch &&
    heat.last.x < 475 &&
    !actors.some((a) => a.siren && !a.regional)
  )
    dispatch().catch(console.warn);
  const streetDriver=driving && (!mount || ["traffic","tank","bike"].includes(mount.kind));
  if(streetDriver)vehicleInverse.copy((mount?.root||car).quaternion).invert();
  for (const a of actors) {
    if (a.siren && !a.regional) {
      cruiserStep(a, dt, wanted, target);
      continue;
    }
    const { m, type, body, path, speed } = a,
      p = m.position;
    // Officers must not push the driver's car. Keep their feet outside
    // its oriented footprint, including when the driver reverses at a wall.
    if(streetDriver&&type!=="traffic"&&p.distanceToSquared(target)<30){
      const chassis=mount?.root||car;
      const point=gap.copy(p).sub(target).applyQuaternion(vehicleInverse);
      const halfX=mount?.kind==="bike"?.72:mount?.kind==="tank"?2.05:1.44;
      const halfZ=mount?.kind==="bike"?1.34:mount?.kind==="tank"?3.25:(mount?2.85:length*.5+.45);
      if(Math.abs(point.x)<halfX&&Math.abs(point.z)<halfZ&&Math.abs(point.y)<1.5){
        const y=p.y,x=point.x,z=point.z,side=x<0?-1:1;
        for(const [u,v] of [[side*halfX,z],[x,(z<0?-1:1)*halfZ],[-side*halfX,z]]){
          point.set(u,0,v).applyQuaternion(chassis.quaternion).add(target)
          point.y=y+.9
          if(world.intersectionWithShape(point,m.quaternion,a.collider.shape,R.QueryFilterFlags.ONLY_FIXED))continue
          p.set(point.x,y,point.z)
          body.setTranslation(p,true)
          break
        }
      }
    }
    const [x, z] = path[a.index],
      chase =
        !!wanted &&
        (a.regional || type === "police" || type === "officer") &&
        Math.hypot(p.x - heat.last.x, p.z - heat.last.z) < 300;
    if (a.regional)
      a.siren.forEach(
        (light, i) =>
          (light.visible = chase && Math.floor(clock * 9) % 2 === i),
      );
    if (chase) a.returning = true;
    if (!chase && a.returning && Math.hypot(x - p.x, z - p.z) < 4)
      a.returning = false;
    const dest = chase
      ? chaseTarget(a, dt)
      : a.returning
        ? chaseTarget(a, dt, { x, z })
        : null;
    const delta = a.delta.set((dest?.x ?? x) - p.x, 0, (dest?.z ?? z) - p.z);
    delta.y = 0;
    let movement = chase
      ? a.regional
        ? 14 + 2 * wanted
        : 3.8 + 0.3 * wanted
      : a.express || speed;
    if (a.regional && chase && p.distanceToSquared(target) < 6 ** 2)
      movement = 0;
    if (type === "npc") react(a, p, target);
    if (a.flee > 0 && !a.timer) {
      if (!a.running) {
        a.running = true;
        // Choose the direction away from the threat even on east-west streets.
        a.index = Number(
          (p.x - target.x) * (path[1][0] - path[0][0]) +
            (p.z - target.z) * (path[1][1] - path[0][1]) >
            0,
        );
        continue;
      }
      a.flee = Math.max(0, a.flee - dt);
      movement = 4.65;
      if (!a.flee) a.running = false;
    }
    if (a.timer > 0) {
      a.timer = Math.max(0, a.timer - dt);
      m.rotation.y = Math.atan2(p.x - target.x, p.z - target.z);
      m.pose?.(dt, 0, false, 0, 0, false, false, false, 0, {
        move: a.reaction,
        speaking: (a.speaking=Math.max(0,(a.speaking||0)-dt)),
        progress: 1 - a.timer / (a.duration || 0.94),
      });
      body.setNextKinematicRotation(m.quaternion);
      continue;
    }
    const remaining = delta.length();
    if (remaining < 1.1) {
      if (!chase && !a.returning) {
        if (!chase && a.homeStreet && a.index === path.length - 1) {
          a.cruise = 0;
        } else a.index = (a.index + 1) % path.length;
      }
      movement = 0;
    } else {
      const facing = Math.atan2(-delta.x, -delta.z);
      m.rotation.y +=
        Math.atan2(
          Math.sin(facing - m.rotation.y),
          Math.cos(facing - m.rotation.y),
        ) * 0.22;
      delta.normalize();
      if (type === "traffic") {
        // Start braking before a corner or a stopped car. Limit engine
        // acceleration separately from emergency braking.
        if (!chase) movement = Math.min(movement, Math.sqrt(12 * remaining));
        if (a.express)
          for (const b of actors) {
            if (b === a || !b.express || Math.abs(p.z - b.m.position.z) > 2)
              continue;
            const separation = (b.m.position.x - p.x) * delta.x;
            if (separation > 0 && separation < 36)
              movement = Math.min(
                movement,
                Math.max(0, b.cruise + (separation - 23) * 0.7),
              );
          }
        const stopDistance = (a.cruise * a.cruise) / 17 + 5;
        rel.copy(target).sub(p);
        rel.y = 0;
        for (const other of obstacles) {
          gap.copy(other.position).sub(p);
          if (
            gap.lengthSq() <
              (chase && other === car ? 13 : stopDistance ** 2) &&
            gap.dot(delta) > 0 &&
            Math.abs(delta.x * gap.z - delta.z * gap.x) < 2.18
          )
            movement = 0;
        }
        if (
          rel.lengthSq() < (chase ? 13 : stopDistance ** 2) &&
          rel.dot(delta) > 0 &&
          Math.abs(delta.x * rel.z - delta.z * rel.x) < 2.3
        )
          movement = 0;
      }
      if(driving&&!chase&&shouldYield(target,approach,p,delta,movement))movement=0;
      if (chase && p.distanceToSquared(target) < 1.2 ** 2) movement = 0;
      if (type === "traffic") {
        const change = movement - a.cruise;
        a.cruise += Math.max(
          -10 * dt,
          Math.min(change, (chase ? 6.4 : 3.4) * dt),
        );
        movement = a.cruise;
      }
      if (
        movement > 0 &&
        p.distanceToSquared(target) < 65 ** 2 &&
        blockedAhead(a, p, delta, movement * dt)
      ) {
        movement = 0;
        if (type === "traffic") a.cruise = 0;
        else if (type === "npc" && !(a.turnAfter > clock)) {
          a.index = 1 - a.index;
          a.turnAfter = clock + 0.75;
        }
      }
      p.addScaledVector(delta, movement * dt);
    }
    const dist = p.distanceToSquared(target);
    m.visible =
      dist <
      (type === "traffic"
        ? a.express
          ? 355
          : trafficRange[quality.level]
        : pedestrianRange[quality.level]) **
        2;
    if (m.visible && a.supercar) {
      for (const wheel of a.wheels) {
        wheel.pivot.rotation.set(
          wheel.pivot.rotation.x - (movement * dt) / wheel.radius,
          wheel.front
            ? Math.max(
                -0.5,
                Math.min(
                  0.5,
                  Math.sin(Math.atan2(-delta.x, -delta.z) - m.rotation.y),
                ),
              )
            : 0,
          0,
          "YXZ",
        );
      }
    }
    if (m.visible && m.pose) {
      if (a.surfaces) {
        const far = dist > (low ? 13 : quality.level < 2 ? 16 : 23) ** 2;
        if (a.far !== far) {
          for (const { n, mesh, light } of a.surfaces) {
            n.geometry = far ? light : mesh;
            n.castShadow = !far;
          }
          a.far = far;
        }
      }
      a.elapsed = (a.elapsed || 0) + dt;
      if (dist < 120 || a.elapsed >= (dist < 460 ? 0.05 : 0.1)) {
        m.pose(a.elapsed, movement, !!chase);
        a.elapsed = 0;
      }
    }
    body.setNextKinematicTranslation(p);
    body.setNextKinematicRotation(m.quaternion);
  }
}
