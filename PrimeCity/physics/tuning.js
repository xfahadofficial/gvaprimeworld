import { speedSpec } from "./power.js";
// Game calibration by chassis family, not manufacturer's telemetry.
// kg, wheel force coefficient (N), front torque fraction, grip and aero drag.
export function setup(name) {
  const [mass, drive, bias, grip, drag] = /Corolla/.test(name)
    ? [1290, 1610, 1, 0.92, 0.61]
    : /Civic/.test(name)
      ? [1430, 2460, 1, 1.09, 0.59]
      : /MP4|R26|RB22/.test(name)
        ? [815, 2370, 0, 1.32, 0.91]
        : /GT3|GTR|R Evo/i.test(name)
          ? [1280, 3160, 0, 1.15, 0.78]
          : /Shelby|Snake/i.test(name)
            ? [1780, 3380, 0, 0.95, 0.69]
            : /BMW|SLR/i.test(name)
              ? [1650, 3030, 0.16, 0.99, 0.59]
              : /355/.test(name)
                ? [1360, 2350, 0, 0.96, 0.57]
                : /SF90|P1|Huayra|Spano/i.test(name)
                  ? [1480, 3710, 0.27, 1.04, 0.59]
                  : [1500, 3000, 0.22, 1, 0.62];
  // Extra high-speed power is blended in above 100 km/h in handling.
  return {
    ...speedSpec(name),
    mass,
    drive,
    bias,
    grip,
    drag,
    highPower: /SF90|P1|Huayra|Spano|GT3|GTR|MP4|R26|RB22/i.test(name)
      ? 1.38
      : 1.16,
  };
}
