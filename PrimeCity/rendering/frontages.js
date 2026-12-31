import {wallMaps} from "./surfaces.js";
import { wear } from "./weathering.js";
import * as T from "three";

// Eight 4-bay elevations in a shared atlas. From bottom to top the rows
// represent the storefront, two occupied storeys and the roofline.
const cache = new Map();
const names = {
  paris: [
    "FLEURS",
    "HÔTEL",
    "CAFÉ",
    "LIBRAIRIE",
    "BRASSERIE",
    "MODE",
    "PAIN",
    "GALERIE",
  ],
  dubai: ["PEARL", "OASIS", "PALM", "MARINA", "DUNE", "AZURE", "LUXE", "NOOR"],
  tokyo: ["電気", "ラーメン", "茶屋", "東京堂", "音楽", "珈琲", "書店", "食堂"],
};
function elevation(city) {
  const el = document.createElement("canvas");
  el.width = 2048;
  el.height = 1024;
  const c = el.getContext("2d"),
    paris = city === "paris",
    dubai = city === "dubai";
  const paint = paris
    ? [
        "#e8d8bd",
        "#efc49d",
        "#f3e1c4",
        "#b8b9b5",
        "#c6ab8d",
        "#ded6cf",
        "#dbcbac",
        "#cebfa9",
      ]
    : dubai
      ? [
          "#efcf9e",
          "#b6c8cd",
          "#677c82",
          "#ffd7a8",
          "#b29872",
          "#7c9099",
          "#f9ead0",
          "#848b94",
        ]
      : [
          "#cec7bf",
          "#655450",
          "#b7b9b5",
          "#878d91",
          "#b67d68",
          "#ddd5c0",
          "#4d545f",
          "#abb2b0",
        ];
  const inks = paris
    ? ["#182f33", "#65253a", "#1d4b41", "#253049"]
    : dubai
      ? ["#203952", "#29363b", "#613e28", "#454462"]
      : ["#c72a37", "#2455a1", "#de5427", "#48248a"];
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  for (let k = 0; k < 8; k++)
    for (let row = 0; row < 4; row++)
      for (let bay = 0; bay < 4; bay++) {
        c.save();
        c.translate(
          (k % 4) * 512 + bay * 128,
          Math.floor(k / 4) * 512 + row * 128,
        );
        c.beginPath();
        c.rect(0, 0, 128, 128);
        c.clip();
        const top = row === 0,
          shop = row === 3,
          ink = inks[k % 4],
          slate = paris && top && k !== 3;
        rect(0, 0, 128, 128, slate ? "#465265" : paint[k]);
        const course = slate ? 8 : paris ? 22 : dubai ? 48 : k % 2 ? 7 : 16;
        for (let y = 0; y < 128; y += course) {
          rect(0, y, 128, 1, "#0002");
          rect(0, y + 1, 128, 1, "#fff4");
          for (let x = 0; x < 128; x += course * 2)
            rect(x + ((y / course) % 2) * course, y, 1, course, "#0002");
        }
        let x = shop
          ? 5
          : paris
            ? slate
              ? 38
              : 23 + (k % 3) * 5
            : dubai
              ? k % 3 === 0
                ? 18
                : 3
              : [11, 26, 3, 7][k % 4];
        let y = shop
          ? 35
          : slate
            ? 37
            : paris
              ? 19
              : dubai
                ? 5
                : 14 + (k % 3) * 8;
        const w = 128 - 2 * x,
          h = (shop ? 125 : paris ? 110 : dubai ? 119 : 93) - y;
        if (paris || k % 3 === 0) {
          rect(x - 6, y - 6, w + 12, h + 12, "#241f193d");
          rect(x - 4, y - 5, w + 8, h + 7, "#fff1da");
          rect(x - 10, y - 9, w + 20, 5, paint[k]);
        }
        const sky = c.createLinearGradient(x, y, x + w * 0.28, y + h);
        const warm = (k * 13 + row * 7 + bay * 3) % 11 < 2;
        sky.addColorStop(
          0,
          warm
            ? "#ffc875"
            : dubai
              ? ["#628692", "#8bc0cc", "#b69a75", "#83a3c6"][k % 4]
              : "#7d98ad",
        );
        sky.addColorStop(0.57, warm ? "#865339" : "#334755");
        sky.addColorStop(1, "#122133");
        rect(x, y, w, h, sky);
        if ((row + bay + k) % 4 === 1)
          for (let i = 0; i < h * 0.57; i += 4)
            rect(x, y + i, w, 2, "#fdebcb88");
        rect(x, y, w, 6, "#10182188");
        const frame = paris ? "#ebd9c1" : dubai ? "#102538" : "#30333d";
        const panes = shop ? 3 : paris ? 2 : 2 + (k % 3);
        for (let b = 1; b < panes; b++)
          rect(x + (w * b) / panes - 1, y, 3, h, frame);
        rect(x, y + h * 0.31, w, 2, frame);
        if (shop) {
          if (bay === 3 && !dubai) {
            for (let j = 0; j < 6; j++)
              rect(15 + 17 * j, 83 + (j % 2) * 6, 12, 29, inks[(k + j) % 4]);
            rect(0, 112, 128, 7, frame);
          }
          rect(0, 2, 128, 33, ink);
          rect(0, 32, 128, 2, "#ffc586");
          c.font = paris ? "bold 18px Georgia" : "bold 21px Arial";
          c.fillStyle = "#fff3d1";
          c.textAlign = "center";
          if (bay === 1) c.fillText(names[city][k], 64, 26, 114);
          if (paris && k % 2) {
            for (let a = 0; a < 128; a += 16)
              rect(a, 35, 16, 13, a % 32 ? ink : "#eeceb1");
          }
        } else if (paris) {
          rect(0, 117, 128, 7, "#fff1d9");
          rect(0, 124, 128, 4, "#52493d99");
          if (!top) {
            const left = row === 2 ? 0 : x - 8;
            rect(left, 82, 128 - 2 * left, 4, "#202224");
            rect(left, 106, 128 - 2 * left, 3, "#202224");
            for (let a = left; a < 128 - left; a += 6)
              rect(a, 86, 2, 21, "#282729");
          }
        } else if (dubai) {
          rect(0, 118, 128, k % 2 ? 5 : 10, k % 2 ? "#efd490" : "#d7dedc");
          rect(0, 0, 4 + (k % 3) * 4, 128, k % 2 ? "#405056" : "#fcdfac");
          if (k % 3 === 0) {
            rect(0, 89, 128, 27, "#2465769c");
            rect(0, 88, 128, 3, "#ffe5b4");
          }
        } else {
          rect(0, 101, 128, 12, "#282e345e");
          rect(0, 95, 128, 6, paint[k]);
          if (k % 2 === 1) {
            rect(6, 73, 37, 24, "#d5cdb9");
            for (let j = 0; j < 7; j++) rect(9, 76 + j * 2.7, 30, 1, "#546164");
          }
          if (k % 3 === 1 && bay === 2) {
            rect(89, 0, 35, 128, ink);
            c.fillStyle = "#fff";
            c.font = "bold 26px sans-serif";
            for (let j = 0; j < 4; j++)
              c.fillText("東京電気"[j], 93, 29 + j * 29);
          }
        }
        c.restore();
      }
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function frontage(city) {
  if (cache.has(city)) return cache.get(city);
  const material = new T.MeshStandardMaterial({
    map: elevation(city),
    roughness: 0.64,
    vertexColors: true,
  });
  material.customProgramCacheKey = () => "street-atlas-v3-"+city;
  material.onBeforeCompile = (s) => {
    s.uniforms.stoneMap={value:wallMaps.map||wear};
    s.uniforms.courseScale={value:new T.Vector2(...(city==="paris"?[1.08,2.2]:city==="tokyo"?[3.35,4.2]:[.68,.32]))}
    s.uniforms.grainField = { value: wear };
    s.vertexShader =
      "attribute vec2 profile; varying vec2 block;varying vec3 facadePoint;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nblock=profile;facadePoint=position;",
      );
    s.fragmentShader =
      "uniform sampler2D stoneMap,grainField; uniform vec2 courseScale;varying vec3 facadePoint;varying vec2 block;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 vec2 bay=vMapUv;
 vec2 grainUv=vec2(dot(facadePoint.xz,vec2(.017,.029)),facadePoint.y*.043);
 float age=texture2D(grainField,grainUv).r;
 float streak=texture2D(grainField,grainUv*vec2(3.9,.27)).r;
 float level=floor(bay.y);
 float row=level<1.?0.:level>=block.y-1.?3.:1.+mod(level,2.);
 vec2 offset=vec2(mod(block.x,4.),1.-floor(block.x*.25));
 vec2 local=vec2(fract(-bay.x*.25), (row+fract(bay.y))*.25);
 vec2 uvAtlas=(clamp(local,.002,.998)+offset)*vec2(.25,.5);
 vec2 continuous=bay*vec2(-.0625,.125);
 vec3 tile=textureGrad(map,uvAtlas,dFdx(continuous),dFdy(continuous)).rgb;
 float glass=0.;
 if(bay.y>=0.){
   glass=smoothstep(.01,.1,tile.b-tile.r);
   float castShadowAtBase=.81+.19*smoothstep(.05,2.5,facadePoint.y);
   // Metre-scaled stone, expansion joints and run-off below the sills.
   vec2 wallUV=vec2(bay.x*3.1,facadePoint.y);
   vec2 units=wallUV*courseScale;
   units.x+=.5*mod(floor(units.y),2.);
   vec2 aaWidth=max(fwidth(wallUV*courseScale),vec2(.001));
   vec2 joints=1.-smoothstep(vec2(.0),aaWidth+.024,abs(fract(units+.5)-.5));
   float seam=max(joints.x,joints.y)*(1.-smoothstep(.06,.34,max(aaWidth.x,aaWidth.y)));
   float stone=texture2D(stoneMap,wallUV*.23+age*.025).r;
   float runoff=smoothstep(.48,.79,streak)*(1.-smoothstep(.0,.36,fract(-bay.y)));
   float exposureWear=(.72+.26*age+.12*streak+clamp(stone,.06,.55)*.38)*(1.-.18*seam-.22*runoff);
   diffuseColor.rgb*=tile*1.12*mix(exposureWear*castShadowAtBase,1.,glass);
   float lit=step(.14,tile.r-tile.b)*step(.46,tile.r);
   totalEmissiveRadiance+=tile*(.15*glass+.21*lit+.24*float(level<1.));
 } `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor+.16*(.5-age),.14,glass);",
        );
  };
  cache.set(city, material);
  return material;
}
