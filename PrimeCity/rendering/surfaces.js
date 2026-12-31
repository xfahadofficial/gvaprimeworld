import { wear } from "./weathering.js";
import * as T from "three";
import { lite } from "../quality.js";
// The offline survey uses metres. A common world scale keeps grain consistent
// across the quay, the bridge and the new blocks. All maps are local CC0 files.
const loader = new T.TextureLoader();
async function maps(name) {
  try {
    const [map, normalMap, roughnessMap] = await Promise.all(
      ["diff", "nor_gl", "rough"].map(async (suffix) => {
        const t = await loader.loadAsync(
          "/rendering/textures/" + name + "_" + suffix + "_1k.jpg",
        );
        if (lite)
          t.image = await createImageBitmap(t.image, {
            resizeWidth: 512,
            resizeHeight: 512,
            resizeQuality: "high",
            imageOrientation: "flipY",
          });
        if (lite) t.flipY = false;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        t.anisotropy = lite ? 2 : 8;
        if (suffix === "diff") t.colorSpace = T.SRGBColorSpace;
        return t;
      }),
    );
    return { map, normalMap, roughnessMap };
  } catch (e) {
    console.warn("Using generated material for", name);
    return {};
  }
}
export const [asphaltMaps, wallMaps] = await Promise.all([
  maps("asphalt_02"),
  maps("concrete_wall_001"),
]);
for (const map of Object.values(asphaltMaps)) map.repeat.set(40, 108);
for (const map of Object.values(wallMaps)) map.repeat.set(0.42, 0.55);

export function masonry(mat) {
  if (!wallMaps.map) return mat;
  // Preserve authored windows and signs. Overlay weathering in world space.
  mat.customProgramCacheKey = () => "masonry-metres-v1";
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wallNoise={value:wear};shader.uniforms.wear = { value: wallMaps.map };
    shader.vertexShader =
      "varying vec3 place;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 vec4 localPos=vec4(position,1.);
 #ifdef USE_INSTANCING
 localPos=instanceMatrix*localPos;
 #endif
 place=(modelMatrix*localPos).xyz;`,
      );
    shader.fragmentShader =
      "varying vec3 place;uniform sampler2D wallNoise,wear;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
 vec3 patchTint=texture2D(wear,vec2(place.x+place.z,place.y)*.21).rgb;
 vec2 metre=vec2(place.x+place.z,place.y);
 float aging=texture2D(wallNoise,metre*vec2(.028,.012)).r;
 float runoff=texture2D(wallNoise,metre*vec2(.103,.005)).r;
 diffuseColor.rgb*=.82+.26*aging+.12*runoff;
 diffuseColor.rgb*=clamp(.56+1.52*patchTint,.56,1.3)*mix(.68,1.,smoothstep(.0,1.75,place.y));`,
      );
  };
  return mat;
}

