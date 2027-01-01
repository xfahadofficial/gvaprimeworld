import { bindColumn } from "./rendering/column.js";
import { detail } from "./detail.js";
import { dress } from "./rendering/materials.js";
import { alignVehicle, bindWheels, fallbackCar } from "./pipeline/vehicle.js";
import { raw } from "./core.js";
import { batchChassis } from "./batch.js";
import { T, V, model, scene, world, R, release } from "./core.js";
import { assets } from "./config.js";
// Name, file, length (m), source heading, optional independent wheel nodes.
const common = assets.wheels;
export const fleet = [
  ["Ferrari SF90", assets.car, 4.7, Math.PI, common],
  ["Pagani Huayra", "2014_pagani_huayra.glb", 4.61, Math.PI, common],
  ["Ferrari F355", "1994_ferrari_f355_berlinetta.glb", 4.25, Math.PI, common],
  ["Shelby Patrol", "2013_ford_shelby_gt500_-_patrol.glb", 4.82, Math.PI],
  [
    "BMW Vision",
    "bmw_vision_neue_klasse.glb",
    4.87,
    0,
    ["wheel003", "wheel", "wheel002", "wheel001"],
  ],
  [
    "Porsche 992 GT3 R",
    "imports/porsche_992_gt3_r.glb",
    4.62,
    Math.PI,
    ["WHEEL_LF", "WHEEL_RF", "WHEEL_LR", "WHEEL_RR"],
  ],
  [
    "Mercedes SLR Patrol",
    "2006_mercedes-benz_slr_mclaren_722_-_patrol.glb",
    4.66,
    Math.PI,
  ],
  [
    "Huayra R Evo",
    "2025_pagani_huayra_r_evo_roadster.glb",
    5.16,
    Math.PI,
    common,
  ],
  [
    "Ford Super Snake",
    "ford_shelby_super_snake.glb",
    4.8,
    0,
    ["wheelFL", "wheelFR", "wheelBL", "wheelBR"],
  ],
  [
    "McLaren P1",
    "ac_-_mclaren_p1_free.glb",
    4.6,
    Math.PI,
    ["WHEEL_LF", "WHEEL_RF", "WHEEL_LR", "WHEEL_RR"],
  ],
  [
    "Peugeot Onyx",
    "2012_peugeot_onyx_concept.glb",
    4.6,
    Math.PI,
    ["WHEEL_FLShape", "WHEEL_FRShape", "WHEEL_BLShape", "WHEEL_BRShape"],
  ],
  ["GTA Spano Patrol", "2013_gta_spano_-_patrol.glb", 4.58, Math.PI],
  ["BMW M4 CSL", "bmw_m4_csl.glb", 4.78, 0],
  ["McLaren MP4-21", "2006_mclaren_mp421.glb", 4.7, Math.PI],
  ["Audi R26", "2026_audi_r26.glb", 5.35, Math.PI],
  ["Red Bull RB22", "2026_redbull_rb22.glb", 5.35, Math.PI],
  ["BMW M4 Competition", "2024_bmw_m4_coupe_competition.glb", 4.8, Math.PI],
  [
    "BMW M4",
    "bmw_m4.glb",
    4.79,
    Math.PI,
    [
      "WHEEL_LF_293_545",
      "WHEEL_RF_177_327",
      "WHEEL_LR_277_515",
      "WHEEL_RR_151_277",
    ],
  ],
  ["BMW M4 GT3", "bmw_m4_gt3_evo.glb", 4.98, Math.PI],
  [
    "BMW 330i",
    "bmw_g20_330i.glb",
    4.71,
    0,
    // The numbered wheel nodes are empty rig controls. Fit the visible meshes.
  ],
  ["McLaren 720S GT3", "mclaren_720s_gt3_inception_racing.glb", 4.76, Math.PI],
  ["McLaren P1 GTR", "mclaren_p1_gtr_senna.glb", 4.7, Math.PI],
  ["Super Car", "super_car.glb", 4.52, Math.PI],
  [
    "Toyota Corolla E170 2017",
    "imports/toyota-corolla-e170-2017.glb",
    4.62,
    Math.PI,
    [],
    { length: 4.62 },
  ],
  [
    "Honda Civic Type R FL5 Custom",
    "imports/honda_civic_type_r_fl5_custom.glb",
    4.59,
    Math.PI,
    [],
    { length: 4.59 },
  ],
  [
    "Toyota Corolla",
    "imports/toyota_corolla.glb",
    4.63,
    Math.PI,
    [],
    { length: 4.63 },
  ],
];
// Preserve IDs used by saved games and parking slots. Single-seaters cannot
// accept a left-side driver. Super Car has only an opaque exterior shell.
// The 720S includes a fixed driver, and P1 GTR obstructs the windscreen.
for (const id of [13, 14, 15, 20, 21, 22]) fleet[id].unlisted = true;
export const weapons = [
  ["Bizon", assets.gun, 0.72, Math.PI / 2, 30, 0.1],
  ["AK-47", "ak-47s.glb", 0.92, 0, 30, 0.135],
  ["AWM", "awm.glb", 1.24, 0, 5, 0.9],
  ["AUG A3", "steyr_aug_a3.glb", 0.83, Math.PI / 2, 30, 0.115],
  ["Woodpecker", "free_fire_gun_woodpecker.glb", 1.05, Math.PI / 2, 12, 0.28],
  ["RPG-7", "rpg7_rocket_launcher.glb", 1.14, Math.PI / 2, 1, 1.2],
];
export async function vehicle(id, parked = false) {
  const [name, file, length, yaw, explicit = [], meta] = fleet[id];
  let m;
  try {
    if (meta?.error) throw Error(meta.error);
    m = meta
      ? alignVehicle(await raw(file), meta)
      : await model(
          parked && [2, 4, 5, 21].includes(id)
            ? "cache/park-" + id + ".glb"
            : file,
          "z",
          length,
          yaw,
        );
  } catch (e) {
    console.warn("Car fallback", file, e.message);
    m = fallbackCar();
  }
  m.name = name;
  dress(m, "car");
  m.traverse((n) => {
    const mat = n.material;
    if (
      !mat ||
      !/window|windscreen|windshield|mat_glass|^glass$/i.test(mat.name)
    )
      return;
    mat.transparent = true;
    mat.opacity = 0.19;
    mat.depthWrite = false;
    mat.side = T.FrontSide;
  });
  // One exported badge sits four metres outside the BMW body.
  if (id === 16) {
    let badge = m.getObjectByName(
      "M4_2024_fender_lettering_R_csl_M4_2024_badge_fender_csl_0",
    );
    badge?.removeFromParent();
    m.children[0].position.x -= new T.Box3()
      .setFromObject(m)
      .getCenter(new V()).x;
  }
  if (meta || m.userData.fallback || !explicit.length) {
    m.userData.wheelNames = bindWheels(m, explicit);
  } else m.userData.wheelNames = explicit;
  if (id === 0 || meta) batchChassis(m, m.userData.wheelNames.filter(Boolean));
  bindColumn(m, id);
  if (meta) {
    const count = m.userData.wheelNames.filter(Boolean).length;
    m.userData.report =
      (m.userData.fallback
        ? "Fallback car"
        : m.userData.alignment.forward +
          " · " +
          m.userData.alignment.confidence) +
      " · " +
      count +
      "/4 wheel groups";
  }
  return m;
}
export const lots = [];
export async function park(id, x, z, yaw = 0) {
  const m = await vehicle(id, true);
  m.position.set(x, 0.015, z);
  m.rotation.y = yaw;
  scene.add(m);
  const collider = world.createCollider(
    R.ColliderDesc.cuboid(0.99, 0.57, fleet[id][2] / 2)
      .setTranslation(x, 0.58, z)
      .setRotation(m.quaternion),
  );
  detail(m, true);
  lots.push({ m, collider, id });
}
