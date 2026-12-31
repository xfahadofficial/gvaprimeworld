// Offline cache for the opening scene. No changes to authoring assets.
import fs from "node:fs/promises";
import { Box3, Vector3, Matrix4, Quaternion } from "three";
import sharp from "sharp";
import { assets } from "../config.js";
sharp.cache(false);
sharp.concurrency(1);
const dest = "cache/lite/";
await fs.mkdir(dest, { recursive: true });
const index = {};
for (const file of [
  assets.city,
  assets.traffic,
  assets.car,
  assets.gun,
  assets.player,
  assets.police,
  "bajaj_pulsar_200fs_concept.glb",
  "2014_pagani_huayra.glb",
  "2013_ford_shelby_gt500_-_patrol.glb",
]) {
  const src = await fs.readFile("../" + file);
  const start = 20 + src.readUInt32LE(12),
    g = JSON.parse(src.subarray(20, start));
  const bin = src.subarray(start + 8);
  let used = null;
  if (file === assets.city) {
    // The world builder extracts just the walls and fixtures. Remove unused
    // objects before the GLTF parser allocates their attributes and textures.
    const map = new Map(),
      meshes = [];
    const allowed = new Set(),
      bounds = [
        [-11, 3, 11, 18],
        [-9, 0, -6, 7],
        [-19, -13, -14, 0],
        [-19, -13, 6, 18],
        [-10, -2, -20, -9],
        [-2, 7, -21, -9],
        [6, 15, -4, 5],
      ];
    function walk(id, parent) {
      const n = g.nodes[id],
        local = n.matrix
          ? new Matrix4().fromArray(n.matrix)
          : new Matrix4().compose(
              new Vector3(...(n.translation || [0, 0, 0])),
              new Quaternion(...(n.rotation || [0, 0, 0, 1])),
              new Vector3(...(n.scale || [1, 1, 1])),
            );
      const world = local.premultiply(parent);
      if (n.mesh != null)
        for (const p of g.meshes[n.mesh].primitives) {
          const a = g.accessors[p.attributes.POSITION];
          const c = new Box3(new Vector3(...a.min), new Vector3(...a.max))
            .getCenter(new Vector3())
            .applyMatrix4(world);
          if (
            bounds.some(
              ([x, X, z, Z]) => c.x >= x && c.x < X && c.z >= z && c.z < Z,
            )
          )
            allowed.add(n.mesh);
        }
      for (const k of n.children || []) walk(k, world);
    }
    for (const n of g.scenes[g.scene].nodes) walk(n, new Matrix4());
    g.meshes.forEach((m, i) => {
      m.primitives = m.primitives.filter((p) =>
        /_([5-9]|1[789]|20)$|048_0$/.test(g.materials[p.material]?.name),
      );
      if (allowed.has(i) && m.primitives.length) {
        map.set(i, meshes.length);
        meshes.push(m);
      }
    });
    g.meshes = meshes;
    for (const n of g.nodes)
      if (n.mesh != null) {
        if (map.has(n.mesh)) n.mesh = map.get(n.mesh);
        else delete n.mesh;
      }
    const acc = new Map(),
      list = [];
    function keep(i) {
      if (!acc.has(i)) {
        acc.set(i, list.length);
        list.push(g.accessors[i]);
      }
      return acc.get(i);
    }
    for (const m of meshes)
      for (const p of m.primitives) {
        if (p.indices != null) p.indices = keep(p.indices);
        for (const key of Object.keys(p.attributes))
          if (["POSITION", "NORMAL", "TEXCOORD_0"].includes(key))
            p.attributes[key] = keep(p.attributes[key]);
          else delete p.attributes[key];
      }
    g.accessors = list;
    used = new Set([...list, ...g.images].map((a) => a.bufferView));
  }
  const imageMap = new Map((g.images || []).map((i) => [i.bufferView, i]));
  const buffers = [],
    views = [],
    lookup = new Map();
  let length = 0;
  function append(b) {
    buffers.push(b);
    length += b.length;
    const pad = -length & 3;
    if (pad) {
      buffers.push(Buffer.alloc(pad));
      length += pad;
    }
  }
  for (const [i, v] of g.bufferViews.entries()) {
    if (used && !used.has(i)) continue;
    const offset = v.byteOffset || 0;
    let bytes = bin.subarray(offset, offset + v.byteLength);
    if (used && !imageMap.has(i)) {
      const slices = [];
      let base = 0;
      for (const a of g.accessors)
        if (a.bufferView === i) {
          const begin = a.byteOffset || 0;
          const count =
            a.count *
            (v.byteStride || { 5121: 1, 5123: 2, 5125: 4 }[a.componentType]);
          if (!count || begin + count > bytes.length) throw Error("Bad stride");
          slices.push(bytes.subarray(begin, begin + count));
          a.byteOffset = base;
          base += count;
          if (base % 4) {
            slices.push(Buffer.alloc(4 - (base % 4)));
            base += 4 - (base % 4);
          }
        }
      bytes = Buffer.concat(slices);
    }
    const image = imageMap.get(i);
    if (image && ["image/png", "image/jpeg"].includes(image.mimeType)) {
      const scaled = sharp(bytes).resize(384, 384, {
        fit: "inside",
        withoutEnlargement: true,
      });
      bytes = await (
        image.mimeType === "image/png"
          ? scaled.png()
          : scaled.jpeg({ quality: 89 })
      ).toBuffer();
    }
    lookup.set(i, views.length);
    views.push({ ...v, byteOffset: length, byteLength: bytes.length });
    append(bytes);
  }
  if (used)
    for (const a of [...g.accessors, ...g.images])
      a.bufferView = lookup.get(a.bufferView);
  g.bufferViews = views;
  g.buffers[0].byteLength = length;
  const json = Buffer.from(JSON.stringify(g)),
    n = json.length + (-json.length & 3);
  const header = Buffer.alloc(n + 28, 32);
  src.copy(header, 0, 0, 20);
  header.writeUInt32LE(header.length + length, 8);
  header.writeUInt32LE(n, 12);
  json.copy(header, 20);
  header.writeUInt32LE(length, n + 20);
  header.writeUInt32LE(0x004e4942, n + 24);
  const path = dest + Object.keys(index).length + ".glb";
  await fs.writeFile(path, Buffer.concat([header, ...buffers]));
  index[file] = path;
  console.log(file, src.length, "->", length + header.length);
}
await fs.writeFile(dest + "index.json", JSON.stringify(index));
