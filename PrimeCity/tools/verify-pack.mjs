// Fail a deployment early when the checkout contains LFS text pointers.
import { readdirSync, openSync, readSync, closeSync, statSync } from "node:fs";
import { join } from "node:path";
const header = Buffer.alloc(12);
let count = 0;
for (const dir of ["..", "imports", "cache", "cache/lite", "world"]) {
  const files = readdirSync(dir).filter((name) =>
    name.toLowerCase().endsWith(".glb"),
  );
  if (!files.length) throw Error("Missing models in " + dir);
  for (const name of files) {
    const path = join(dir, name),
      fd = openSync(path, "r");
    try {
      if (
        readSync(fd, header, 0, 12, 0) !== 12 ||
        header.toString("ascii", 0, 4) !== "glTF" ||
        header.readUInt32LE(8) !== statSync(path).size
      )
        throw Error("Invalid model " + path + " — run git lfs pull");
      count++;
    } finally {
      closeSync(fd);
    }
  }
}
console.log("Verified", count, "GLB files");
