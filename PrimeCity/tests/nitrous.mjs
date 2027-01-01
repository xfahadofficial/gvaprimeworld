import assert from "node:assert/strict";
import { nitrous } from "../physics/power.js";
for (const slip of [0, 0.3]) {
  const tank = {slip};
  for (let i=0;i<100;i++) assert(nitrous(tank,true,0.1));
  assert.equal(tank.nitro,0);
  assert(!nitrous(tank,true,0.1));
  for (let i=0;i<18;i++) nitrous(tank,false,0.1);
  assert.equal(tank.nitro,0);
  for (let i=0;i<20;i++) nitrous(tank,false,0.1);
  assert.equal(tank.nitro,slip ? 20 : 10);
  assert(!nitrous(tank,true,0.1));
  for (let i=0;i<200;i++) nitrous(tank,false,0.1);
  assert.equal(tank.nitro,100);
  assert(nitrous(tank,true,0.1));
}
console.log("Nitro depletion, lockout, refill and drift bonus passed");
