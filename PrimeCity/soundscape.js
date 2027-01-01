// Synthesized engine orders and filtered air pressure follow live vehicle data.
// Speak the current mission text through the device's installed speech engine.
let ctx,
  bus,
  wind,
  engine,
  second,
  exhaust,
  intake,
  signals = [],
  siren,
  tires,
  thrust,
  noise,
  voiceLine = "",
  lastShot = 0,
  oldBoost = false,
  lastFlight = new WeakMap(),
  oldWanted = 0,
  oldImpact = 0;
const el = (id) => document.getElementById(id);
export function audioSetup() {
  el("effectsLevel").value = localStorage.getItem("prime.fx") ?? 55;
  el("narrate").checked = localStorage.getItem("prime.voice") !== "off";
  el("effectsLevel").oninput = (e) =>
    localStorage.setItem("prime.fx", e.target.value);
  el("narrate").onchange = (e) => {
    localStorage.setItem("prime.voice", e.target.checked ? "on" : "off");
    if (!e.target.checked) window.speechSynthesis?.cancel();
    else announce("Radio check. Tracks clear.");
  };
  function start() {
    // Capture the loading-screen Enter / tap before overlays consume it.
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx = new Audio();
      } catch {
        return;
      }
      bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const a = noise.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      engine = layer("triangle");
      second = layer("sawtooth");
      exhaust = layer("triangle");
      intake = layer("noise");
      signals = [layer("triangle"), layer("triangle")];
      wind = layer("noise");
      siren = layer("sine");
      tires = layer("noise");
      thrust = layer("noise");
      announce("Welcome to Prime World.");
    }
    if (ctx.state === "suspended" || ctx.state === "interrupted")
      ctx.resume().catch(() => {});
  }
  for (const event of [
    "pointerdown",
    "pointerup",
    "touchend",
    "keydown",
    "click",
  ])
    addEventListener(event, start, { capture: true, passive: true });
  addEventListener("blur", quiet);
}
export function horn(on) {
  signals.forEach((layer, i) => layer(i ? 478 : 385, on ? 0.105 : 0, 2300));
}
function layer(kind) {
  const hiss = kind === "noise",
    src = hiss ? ctx.createBufferSource() : ctx.createOscillator();
  if (hiss) {
    src.buffer = noise;
    src.loop = true;
  } else src.type = kind;
  const filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  gain.gain.value = 0;
  filter.type = hiss ? "bandpass" : "lowpass";
  src.connect(filter).connect(gain).connect(bus);
  src.start();
  return (hz, amp, cutoff) => {
    const t = ctx.currentTime;
    if (!hiss) src.frequency.setTargetAtTime(hz, t, 0.043);
    filter.frequency.setTargetAtTime(cutoff || hz, t, 0.055);
    gain.gain.setTargetAtTime(amp, t, 0.05);
  };
}
function burst(freq, duration, amp, delay = 0) {
  const t = ctx.currentTime + delay,
    src = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  src.buffer = noise;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(90, t + duration);
  g.gain.setValueAtTime(amp, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  src.connect(f).connect(g).connect(bus);
  src.start(t);
  src.stop(t + duration + 0.01);
}
export function announce(text) {
  if (!ctx || !el("narrate").checked || !window.speechSynthesis || !text)
    return;
  const msg = new SpeechSynthesisUtterance(text);
  msg.lang = "en-US";
  msg.rate = 1.02;
  msg.volume = 0.77;
  const voice = speechSynthesis
    .getVoices()
    .find((v) => v.localService && v.lang.startsWith("en"));
  if (voice) msg.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(msg);
}
export function quiet() {
  horn(false);
  if (bus) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
}
// Keep a midrange firing order audible on phone speakers. Pedal pressure
// opens the intake independently of road speed and engine pitch.
export function engineMix(r) {
  const load = Math.min(1, Math.abs(r.throttle || 0));
  const rev = Math.max(900 + load * 850, r.rpm || 900) / 60;
  const name = r.tune?.name || r.name || "";
  // Four-stroke firing frequency plus exhaust harmonics and intake noise.
  const cylinders =
    r.kind === "bike"
      ? /Bajaj/.test(name)
        ? 1
        : 4
      : /Huayra|Spano/.test(name)
        ? 12
        : /BMW|Onyx|Audi R26|Red Bull/.test(name)
          ? 6
          : /Civic|Corolla/.test(name)
            ? 4
            : /Ferrari|McLaren|Ford|Shelby|SLR/.test(name)
              ? 8
              : 4;
  const order =
    rev * (r.kind === "boat" ? 1.5 : r.kind === "plane" ? 3 : cylinders / 2);
  const tone = /Corolla/.test(name)
    ? 0.68
    : /Civic|Ninja|GSX/.test(name)
      ? 1.24
      : 1;
  return {
    tone,
    order,
    load,
    cutoff: Math.min(4100, (440 + order * 2.3 + load * 1670) * tone),
    level: 0.124 + 0.175 * load,
  };
}
export function soundTick(s, d) {
  if (!ctx) return;
  const time = ctx.currentTime,
    r = s.ride || d,
    inCar = s.inside,
    v = (r.speed || 0) / 3.6;
  const flight = r.flight || "",
    rocket = r.kind === "rocket",
    burn = rocket && r.motor.visible;
  if (rocket && flight && lastFlight.get(r) !== flight) {
    lastFlight.set(r, flight);
    announce(
      {
        Ascent: "Lift off. Guidance active.",
        Docked: "Docking complete. You may enter the station.",
        Return: "Returning to the launch pad.",
        Ready: "Launch system ready.",
      }[flight],
    );
  }
  if (s.wanted > oldWanted) announce("Dispatch to all units. Suspect located.");
  oldWanted = s.wanted;
  const line = el("dialogue");
  if (line && !line.hidden && line.textContent !== voiceLine) {
    voiceLine = line.textContent;
    announce(voiceLine);
  }
  bus.gain.setTargetAtTime(Number(el("effectsLevel").value) / 100, time, 0.06);
  const drive = inCar && !rocket && !r.engineOff,
    { order, load, cutoff, level, tone } = engineMix(r);
  engine(order, drive ? level : 0, cutoff);
  second(order * 2.006, drive ? (0.065 + 0.11 * load) * tone : 0, cutoff);
  exhaust(
    order * 3.998,
    drive ? (0.086 + 0.097 * load) / tone : 0,
    cutoff * 1.26,
  );
  intake(350 + order * 2, drive ? 0.018 + 0.17 * load : 0);
  wind(340 + v * 6, 0.018 + Math.min(0.14, v * 0.002));
  siren(765 + 235 * Math.sin(time * 5), s.wanted ? 0.04 : 0, 2000);
  tires(
    1550 + Math.sin(time * 20) * 105,
    drive && v > 5
      ? Math.min(
          0.16,
          (r.hand || 0) * 0.12 + Math.max(0, (r.slip || 0) - 0.14) * 0.13,
        )
      : 0,
  );
  thrust(burn ? 280 : 650, burn ? 0.54 : inCar && r.boost ? 0.24 : 0);
  if (oldBoost && !r.boost) burst(4200, 0.4, 0.27);
  oldBoost = !!r.boost;
  if (
    ((s.kick > 0.08 && !s.inside) || r.cool > 1.11) &&
    time - lastShot > 0.11
  ) {
    lastShot = time;
    burst(6800, 0.23, 0.94);
    burst(1800, 0.3, 0.21, 0.17);
  }
  if (s.impactId && s.impactId !== oldImpact) {
    const strength = Math.max(0.16, s.impact || 0);
    burst(730, 0.26, 0.28 + 0.52 * strength);
    burst(4900, 0.14, 0.16 + 0.32 * strength, 0.027);
    if (strength > 0.46) burst(2600, 0.38, 0.2, 0.08);
    oldImpact = s.impactId;
  }
}