export function beachFacade(zone = "") {
  const mat = new T.MeshStandardMaterial({
    ...wallMaps,
    vertexColors: true,
    roughness: 0.97,
    normalScale: new T.Vector2(0.35, 0.35),
  });
  mat.customProgramCacheKey = () => "metro-windows-" + zone;
  mat.onBeforeCompile = (s) => {
    s.uniforms.salt={value:wear};
    s.vertexShader =
      "varying vec2 pane;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npane=uv;",
      );
    s.fragmentShader =
      "uniform sampler2D salt; varying vec2 pane;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
 vec2 cell=fract(pane);
 vec2 aa=max(fwidth(pane),vec2(.005));
 vec2 xy=abs(cell-.5);
 vec2 win=1.-smoothstep(vec2(.325,.297)-aa,vec2(.325,.297)+aa,xy);
 float glass=win.x*win.y*smoothstep(.012,.026+aa.x,xy.x)*step(.0,pane.y);
 float lightOn=step(.87,fract(sin(dot(floor(pane),vec2(39.1,17.81)))*2164.87));
 vec3 skyTone=mix(vec3(.014,.044,.066),vec3(.17,.28,.36),cell.y);
 vec3 room=mix(skyTone,vec3(.8,.48,.25),lightOn);
 float sill=1.-smoothstep(.012,.042+aa.y,abs(cell.y-.16));
 vec3 wall=diffuseColor.rgb*1.6*(.77+.23*smoothstep(.01,.2,cell.y))+vec3(.105*sill);
 wall*=.8+.28*texture2D(salt,pane*vec2(.19,.023)).r+.12*texture2D(salt,pane*.011).r;
 diffuseColor.rgb=mix(wall,room,glass);
 totalEmissiveRadiance+=glass*room*(.21+lightOn*.43);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\nroughnessFactor=mix(max(.58,roughnessFactor),.18,glass);",
        );
    if (zone) {
      const shape =
        zone === "dubai"
          ? "vec2(.482,.445)"
          : zone === "paris"
            ? "vec2(.224,.365)"
            : "vec2(.433,.32)";
      s.fragmentShader = s.fragmentShader
        .replaceAll("vec2(.325,.297)", shape)
        .replace("vec3 room=mix", "skyTone*=vec3(.74,1.,1.17);vec3 room=mix");
      s.fragmentShader = s.fragmentShader.replace(
        "diffuseColor.rgb=mix(wall,room,glass);",
        `
        if(pane.y>=0. && pane.y<1.1){
          float fascia=step(.78,pane.y)*step(pane.y,.964);
          vec3 tint=mix(vec3(.018,.073,.095),vec3(.38,.074,.045),step(.5,fract(floor(pane.x/4.)*.37)));
          wall=mix(wall*.56,tint,fascia);
          glass=(1.-fascia)*step(.06,cell.y)*step(.045,cell.x)*step(cell.x,.94);
          room=mix(vec3(.021,.044,.061),vec3(.38,.237,.12),lightOn);
          totalEmissiveRadiance+=fascia*tint*.6;
        }
        diffuseColor.rgb=mix(wall,room,glass);`,
      );
    }
  };
  return mat;
}

// Equal-scale, differently oriented samples break the repeat pattern without
// splitting the mesh or loading another set of maps. Share world coordinates
// across road segments, so the breakup field stays continuous at junctions.
function scatterSurface(shader) {
  shader.uniforms.grainField = { value: wear };
  shader.vertexShader =
    "varying vec2 groundXZ;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
    vec4 patchPosition = vec4(position,1.);
    #ifdef USE_INSTANCING
      patchPosition=instanceMatrix*patchPosition;
    #endif
    groundXZ=(modelMatrix*patchPosition).xz;`,
    );
  shader.fragmentShader =
    "varying vec2 groundXZ;uniform sampler2D grainField;\n" +
    shader.fragmentShader
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
    #ifdef USE_MAP
      vec2 groundUv=groundXZ*.09;
      vec2 offsetUv=mat2(.8,.6,-.6,.8)*groundUv*1.37;
      float breakup=texture2D(grainField,groundXZ/88.).r;
      float edgeMix=.30+.39*smoothstep(.21,.78,breakup);
      vec3 aggregate=texture2D(map,offsetUv).rgb;
      vec3 average=max(texture2D(map,offsetUv,5.).rgb,vec3(.055));
      vec3 flecks=clamp(aggregate/average,.46,1.82);
      diffuseColor.rgb*=mix(vec3(1.),flecks,edgeMix)*(.91+.21*smoothstep(.18,.82,breakup));
    #endif`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\n#ifdef USE_MAP\nroughnessFactor=clamp(roughnessFactor+.15*(breakup-.5),.1,1.);\n#endif",
      );
}
if (asphaltMaps.map) asphaltMaps.onBeforeCompile = scatterSurface;
if (wallMaps.map) wallMaps.onBeforeCompile = scatterSurface;
