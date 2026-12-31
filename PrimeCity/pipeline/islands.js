import * as T from "three";
const wheelMaterial =
  /wheel|t[iy]re|tread|sidewall|rim|spokes|hub|mich06|brakedisc|disk|discs/i;
// Collect disconnected triangle islands. Only round components near ground
// can seed a tire. Neighboring rim and hub islands may join that tire. Never
// cut a connected body to guess a wheel opening.
export function extractIslands(root, size, parts) {
  const meshes = [];
  root.traverse((n) => {
    if (
      n.isMesh &&
      !n.isSkinnedMesh &&
      !n.children.length &&
      !Array.isArray(n.material) &&
      !n.geometry.morphAttributes.position
    )
      meshes.push(n);
  });
  const seeds = Array(4).fill(null),
    data = [];
  for (const mesh of meshes) {
    const label = mesh.name + " " + mesh.material.name;
    if (meshes.length > 1 && !wheelMaterial.test(label)) continue;
    const g = mesh.geometry,
      p = g.attributes.position;
    if (p.count > 650000 || !g.index) continue;
    const idx = g.index.array,
      parents = Uint32Array.from({ length: p.count }, (_, i) => i);
    const find = (i) => {
      while (parents[i] !== i) {
        parents[i] = parents[parents[i]];
        i = parents[i];
      }
      return i;
    };
    for (let i = 0; i < idx.length; i += 3) {
      const a = find(idx[i]);
      parents[find(idx[i + 1])] = a;
      parents[find(idx[i + 2])] = a;
    }
    const cluster = new Map(),
      point = new T.Vector3();
    for (const i of idx) {
      const j = find(i);
      let island = cluster.get(j);
      if (!island) {
        island = { b: new T.Box3(), indices: [] };
        cluster.set(j, island);
      }
      island.b.expandByPoint(
        point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld),
      );
      island.indices.push(i);
    }
    for (const a of cluster.values()) {
      const c = (a.c = a.b.getCenter(new T.Vector3())),
        d = (a.d = a.b.getSize(new T.Vector3()));
      a.side = (c.x > 0 ? 1 : 0) + (c.z > 0 ? 2 : 0);
      if (
        Math.abs(c.x) < size.x * 0.21 ||
        Math.abs(c.z) < size.z * 0.15 ||
        d.x > size.x * 0.35 ||
        d.y < size.z * 0.075 ||
        d.y > size.z * 0.25 ||
        Math.abs(d.z - d.y) > 0.24 * d.y ||
        a.b.min.y > size.z * 0.04
      )
        continue;
      if (!seeds[a.side] || d.y > seeds[a.side].d.y) seeds[a.side] = a;
    }
    data.push({ mesh, cluster });
  }
  if (seeds.some((s) => !s)) return;
  for (const { mesh, cluster } of data) {
    const groups = [[], [], [], [], []];
    for (const a of cluster.values()) {
      const seed = seeds[a.side],
        d = seed.d.y;
      const dx = Math.abs(a.c.x - seed.c.x) + a.d.x * 0.5;
      const dz = Math.abs(a.c.z - seed.c.z) + a.d.z * 0.5;
      const dy = Math.abs(a.c.y - seed.c.y) + a.d.y * 0.5;
      const fits = dx < d * 0.44 && dy < d * 0.535 && dz < d * 0.535;
      const group = groups[a === seed || fits ? a.side : 4];
      for (const i of a.indices) group.push(i);
    }
    if (groups[4].length === mesh.geometry.index.count) continue;
    for (let i = 0; i < 5; i++) {
      if (!groups[i].length) continue;
      const geometry = new T.BufferGeometry();
      const loc = new Map(),
        unique = [];
      geometry.setIndex(
        groups[i].map((old) => {
          if (!loc.has(old)) {
            loc.set(old, unique.length);
            unique.push(old);
          }
          return loc.get(old);
        }),
      );
      for (const [k, src] of Object.entries(mesh.geometry.attributes)) {
        const arr = new src.array.constructor(unique.length * src.itemSize);
        const out = new T.BufferAttribute(arr, src.itemSize, src.normalized);
        for (let j = 0; j < unique.length; j++)
          for (let a = 0; a < src.itemSize; a++)
            out.setComponent(j, a, src.getComponent(unique[j], a));
        geometry.setAttribute(k, out);
      }
      geometry.applyMatrix4(mesh.matrixWorld);
      const m = new T.Mesh(geometry, mesh.material);
      m.castShadow = m.receiveShadow = true;
      m.name = mesh.name + "_" + i;
      root.add(m);
      if (i < 4) parts[i].push(m);
    }
    mesh.removeFromParent();
  }
  root.updateMatrixWorld(true);
}
