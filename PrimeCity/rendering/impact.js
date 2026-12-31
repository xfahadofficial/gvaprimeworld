import { Matrix4, Vector4 } from "three";

// All panel meshes share four independently accumulating crush zones. Evaluate
// them in chassis metres, so mirrored panels and centimetre GLBs agree. Keep
// wheel hubs, physics geometry, and other cars using this template untouched.
const vertex = `
#include <begin_vertex>
vPanelHit = vec4(0.);
if(dot(crushZones, vec4(1.)) > 0.){
 mat4 frame = worldToShell * modelMatrix;
 vec3 p = (frame * vec4(transformed,1.)).xyz;
 vec2 endMask = smoothstep(vec2(.48), vec2(.94), vec2(-p.z,p.z) / shellHalf);
 vec2 sideMask = smoothstep(vec2(.46),vec2(.95),vec2(-p.x,p.x));
 vec4 hit = vec4(endMask, sideMask) * crushZones;
 float amount = max(max(hit.r,hit.g),max(hit.b,hit.a));
 float crease = sin(dot(p,vec3(13.,23.,16.))) * sin(dot(p,vec3(6.,7.,-4.)));
 vec3 dent = vec3((hit.b-hit.a)*.24, (crease*.078+.045)*amount, (hit.r-hit.g)*.47);
 transformed += inverse(mat3(frame)) * dent;
 vPanelHit=vec4(p,amount);
}`;
const fragment = `
#include <color_fragment>
if(vPanelHit.w > 0.) {
 vec3 panel=vPanelHit.xyz;
 float grain=fract(sin(dot(floor(panel*180.),vec3(5.3,23.7,11.4)))*437.1);
 float gouge=abs(sin(74.*panel.y+2.4*panel.x+4.2*panel.z+grain*.6));
 float wear=smoothstep(.035,.65,vPanelHit.w);
 vec3 scraped=mix(diffuseColor.rgb*.29,vec3(.51,.5,.47),step(gouge,.16+grain*.14));
 diffuseColor.rgb=mix(diffuseColor.rgb,scraped,wear*(.46+.54*grain));
}`;

export function fitShell(root, length, shared = false) {
  const zones = new Vector4(0, 0, 0, 0),
    inverse = new Matrix4(),
    copies = new Map();
  function prepare(src) {
    if (!src?.isMeshStandardMaterial) return src;
    if (copies.has(src)) return copies.get(src);
    const mat = shared ? src.clone() : src;
    copies.set(src, mat);
    const compile = src.onBeforeCompile,
      key = src.customProgramCacheKey(),
      render = src.onBeforeRender;
    mat.customProgramCacheKey = () => key + "-shell-v1";
    mat.onBeforeRender = function (...args) {
      render?.apply(this, args);
      inverse.copy(root.matrixWorld).invert();
    };
    mat.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      shader.uniforms.crushZones = { value: zones };
      shader.uniforms.worldToShell = { value: inverse };
      shader.uniforms.shellHalf = { value: length * 0.5 };
      shader.vertexShader =
        "uniform vec4 crushZones; uniform mat4 worldToShell; uniform float shellHalf; varying vec4 vPanelHit;\n" +
        shader.vertexShader.replace("#include <begin_vertex>", vertex);
      shader.fragmentShader =
        "varying vec4 vPanelHit;\n" +
        shader.fragmentShader.replace("#include <color_fragment>", fragment);
    };
    mat.needsUpdate = true;
    return mat;
  }
  function visit(n) {
    if (n.userData?.rotatingHub || /wheel|tyre|tire|brake_disc/i.test(n.name))
      return;
    if (n.isMesh && !n.isSkinnedMesh && !n.isInstancedMesh)
      n.material = Array.isArray(n.material)
        ? n.material.map(prepare)
        : prepare(n.material);
    for (const child of n.children) visit(child);
  }
  visit(root);
  return zones;
}
