import { open, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
// Only expose regular files directly inside the two drop folders. During a
// copy the GLB header length must match the on-disk size before registration.
export async function inspect(file) {
  const fd = await open(file, "r");
  try {
    const h = Buffer.alloc(20),
      info = await fd.stat();
    await fd.read(h, 0, 20, 0);
    const size = h.readUInt32LE(12);
    if (
      h.toString("ascii", 0, 4) !== "glTF" ||
      h.readUInt32LE(4) !== 2 ||
      h.readUInt32LE(8) !== info.size ||
      h.toString("ascii", 16, 20) !== "JSON" ||
      size > Math.min(info.size - 20, 32 * 1024 * 1024)
    )
      throw Error("Incomplete or invalid GLB 2.0");
    const chunk = Buffer.alloc(size);
    await fd.read(chunk, 0, size, 20);
    const doc = JSON.parse(chunk.toString("utf8"));
    if (!doc.meshes?.length) throw Error("Empty mesh list");
    if (
      [...(doc.buffers || []), ...(doc.images || [])].some(
        (v) => v.uri && !v.uri.startsWith("data:"),
      )
    )
      throw Error("Embed external textures and buffers");
    return {
      meshes: doc.meshes.length,
      skins: doc.skins?.length || 0,
      clips: (doc.animations || []).map((a) => a.name || "unnamed"),
    };
  } finally {
    await fd.close();
  }
}
const cache = new Map();
export async function scan(roots) {
  const records = [];
  for (const [scope, root] of Object.entries(roots))
    for (const kind of ["cars", "characters"]) {
      const dir = path.join(root, kind);
      for (const e of await readdir(dir, { withFileTypes: true }).catch(
        () => [],
      )) {
        if (!e.isFile() || !/[.]glb$/i.test(e.name)) continue;
        const src = path.join(dir, e.name),
          tag = src.slice(0, -4) + ".json";
        try {
          const info = await stat(src),
            side = await stat(tag).catch(() => null);
          const version = [info.size, info.mtimeMs, side?.mtimeMs || 0].join(
            "-",
          );
          const prev = cache.get(src);
          if (prev?.version === version) {
            records.push(prev);
            continue;
          }
          const id = scope + "/" + kind + "/" + encodeURIComponent(e.name);
          const record = {
            id,
            kind,
            version,
            src,
            name: e.name.slice(0, -4).replace(/_/g, " "),
            file: "assets/" + id + "?v=" + version,
          };
          try {
            Object.assign(record, await inspect(src));
            if (side) {
              const meta = JSON.parse(await readFile(tag, "utf8"));
              if (["+Z", "-Z", "+X", "-X"].includes(meta.forward))
                record.forward = meta.forward;
              if (
                Number.isFinite(meta.length) &&
                meta.length > 1 &&
                meta.length <= 12
              )
                record.length = meta.length;
              if (
                meta.wheels?.length === 4 &&
                Array.isArray(meta.wheels) &&
                meta.wheels.every((s) => typeof s === "string")
              )
                record.wheels = meta.wheels;
            }
          } catch (err) {
            record.error =
              err instanceof SyntaxError ? "Invalid metadata" : err.message;
          }
          cache.set(src, record);
          records.push(record);
        } catch {} // File renamed between listing and stat. Next scan will pick it up.
      }
    }
  return records.sort((a, b) => a.id.localeCompare(b.id));
}
