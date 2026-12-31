import { T, V, shadow, canvas } from "../core.js";
import { lots } from "../fleet.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Reuse the already simplified, parked Huayra. Bake the external panels once
// and share buffers across the grid. Detached copies survive garage changes.
export function prototype(fallback) {
  const source = lots.find((a) => a.id === 1)?.m;
  if (!source || source.userData.fallback) return fallback;
  source.updateMatrixWorld(true);
  const local = source.matrixWorld.clone().invert();
  const model = new T.Group();
  const groups = { paint: [], carbon: [], glass: [], lens: [] };
  let wheelMat;
  source.traverse((n) => {
    if (
      !n.isMesh ||
      !n.geometry.attributes.normal ||
      /interior|seatbelt|engine/i.test(n.name)
    )
      return;
    const g = n.geometry
      .clone()
      .applyMatrix4(new T.Matrix4().multiplyMatrices(local, n.matrixWorld));
    const name = n.material.name + " " + n.name;
    if (/wheel/i.test(name)) {
      if (!wheelMat) {
        const map = n.material.map;
        wheelMat = new T.MeshStandardMaterial({
          color: map ? 0xffffff : 0x22252d,
          roughness: 0.58,
          metalness: 0.25,
        });
        if (map?.image?.width) {
          const copied = canvas(256, 256, (c) =>
            c.drawImage(map.image, 0, 0, 256, 256),
          );
          copied.flipY = map.flipY;
          copied.colorSpace = map.colorSpace;
          wheelMat.map = copied;
        }
      }
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new V());
      g.translate(-c.x, -c.y, -c.z);
      const wheel = new T.Mesh(g, wheelMat);
      wheel.position.copy(c);
      wheel.name = "wheel";
      model.add(wheel);
      return;
    }
    for (const attr of Object.keys(g.attributes))
      if (!["normal", "position"].includes(attr)) g.deleteAttribute(attr);
    const key = /red_glass/.test(name)
      ? "lens"
      : /window|glass/i.test(name)
        ? "glass"
        : /paint/i.test(name)
          ? "paint"
          : "carbon";
    groups[key].push(g.index ? g.toNonIndexed() : g);
  });
  if (!groups.paint.length) return fallback;
  for (const [key, parts] of Object.entries(groups)) {
    if (!parts.length) continue;
    const color = {
      paint: 0xffffff,
      carbon: 0x222530,
      glass: 0x1d3240,
      lens: 0xff1524,
    }[key];
    const mat = new T.MeshStandardMaterial({
      color,
      roughness: key === "carbon" ? 0.52 : 0.2,
      metalness: key === "glass" ? 0.66 : 0.35,
    });
    const mesh = new T.Mesh(mergeGeometries(parts), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = key;
    model.add(mesh);
  }
  // Adjustable rear wing and carbon stays.
  const wing = new T.Mesh(
    mergeGeometries([
      new T.BoxGeometry(1.83, 0.05, 0.29).translate(0, 0.99, 1.85),
      ...[-0.57, 0.57].map((x) =>
        new T.BoxGeometry(0.045, 0.32, 0.09).translate(x, 0.83, 1.85),
      ),
    ]),
    new T.MeshStandardMaterial({
      color: 0x151822,
      metalness: 0.38,
      roughness: 0.32,
    }),
  );
  model.add(wing);
  shadow(model, 3.6, 6);
  return model;
}
