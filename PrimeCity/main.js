import { turnSteering } from "./rendering/column.js";
import { riderView } from "./rendering/rider.js";
import { holiday } from "./holidays.js";
import { roadUI, roadTick } from "./roadHud.js";
import { registerDoor, galleryCamera, towerStart } from "./terrain/gallery.js";
import { plasmaTrail } from "./rendering/plasma.js";
import "./music.js";
import { flightDeck } from "./rendering/flightDeck.js";
import { catalog, showCatalog, closeCatalog } from "./catalog.js";
import { prepareAerial, airView, flightMap } from "./rendering/aerial.js";
import { airportTick } from "./terrain/ports.js";
import { travelTick, boarding } from "./travel.js";
import { showDriver, hideDriver, cockpitHands } from "./player.js";
import { seatFor } from "./seats.js";
import { venues } from "./terrain/venues.js";
import { vapor } from "./rendering/vapor.js";
import { audioSetup, soundTick, quiet, announce } from "./soundscape.js";
import { interior, drawCabin } from "./rendering/cabin.js";
import { stationServices } from "./orbit.js";
import { metros, contains } from "./terrain/hubs.js";
import { loadMetros } from "./terrain/beach.js";
import { skipFrame } from "./dashboard.js";
import { hubs, chart } from "./terrain/hubs.js";
import { openWorld, rotateEarth } from "./terrain/international.js";
import {
  loadBeach,
  beachVisibility,
  districtLabel,
  regionStops,
  regionReady,
  drawBeach,
  beachStart,
} from "./terrain/beach.js";
import { loadEffects, cueEffects } from "./rendering/effects.js";
import { damageHUD } from "./damage.js";
import { initWorld, updateWorld, drawWorldMap } from "./terrain/expansion.js";
import { raceStart } from "./terrain/route.js";
import { navigation, drawPin, drawBends } from "./navigation.js";
import { bend } from "./terrain/atlas.js";
import { loadTerrain, stream } from "./terrain/stream.js";
import { stepWorld } from "./physics/world.js";
import {
  rides,
  gate,
  chaseRide,
  readyRides,
  visibility,
  rideHelp,
} from "./mobility.js";
import { createPipeline } from "./rendering/pipeline.js";
import {
  storyTitle,
  startMode,
  activityTick,
  initPhone,
  gps,
} from "./activities.js";
import { response } from "./response.js";
import { first, drawView, drawHandset } from "./firstPerson.js";
import { readyView } from "./player.js";
import { controls, blocked, input, metrics } from "./controls.js";
import { quality, measure } from "./quality.js";
import { collectionFrame, toggleCollection } from "./collection.js";
import { updateLots } from "./detail.js";
import {
  T,
  R,
  V,
  world,
  camera,
  scene,
  renderer,
  keys,
  pressed,
  damp,
  clamp,
  loaded,
} from "./core.js";
import {
  drive,
  syncCar,
  syncLamps,
  stageWest,
  car,
  body,
  dash as d,
  carReady,
  selectCar,
  selection,
} from "./drive.js";
import { cameraMap } from "./surveillance.js";
import { names } from "./story.js";
import { refresh } from "./pipeline/registry.js";
import { characterRoster } from "./people.js";
import {
  syncMuzzle,
  visitRide,
  wear,
  switchLead,
  partnerMap,
  walk,
  hero,
  state as s,
  heroReady,
  gunReady,
} from "./player.js";
import { city, extras, populate, actors } from "./city.js";
import { atmosphere } from "./weather.js";
import { details, streets, crossings } from "./streets.js";
import { fleet, weapons, lots } from "./fleet.js";
const el = (id) => document.getElementById(id),
  map = el("map").getContext("2d"),
  dial = el("dial").getContext("2d");
const garage = el("garage");
let busy = false,
  timer;
