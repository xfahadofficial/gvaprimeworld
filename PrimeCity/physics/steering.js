// Radians of front wheel lock. Parking lock is available at a crawl only.
// The fall-off lets keyboard drivers place the car in a lane at 200+ km/h.
export function steeringLimit(kmh) {
  const speed = Math.max(0,Math.abs(kmh)-4);
  return 0.068 + ((83 * Math.PI) / 180 - 0.068) / (1 + (speed / 22) ** 1.52);
}

// A steering tap still changes lanes. Holding a large input progressively
// unloads the throttle and brakes into the turn, even with boost held.
export function turnAssist(speed, held) {
  return (
    Math.min(0.56, Math.max(0, (speed - 16) * 0.04)) *
    Math.max(0, Math.min(1, (held - 0.19) / 0.38))
  );
}
// Player cars share one terminal speed. Boost changes time to speed.
export const topSpeed = 320 / 3.6
export function roadPower(speed,boost){
 return Math.min(boost?13:5.4, Math.max(-6,(topSpeed-speed)*1.6))
}
export function highSpeedBlend(speed){return Math.max(0,Math.min(1,(speed-19)/25))}
