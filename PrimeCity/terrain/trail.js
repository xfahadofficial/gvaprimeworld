import { offset } from "./route.js";
import * as T from "three";
import { bend, origin, step, size } from "./atlas.js";

// Mipmapped gravel plus paired ruts in world space, continuous across tiles.
export function gravel(material) {
  const n = 256,
    bytes = new Uint8Array(n * n * 4);
  let seed = 471;
  for (let i = 0; i < bytes.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = 118 + Math.floor((seed / 4294967296) * 137);
    bytes[i] = bytes[i + 1] = bytes[i + 2] = tone;
    bytes[i + 3] = 255;
  }
  const t = new T.DataTexture(bytes, n, n);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  material.map = t;
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 land;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nland=position;",
      );
    s.fragmentShader =
      "varying vec3 land;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
 float bendX=max(0.,-land.x-375.);
 float off=abs(land.z-75.*sin(.012*bendX)*smoothstep(0.,155.,bendX));
 float dirt=texture2D(map,land.xz*.038).r;
 float road=(1.-smoothstep(5.4,6.8,off+dirt*1.3))*step(land.x,-320.);
 float ruts=1.-smoothstep(.09,.39,abs(abs(off-2.42)-.88));
 vec3 base=mix(diffuseColor.rgb,vec3(.38,.204,.098),road*.82);
 diffuseColor.rgb=base*texture2D(map,land.xz*.24).r*(.6+dirt*.85)*(1.-.25*road*ruts);
 `,
      );
  };
}
// Shared geometry and one instanced draw per trail tile. The terrain is
// immutable, so decoration work only runs when crossing region boundaries.
const stone = new T.DodecahedronGeometry(1, 0),
  stoneMat = new T.MeshStandardMaterial({ roughness: 1 });
const dummy = new T.Object3D(),
  tint = new T.Color();
export function decorate(mesh, data, i, j) {
  if (i > 5 || j < 6 || j > 9) return;
  const count = 110;
  const group = new T.InstancedMesh(stone, stoneMat, count);
  let seed = 389 * i + 101 * j;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let used = 0;
  for (let k = 0; k < count; k++) {
    const a = i * 32 + ((rand() * 32) | 0),
      b = j * 32 + ((rand() * 32) | 0);
    const x = origin + a * step,
      z = origin + b * step;
    if (x > -328 || Math.abs(z - bend(x)) < 9 || Math.abs(offset(x, z)) < 17)
      continue;
    const brush = k % 3 !== 0,
      r = brush ? 0.35 + rand() * 0.93 : 0.54 + rand() * 2.35;
    dummy.position.set(x, data[b * size + a] - 0.11, z);
    dummy.rotation.set(rand() * 0.4, rand() * 6, rand() * 0.5);
    dummy.scale.set(r, r * (brush ? 0.82 : 0.65), r * 0.83);
    dummy.updateMatrix();
    group.setMatrixAt(used, dummy.matrix);
    group.setColorAt(
      used++,
      tint
        .set(brush ? 0x49512c : 0x776253)
        .multiplyScalar(0.65 + 0.73 * rand()),
    );
  }
  group.count = used;
  mesh.add(group);
}