function toast(text) {
  el("toast").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => (el("toast").textContent = ""), 2200);
}
function toggle(section = "garage") {
  if (!window.ready || busy || s.tower) return;
  if (garage.hidden && s.ride)
    return toast("Stop and press Enter to exit first");
  if (garage.hidden && d.speed > 4)
    return toast("Stop the car to open your garage");
  if (!garage.hidden) document.activeElement?.blur();
  garage.hidden = !garage.hidden;
  if (!garage.hidden) {
    if (section === "garage") {
      showEntries();
      scanDrops();
    }
    document.exitPointerLock();
    document.documentElement.classList.remove("clean");
    showCatalog(section);
    el("list").childNodes.forEach((b, i) =>
      b.classList.toggle("active", selection === i),
    );
  } else closeCatalog();
  pressed.clear();
  for (const k in keys) keys[k] = false;
}
const destinations = Promise.all([readyRides.then(openWorld), regionReady]);
destinations.then(() => {
  for (const city of [
    {
      name: "Dubai",
      label: "Burj Khalifa",
      street: "Al Yamamah Street",
      start: { x: 30512.74, z: -23692.89, y: 0, yaw: 1.031143 },
    },
    {
      name: "Paris",
      label: "Eiffel Tower",
      street: "Quai Jacques Chirac",
      start: { x: 58760, z: -9510, y: 0, yaw: -0.86 },
    },
    ...metros,
    ...venues,
    ...regionStops,
  ]) {
    const b = document.createElement("button");
    b.textContent = city.name + " · " + city.label;
    b.className = "metro";
    catalog(b, {
      get place() {
        return city.start;
      },
      landmark: ["Burj Khalifa", "Tokyo Tower", "Eiffel Tower"].includes(
        city.label,
      )
        ? city.label
        : null,
    });
    registerDoor(city.label, city.start);
    b.onclick = () => {
      if (busy || s.wanted || s.transitioning || s.move || s.ride) {
        el("status").textContent = "Exit first and clear your wanted level";
        return;
      }
      const { x, z, yaw } = city.start;
      stageWest(city.start);
      const towerView = {
        "Eiffel Tower": [-1.23, -0.42],
        "Tokyo Tower": [1.79, -0.62],
        "Burj Khalifa": [yaw, -0.48],
      }[city.label];
      const portal = towerView && !s.inside ? towerStart(city.label) : null;
      const ahead = 0;
      if (!s.inside)
        visitRide({
          gate: portal
            ? portal.add(new V(0.6, 0, 0))
            : city.door
              ? new V(city.door.x + 0.6, 0.01, city.door.z)
              : new V(
                  x - ahead * Math.sin(yaw) - 1.8 * Math.cos(yaw) + 0.6,
                  0.01,
                  z - ahead * Math.cos(yaw) + 1.8 * Math.sin(yaw),
                ),
          yaw: portal ? 0 : (towerView?.[0] ?? yaw),
        });
      else s.yaw = yaw;
      if (!s.inside && towerView) s.pitch = portal ? -0.05 : towerView[1];
      toggle();
      announce("Welcome to " + city.name + ". " + city.label + ".");
      toast(city.name + "   /   " + city.street + "   ·   M Map");
    };
    el("rides").append(b);
  }
  for (const [name, x, z] of hubs) {
    const b = document.createElement("button");
    b.classList.add("terminal");
    b.textContent = name + " · Terminal";
    catalog(b, { place: { x, z: z - 89 } });
    b.onclick = () => {
      if (busy || s.wanted || s.transitioning || s.move || s.ride) {
        el("status").textContent = "Exit first and clear your wanted level";
        return;
      }
      stageWest({ x, y: 0, z: z - 89, yaw: 0 });
      if (!s.inside)
        visitRide({ gate: new V(x + 14.6, 0.01, z - 89), yaw: -Math.PI / 2 });
      else s.yaw = 0;
      toggle();
      toast(name + " · Airfield east / Docks west");
    };
    el("rides").append(b);
  }
  const race = document.createElement("button");
  race.textContent = "Pacific 01 · Highway race";
  race.onclick = () => {
    if (busy) return;
    if (s.wanted || s.transitioning || s.move || s.ride) {
      el("status").textContent =
        "Finish your action and clear the patrol first";
      return;
    }
    stream(raceStart);
    stageWest(raceStart);
    if (!s.inside)
      visitRide({ gate: new V(raceStart.x - 1.1, 0.01, raceStart.z), yaw: 0 });
    toggle();
    toast(
      s.inside
        ? "Drive north through the gate"
        : "Enter · Drive north through the gate",
    );
  };
  catalog(race, { place: raceStart });
  el("rides").append(race);
  const east = document.createElement("button");
  east.textContent = "South Beach · Ocean Dr";
  east.onclick = () => {
    if (busy || s.wanted || s.transitioning || s.move || s.ride) {
      el("status").textContent =
        "Finish your action and clear the patrol first";
      return;
    }
    stageWest(beachStart);
    if (!s.inside)
      visitRide({
        gate: new V(beachStart.x - 1.15, 0.01, beachStart.z),
        yaw: beachStart.yaw,
      });
    else s.yaw = beachStart.yaw;
    toggle();
    toast("South Beach  ·  Ocean Dr  /  M Map");
  };
  catalog(east, { place: beachStart });
  el("rides").append(east);
  const west = document.createElement("button");
  west.textContent = "Sierra West · hill run";
  west.onclick = () => {
    if (busy) return;
    if (s.wanted || s.transitioning || s.move || s.ride) {
      el("status").textContent =
        "Finish your action and clear the patrol first";
      return;
    }
    stream(new V(-294, 0, 0));
    stageWest();
    if (!s.inside)
      visitRide({ gate: new V(-293.4, 0.01, 1.78), yaw: Math.PI / 2 });
    toggle();
    toast(
      s.inside ? "Follow the dirt trail west" : "Press Enter · Sierra West",
    );
  };
  catalog(west, { place: { x: -294, z: 0 } });
  el("rides").append(west);
  for (const r of rides) {
    const button = document.createElement("button");
    button.textContent = r.space ? r.name + " · Space Shuttle" : r.name;
    catalog(button, { ride: r });
    button.onclick = () => {
      if (busy) return;
      try {
        visitRide(r);
        toggle();
        toast("Press Enter · " + r.name);
      } catch (err) {
        el("status").textContent = err.message;
      }
    };
    if (r.kind === "bike") {
      const garageBike = button.cloneNode(true);
      catalog(garageBike, { ride: r });
      garageBike.onclick = button.onclick;
      el("bikes").append(garageBike);
    }
    if (r.space) el("rides").prepend(button);
    else el("rides").append(button);
  }
});
let roster = [];
function showEntries(characters = roster) {
  roster = characters;
  const cast = el("cast");
  cast.replaceChildren();
  for (const entry of characterRoster(characters)) {
    const b = document.createElement("button");
    b.classList.toggle("active", entry.file === s.appearance);
    b.textContent =
      entry.name +
      (entry.error
        ? " · fallback"
        : entry.clips?.length
          ? " · " + entry.clips.length + " clips"
          : "");
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      el("status").textContent = "Fitting " + entry.name;
      try {
        const result = await wear(entry);
        busy = false;
        toggle();
        toast(entry.name + " · " + result);
      } catch (err) {
        busy = false;
        el("status").textContent = err.message;
      }
    };
    catalog(b, { person: entry });
    cast.append(b);
  }
  el("list").replaceChildren();
  let listed = 0;
  for (const [i, [name]] of fleet.entries()) {
    const btn = document.createElement("button");
    btn.textContent =
      String(fleet[i].unlisted ? 0 : ++listed).padStart(2, "0") +
      "    /    " +
      name;
    btn.hidden = !!fleet[i].unlisted;
    btn.classList.toggle("active", i === selection);
    if (fleet[i][5]?.error) btn.textContent += " · fallback";
    btn.onclick = async () => {
      if (busy) return;
      busy = true;
      el("status").textContent = "Loading " + name + "…";
      try {
        const report =
          i !== selection || fleet[i][5] ? await selectCar(i) : null;
        busy = false;
        toggle();
        toast(report || name);
      } catch (e) {
        busy = false;
        console.error(e);
        el("status").textContent =
          "Unable to load " + name + " — check the GLB path";
      }
    };
    catalog(btn, { car: i });
    el("list").append(btn);
  }
}
function scanDrops() {
  if (!busy)
    refresh(fleet, (entries) => {
      showEntries(entries);
      if (!garage.hidden && garage.dataset.section === "garage")
        el("catalogSearch").dispatchEvent(new Event("input"));
    }).catch((err) => {
      el("status").textContent = err.message;
    });
}
showEntries();
scanDrops();
setInterval(() => {
  if (!document.hidden && (!s.inside || !garage.hidden)) scanDrops();
}, 4000);
el("back").onclick = () => toggle();
window.addEventListener("keydown", (e) => {
  if (
    garage.hidden &&
    el("collection").hidden &&
    !blocked() &&
    e.code === "Enter"
  )
    e.preventDefault();
  if (e.repeat || blocked()) return;
  if (!garage.hidden && e.target === el("catalogSearch") && e.code !== "Escape")
    return;
  if (!el("collection").hidden) {
    if (e.code === "KeyB" || e.code === "Escape") toggleCollection();
    return;
  }
  if (e.code === "KeyB" && window.ready) {
    if (!garage.hidden) toggle();
    if (!garage.hidden) return;
    if (d.speed > 4) return toast("Stop to browse models");
    toggleCollection();
    return;
  }
  if (["KeyG", "KeyL"].includes(e.code)) {
    const section = e.code === "KeyL" ? "locations" : "garage";
    if (!garage.hidden && garage.dataset.section !== section) {
      toggle();
      if (!garage.hidden) return;
    }
    toggle(section);
  } else if (e.code === "Escape" && !garage.hidden) toggle();
  if (e.code === "F6" && garage.hidden)
    document.documentElement.classList.toggle("clean");
});

