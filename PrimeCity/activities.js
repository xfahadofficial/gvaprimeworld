import { itinerary, advanceRoute, distance } from "./terrain/guidance.js";
import { hasWaypoint } from "./navigation.js";
import { recover } from "./damage.js";
import { chapters, storyJob, names } from "./story.js";
import { T, scene, keys, pressed } from "./core.js";
import {
  route,
  contract,
  jobs,
  heat,
  blocks,
  avenues,
  newCase,
} from "./dispatch.js";
import { state as s, respawn } from "./player.js";
import { weapons } from "./fleet.js";

const el = (id) => document.getElementById(id),
  phone = el("phone"),
  cards = el("offers");
const slot = "gva-prime-progress-v1";
let chapter = 0;
let done = [0, 0, 0],
  selected = 0,
  active,
  toast,
  clock = 0;
try {
  const data = JSON.parse(localStorage.getItem(slot));
  if (
    Number.isSafeInteger(data?.cash) &&
    data.cash >= 0 &&
    Array.isArray(data.done) &&
    data.done.length === jobs.length &&
    data.done.every(Number.isSafeInteger)
  ) {
    if (
      Number.isInteger(data.chapter) &&
      data.chapter >= 0 &&
      data.chapter <= chapters.length
    )
      chapter = data.chapter;
    done = data.done;
    s.cash = data.cash;
  }
} catch {}
function save() {
  try {
    localStorage.setItem(slot, JSON.stringify({ cash: s.cash, done, chapter }));
  } catch {
    toast("Storage unavailable. Progress stays in this session.");
  }
}
const money = (v) => "$" + v.toLocaleString("en-US");
function paintPreview(spec) {
  const ctx = el("preview").getContext("2d");
  ctx.fillStyle = "#152637";
  ctx.fillRect(0, 0, 600, 182);
  ctx.fillStyle = "#1f7080";
  ctx.fillRect(505, 0, 95, 182);
  ctx.save();
  if (spec.stops[0].x > 1000) {
    const xs = spec.stops.map((p) => p.x),
      zs = spec.stops.map((p) => p.z);
    const sx = 510 / Math.max(1, Math.max(...xs) - Math.min(...xs)),
      sz = 130 / Math.max(1, Math.max(...zs) - Math.min(...zs));
    const points = spec.stops.map((p) => [
      45 + (p.x - Math.min(...xs)) * sx,
      26 + (p.z - Math.min(...zs)) * sz,
    ]);
    ctx.beginPath();
    for (const pt of points) ctx.lineTo(...pt);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#63ffd7";
    ctx.stroke();
    points.forEach(([x, y], i) => {
      ctx.fillStyle = "#ffd394";
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#101627";
      ctx.textAlign = "center";
      ctx.font = "bold 17px Arial";
      ctx.fillText(String(i + 1), x, y + 6);
    });
    ctx.restore();
    return;
  }
  ctx.translate(391, 91);
  ctx.scale(0.89, 0.62);
  ctx.fillStyle = "#32495c";
  for (const x of blocks) ctx.fillRect(x - 8, -280, 16, 560);
  for (const z of avenues) ctx.fillRect(-500, z - 9, 625, 18);
  ctx.strokeStyle = "#71ffdd";
  ctx.lineWidth = 6;
  ctx.beginPath();
  spec.stops.forEach((g, i) => {
    if (!i) ctx.moveTo(g.x, g.z);
    else for (const q of route(spec.stops[i - 1], g)) ctx.lineTo(q.x, q.z);
  });
  ctx.stroke();
  for (const g of spec.stops) {
    ctx.fillStyle = "#fef1be";
    ctx.beginPath();
    ctx.ellipse(g.x, g.z, 9, 14, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}
function select(i) {
  selected = (i + cards.children.length) % cards.children.length;
  [...cards.children].forEach((b, j) =>
    b.classList.toggle("picked", j === selected),
  );
  const story = selected === 4;
  const spec =
    active?.spec ||
    (story ? chapters[chapter % chapters.length] : jobs[selected]);
  el("brief").textContent = active
    ? "Your route is paused. Cancel to switch jobs and forfeit this payout."
    : spec?.brief ||
      "Restock four magazines for your equipped weapon outside a pursuit.";
  el("confirm").textContent = active
    ? "Cancel job"
    : story
      ? chapter === chapters.length
        ? "Replay story"
        : "Start chapter"
      : spec
        ? "Accept job"
        : "Buy ammo";
  paintPreview(spec || { stops: [] });
}
function clear() {
  pressed.clear();
  for (const key in keys) keys[key] = false;
}
function close() {
  phone.hidden = true;
  clear();
}
function open() {
  clear();
  document.exitPointerLock();
  document.documentElement.classList.remove("clean");
  phone.hidden = false;
  el("balance").textContent = money(s.cash);
  cards.replaceChildren();
  const choices = active
    ? [active.spec]
    : [
        ...jobs,
        { title: "Ammo refill", kind: "Supply", pay: -100 },
        chapters[chapter % chapters.length],
      ];
  choices.forEach((job, i) => {
    const b = document.createElement("button");
    b.innerHTML =
      "<span><small>" +
      (active
        ? "IN PROGRESS"
        : job.kind.toUpperCase() + (done[i] ? "  ·  ✓ " + done[i] : "")) +
      "</small>" +
      job.title +
      "</span><b>" +
      (job.pay < 0 ? "−" : "+") +
      money(Math.abs(job.pay)) +
      "</b>";
    b.onclick = () => select(i);
    cards.append(b);
  });
  select(!active ? 4 : 0);
}
function confirm() {
  close();
  if (active) {
    active = null;
    toast("Job cancelled");
    return;
  }
  if (selected === jobs.length) {
    if (heat.stars || heat.delay) return toast("Wait for the patrol to clear");
    if (s.cash < 100) return toast("Insufficient funds");
    const cap = weapons[s.weapon][4] * 4;
    if (s.reserve >= cap) return toast("Reserve already full");
    s.reserve = cap;
    s.cash -= 100;
    toast("Ammo restocked");
    save();
    return;
  }
  if (selected === 4) {
    active = storyJob(chapter % chapters.length);
    toast(active.spec.kind);
    return;
  }
  active = contract(selected);
  toast(active.spec.title);
}
export function storyTitle() {
  return (
    (chapter === chapters.length ? "Replay · " : "") +
    chapters[chapter % chapters.length].title
  );
}
let campaign = false;
export function startMode(mode) {
  campaign = mode === "story";
  s.mode = mode;
  if (campaign) {
    active = storyJob(chapter % chapters.length);
    toast(active.spec.kind + " · " + active.spec.title);
  }
}
export function initPhone(notify, unavailable) {
  toast = notify;
  el("confirm").onclick = confirm;
  el("dismiss").onclick = close;
  window.addEventListener(
    "keydown",
    (e) => {
      if (phone.hidden) {
        if (
          e.repeat ||
          (["plane","rocket"].includes(s.ride?.kind) && e.code === "ArrowUp") ||
          !["KeyP", "ArrowUp"].includes(e.code) ||
          !window.ready ||
          unavailable() ||
          s.transitioning ||
          s.loading
        )
          return;
        open();
      } else if (e.code === "ArrowDown") select(selected + 1);
      else if (e.code === "ArrowUp") select(selected - 1);
      else if (!e.repeat) {
        if (e.code === "KeyP" || e.code === "Escape") close();
        else if (e.code === "Enter") confirm();
        else if (/^Digit[1-5]$/.test(e.code) && !active)
          select(+e.code.at(-1) - 1);
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
}
// Two shared unlit draws, independent of the shadow map and GLB count.
const mat = new T.MeshBasicMaterial({
  color: 0x68ffe1,
  side: T.DoubleSide,
  toneMapped: false,
});
const ring = new T.Mesh(new T.RingGeometry(0.94, 1, 48), mat);
ring.rotation.x = -Math.PI / 2;
const beacon = new T.Mesh(new T.OctahedronGeometry(0.46), mat);
ring.visible = beacon.visible = false;
scene.add(ring, beacon);
export function activityTick(dt, p, speed) {
  clock += dt;
  const hot = heat.stars || heat.delay;
  if (s.health <= 0) {
    const collision = s.downCause === "crash";
    const fine = Math.min(250, s.cash);
    recover(s);
    // A wreck is resolved where it happened. Preserve the occupied chassis,
    // current city, investigation and route. Arrest still sends you to booking.
    if (collision) {
      s.health = s.stamina = 100;
    } else {
      Object.assign(heat, newCase());
      active = null;
      respawn();
    }
    s.cash -= fine;
    toast(
      (collision ? "Roadside rescue" : "Busted") + "   ·   −" + money(fine),
    );
    save();
  } else if (active) {
    const result =
      !s.transitioning &&
      s.ride?.kind !== "plane" &&
      s.ride?.kind !== "boat" &&
      active.tick(dt, p, s.inside, speed, hot, s.lead, s.disabled);
    if (result === "alarm") {
      heat.report(p, 2, true);
      toast("Tracker tripped. Lose the patrol.");
    }
    if (result === "next" && active.story) toast("Objective complete");
    if (result === "next" && !active.story)
      toast(
        active.goal.mode === "park" && !s.inside
          ? "Parcel collected   ·   Find a car"
          : active.goal.label,
      );
    if (result === "expired") {
      toast("Time expired   ·   Retry on your phone");
      active = null;
    }
    if (result === "paid") {
      s.cash += active.spec.pay;
      if (active.story) chapter = active.id + 1;
      else done[active.id]++;
      toast(
        (active.story ? active.spec.ending : "Job complete") +
          "   +" +
          money(active.spec.pay),
      );
      active =
        campaign && active.story && chapter < chapters.length
          ? storyJob(chapter)
          : null;
      save();
    }
  }
  const goal = active?.goal;
  s.storyTarget = goal;

  ring.visible = beacon.visible = !!goal;
  if (goal) {
    const foot = goal.mode === "foot";
    ring.position.set(goal.x, foot ? 0.19 : 0.065, goal.z);
    ring.scale.setScalar(foot ? 2.5 : goal.mode === "park" ? 5.8 : 8);
    beacon.rotation.y = clock * 2;
    beacon.position.set(goal.x, 2.8 + 0.18 * Math.sin(clock * 3), goal.z);
  }
}
let missionPlan,
  missionGoal,
  lastReroute = 0;
let routeOrigin;
function objectiveRoute(p, goal) {
  const now = performance.now();
  let step = missionPlan && advanceRoute(missionPlan, p);
  if (
    missionGoal !== goal ||
    ((!step || (step.gap > 28 && distance(p,routeOrigin)>22)) && now - lastReroute > 2200)
  ) {
    missionGoal = goal;
    lastReroute = now;
    routeOrigin={x:p.x,z:p.z};
    missionPlan = itinerary(p, goal);
    step = missionPlan && advanceRoute(missionPlan, p);
  }
  if (!step || step.distanceLeft < 12)
    return { path: [p, goal], metres: distance(p, goal) };
  const path = [p, step.point];
  for (let i = missionPlan.index + 1; i < missionPlan.line.length; i++) {
    const point = missionPlan.line[i];
    path.push(point);
    if (distance(p, point) > 145) break;
  }
  return {
    path,
    metres: step.distanceLeft + step.gap,
    turn: step.action + " · " + Math.round(step.next) + " m",
  };
}
export function gps(ctx, p, speed) {
  const alert = el("alert");
  alert.hidden = !heat.stars && !heat.delay;
  if (!alert.hidden) {
    alert.textContent = heat.delay
      ? "WITNESS CALLING  ·  " + Math.ceil(heat.delay) + "s"
      : heat.seen
        ? s.arrest > 0
          ? "ARREST  ·  DRIVE OR RUN"
          : "PURSUIT  ·  BREAK SIGHT"
        : "SEARCHING  ·  " + Math.ceil(heat.left) + "s";
    alert.classList.toggle("danger", heat.seen);
    if (!heat.seen) {
      ctx.beginPath();
      ctx.arc(heat.last.x, heat.last.z, 28, 0, Math.PI * 2);
      ctx.fillStyle = "#ff557248";
      ctx.fill();
      ctx.strokeStyle = "#ff6d86";
      ctx.stroke();
    }
  }
  const line = el("dialogue");
  line.hidden = !active?.story;
  if (!line.hidden && line.textContent !== active.goal.line)
    line.textContent = active.goal.line;
  const panel = el("objective");
  panel.hidden = !active;
  if (!active) return;
  const g = active.goal,
    { path, metres, turn } = objectiveRoute(p, g);
  if (!hasWaypoint()) {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, p.z);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];

      ctx.lineTo(b.x, b.z);
    }
    ctx.strokeStyle = "#173449";
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = "#5bffe1";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#ffe4a1";
    ctx.beginPath();
    ctx.arc(g.x, g.z, 6, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#14202f";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  const next = path.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 10) || g;
  el("nav").style.transform =
    "rotate(" +
    (Math.atan2(next.x - p.x, p.z - next.z) + s.yaw - Math.PI / 2) +
    "rad)";
  el("job").textContent =
    active.spec.title +
    (active.story ? " · " + names[g.lead] + " " : "   ") +
    (active.step + 1) +
    "/" +
    active.spec.stops.length +
    (active.left === null ? "" : "   ·   " + Math.ceil(active.left) + "s");
  el("step").textContent =
    active.story && s.lead !== g.lead
      ? s.inside
        ? "Exit · Enter"
        : "Switch to " + names[g.lead] + " · K"
      : g.mode === "foot" && s.inside
        ? "Get out at the pickup"
        : g.mode !== "foot" && !s.inside
          ? "Enter a car"
          : g.mode === "park" && (heat.stars || heat.delay)
            ? "Lose the police"
            : g.mode === "park" && metres < 9 && speed > 5
              ? "Brake to finish"
              : g.label;
  el("meters").textContent =
    metres > 1000
      ? (metres / 1000).toFixed(1) + " km"
      : Math.round(metres) + " m";
  if (s.inside && turn && !hasWaypoint() && metres > 30 && s.lead === g.lead)
    el("step").textContent = turn;
}
