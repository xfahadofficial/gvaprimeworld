// Build the browser edition from the same local assets as server.mjs.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { spawnSync } from "node:child_process";
import { tracks } from "../audio/tracks.mjs";

const root = "analysis/site/gvaprimeworld",
  base = "/gvaprimeworld/";
sharp.cache(false);
sharp.concurrency(1);
fs.mkdirSync(root, { recursive: true });
const output = (name) => path.join(root, name);
function write(name, value) {
  fs.mkdirSync(path.dirname(output(name)), { recursive: true });
  fs.writeFileSync(output(name), value);
}
function webPaths(code) {
  return code
    .replace(
      /(["'`(])\/(?=(?:node_modules|branding|audio|terrain|rendering|world|cache|vfx|api)\/|(?:phase3|world|music)\.css)/g,
      "$1" + base,
    )
    .replaceAll(base + "api/music", base + "music.json")
    .replaceAll(base + "api/assets", base + "assets.json");
}
const lite = JSON.parse(fs.readFileSync("cache/lite/index.json"));
const world = JSON.parse(fs.readFileSync("world/index.json"));
const aliases = { ...lite };
for (const [key, file] of Object.entries(world))
  aliases[file] = "world/" + key + ".glb";
for (const dir of [
  "audio",
  "cache",
  "world",
  "branding",
  "physics",
  "terrain",
  "pipeline",
  "rendering",
  "vfx",
  "imports",
]) {
  fs.cpSync(dir, output(dir), {
    recursive: true,
    filter: (f) =>
      !(
        /\.(py|mjs|md|log)$/i.test(f) ||
        f.includes("__pycache__") ||
        (f.startsWith("imports") && f.endsWith(".glb"))
      ),
  });
}
for (const pkg of [
  "three/build",
  "three/examples/jsm",
  "three/LICENSE",
  "@dimforge/rapier3d-compat/dist",
  "jolt-physics/dist",
]) {
  const n = "node_modules/" + pkg;
  if (fs.existsSync(n))
    fs.cpSync(n, output(n), {
      recursive: true,
      filter: (f) =>
        !f.endsWith(".map") &&
        (!f.includes("jolt-physics") ||
          !f.includes("dist" + path.sep) ||
          /jolt-physics\.wasm\.(js|wasm)$/.test(f)),
    });
}
for (const dir of [
  ".",
  "branding",
  "physics",
  "terrain",
  "pipeline",
  "rendering",
  "vfx",
]) {
  for (const file of fs.readdirSync(dir)) {
    if (!/\.(html|css|js)$/.test(file) || file === "effekseer.js") continue;
    const n = path.join(dir, file);
    let code = webPaths(fs.readFileSync(n, "utf8"));
    if (n === "core.js") {
      code =
        'import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";\n' +
        code
          .replace(
            "new GLTFLoader()",
            "new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)",
          )
          .replace(
            '"/" + ((optimized && cache[file]) || file)',
            JSON.stringify(base) + " + (cache[file] || file)",
          );
      if (!code.includes(" + (cache[file] || file)"))
        throw Error("Asset URL rule changed");
    }
    write(n, code);
  }
}
write(".nojekyll", "");
write("assets.json", "[]");
write(
  "music.json",
  JSON.stringify(
    (await tracks()).map((t) => ({ ...t, url: base + t.url.slice(1) })),
  ),
);
write("cache/lite/index.json", JSON.stringify(aliases));
// Preserve the source scene hierarchy. Repack embedded textures before
// mesh compression without changing accessor indices or buffer alignment.
async function resize(file) {
  const src = fs.readFileSync(file),
    end = 20 + src.readUInt32LE(12);
  const doc = JSON.parse(src.toString("utf8", 20, end)),
    data = src.subarray(end + 8);
  const images = new Map((doc.images || []).map((i) => [i.bufferView, i]));
  const parts = [];
  let size = 0;
  for (const [i, v] of doc.bufferViews.entries()) {
    const offset = v.byteOffset || 0;
    let bytes = data.subarray(offset, offset + v.byteLength);
    const image = images.get(i);
    if (image && ["image/jpeg", "image/png"].includes(image.mimeType)) {
      const tex = sharp(bytes, { limitInputPixels: false }).resize(512, 512, {
        fit: "inside",
        withoutEnlargement: true,
      });
      const alpha = (await tex.metadata()).hasAlpha;
      bytes = await (
        alpha
          ? tex.png({ palette: true, quality: 93 })
          : tex.jpeg({ quality: 86 })
      ).toBuffer();
      image.mimeType = alpha ? "image/png" : "image/jpeg";
    }
    v.byteOffset = size;
    v.byteLength = bytes.length;
    const pad = -bytes.length & 3;
    parts.push(bytes, Buffer.alloc(pad));
    size += bytes.length + pad;
  }
  doc.buffers[0].byteLength = size;
  const json = Buffer.from(JSON.stringify(doc)),
    n = json.length + (-json.length & 3);
  const h = Buffer.alloc(n + 28, 32);
  src.copy(h, 0, 0, 20);
  h.writeUInt32LE(h.length + size, 8);
  h.writeUInt32LE(n, 12);
  json.copy(h, 20);
  h.writeUInt32LE(size, n + 20);
  h.writeUInt32LE(0x004e4942, n + 24);
  return Buffer.concat([h, ...parts]);
}
for (const dir of ["..", "imports"]) {
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".glb"))) {
    const name = dir === ".." ? f : "imports/" + f;
    // Keep the tested wheel scene hierarchies intact in release builds.
    if (
      dir === "imports" &&
      /^(toyota[-_]corolla|honda_civic_type_r_fl5_custom|2017_suzuki|suzuki_hayabusa|yamaha_yzf|kawasaki_ninja|free__burj)/i.test(
        f,
      )
    ) {
      write(name, await resize(path.join(dir, f)));
      continue;
    }
    if (aliases[name]) continue;
    const source = path.join(dir, f);
    const bytes = await resize(source);
    if (bytes.length < 2e6) {
      write(name, bytes);
      continue;
    }
    const tmp = "analysis/for-pages.glb";
    fs.writeFileSync(tmp, bytes);
    const result = spawnSync(
      process.execPath,
      [
        "tools/assetpack/node_modules/gltfpack/cli.js",
        "-i",
        tmp,
        "-o",
        output(name),
        "-kn",
        "-km",
        "-ke",
        "-noq",
        "-c",
      ],
      { encoding: "utf8" },
    );
    if (result.status) {
      console.warn(name, result.stderr?.slice(-170));
      write(name, bytes);
    }
    console.log(name, fs.statSync(output(name)).size);
  }
}
let total = 0;
function count(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) count(p);
    else total += fs.statSync(p).size;
  }
}
count(root);
console.log("Site size", total);
if (total > 995000000) throw Error("Pages size budget exceeded");