controls(toast);
audioSetup();
initPhone(toast, () => blocked() || !garage.hidden || !el("collection").hidden);
const y = new V(0, 1, 0),
  cameraArm = new V();
let lastView = -1,
  behind = false,
  crouch = 0,
  bob = 0;
function follow(dt, p) {
  const look = !!keys.KeyC;
  s.lookingBack = look;
  const fps = first(s);
  if (!s.inside) hero.visible = !fps;
  const pivot = p.clone();
  if (s.ride) {
    if (performance.now() - input.lastLook > 920) {
      input.orbit = damp(input.orbit, 0, 5, dt);
      input.elevation = damp(input.elevation, 0, 5, dt);
    }
    chaseRide(s.ride, p, input, look, pivot);
  } else if (s.inside) {
    const front = new V(0, 0, -1).applyQuaternion(car.quaternion);
    s.yaw = Math.atan2(-front.x, -front.z);
    const view = look ? 0 : s.view;
    if (performance.now() - input.lastLook > 750 && d.speed > 5 && !keys.aim) {
      input.orbit = damp(input.orbit, 0, 4, dt);
      input.elevation = damp(input.elevation, 0, 4, dt);
    }
    const offset = [
      [0, 1.72, 5.63],
      [0, 3.35, 8.58],
      [0, 0.76, -1.23],
      [-0.32, 0.73, -0.16],
    ][view];
    const goal = new V(...offset);
    if (view < 2) {
      // Dampen the arm relative to the car so lag never increases with speed.
      // Keep the horizon level over bumps and look partway into a slide.
      const speed = clamp(d.speed / 175, 0, 1);
      goal.z += 0.67 * speed;
      goal.y += speed * 0.28;
      const v = body.linvel();
      const driftAngle = clamp(Math.atan2(-v.x, -v.z) - s.yaw, -8, 8);
      const yawCorrection =
        d.reverse || d.speed < 12
          ? 0
          : clamp(Math.sin(driftAngle), -0.52, 0.52) * 0.46;
      goal.applyEuler(
        new T.Euler(
          look ? 0 : -input.elevation,
          look ? s.yaw + Math.PI : s.yaw + input.orbit + yawCorrection,
          0,
          "YXZ",
        ),
      );
      cameraArm.lerp(
        goal,
        lastView !== view || behind !== look ? 1 : 1 - Math.exp(-dt * 12),
      );
    } else cameraArm.copy(goal.applyQuaternion(car.quaternion));
    camera.position.copy(p).add(cameraArm);
    const lead = look
      ? -0.9
      : view >= 2
        ? 9
        : 4.9 * Math.max(0, 1 - Math.abs(input.orbit));
    camera.lookAt(
      p.clone().addScaledVector(front, lead).addScaledVector(y, 0.5),
    );
    pivot.y += 0.42;
    lastView = view;
  } else {
    lastView = -1;
    input.orbit = input.elevation = 0;
    input.focus = damp(input.focus, s.aim && !look ? 1 : 0, 19, dt);
    crouch = damp(crouch, s.cover || s.stealth ? 1 : 0, 12, dt);
    const focus = input.focus;
    s.zoom = Math.max(0, (s.zoom || 0) - dt);
    const distance =
      [3.22, 4.64, 2.28, 3.22][s.distance] +
      2.45 * Math.sin((Math.PI * s.zoom) / 0.62);
    bob += dt * s.speed * 2.28;
    camera.rotation.set(
      -s.pitch + s.kick * 0.095,
      s.yaw + (look ? Math.PI : 0),
      0,
      "YXZ",
    );
    pivot.y += (s.swimming ? 2.35 : 1.39) - 0.19 * crouch;
    if (fps) {
      pivot.y =
        p.y +
        1.665 -
        0.217 * crouch -
        0.078 * s.land +
        Math.sin(bob * 2) * Math.min(s.speed * 0.0027, 0.015) * (1 - focus);
      camera.position.copy(pivot);
    } else
      camera.position
        .set(
          (0.77 - 0.22 * focus) * s.shoulder * Math.min(1, camera.aspect),
          0.18 * focus,
          distance + (1.19 - distance) * focus,
        )
        .applyQuaternion(camera.quaternion)
        .add(pivot);
  }
  behind = look;
  const arm = camera.position.clone().sub(pivot);
  const hit =
    !fps &&
    world.castRay(
      new R.Ray(pivot, arm.clone().normalize()),
      arm.length(),
      true,
      R.QueryFilterFlags.ONLY_FIXED,
    );
  if (!fps && hit)
    camera.position
      .copy(pivot)
      .addScaledVector(
        arm.normalize(),
        Math.max(0.17, hit.timeOfImpact - 0.18),
      );
  if (s.swimming && !s.inside)
    camera.position.y = Math.max(-0.62, camera.position.y);
  camera.fov = damp(
    camera.fov,
    s.inside
      ? 62 + Math.min(16, (s.ride?.speed ?? d.speed) * 0.083)
      : fps
        ? 75 - 25 * input.focus
        : 61 - 18 * input.focus,
    9,
    dt,
  );
  airView(s.tower ? { glide: true } : s.ride, camera, p);
  camera.updateProjectionMatrix();
  visibility(p, s);
  atmosphere(p, s.ride);
  beachVisibility(p);
  stream(p);
  details(p);
  car.visible =
    car.position.distanceToSquared(p) < [54, 76, 100, 150][quality.level] ** 2;
  updateLots(lots, p);
}
const arrow = new Path2D("M130 109L145 148L130 141L115 148Z");
let lastHint, lastStats;
let lastSecond = -1;
function hud(p, d) {
  const second = Math.floor(Date.now() / 1000);
  if (second !== lastSecond) {
    lastSecond = second;
    const local = new Date();
    el("localTime").textContent = [
      local.getHours(),
      local.getMinutes(),
      local.getSeconds(),
    ]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  }
  roadUI();
  damageHUD(s);
  const hint = s.tower
    ? s.tower === "lobby"
      ? "Enter · Take lift   /   Backspace · Exit"
      : "Mouse or arrow keys · Look around"
    : s.swimming && !s.inside
      ? "WASD   Swim    ·    Space   Climb out"
      : s.ride
        ? rideHelp(s.ride)
        : s.nearRide
          ? "<kbd>Enter</kbd> Take control · " + s.nearRide.name
          : s.terminal && !s.inside
            ? "<kbd>I</kbd> Camera " +
              (s.terminal.id + 1) +
              (s.terminal.offline
                ? " · Offline " + Math.ceil(s.terminal.offline) + "s"
                : " · Disable")
            : s.talk && !s.inside && !s.move && !s.aim
              ? "<kbd>H</kbd> Greet <kbd>N</kbd> Taunt"
              : first(s)
                ? ""
                : s.move
                  ? s.move.toUpperCase()
                  : s.inside
                    ? d.speed < 4
                      ? "<kbd>V</kbd> Camera <kbd>G</kbd> Garage <kbd>L</kbd> Locations <kbd>Enter</kbd> Exit"
                      : ""
                    : s.near
                      ? "<kbd>Enter</kbd> Drive " +
                        fleet[s.nearCar][0] +
                        " <kbd>G</kbd> Garage <kbd>L</kbd> Locations <kbd>B</kbd> Models <kbd>F1</kbd> Controls"
                      : !document.pointerLockElement
                        ? "Click to look around &nbsp; · &nbsp; Tab Weapons &nbsp; · &nbsp; G Garage · L Locations"
                        : "";
  const wanted = Math.ceil(s.wanted);
  const stats =
    (s.inside
      ? "<small>" +
        (s.ride?.name || fleet[selection][0])
          .toUpperCase()
          .replaceAll("<", "&lt;") +
        "</small>"
      : "$" +
        s.cash.toLocaleString("en-US") +
        "<br><small>" +
        (s.unarmed ? "UNARMED" : weapons[s.weapon][0].toUpperCase()) +
        "</small> &nbsp; <b>" +
        (s.unarmed ? "" : s.loading ? "RELOAD" : s.ammo) +
        "</b>" +
        (s.unarmed ? "" : " / " + s.reserve)) +
    (wanted
      ? '<br><span style="color:#ffd469">' +
        "★".repeat(wanted) +
        "</span>" +
        "☆".repeat(6 - wanted)
      : "");
  if (hint !== lastHint) {
    el("hint").innerHTML = hint;
    lastHint = hint;
  }
  if (stats !== lastStats) {
    el("stats").innerHTML = stats;
    lastStats = stats;
  }
  el("dot").hidden =
    s.inside ||
    !!s.move ||
    s.lookingBack ||
    !(first(s) || s.aim || keys.fire || s.hit);
  el("dot").textContent = s.hit ? "×" : "+";
  el("dot").style.color = s.hit ? "#ff655b" : "#fff";
  el("vitals").style.setProperty("--health", s.health * 0.53 + "%");
  el("vitals").style.setProperty("--energy", 55 + s.stamina * 0.45 + "%");
  el("mode").textContent =
    (s.inside
      ? ""
      : (first(s) ? "FIRST PERSON   " : "") +
        (s.cover
          ? "COVER"
          : s.stealth
            ? "STEALTH"
            : s.unarmed
              ? "UNARMED"
              : first(s)
                ? "·   Z   THIRD PERSON"
                : "Y   GESTURES  ·  Z   POV")) +
    (s.inside ? "P   PHONE" : "  ·  P   PHONE");
  el("crew").textContent =
    names[s.lead].toUpperCase() +
    (s.inside ? "" : "  ·  K   SWITCH") +
    (s.camera ? "   /   CCTV " + (s.camera.id + 1) : "");
  el("crew").classList.toggle("record", !!s.camera);
  const hub = hubs.find(
    ([, x, z]) => Math.abs(p.x - x) < 470 && Math.abs(p.z - z) < 550,
  );
  const metro = metros.find((c) => contains(c, p.x, p.z));
  el("place").textContent = metro
    ? metro.name + " · " + districtLabel(metro, p)
    : hub
      ? hub[0] +
        (p.y > 500
          ? " Orbit"
          : p.x < hub[1] - 355
            ? " Marina"
            : p.x > hub[1] + 40
              ? " Airport"
              : "")
      : p.x > 3500
        ? "World Crossing"
        : p.x >= 800
          ? "South Beach"
          : p.x > 125 && Math.abs(p.z + 216) < 15
            ? "Bay Crossing"
            : p.x > 155 && p.z > 330
              ? "Port 07"
              : p.x > 178 && Math.abs(p.z) < 230
                ? "Prime Airport"
                : Math.abs(p.z) > 610 || Math.abs(p.x + 820) < 16
                  ? "Pacific 01"
                  : p.x < -320
                    ? "Sierra West"
                    : p.x > 84
                      ? "Marina Bay"
                      : p.x < -52
                        ? "West Point"
                        : "Ocean Drive";
  if (s.ride?.kind === "plane") {
    flightMap(map, s.ride);
    el("directions").hidden = true;
  } else {
    map.fillStyle = "#50505b";
    map.fillRect(0, 0, 260, 260);
    map.save();
    map.translate(130, 130);
    map.rotate(s.yaw);
    map.scale(1.17, 1.17);
    map.translate(-p.x, -p.z);
    if (p.x < -100) {
      map.strokeStyle = "#ad916e";
      map.lineWidth = 11;
      map.beginPath();
      map.moveTo(-216, 0);
      for (let x = -320; x >= -1008; x -= 8) map.lineTo(x, bend(x));
      map.stroke();
    }
    map.fillStyle = "#28778d";
    map.fillRect(125, -47000, 108000, 51000);
    drawBeach(map, p);
    chart(map);
    drawBends(map);
    for (const [color, width] of [
      ["#252937", 22],
      ["#a9a4a2", 16],
    ]) {
      map.fillStyle = color;
      for (const n of streets) map.fillRect(n - width / 2, -221, width, 442);
      for (const n of crossings) map.fillRect(-222, n - width / 2, 336, width);
    }
    drawWorldMap(map);
    function mark(point, color, r) {
      if (Math.abs(point.x - p.x) > 120 || Math.abs(point.z - p.z) > 120)
        return;
      map.beginPath();
      map.arc(point.x, point.z, r, 0, 6.284);
      map.fillStyle = color;
      map.fill();
      map.strokeStyle = "#171a26";
      map.stroke();
    }
    for (const r of rides) if (r !== s.ride) mark(gate(r), "#8aeeff", 4);
    map.fillStyle = "#9395aa";
    map.fillRect(181, -200, 26, 400);
    cameraMap(map, p, s);
    partnerMap(map);
    gps(map, p, d.speed);
    for (const { m, type, siren } of actors)
      if (type !== "npc")
        mark(
          m.position,
          type === "traffic" && !siren ? "#f4f4ff" : "#ff3768",
          type === "traffic" ? 2.6 : 4,
        );
    for (const { m } of lots) mark(m.position, "#70ffe5", 3.75);
    if (!s.inside) mark(car.position, "#ffbf56", 5);
    drawPin(map, p);
    map.restore();
  }
  map.fillStyle = "#fbfbff";
  map.strokeStyle = "#141929";
  map.lineWidth = 3;

  map.fill(arrow);
  map.stroke(arrow);
  map.lineWidth = 1;
  dial.clearRect(0, 0, 265, 198);
  if (!s.inside) return;
  const flight = s.ride?.kind === "rocket" ? s.ride : null;
  for (const [layer, ratio] of [
    1,
    flight
      ? flight.escapeRatio
      : s.ride?.kind === "plane"
        ? Math.min(1, d.speed / 1200)
        : d.rpm / 8200,
  ].entries()) {
    dial.strokeStyle =
      layer === 0 ? "#161322aa" : d.rpm > 7100 ? "#ff4070" : "#68ffdc";
    dial.lineWidth = 6;
    dial.beginPath();
    dial.arc(132, 126, 108, Math.PI * 0.87, Math.PI * (0.87 + 1.26 * ratio));
    dial.stroke();
  }
  dial.textAlign = "center";
  dial.fillStyle = "white";
  dial.font = "italic bold 78px Arial";
  dial.shadowColor = "#0a0c19";
  dial.shadowBlur = 8;
  dial.fillText(
    flight?.glide
      ? Math.round(flight.speed)
      : flight
        ? flight.kmps.toFixed(2)
        : Math.round(d.speed),
    132,
    119,
  );
  dial.font = "bold 16px Arial";
  dial.fillText(
    flight
      ? (flight.glide ? "KM/H   " : "KM/S   ") + flight.flight
      : s.ride?.kind === "plane"
        ? "KM/H  ·  HDG " +
          ((Math.round((-d.yaw * 180) / Math.PI) + 360) % 360) +
          "°"
        : "KM/H     " + (d.manual ? "M" : "A") + (d.reverse ? "R" : d.gear),
    132,
    148,
  );
  dial.fillText(
    flight
      ? flight.glide
        ? Math.round(flight.alt) + " M"
        : Math.round(flight.altKm) + " KM"
      : s.ride?.kind === "plane"
        ? Math.round(d.alt) + " M ALT"
        : Math.round(d.rpm) + " RPM",
    132,
    173,
  );
}
const renderWorld = createPipeline(renderer);
let lastHud = 0;
const lastCar = new V(),
  lastHero = new V(),
  lastQuat = new T.Quaternion(),
  currentHero = new V();
