import { readdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("./", import.meta.url));
const allowed = /\.(mp3|m4a|ogg|wav|flac|aac)$/i;

// Use the first folder as the station. Ignore links and unfinished copies.
export async function tracks() {
  const list = [];
  async function collect(parts) {
    const entries = await readdir(join(root, ...parts), {
      withFileTypes: true,
    }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue;
      const path = [...parts, entry.name];
      if (entry.isDirectory()) {
        if (parts.length < 4) await collect(path);
        continue;
      }
      if (!entry.isFile() || !allowed.test(entry.name)) continue;
      const info = await stat(join(root, ...path)).catch(() => null);
      if (!info?.size) continue;
      list.push({
        name: entry.name.replace(allowed, "").replaceAll("_"," "),
        station: parts[0] || "Prime World",
        url: "/audio/" + path.map(encodeURIComponent).join("/"),
        version: Math.trunc(info.mtimeMs),
      });
    }
  }
  await collect([]);
  return list.sort(
    (a, b) =>
      Number(b.name === "Midnight Boulevard") -
        Number(a.name === "Midnight Boulevard") ||
      a.station.localeCompare(b.station) ||
      a.name.localeCompare(b.name),
  );
}
