import { horn } from "./soundscape.js";
import { gestures } from "./motion.js";
import { gesture } from "./player.js";
import { keys, pressed, renderer, clamp } from "./core.js";
import { state as s, equip } from "./player.js";
import { weapons } from "./fleet.js";
import {
  setupDashboard,
  paused,
  instruments,
  sensitivity as gain,
} from "./dashboard.js";
import { repair } from "./damage.js";
import { hero } from "./player.js";
import { fleet } from "./fleet.js";
import { cycleBeams, dash, recoverCar, selection, car } from "./drive.js";
import { quality } from "./quality.js";

const el = (id) => document.getElementById(id);
const phone = el("phone"),
  help = el("help"),
  wheel = el("wheel"),
  perf = el("perf");
export const input = { orbit: 0, elevation: 0, lastLook: -Infinity, focus: 0 };
export const blocked = () =>
  paused() ||
  !el("atlas").hidden ||
  !phone.hidden ||
  !help.hidden ||
  !wheel.hidden;
let emotes = false;
let dx = 0,
  dy = 0,
  selected = 0;
function clear() {
  pressed.clear();
  for (const key in keys) keys[key] = false;
  horn(false);
}
const buttons = weapons.map(([name], i) => {
  const b = document.createElement("div"),
    angle = (i * Math.PI) / 3;
  b.className = "slot";
  b.textContent = i + 1 + "  " + name;
  b.style.left = 50 + Math.sin(angle) * 41 + "%";
  b.style.top = 50 - Math.cos(angle) * 38 + "%";
  wheel.append(b);
  return b;
});
function choose(i) {
  selected = (i + weapons.length) % weapons.length;
  buttons.forEach((b, j) => b.classList.toggle("chosen", j === selected));
  el("toolName").textContent = emotes
    ? gestures[selected]
    : weapons[selected][0];
}
function closeWheel(apply) {
  if (wheel.hidden) return;
  wheel.hidden = true;
  if (apply && emotes) gesture(selected);
  else if (apply && (selected !== s.weapon || s.unarmed))
    equip(selected).catch(console.warn);
  clear();
}
function available() {
  return (
    !paused() &&
    el("atlas").hidden &&
    phone.hidden &&
    window.ready &&
    el("garage").hidden &&
    el("collection").hidden
  );
}
export function controls(toast) {
  setupDashboard(
    s,
    () => available() && !blocked(),
    clear,
    perf,
    renderer.domElement,
    () => {
      if (s.ride) {
        const r = s.ride,
          p = r.root.position.clone();
        if (r.kind === "boat") p.y = -0.83;
        else if (r.kind !== "plane") p.y = Math.max(0, p.y) + 0.11;
        r.dynamics.reset(p, r.yaw);
        if (r.kind === "plane") r.alt = Math.max(0, p.y - 0.021);
      } else recoverCar();
      repair(s);
      toast("Vehicle recovered");
    },
    () => s.ride?.root.position || (s.inside ? car.position : hero.position),
  );
  window.addEventListener("keydown", (e) => {
    if (!available()) return;
    if (["Tab", "F1", "F2", "F3", "Space"].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === "F1" || (!help.hidden && e.code === "Escape")) {
      closeWheel(false);
      clear();
      help.hidden = !help.hidden;
      if (!help.hidden) {
        document.documentElement.classList.remove("clean");
        document.exitPointerLock();
      }
      return;
    }
    if (!help.hidden) return;
    if (
      (e.code === "Tab" || e.code === "KeyY") &&
      wheel.hidden &&
      !s.inside &&
      !s.loading &&
      !s.transitioning
    ) {
      emotes = e.code === "KeyY";
      buttons.forEach(
        (b, i) =>
          (b.textContent =
            i + 1 + "  " + (emotes ? gestures[i] : weapons[i][0])),
      );
      el("release").textContent = emotes ? "RELEASE Y" : "RELEASE TAB";
      document.documentElement.classList.remove("clean");
      wheel.hidden = false;
      dx = dy = 0;
      choose(emotes ? 0 : s.weapon);
      keys.fire = keys.aim = false;
    }
    if (!wheel.hidden) {
      if (e.code === "Escape") closeWheel(false);
      if (/^Digit[1-6]$/.test(e.code)) choose(Number(e.code.slice(-1)) - 1);
      return;
    }
    if (e.code === "F3") perf.hidden = !perf.hidden;
    if (e.code === "F2") {
      const link = new URL(location.href);
      link.search =
        quality.mode === "auto"
          ? "?lite"
          : quality.mode === "lite"
            ? "?high"
            : "?auto";
      location.assign(link.href);
    }
    if (e.code === "KeyE" && s.inside && !dash.manual) horn(true);
    if (
      e.code === "KeyH" &&
      s.inside &&
      (!s.ride || ["traffic", "bike"].includes(s.ride.kind))
    )
      toast(cycleBeams());
  });
  window.addEventListener("keyup", (e) => {
    if (e.code === (emotes ? "KeyY" : "Tab")) closeWheel(true);
    if (e.code === "KeyE") horn(false);
  });
  window.addEventListener("blur", () => {
    closeWheel(false);
    clear();
  });
  window.addEventListener(
    "wheel",
    (e) => {
      if (!available() || !help.hidden || s.inside || s.loading) return;
      e.preventDefault();
      const next = Math.sign(e.deltaY);
      if (!wheel.hidden) choose(selected + next);
      else if (next)
        equip((s.weapon + next + weapons.length) % weapons.length).catch(
          console.warn,
        );
    },
    { passive: false },
  );
  window.oncontextmenu = (e) => e.preventDefault();
  // A quick tap between two simulation ticks still produces one shot.
  window.addEventListener("mousedown", (e) => {
    if (
      available() &&
      !blocked() &&
      document.pointerLockElement &&
      e.button === 0
    )
      pressed.add("Fire");
  });
  renderer.domElement.onmousedown = (e) => {
    if (!available() || blocked()) return;
    if (!document.pointerLockElement) {
      renderer.domElement
        .requestPointerLock()
        ?.catch(() => toast("Drag to look around"));
      if (e.button === 0) return;
    }
    if (e.button === 0) keys.fire = true;
    if (e.button === 2) keys.aim = true;
  };
  window.onmouseup = (e) => {
    if (e.button === 0) keys.fire = false;
    if (e.button === 2) keys.aim = false;
  };
  document.onpointerlockchange = () => {
    keys.fire = keys.aim = false;
  };
  window.onmousemove = (e) => {
    if (!available() || !help.hidden) return;
    if (!wheel.hidden) {
      if (document.pointerLockElement) {
        dx = clamp(dx + e.movementX, -125, 125);
        dy = clamp(dy + e.movementY, -125, 125);
      } else {
        dx = e.clientX - innerWidth / 2;
        dy = e.clientY - innerHeight / 2;
      }
      if (Math.hypot(dx, dy) > 18)
        choose(Math.round((Math.atan2(dx, -dy) * 3) / Math.PI));
      return;
    }
    if (!document.pointerLockElement && !e.buttons) return;
    if (s.inside) {
      input.orbit -= e.movementX * gain * 0.003;
      input.orbit = Math.atan2(Math.sin(input.orbit), Math.cos(input.orbit));
      input.elevation = clamp(
        input.elevation + e.movementY * gain * 0.003,
        -0.15,
        0.84,
      );
      input.lastLook = performance.now();
    } else {
      const sensitivity = gain * (s.aim ? 0.00127 : 0.00224);
      s.yaw -= e.movementX * sensitivity;
      s.pitch = clamp(s.pitch + e.movementY * sensitivity, -0.68, 0.95);
    }
  };
}
export function metrics() {
  instruments(s, dash, car, fleet[selection][2], fleet[selection][0]);
  if (!perf.hidden)
    perf.textContent =
      quality.mode.toUpperCase() +
      "   " +
      quality.fps +
      " FPS   " +
      quality.ms +
      " ms   " +
      Math.round(quality.scale * 100) +
      "%   " +
      quality.draws +
      " draws";
}
