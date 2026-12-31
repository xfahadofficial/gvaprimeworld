import { metros } from "../terrain/hubs.js";
export async function airportRuns(p, wait, shot, errors) {
  for (const city of metros) {
    // Cross a streamed tile boundary. Start 70 m before the next 400 m line.
    const z = city.z + 1670;
    await p.evaluate(
      ({ x, z }) => q.stageWest({ x: x + 2.8, z, yaw: 0, y: 0 }),
      { x: city.x, z },
    );
    await wait(1800);
    await p.keyboard.down("w");
    await p.keyboard.down("Shift");
    const stats = await p.evaluate(async (z) => {
      const ms = [];
      let last,
        peak = 0,
        drop = 0;
      const until = performance.now() + 18000;
      while (performance.now() < until) {
        const now = await new Promise(requestAnimationFrame);
        if (last) ms.push(now - last);
        last = now;
        peak = Math.max(peak, q.dash.speed);
        drop = Math.min(drop, q.car.position.y);
        if (z - q.car.position.z >= 300) break;
      }
      ms.sort((a, b) => a - b);
      return {
        peak,
        drop,
        distance: z - q.car.position.z,
        median: ms[Math.floor(ms.length * 0.5)],
        p95: ms[Math.floor(ms.length * 0.95)],
        max: ms.at(-1),
        stalls: ms.filter((m) => m > 50).length,
      };
    }, z);
    console.log(city.name, JSON.stringify(stats));
    await p.keyboard.up("Shift");
    await p.keyboard.up("w");
    await shot("cruise-" + city.id);
    if (stats.distance < 285 || stats.drop < -0.2)
      errors.push(city.name + " route blocked");
  }
}
