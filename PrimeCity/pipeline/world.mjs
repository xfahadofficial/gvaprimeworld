import fs from "node:fs";
import os from "node:os";
import sharp from "sharp";
import { spawnSync } from "node:child_process";
sharp.cache(false);
sharp.concurrency(1);
const roots = ["../", os.homedir() + "/Downloads/"];
const names =
  "atr_ boieng_ boeing_c boeing_k mh-6 ah-64 grumman fa-18 northrop orion_ futuristic_ type_90 btr- animated_yacht super-yacht queen_ orbiter_ earth_ asphalt_injection7 paris.glb dubai_city".split(
    " ",
  );
fs.mkdirSync("world", { recursive: true });
const index = {};
for (const prefix of names) {
  const file = roots
    .filter((root) => fs.existsSync(root))
    .map(
      (root) =>
        root +
        (fs
          .readdirSync(root)
          .find((n) => n.startsWith(prefix) && n.endsWith(".glb")) || ""),
    )
    .find((n) => n.endsWith(".glb"));
  if (!file) throw Error(prefix);
  const id =
    prefix.split(/[_.]/)[0] +
    (prefix.startsWith("boeing") ? prefix.at(-1) : "");
  const path = "world/" + id + ".glb";
  index[id] = file.slice(file.lastIndexOf("/") + 1);
  if (
    process.argv[2] !== id &&
    fs.existsSync(path) &&
    fs.existsSync("world/index.json") &&
    JSON.parse(fs.readFileSync("world/index.json"))[id]
  )
    continue;
  const ratio =
    { dubai: 0.012, paris: 0.035, asphalt: 0.25, earth: 1 }[id] || 0.16;
  const result =
    id === "animated"
      ? { status: 0 }
      : spawnSync(
          process.execPath,
          [
            "tools/assetpack/node_modules/gltfpack/cli.js",
            "-i",
            file,
            "-o",
            "analysis/tmp.glb",
            "-si",
            String(ratio),
            "-sa",
            "-noq",
          ],
          { encoding: "utf8" },
        );
  if (result.status) console.warn(id, result.stderr?.slice(-600));
  const src = fs.readFileSync(
    result.status || id === "animated" ? file : "analysis/tmp.glb",
  );
  const size = id === "earth" ? 1536 : 384;

  const start = 20 + src.readUInt32LE(12),
    g = JSON.parse(src.subarray(20, start));
  const bin = src.subarray(start + 8);
  // This export has seven malformed accessories far outside the skinned hull.
  // Discard their draw references before computing fitting bounds.
  if (id === "animated")
    for (const n of g.nodes)
      if (/^Object_(66|68|73|92|93|113|115)$/.test(n.name)) {
        delete n.mesh;
        delete n.skin;
      }

  const imageMap = new Map((g.images || []).map((i) => [i.bufferView, i]));
  const buffers = [],
    views = [];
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
    const offset = v.byteOffset || 0;
    let bytes = bin.subarray(offset, offset + v.byteLength);
    const image = imageMap.get(i);
    if (image && ["image/png", "image/jpeg"].includes(image.mimeType)) {
      const scaled = sharp(bytes).resize(size, size, {
        fit: "inside",
        withoutEnlargement: true,
      });
      bytes = await (
        image.mimeType === "image/png"
          ? scaled.png()
          : scaled.jpeg({ quality: 89 })
      ).toBuffer();
    }

    views.push({ ...v, byteOffset: length, byteLength: bytes.length });
    append(bytes);
  }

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

  fs.writeFileSync(path, Buffer.concat([header, ...buffers]));
  console.log(id, length);
}
fs.writeFileSync("world/index.json", JSON.stringify(index));
