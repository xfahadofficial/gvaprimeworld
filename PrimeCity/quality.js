// Adaptive resolution uses measured presentation intervals. No GPU readbacks.
const params = new URLSearchParams(location.search);
const mode = params.has("lite")
  ? "lite"
  : params.has("high")
    ? "high"
    : !params.has("auto") && navigator.deviceMemory <= 4
      ? "lite"
      : "auto";
export const lite = mode === "lite",
  high = mode === "high";
export const quality = {
  mode,
  level: lite ? 0 : high ? 3 : 2,
  fps: 0,
  ms: 0,
  scale: 1,
  draws: 0,
  triangles: 0,
};
let long = 0,
  msEMA = 16.67;
let frames = 0,
  total = 0,
  good = 0,
  ignore = 4;

// Keep the current session if the browser can restore its context.
// Never force a restart. A manual Lite restart remains available if it cannot.
let monitored;
function monitor(renderer) {
  const canvas = renderer.domElement;
  if (!canvas || monitored === canvas) return;
  monitored = canvas;
  let banner;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    quality.level = 0;
    good = 0;
    if (banner) return;
    banner = document.createElement("aside");
    banner.style.cssText =
      "position:fixed;inset:10% auto auto 50%;transform:translateX(-50%);z-index:2147483647;background:#091525;color:white;padding:20px;font:16px system-ui;border-radius:12px;pointer-events:auto";
    banner.textContent =
      "Graphics interrupted. Waiting for the GPU to reconnect. ";
    const link = document.createElement("a");
    const url = new URL(location.href);
    url.searchParams.delete("high");
    url.searchParams.delete("auto");
    url.searchParams.set("lite", "1");
    link.href = url.href;
    link.style.color = "#72e6db";
    link.textContent = "Restart in Lite mode";
    banner.append(link);
    document.body.append(banner);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    banner?.remove();
    banner = null;
    scaleView(renderer);
    ignore = 6;
  });
}
export function scaleView(renderer) {
  monitor(renderer);
  // Bound the HDR buffers on large desktop and HiDPI displays.
  const cap = [1280, 1536, 1920, 2560][quality.level];
  const ratio = Math.min(
    devicePixelRatio || 1,
    [1.25, 1.5, 1.8, 2][quality.level],
    cap / Math.max(innerWidth, innerHeight),
    Math.sqrt((cap * cap * 0.64) / (innerWidth * innerHeight)),
  );
  quality.scale = ratio;
  renderer.setPixelRatio(ratio);
}
export function measure(renderer, delta) {
  if (ignore > 0) {
    ignore--;
    return;
  }
  if (delta <= 0 || document.hidden) return;
  const budget = Math.max(16.67, 1000 / (quality.frameCap || 60));
  long += Number(
    delta > budget + (quality.frameCap && quality.frameCap < 60 ? 17 : 10),
  );
  msEMA += 0.12 * (Math.min(budget + 44, delta) - msEMA);
  frames++;
  total += delta;
  // Shed costly passes promptly during sustained stalls. Keep isolated
  // shader compiles from forcing a resolution change.
  const severe = long >= 4 && msEMA > budget + 18;
  if (total < (severe ? 440 : 900) || frames < 4) return;
  quality.fps = Math.round((frames * 1000) / total);
  quality.ms = Math.round(total / frames);
  quality.draws = renderer.info.render.calls;
  quality.triangles = renderer.info.render.triangles;
  const struggling = long / frames > 0.14 || msEMA > budget + 8;
  quality.slowFrames = long;
  long = 0;
  total = frames = 0;
  if (lite) return;
  const old = quality.level;
  if (quality.ms > budget + 8 || struggling) {
    quality.level = Math.max(0, old - (severe && old === 3 ? 2 : 1));
    good = 0;
  } else if (quality.ms < budget + 3 && ++good >= 9) {
    quality.level = Math.min(high ? 3 : 2, old + 1);
    good = 0;
  } else if (quality.ms >= budget + 3) good = 0;
  if (old !== quality.level) {
    scaleView(renderer);
    ignore = 4;
  }
}
