import { climate } from "./climate.js";
import { T, scene, V } from "../core.js";
import { quality } from "../quality.js";
// One instanced pass integrates density along each camera ray through a
// spherical volume. A wrapping 3D texture avoids expensive procedural noise per step.
const count = 24,
  size = 32,
  voxels = new Uint8Array(size ** 3);
for (let i = 0; i < voxels.length; i++) voxels[i] = Math.random() * 255;
const density = new T.Data3DTexture(voxels, size, size, size);
density.format = T.RedFormat;
density.wrapS = density.wrapT = density.wrapR = T.RepeatWrapping;
density.minFilter = density.magFilter = T.LinearFilter;
density.needsUpdate = true;
const geo = new T.PlaneGeometry(2, 2),
  alpha = new T.InstancedBufferAttribute(new Float32Array(count), 1);
geo.setAttribute("fade", alpha);
const mat = new T.ShaderMaterial({
  uniforms: {
    field: { value: density },
    clock: { value: 0 },
    steps: { value: 6 },
  },
  transparent: true,
  depthWrite: false,
  vertexShader: `attribute float fade; varying float strength;varying vec2 plane;varying vec3 shift;
 void main(){vec4 center=instanceMatrix[3];vec4 v=modelViewMatrix*center;plane=position.xy;strength=fade;shift=mod(center.xyz,32.)*.1;
 v.xy+=position.xy*instanceMatrix[0][0];gl_Position=projectionMatrix*v;}`,
  fragmentShader: `precision highp sampler3D;
 uniform sampler3D field;uniform float clock;uniform int steps;
 varying vec2 plane;varying vec3 shift;varying float strength;
 void main(){
 float r=1.-dot(plane,plane);if(r<=0.)discard;
 float h=sqrt(r),sum=0.;
 for(int i=0;i<8;i++){
 if(i>=steps)break;
 float z=h*(2.*(float(i)+.5)/float(steps)-1.);
 vec3 p=vec3(plane,z)*.12+shift-vec3(0.,clock*.033,0.);
 float n=texture(field,p).r*.7+texture(field,p*2.31).r*.3;
 sum+=max(n-.27,0.)*(r-z*z);}
 float depth=1.-exp(-sum*h*strength*5./float(steps));
 gl_FragColor=vec4(mix(vec3(.19,.215,.25),vec3(.87,.86,.84),.56+.36*plane.y),depth);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
});
const cloud = new T.InstancedMesh(geo, mat, count);
cloud.frustumCulled = false;
cloud.visible = false;
scene.add(cloud);
const drops = Array.from({ length: count }, () => ({ p: new V(), life: 0 })),
  matrix = new T.Matrix4();
let cursor = 0,
  elapsed = 0,
  engineTime = 0;
export function vapor(dt, s, d, car, length) {
  const r = s.ride,
    a = r || d,
    m = r?.root || car,
    rocket = r?.kind === "rocket" && r.motor.visible;
  const spray =
    climate.rain > 0.16 &&
    a.speed > 30 &&
    (!r || ["bike", "traffic", "tank"].includes(r.kind));
  const drift = !r && d.speed > 17 && (d.hand > 0.25 || d.slip > 0.21);
  elapsed += dt;
  mat.uniforms.clock.value += dt;
  mat.uniforms.steps.value = quality.level > 1 ? 8 : 4;
  if (
    s.inside &&
    (rocket || drift || spray || a.boost) &&
    elapsed > (quality.level > 1 ? 0.046 : 0.085)
  ) {
    elapsed = 0;
    for (const side of [-1, 1]) {
      const drop = drops[cursor++ % count];
      drop.life = 1;
      drop.scale = rocket ? 5 : spray ? 0.88 : drift ? 1.25 : 0.56;
      // Optical density multiplier in the volume integral, same particle budget.
      drop.opacity = rocket
        ? (r.exhaustDensity ?? 1)
        : spray
          ? 0.33 * climate.rain
          : drift
            ? 0.76
            : 0.27;
      drop.p
        .set(
          side *
            (r?.space
              ? r.separated
                ? 1.25
                : 5.62
              : rocket
                ? 1.6
                : drift || spray
                  ? 0.83
                  : 0.46),
          rocket ? -1.2 : r?.kind === "plane" ? 1 : r ? 0.36 : -0.34,
          rocket
            ? r.space
              ? r.separated
                ? 2.7
                : -4
              : 0
            : drift || spray
              ? 1.48
              : (r?.length || length) * 0.5 + 0.57,
        )
        .applyQuaternion(m.quaternion)
        .add(m.position);
    }
  }
  // Reuse the pooled smoke pass for engine steam. Worsening damage
  // increases plume size and opacity without adding meshes or draw calls.
  engineTime += dt;
  if (
    s.inside &&
    (!r || r.kind === "traffic") &&
    s.vehicleHealth < 60 &&
    engineTime > 0.115
  ) {
    const severity = 1 - s.vehicleHealth / 60,
      drop = drops[cursor++ % count];
    engineTime = 0;
    drop.life = 1;
    drop.scale = 0.58 + severity * 0.9;
    drop.opacity = 0.28 + severity * 0.66;
    drop.p
      .set(
        0.22 * Math.sin(mat.uniforms.clock.value * 8),
        r?.root ? 1.08 : 0.42,
        -0.31 * (r?.length || (r ? 4.5 : length)),
      )
      .applyQuaternion(m.quaternion)
      .add(m.position);
  }
  let n = 0;
  for (const t of drops) {
    if (t.life <= 0) continue;
    t.life = Math.max(0, t.life - dt * (1 + climate.rain * 0.62));
    t.p.y += dt * t.scale * 0.89;
    t.p.x += climate.wind * dt;
    const size = (1.36 - t.life) * t.scale;
    matrix.makeScale(size, size, size).setPosition(t.p);
    cloud.setMatrixAt(n, matrix);
    alpha.setX(n++, t.life * t.opacity);
  }
  cloud.visible = n > 0;
  cloud.count = n;
  if (n) {
    cloud.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
  }
}
