import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scan } from "./pipeline/scan.mjs";
const base = fileURLToPath(new URL(".", import.meta.url));
const roots = {
  game: path.join(base, "glbs"),
  workspace: path.resolve(base, "../glbs"),
};
let manifest = new Map();
const port = Number(process.env.PORT || 5050);
http
  .createServer(async (req, res) => {
    try {
      const pathname = req.url.split("?")[0].slice(1) || "index.html";
      res.setHeader("Cache-Control", "no-cache");
      if (pathname === "api/music") {
        const { tracks } = await import("./audio/tracks.mjs");
        res.setHeader("Content-Type", "application/json");
        return res.end(JSON.stringify(await tracks()));
      }
      if (pathname === "api/assets") {
        const entries = await scan(roots);
        manifest = new Map(
          entries.filter((e) => !e.error).map((e) => [e.id, e.src]),
        );
        res.setHeader("Content-Type", "application/json");
        return res.end(
          JSON.stringify(entries.map(({ src, ...entry }) => entry)),
        );
      }
      const p = decodeURIComponent(pathname);
      if (
        p.split("/").some(part=>part.startsWith(".")) ||
        /[\\:\0]/.test(p) ||
        path.isAbsolute(p)
      )
        return res.writeHead(404).end();
      const file = pathname.startsWith("assets/")
        ? manifest.get(pathname.slice(7))
        : path.resolve(base, /^[^/]+\.glb$/i.test(p) ? ".." : ".", p);
      if (!file || !fs.statSync(file, { throwIfNoEntry: false })?.isFile())
        return res.writeHead(404).end();
      const ext = path.extname(file).toLowerCase();
      res.setHeader(
        "Content-Type",
        {
          ".mp4": "video/mp4",
          ".mp3": "audio/mpeg",
          ".flac": "audio/flac",
          ".aac": "audio/aac",
          ".ogg": "audio/ogg",
          ".m4a": "audio/mp4",
          ".wav": "audio/wav",
          ".webm": "video/webm",
          ".png": "image/png",
          ".jpeg": "image/jpeg",
          ".html": "text/html; charset=utf-8",
          ".glb": "model/gltf-binary",
          ".json": "application/json",
          ".wasm": "application/wasm",
          ".css": "text/css",
          ".js": "text/javascript",
          ".mjs": "text/javascript",
        }[ext] || "application/octet-stream",
      );
      // Mobile Safari probes the first two bytes before it starts playback.
      let slice;
      if (
        [
          ".mp4",
          ".flac",
          ".aac",
          ".webm",
          ".mp3",
          ".ogg",
          ".m4a",
          ".wav",
        ].includes(ext)
      ) {
        const { size } = fs.statSync(file);
        res.setHeader("Accept-Ranges", "bytes");
        const match = /^bytes=([0-9]*)-([0-9]*)$/.exec(req.headers.range || "");
        if (match && (match[1] || match[2])) {
          const start = match[1]
            ? Number(match[1])
            : Math.max(0, size - Number(match[2]));
          const end =
            match[1] && match[2]
              ? Math.min(size - 1, Number(match[2]))
              : size - 1;
          if (start > end)
            return res
              .writeHead(416, { "Content-Range": "bytes */" + size })
              .end();
          res.statusCode = 206;
          res.setHeader(
            "Content-Range",
            "bytes " + start + "-" + end + "/" + size,
          );
          slice = { start, end };
        }
        res.setHeader(
          "Content-Length",
          slice ? slice.end - slice.start + 1 : size,
        );
        if (req.method === "HEAD") return res.end();
      }
      const stream = fs.createReadStream(file, slice);
      res.on("close", () => stream.destroy());
      stream.on("error", () => res.destroy()).pipe(res);
    } catch {
      res.writeHead(400).end();
    }
  })
  .listen(port, process.env.HOST || "127.0.0.1", () =>
    console.log("Prime World listening on " + port),
  );
