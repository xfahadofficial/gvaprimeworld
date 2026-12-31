import {checkHands} from "./inspect-grip.mjs";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as T from "three";
import { characterRoster } from "../people.js";
// Check the real mesh and bone hierarchies without allocating GPU textures.
registerHooks({
  load(url, ctx, next) {
    if (url.endsWith("/core.js"))
      return {
        format: "module",
        shortCircuit: true,
        source: `
 import fs from "node:fs";
 import * as T from "three";
 import {legacyDiffuse} from ${JSON.stringify(new URL("./rendering/legacy.js", url).href)};
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
 export {T};
 export const V=T.Vector3,damp=T.MathUtils.damp,clamp=T.MathUtils.clamp;
 const loader=new GLTFLoader().register(legacyDiffuse).register(parser=>{parser.loadTexture=()=>Promise.resolve(new T.Texture());return {name:"mock"};});
 export async function model(file,axis,size,yaw){
 const b=fs.readFileSync(file.startsWith("imports/")?file:"../"+file), {scene:g,animations}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),"");
 const root=new T.Group();root.add(g);g.rotation.y+=yaw;
 const bounds=()=>new T.Box3().setFromObject(root);
 g.scale.multiplyScalar(size/bounds().getSize(new V())[axis]);
 const bb=bounds(),c=bb.getCenter(new V());c.y=bb.min.y;g.position.sub(c);
 root.updateMatrixWorld(true);
 root.animations=animations;
 return root;
 }
 `,
      };
    if (url.endsWith("/quality.js"))
      return {
        format: "module",
        shortCircuit: true,
        source: "export const lite=true,high=false;",
      };
    return next(url, ctx);
  },
});
const { character, retire } = await import("../rig.js");
const roster = characterRoster();
assert.equal(roster.length, 12);
for (const { file, name } of roster) {
  const avatar = await character(file, file.includes("police_man"));
  assert(avatar.getObjectByProperty("isMesh", true) && avatar.grip);
  checkHands(avatar,name);
  avatar.grip.add(new T.Group());
  const initial = avatar.grip.getWorldPosition(new T.Vector3());
  for (let i = 0; i < 15; i++) avatar.pose(1 / 60, 2.4, true, 0.03);
  avatar.updateMatrixWorld(true);
  const hand = avatar.grip.getWorldPosition(new T.Vector3());
  const box = new T.Box3().setFromObject(avatar, true);
  const size = box.getSize(new T.Vector3());
  console.log(
    name,
    avatar.userData.fit,
    ...[size.x, size.y, size.z, hand.x, hand.y, hand.z].map((x) =>
      x.toFixed(2),
    ),
  );
  assert(
    hand.distanceTo(initial) > 0.01 && hand.length() < 3 && hand.z < 0.3,
    name,
  );
  assert(size.y > 1 && size.y < 2.7 && size.x < 2.8, name);
  retire(avatar, []);
}
