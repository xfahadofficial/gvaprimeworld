import { R, world, V } from "../core.js";
import { sim } from "../physics/world.js";
import * as T from "three";
import { field, surface } from "./materials.js";
// One strip of sand, one instanced rock mesh and one instanced set of flags.
export function shore(scene, noise) {
  const sand = new T.Mesh(
    new T.PlaneGeometry(16, 475, 12, 80),
    new T.MeshStandardMaterial({
      color: 0xd0ae79,
      roughness: 0.92,
      normalMap: field("water").normalMap,
      normalScale: new T.Vector2(0.07, 0.07),
    }),
  );
  sand.material.onBeforeCompile = (shader) => {
    shader.uniforms.coastNoise = { value: noise };
    shader.fragmentShader =
      "uniform sampler2D coastNoise;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 vec2 beachUV=vNormalMapUv;
 diffuseColor.rgb*=.66+.26*texture2D(coastNoise,beachUV*vec2(.11,.42)).r+.21*texture2D(coastNoise,beachUV*.007).g;
 `,
      );
  };
  sand.position.set(132, -0.72, 0);
  sand.receiveShadow = true;
  // Tilt the ground across the beach width, keeping the street edge raised.
  sand.rotation.set(-Math.PI / 2, 0, -0.096, "ZXY");
  const stone = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: 0x746461,
      ...field("facade"),
      normalScale: new T.Vector2(0.34, 0.34),
    }),
    94,
  );
  const tmp = new T.Object3D();
  for (let i = 0; i < 94; i++) {
    tmp.position.set(135 + 2 * Math.cos(i * 9), -0.98, i * 5 - 232);
    tmp.rotation.set(i * 0.64, i * 0.84, i * 0.14);
    if (Math.abs(tmp.position.z - 55) < 17) tmp.position.y = -4;
    tmp.scale.set(1 + 0.45 * Math.sin(i * 4), 0.62, 1.46);
    tmp.updateMatrix();
    stone.setMatrixAt(i, tmp.matrix);
  }
  const cloth = new T.MeshStandardMaterial({
    color: 0xf45976,
    side: T.DoubleSide,
    roughness: 0.83,
  });
  cloth.name = "flag";
  surface(cloth, "flag");
  const scatter = cloth.onBeforeCompile,
    wind = { value: 0 };
  cloth.onBeforeCompile = (shader) => {
    scatter(shader);
    shader.uniforms.wind = wind;
    shader.vertexShader =
      "uniform float wind;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
 #include <begin_vertex>
 transformed.z+=uv.x*(.14*sin(position.x*4.+wind)+.08*sin(position.y*3.+wind*1.73));
 `,
      );
  };
  const flags = new T.InstancedMesh(
    new T.PlaneGeometry(1.85, 0.96, 10, 4),
    cloth,
    8,
  );
  const poles = new T.InstancedMesh(
    new T.CylinderGeometry(0.04, 0.06, 5, 6),
    new T.MeshStandardMaterial({ color: 0x636879 }),
    8,
  );
  tmp.rotation.set(0, 0, 0);
  tmp.scale.setScalar(1);
  for (let i = 0; i < 8; i++) {
    tmp.position.set(122, 2.55, -155 + 44 * i);
    tmp.updateMatrix();
    poles.setMatrixAt(i, tmp.matrix);
    tmp.position.x += 0.925;
    tmp.position.y = 4.51;
    tmp.updateMatrix();
    flags.setMatrixAt(i, tmp.matrix);
  }
  const group = new T.Group();
  // Keep the slipway open. Elsewhere collision follows the visible foreshore.
  for (const [from, to] of [
    [-237.5, 38],
    [72, 237.5],
  ]) {
    const bank = sand.clone();
    bank.scale.y = (to - from) / 475;
    bank.position.z = (from + to) / 2;
    const rot = new T.Quaternion().setFromAxisAngle(new V(0, 0, 1), -0.096);
    const pos = new V(0, -0.2, 0).applyQuaternion(rot).add(bank.position);
    const half = new V(8, 0.2, (to - from) / 2);
    world.createCollider(
      R.ColliderDesc.cuboid(half.x, half.y, half.z)
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(rot),
    );
    sim.box(half, pos, rot);
    group.add(bank);
  }
  group.add(flags, poles, stone);
  scene.add(group);
  return (p, t) => {
    group.visible = p.x > 35;
    wind.value = t * 2.4;
  };
}