let previousRide;
const prevRidePos = new V(),
  prevRideQuat = new T.Quaternion(),
  ridePos = new V(),
  rideQuat = new T.Quaternion();
let last = 0,
  acc = 0;
let phoneLayout = "";
let waitingForMode = false;
function frame(now) {
  if (waitingForMode) return;
  if (boarding.open) {
    quiet();
    last = now;
    return;
  }
  if (window.ready && !el("phone").hidden) {
    quiet();
    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const clock = document.querySelector("#signal time");
    if (clock.textContent !== time) clock.textContent = time;
    const rect = el("phone").getBoundingClientRect(),
      layout = [innerWidth, innerHeight, rect.height].join();
    if (phoneLayout !== layout) {
      phoneLayout = layout;
      if (!s.inside) {
        hero.visible = false;
        camera.position.copy(hero.position);
        camera.position.y += 1.59;
        camera.rotation.set(-0.12, s.yaw, 0, "YXZ");
      }
      renderWorld(scene, camera);
      drawHandset(rect);
    }
    last = now;
    pressed.clear();
    return;
  }
  phoneLayout = "";

  if (skipFrame(now)) return;
  const dt = Math.min(1 / 15, Math.max(0, (now - last) / 1000));

  const elapsed = now - last;
  last = now;
  if (
    !el("atlas").hidden ||
    !garage.hidden ||
    collectionFrame() ||
    blocked() ||
    window.landscapeBlocked ||
    document.hidden
  ) {
    quiet();
    pressed.clear();
    return;
  }
  measure(renderer, elapsed);
  renderer.info.reset();

  // Bound catch-up after a long GC or window restore.
  acc = Math.min(acc + dt, 4 / 60);
  while (acc >= 1 / 60) {
    lastCar.copy(car.position);
    lastQuat.copy(car.quaternion);
    lastHero.copy(hero.position);
    previousRide = s.ride;
    if (previousRide) {
      prevRidePos.copy(previousRide.root.position);
      prevRideQuat.copy(previousRide.root.quaternion);
    }
    if (!s.tower) switchLead(1 / 60, toast);
    if (["traffic", "bike"].includes(s.ride?.kind) && pressed.has("KeyX"))
      s.ride.engineOff = !s.ride.engineOff;
    walk(1 / 60, toast);
    drive(s.inside && !s.ride, 1 / 60);
    roadTick(s, d, 1 / 60);
    const target =
      s.ride?.root.position || (s.inside ? car.position : hero.position);
    response(1 / 60, target, s, actors, toast);
    stationServices(s, hero.position, toast);
    travelTick(s, hero.position, toast, visitRide);
    activityTick(1 / 60, target, s.ride?.speed ?? d.speed);
    populate(
      s.ride?.root.position || (s.inside ? car.position : hero.position),
      s.wanted,
      1 / 60,
      s.inside,
      s.ride || null,
      fleet[selection][2],
    );
    stepWorld(1 / 60, actors, lots, rides, s.ride, s, body);
    updateWorld(1 / 60, target, s, toast);
    syncCar();
    s.ride?.dynamics.sync();
    world.step();
    car.position.copy(body.translation());
    car.quaternion.copy(body.rotation());
    pressed.clear();
    acc -= 1 / 60;
  }

  // Interpolate presentation only. Both worlds keep exact fixed-step state.
  const blend = clamp(acc * 60, 0, 1);
  currentHero.copy(hero.position);
  if (lastCar.distanceToSquared(car.position) < 16) {
    car.position.lerp(lastCar, 1 - blend);
    car.quaternion.slerp(lastQuat, 1 - blend);
  }
  if (lastHero.distanceToSquared(hero.position) < 1)
    hero.position.lerp(lastHero, 1 - blend);
  const p = s.ride?.root.position || (s.inside ? car.position : hero.position);
  const mount = s.ride?.root;
  if (mount) {
    ridePos.copy(mount.position);
    rideQuat.copy(mount.quaternion);
    if (
      s.ride === previousRide &&
      ridePos.distanceToSquared(prevRidePos) < 16
    ) {
      mount.position.lerp(prevRidePos, 1 - blend);
      mount.quaternion.slerp(prevRideQuat, 1 - blend);
    }
    if (s.ride.kind === "bike") {
      hero.position.copy(mount.position);
      hero.quaternion.copy(mount.quaternion);
    }
  }
  follow(dt, p);
  if (s.tower) {
    hero.visible = false;
    galleryCamera(s, p);
  }
  syncLamps(s.ride);
  syncMuzzle();
  if (now - lastHud > 48 || !window.ready) {
    hud(p, s.ride || d);
    metrics();
    lastHud = now;
  }
  holiday(dt, p, s);
  soundTick(s, d);
  plasmaTrail(s.ride, dt);
  vapor(dt, s, d, car, fleet[selection][2]);
  cueEffects(dt, s, car, d, keys, camera);
  airportTick(dt, p, rides);
  rotateEarth(dt, p, s.ride);
  const shuttleCab = !!s.ride?.space && s.ride.view === 2;
  document.body.classList.toggle("shuttleCab", shuttleCab);
  const helmet = riderView(s.ride, keys.KeyC);
  const cab = interior(s, keys),
    exterior = mount || car;
  document.body.classList.toggle("inCab", cab);
  const nativeCab =
    cab && (!s.ride || (s.ride.kind === "traffic" && s.ride.supercar));
  if (s.inside && (!s.ride || s.ride.kind === "traffic")) turnSteering(exterior, s.ride || d);
  if (cab) {
    exterior.visible = nativeCab;
    camera.quaternion.copy(exterior.quaternion);
    camera.rotateX(
      nativeCab ? -0.09 : s.ride?.kind === "plane" ? -0.145 : -0.055,
    );
    if (nativeCab) {
      camera.fov = 76;
      camera.updateProjectionMatrix();
    }
    const [x, y, z, scale] = seatFor(s.ride, fleet[selection][0]);
    camera.position
      .copy(p)
      .add(
        new V(
          x,
          y + (nativeCab ? 1.2 : 1.41) * scale,
          z + (nativeCab ? -0.04 : -0.13),
        ).applyQuaternion(exterior.quaternion),
      );
  }
  const seated =
    s.inside &&
    !cab &&
    !shuttleCab &&
    !s.transitioning &&
    s.ride?.kind !== "bike";
  if (shuttleCab) exterior.visible = false;
  if (seated)
    showDriver(
      exterior,
      seatFor(s.ride, fleet[selection][0]),
      s.ride?.turn ?? d.steer * 1.5,
      dt,
    );
  renderWorld(
    scene,
    camera,
    s.inside && s.ride?.kind !== "rocket" ? (s.ride?.speed ?? d.speed) : 0,
  );
  if (seated) hideDriver();
  if (shuttleCab) {
    exterior.visible = true;
    flightDeck(s.ride);
  } else if (cab) drawCabin(s.ride || d, cockpitHands(), nativeCab);
  else if (!helmet && !s.tower) drawView(dt, s);
  if (cab) exterior.visible = true;
  if (mount) {
    mount.position.copy(ridePos);
    mount.quaternion.copy(rideQuat);
  }
  car.position.copy(body.translation());
  car.quaternion.copy(body.rotation());
  hero.position.copy(currentHero);
  if (!window.ready) {
    loading(100, "Welcome to Prime World");
    waitingForMode = true;
    window.showModes(storyTitle(), (mode) => {
      waitingForMode = false;
      pressed.clear();
      for (const k of Object.keys(keys)) keys[k] = false;
      last = performance.now();
      window.ready = true;
      startMode(mode);
    });
  }
}
// File totals grow as glTF discovers textures. Reserve the final 25% for
// physics, city batches, shaders and the first frame.
let progress = 2;
function loading(value, label) {
  if (window.ready) return;
  progress = Math.max(progress, Math.min(100, Math.floor(value)));
  el("bar").value = progress;
  el("intro").style.setProperty("--done", progress + "%");
  el("message").textContent = label + " (" + progress + "%)";
  document
    .querySelectorAll("#steps span")
    .forEach((node, i) =>
      node.classList.toggle("complete", progress >= [5, 75, 100][i]),
    );
}
T.DefaultLoadingManager.onProgress = (_, done, total) => {
  if (progress < 75)
    loading(
      5 + (44 * loaded.size) / 34 + (25 * done) / Math.max(total, 1),
      "Connecting to Prime World… Loading world assets",
    );
};
loading(5, "Connecting to Prime World… Loading world assets");
try {
  await Promise.all([
    heroReady,
    readyView,
    gunReady,
    carReady,
    destinations,
    loadTerrain(),
    city(),
  ]);
  loading(75, "Building roads and neighbourhoods");
  await loadBeach();
  await loadMetros(loading);
  await prepareAerial();
  loading(87, "Preparing vehicles");
  await extras();
  loading(94, "Initializing world");
  initWorld(actors);
  await loadEffects(renderer);
  navigation(
    () => s.ride?.root.position || (s.inside ? car.position : hero.position),
    s,
    actors,
  );
  loading(98, "Preparing first frame");
  last = performance.now();
  renderer.setAnimationLoop(frame);
} catch (e) {
  console.error(e);
  el("message").textContent = "Loading failed — " + e.message;
}
