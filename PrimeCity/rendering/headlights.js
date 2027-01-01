import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Normalised projector masks. A dipped lamp has a horizontal cutoff, a small
// passenger-side upsweep and a broad verge pool. High beam fills the horizon.
// No transparent billboard or glow dot is drawn in front of the car.
function cutoff(high) {
  const n = 128,
    pixels = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1,
        y = (j / (n - 1)) * 2 - 1;
      const limit = high ? 0.32 : 0.04 + Math.max(0, x) * 0.09;
      const falloff =
        1 - T.MathUtils.smoothstep(y, limit - 0.035, limit + 0.035);
      const center = Math.exp(
        -x * x * (high ? 6 : 3) - y * y * (high ? 14 : 19),
      );
      const pool = Math.exp(-x * x * 2 - (y + 0.19) ** 2 * 7);
      const light = Math.round(255 * falloff * (center * 0.89 + pool * 0.11));
      pixels.set([light, light, light, 255], 4 * (j * n + i));
    }
  const map = new T.DataTexture(pixels, n, n);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Fit once per model. Measure each outboard edge in chassis coordinates,
// ignoring road decals. This also works for traffic exported as a single mesh.
export function lampFit(chassis, model, base) {
  chassis.updateWorldMatrix(true, true);
  const inverse = new T.Matrix4().copy(chassis.matrixWorld).invert();
  const frame = new T.Matrix4(),
    p = new T.Vector3(),
    bounds = new T.Box3(),
    meshes = [];
  model.traverse((m) => {
    if (
      !m.isMesh ||
      !m.geometry.attributes.position ||
      m.material?.depthWrite === false
    )
      return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    frame.multiplyMatrices(inverse, m.matrixWorld);
    bounds.union(m.geometry.boundingBox.clone().applyMatrix4(frame));
    meshes.push(m);
  });
  const sf90 = model.name === "Ferrari SF90";
  const height = sf90
    ? base + 0.65
    : T.MathUtils.clamp((bounds.max.y - base) * 0.43, 0.48, 0.97) + base;
  const lateral = sf90
    ? 0.735
    : T.MathUtils.clamp((bounds.max.x - bounds.min.x) * 0.32, 0.47, 0.97);
  const nose = Number.isFinite(bounds.min.z) ? bounds.min.z : -2.15;
  const samples = [Infinity, Infinity, Infinity, Infinity];
  for (const m of meshes) {
    const attr = m.geometry.attributes.position;
    frame.multiplyMatrices(inverse, m.matrixWorld);
    for (let k = 0; k < attr.count; k++) {
      p.fromBufferAttribute(attr, k).applyMatrix4(frame);
      if (p.z > nose + 1.1 || Math.abs(p.y - height) > 0.075) continue;
      const dx = Math.abs(p.x) - lateral;
      if (Math.abs(dx) > 0.22) continue;
      const id = (p.x > 0 ? 2 : 0) + (dx > 0 ? 1 : 0);
      samples[id] = Math.min(samples[id], p.z + Math.abs(p.y - height) * 0.4);
    }
  }
  return [-1, 1].map((s, i) => {
    const inner = Number.isFinite(samples[i * 2])
      ? samples[i * 2]
      : nose - 0.005;
    const outer = Number.isFinite(samples[i * 2 + 1])
      ? samples[i * 2 + 1]
      : inner;
    return {
      x: lateral * s,
      y: height,
      z: (inner + outer) * 0.5 + (sf90 ? 0.095 : -0.03),
      yaw: -s * T.MathUtils.clamp(Math.atan2(outer - inner, 0.21), 0, 0.75),
      nose,
    };
  });
}

export const beamNames = ["Headlights off", "Low beam", "High beam"];
export function headlights(scene) {
  const maps = [cutoff(false), cutoff(true)];
  const rig = new T.Group(),
    casings = new T.Group();
  scene.add(rig);
  const housing = new T.MeshStandardMaterial({
    color: 0x162031,
    roughness: 0.24,
    metalness: 0.55,
  });
  const lens = new T.MeshStandardMaterial({
    color: 0x88a9bf,
    roughness: 0.13,
    metalness: 0.46,
    emissive: 0xa6dcff,
  });
  const led = new T.MeshStandardMaterial({
    color: 0xa8bddd,
    roughness: 0.18,
    emissive: 0xe1f4ff,
  });
  const projector = new T.MeshStandardMaterial({
    color: 0x647892,
    metalness: 0.44,
    roughness: 0.12,
    emissive: 0xf2f8ff,
  });
  const shellShape = new RoundedBoxGeometry(0.395, 0.116, 0.082, 2, 0.04);
  const lensShape = new RoundedBoxGeometry(0.369, 0.092, 0.037, 2, 0.018);
  const drlShape = new RoundedBoxGeometry(0.335, 0.016, 0.014, 1, 0.006);
  const highShape = new RoundedBoxGeometry(0.133, 0.035, 0.014, 1, 0.007);
  const pair = [-1, 1].map((side) => {
    const panel = new T.Group();
    casings.add(panel);
    function add(geometry, material, x, y, z) {
      const m = new T.Mesh(geometry, material);
      panel.add(m);
      m.position.set(x, y, z);
    }
    add(shellShape, housing, 0, 0, 0);
    add(lensShape, lens, 0, 0, -0.039);
    add(drlShape, led, 0, 0.026, -0.061);
    add(highShape, led, side * 0.088, -0.011, -0.061);
    add(highShape, projector, -side * 0.07, -0.011, -0.061);
    const beam = new T.SpotLight(0xe9f4ff, 0, 52, 0.5, 0.56, 1.38);
    beam.map = maps[0];
    beam.shadow.camera.near = 0.08;
    rig.add(beam, beam.target);
    return { panel, beam, side };
  });
  let previous;
  const fits = new WeakMap();
  return function update(chassis, model, base, mode, bike = false) {
    if (!model) return;
    if (model !== previous) {
      casings.removeFromParent();
      if (!fits.has(model))
        fits.set(
          model,
          bike
            ? [-1, 1].map((side) => ({
                x: side * 0.097,
                y: 0.852,
                z: -0.78,
                yaw: 0,
                nose: -1.06,
              }))
            : lampFit(chassis, model, base),
        );
      const points = fits.get(model);
      chassis.add(casings);
      pair.forEach(({ panel, beam }, i) => {
        const { x, y, z, yaw, nose } = points[i];
        panel.scale.setScalar(bike ? 0.42 : 1);
        panel.position.set(x, y, z);
        panel.rotation.set(-0.14, yaw, Math.sign(x) * 0.18);
        beam.position.set(x, y, nose - 0.045);
      });
      previous = model;
    }
    rig.position.copy(chassis.position);
    rig.quaternion.copy(chassis.quaternion);
    const high = mode === 2;
    led.emissiveIntensity = mode ? 3.3 : 0;
    lens.emissiveIntensity = mode ? 0.55 : 0;
    projector.emissiveIntensity = high ? 5 : 0;
    // Keep the same light and sampler count in all modes, including cockpit.
    for (const { beam, side } of pair) {
      beam.intensity = mode && chassis.visible ? (high ? 1020 : 340) : 0;
      beam.distance = high ? 115 : 55;
      beam.angle = high ? 0.34 : 0.54;
      beam.map = maps[high ? 1 : 0];
      beam.target.position.set(
        side * (high ? 1.55 : 2.8),
        base - (high ? 0.05 : 0.32),
        beam.position.z - (high ? 57 : 21),
      );
    }
  };
}
