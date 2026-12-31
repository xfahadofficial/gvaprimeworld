import {forecast} from "./rendering/climate.js";
import { asphaltMaps } from "./rendering/surfaces.js";
import { shore } from "./rendering/shore.js";
import { field } from "./rendering/materials.js";
import { quality, high } from "./quality.js";
import { T, V, canvas, scene, renderer, rng, solid, low } from "./core.js";
import { Reflector } from "three/addons/objects/Reflector.js";

// Tiled multi-scale noise. Reused by clouds, pavement roughness and water ripples.
const noise = canvas(512, 512, (ctx, w, h) => {
  const pixels = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    let v = rng() * 255;
    pixels.data.set([v, rng() * 255, rng() * 255, 255], 4 * i);
  }
  ctx.putImageData(pixels, 0, 0);
});
noise.colorSpace = T.NoColorSpace;
noise.wrapS = noise.wrapT = T.RepeatWrapping;
const coast = shore(scene, noise);
// Local civil time by default. Optional accelerated clock for previews.
const query = new URLSearchParams(location.search);
const overrideTime = Number(query.get("hour"));
const cycle = Math.max(1, Number(query.get("dayMinutes")) || 1440);
const start = performance.now();
const solar = { spaceMix:{value:0}, overcast:{value:0},
  ntex: { value: noise },
  solarDir: { value: new V(0.01, 0.164, -1).normalize() },
  sunlight: { value: 1 },
  dusk: { value: 1 },
  phaseTime: { value: 0 },
};
const sky = new T.Mesh(
  new T.SphereGeometry(1100, 40, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: solar,
    vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w;}`,
    fragmentShader: `varying vec3 dir;uniform sampler2D ntex;
 uniform vec3 solarDir;
 uniform float sunlight,dusk,phaseTime,overcast,spaceMix;
 float field(vec2 p){return texture2D(ntex,p/512.).x;}
 void main(){
 vec3 n=normalize(dir);
 float d=length(n-solarDir), lunar=length(n+solarDir);
 float y=max(.005,n.y);vec2 p=n.xz/(.14+y)*vec2(4.,7.)+vec2(phaseTime*.021,0.);
 float cloud=field(p)*.46+field(p*2.3)*.27+field(p*4.9)*.15+field(p*11.)*.08+field(p*24.)*.04;
 float m=smoothstep(.37,.66,cloud)*smoothstep(.01,.23,y);
 vec3 horizon=mix(vec3(.035,.055,.105),mix(vec3(.67,.82,.98),vec3(1.79,.345,.155),dusk),sunlight);
 vec3 zenith=mix(vec3(.003,.007,.026),vec3(.035,.185,.53),sunlight);
 vec3 c=mix(horizon,zenith,smoothstep(.025,.62,y));
 vec3 clouds=mix(vec3(.016,.022,.041),mix(vec3(.94,1.,1.12),vec3(1.29,.405,.32),dusk),sunlight);
 c=mix(c,clouds*(1.-.53*smoothstep(.45,.73,cloud)),m*.86);
 c+=mix(vec3(1.,.92,.75),vec3(1.,.46,.15),dusk)*(.049/(.012+d)+.98*exp(-14.*d))*(1.-.55*m)*sunlight;
 c+=vec3(14.,10.,6.)*(1.-smoothstep(.024,.026,d))*sunlight;
 vec2 cell=n.xz/(1.+abs(n.y))*390.;
 vec3 seed=texture2D(ntex,(floor(cell)+.5)/512.).rgb;
 float star=step(.984,seed.x)*(1.-smoothstep(.05,.34,length(fract(cell)-seed.yz)));
 vec3 moon=vec3(.63,.78,1.)*(.004/(.01+lunar)+2.3*(1.-smoothstep(.018,.02,lunar))*(.58+.42*field(n.xz*180.)));
 c+=(star*1.7+moon)*(1.-sunlight)*(1.-.91*m)*smoothstep(.00,.12,y);
 c=mix(horizon*.67,c,smoothstep(-.035,.012,n.y));
 c=mix(c,vec3(.38,.45,.56)*(.16+.84*sunlight)*(.56+.65*cloud),overcast);
 c=mix(c,vec3(.002,.004,.015)+star*1.7,spaceMix);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  }),
);
// Early depth rejection avoids running cloud and star noise behind opaque geometry.
sky.renderOrder = 1000;
scene.add(sky);
const pmrem = new T.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(scene, 0, 0.1, 1400, {
  size: low ? 64 : 128,
}).texture;
pmrem.dispose();
scene.environmentIntensity = 0.8;
scene.fog = new T.FogExp2(0xffb69b, 0.0041);
renderer.toneMappingExposure = 1.08;
const ambient = new T.HemisphereLight(0xffeaff, 0xb890ad, 1.46);
scene.add(ambient);
export const sun = new T.DirectionalLight(0xffc081, 3.5);
scene.add(sun, sun.target);
sun.castShadow = true;
Object.assign(sun.shadow.camera, {
  left: -32,
  right: 32,
  top: 32,
  bottom: -32,
  far: 170,
});
sun.shadow.mapSize.setScalar(high ? 1536 : 1024);
sun.shadow.normalBias = 0.021;
sun.shadow.radius = 2.2;
sun.shadow.bias = -0.00025;
renderer.shadowMap.type = T.PCFShadowMap;

const lastShadow = new V(999, 999, 999),
  sunOffset = new V();
const colors = [0x35466c, 0xffb69b, 0xb9d8f9, 0x829dff, 0xffa165, 0xfff5e1].map(
  (c) => new T.Color(c),
);
let lastShadowTime = -Infinity;
function updateSky(now) {
  const local = new Date();
  const hour =
    query.has("hour") && Number.isFinite(overrideTime)
      ? overrideTime
      : local.getHours() + local.getMinutes() / 60 + local.getSeconds() / 3600;
  const elapsed = (now - start) / 60000;
  const advance = elapsed * (24 / cycle - (query.has("hour") ? 0 : 1 / 60));
  const angle = ((hour + advance - 6) * Math.PI) / 12;
  const direction = solar.solarDir.value
    .set(0.35 * Math.sin(angle), 0.936 * Math.sin(angle), Math.cos(angle))
    .normalize();
  const day = T.MathUtils.smoothstep(direction.y, -0.16, 0.12);
  const warm = 1 - T.MathUtils.smoothstep(Math.abs(direction.y), 0.1, 0.52);
  solar.sunlight.value = day;
  solar.dusk.value = warm;
  solar.phaseTime.value = now * 0.001;
  scene.environmentIntensity = 0.21 + day * 0.59;
  scene.fog.color
    .copy(colors[2])
    .lerp(colors[1], warm)
    .lerp(colors[0], 1 - day);
  ambient.intensity = 0.57 + day * 0.89;
  ambient.color.copy(colors[3]).lerp(colors[5], day);
  rim.intensity = 0.22 + day * 0.84;
  sun.color
    .copy(colors[5])
    .lerp(colors[4], warm)
    .lerp(colors[3], 1 - day);
  sun.intensity = 0.38 + 3.12 * day;
  sunOffset.copy(direction).multiplyScalar(direction.y < 0 ? -1 : 1);
  sunOffset.y = Math.max(0.2, sunOffset.y);
  sunOffset.setLength(80);
}
let reflectionUsed = false;
const grey=new T.Color(0x9aa8bb)
const streaks=[]
for(let i=0;i<(low?450:1100);i++){
 const x=Math.random()*48-24,y=Math.random()*6-5,z=Math.random()*48-24
 for(let band=0;band<4;band++){const h=y+band*6;streaks.push(x,h,z,x+.05,h-.36,z)}
}
const drops=new T.BufferGeometry()
drops.setAttribute("position",new T.Float32BufferAttribute(streaks,3))
const drizzle=new T.LineSegments(drops,new T.LineBasicMaterial({color:0xc7e6ff,transparent:true,depthWrite:false}))
drizzle.visible=false
scene.add(drizzle)
export function atmosphere(p,ride) {
  reflectionUsed = false;
  const now = performance.now();
  updateSky(now);
  const {rain,haze}=forecast((now-start)/1000)
  const cover=solar.overcast.value=Math.min(.94,haze*.8+rain*.5)
  scene.fog.density=(.00165+.00245*haze+.00039*rain)*Math.max(.17,1-Math.max(0,p.y-45)/540)
  const orbit=solar.spaceMix.value=ride?.kind==="rocket"||(!ride&&p.y>600)?T.MathUtils.smoothstep(p.y,270,630):0;
  scene.fog.density*=1-orbit;
  if(ride?.glide)scene.fog.density*=.25;
  if(ride?.kind==="plane")scene.fog.density/=1+Math.min(6,p.y/330);
  scene.fog.color.lerp(grey,cover*.53)
  sun.intensity*=1-cover*.76
  drizzle.visible=rain>.1&&p.y<480&&!(ride?.altKm>12)
  if(drizzle.visible){
   drizzle.position.copy(p)
   drizzle.material.opacity=rain*.32
   drizzle.position.y-=((now*.021)%6)
  }
  sky.position.copy(p);
  coast(p, now * 0.001);
  water.material.uniforms.uTime.value = now * 0.001;
  sea.material.normalMap.offset.set(now * 0.00073, now * 0.00041);
  water.visible =
    p.x > 55 &&
    p.y < 150 &&
    quality.level > 0 &&
    !(p.x > 1600 && p.x < 2150 && p.z < 0 && p.z > -2170 && p.y < 30);
  sea.visible = !water.visible;
  if (!renderer.shadowMap.enabled) {
    sun.position.copy(p).add(sunOffset);
    sun.target.position.copy(p);
  }
  // Retain the shadow projection with the cached depth map between refreshes.
  // Snap the sun frustum to whole texels so stationary details don't swim.
  if (
    !low &&
    quality.level > 0 &&
    (p.distanceToSquared(lastShadow) > 12 ||
      now - lastShadowTime > [240, 130, 78, 46][quality.level])
  ) {
    const snap = 64 / sun.shadow.mapSize.x;
    lastShadow
      .copy(p)
      .multiplyScalar(1 / snap)
      .round()
      .multiplyScalar(snap);
    lastShadowTime = now;
    sun.position.copy(lastShadow).add(sunOffset);
    sun.target.position.copy(lastShadow);
    renderer.shadowMap.needsUpdate = true;
  }
  // The lowest automatic tier keeps contact shadows only.
  if (!low && renderer.shadowMap.enabled !== quality.level > 0) {
    renderer.shadowMap.enabled = quality.level > 0;
    renderer.shadowMap.needsUpdate = quality.level > 0;
  }
  const citySurface = p.x < 340 && p.x > -515 && Math.abs(p.z) < 795;
  mirror.visible = quality.level >= 2 && citySurface && p.y < 80;
  glints.visible = citySurface && !mirror.visible;
}

const rim = new T.DirectionalLight(0xffdec2, 1.06);
rim.position.set(-14, 12, 25);
scene.add(rim);
const roadMap =
  asphaltMaps.map ||
  canvas(low ? 512 : 1024, low ? 512 : 1024, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const value = 37 + Math.pow(rng(), 3) * 42 + rng() * 13;
      img.data.set([value - 3, value, value + 7, 255], i * 4);
    }
    c.putImageData(img, 0, 0);
    for (let j = 0; j < 38; j++) {
      let x = rng() * w,
        y = rng() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 0; i < 22; i++) {
        x += rng() * 13 - 5;
        y += rng() * 14 - 4;
        c.lineTo(x, y);
      }
      c.strokeStyle = "#130c2055";
      c.lineWidth = rng() * 2;
      c.stroke();
    }
  });
roadMap.wrapS = roadMap.wrapT = T.RepeatWrapping;
roadMap.repeat.set(40, 108);
roadMap.anisotropy = low ? 2 : 4;
export const road = new T.Mesh(
  new T.PlaneGeometry(445, 1200),
  new T.MeshStandardMaterial({
    map: roadMap,
    ...(asphaltMaps.map ? {} : field("asphalt", roadMap.image)),
    ...asphaltMaps,
    color: asphaltMaps.map ? 0xa09b9d : 0xffffff,
    normalScale: new T.Vector2(0.46, 0.46),
    roughness: low ? 0.72 : 0.83,
  }),
);
for (const tex of [road.material.roughnessMap, road.material.normalMap]) {
  tex.repeat.copy(roadMap.repeat);
  tex.anisotropy = low ? 2 : 4;
}
road.position.x = -97.5;
road.rotation.x = -Math.PI / 2;
road.receiveShadow = true;
scene.add(road);
solid(-97.5, -0.1, 0, 445, 0.2, 1200);
// Reflection strength and distortion vary by puddle instead of covering the street uniformly.
const mirror = new Reflector(new T.PlaneGeometry(445, 1200), {
  multisample: 0,
  textureWidth: high ? 576 : 448,
  textureHeight: high ? 324 : 252,
});
mirror.rotation.x = -Math.PI / 2;
mirror.position.set(-97.5, 0.006, 0);
scene.add(mirror);
const mat = mirror.material;
mat.transparent = true;
mat.depthWrite = false;
mat.uniforms.asphalt = { value: noise };
mat.vertexShader =
  "varying vec2 pavement;\n" +
  mat.vertexShader.replace("vUv =", "pavement = position.xy; vUv =");
mat.fragmentShader =
  "uniform sampler2D asphalt; varying vec2 pavement;\n" +
  mat.fragmentShader.replace(
    /vec4 base =[\s\S]*?1\.0 \);/,
    `
vec2 st=pavement*vec2(.003,.002);
vec2 grit=texture2D(asphalt,st*260.).rg-.5;
float pool=texture2D(asphalt,st).r*.56+texture2D(asphalt,st*4.).r*.26+texture2D(asphalt,st*32.).g*.18;
float wet=smoothstep(.31,.68,pool+grit.x*.17);
vec2 u=vUv.xy/vUv.w+grit*vec2(.004,.039)*(1.2-wet);
vec3 reflected=texture2D(tDiffuse,u).rgb;
reflected+=texture2D(tDiffuse,u+vec2(0.,.004)).rgb*.44+texture2D(tDiffuse,u-vec2(0.,.004)).rgb*.44;
float spec=clamp(length(reflected)*.075,0.,.34);
gl_FragColor=vec4(reflected/1.88,(.075+wet*.31+spec)*(.94+grit.y*.28));
`,
  );
// A single translucent pavement pass for slower GPUs. The sun and
// sidewalk signs leave broken highlights, without a second scene render.
const glints = new T.Mesh(
  mirror.geometry,
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { noiseMap: { value: noise } },
    vertexShader: `varying vec3 pos;
 void main(){
 pos=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
 }`,
    fragmentShader: `uniform sampler2D noiseMap;
 varying vec3 pos;
 void main(){
 vec3 view=normalize(cameraPosition-pos);
 float d=length(cameraPosition-pos);
 vec2 uv=pos.xz;
 vec2 grain=texture2D(noiseMap,uv*vec2(.19,.46)).xy-.5;
 float pool=smoothstep(.24,.69,texture2D(noiseMap,uv*.0027).g*.72+texture2D(noiseMap,uv*.016).r*.28+.35*grain.x);
 float shine=pow(max(0.,dot(normalize(view.xz+vec2(.025*grain.y,0.)),vec2(-.01,.99995))),52.);
 vec2 street=mod(uv+54.,108.)-54.;
 float signs=exp(-.35*abs(abs(street.x)-6.6+grain.x*.74))*smoothstep(8.,15.,abs(street.y));
 vec3 neon=mix(vec3(.18,.8,.94),vec3(1.,.19,.46),smoothstep(.1,.75,sin(uv.y*.24)));
 float fresnel=pow(1.-clamp(view.y,0.,1.),2.);
 vec3 color=mix(vec3(.47,.51,.67),vec3(1.,.68,.37),shine);
 color=mix(color,neon,signs*.77);
 gl_FragColor=vec4(color,(.035+.38*pool)*(.35+shine*.77+signs*.72)*fresnel*(1.-smoothstep(35.,125.,d)));
 }`,
  }),
);
glints.rotation.copy(mirror.rotation);
glints.position.copy(mirror.position);
scene.add(glints);
// The outer pass already updated transforms. Reuse them during nested
// reflection renders and stagger the ocean and road at waterfront junctions.
function refreshReflection(surface, other, callback, args) {
  reflectionUsed = true;
  const visible = other.visible,
    previous = scene.matrixWorldAutoUpdate;
  other.visible = false;
  scene.matrixWorldAutoUpdate = false;
  try {
    callback.apply(surface, args);
  } finally {
    scene.matrixWorldAutoUpdate = previous;
    other.visible = visible;
  }
}
// Reproject the cached reflection through its original texture matrix.
const reflect = mirror.onBeforeRender,
  lastEye = new V(),
  lastRotation = new T.Quaternion();
let lastReflection = -Infinity,
  lastFov = 0;
mirror.onBeforeRender = function (r, world, eye) {
  if (reflectionUsed && Number.isFinite(lastReflection)) return;
  const now = performance.now(),
    level = quality.level;
  if (
    now - lastReflection < [200, 170, 125, 83][level] &&
    lastEye.distanceToSquared(eye.position) < 25 &&
    lastRotation.angleTo(eye.quaternion) < 0.1 &&
    Math.abs(eye.fov - lastFov) < 3
  )
    return;
  lastReflection = now;
  lastEye.copy(eye.position);
  lastRotation.copy(eye.quaternion);
  lastFov = eye.fov;
  refreshReflection(this, water, reflect, arguments);
};
if (low) mirror.visible = false;
const sea = new T.Mesh(
  new T.PlaneGeometry(108000, 51000),
  new T.MeshStandardMaterial({
    color: 0x238594,
    roughness: 0.27,
    metalness: 0.46,
    ...field("water"),
    normalMap: field("water").normalMap.clone(),
    normalScale: new T.Vector2(0.18, 0.18),
  }),
);
sea.material.normalMap.repeat.set(27000, 12750);
sea.rotation.x = -Math.PI / 2;
sea.position.set(54125, -1, -21500);
scene.add(sea);
// The coastal plane sits below street level. Only refresh its reflection
// near the waterfront. Never recursively reflect the other mirror.
const water = new Reflector(sea.geometry, {
  textureWidth: 512,
  textureHeight: 288,
  multisample: 0,
});
water.rotation.copy(sea.rotation);
water.position.copy(sea.position);
water.visible = false;
const wm = water.material;
wm.uniforms.skyTint = { value: scene.fog.color };
wm.uniforms.solarDir = solar.solarDir;
wm.uniforms.sunlight = solar.sunlight;
wm.uniforms.uTime = { value: 0 };
wm.vertexShader =
  "varying vec3 oceanPos;\n" +
  wm.vertexShader.replace(
    "vUv =",
    "oceanPos=(modelMatrix*vec4(position,1.)).xyz; vUv =",
  );
wm.fragmentShader =
  "varying vec3 oceanPos; uniform float uTime; uniform vec3 skyTint,solarDir; uniform float sunlight;\n" +
  wm.fragmentShader.replace(
    /vec4 base =[\s\S]*?1\.0 \);/,
    `
vec2 p=oceanPos.xz;
float t=uTime*.68;
vec2 waves=sin(p*.86+t+cos(p.yx*.43-t))+.42*cos(p.yx*1.72+t);
vec2 ref=vUv.xy/vUv.w+waves*vec2(.003,.011);
vec3 eye=normalize(cameraPosition-oceanPos);float edge=pow(1.-max(0.,eye.y),4.);vec3 swell=normalize(vec3(.08*waves.x,1.,.08*waves.y));float glint=pow(max(0.,dot(reflect(-eye,swell),solarDir)),125.);
float band=sin(p.x*1.74+waves.y+t)+cos(p.y*1.65+waves.x-t);
float caustic=exp(-6.*abs(band))*(1.-smoothstep(15.,70.,length(cameraPosition-oceanPos)));
vec3 floorColor=vec3(.017,.215,.24)+caustic*vec3(.29,.58,.41);
vec3 reflected=texture2D(tDiffuse,clamp(ref,vec2(.005),vec2(.995))).rgb;
vec3 surf=mix(floorColor*(.12+.88*sunlight),reflected,.16+.64*edge)+vec3(3.,2.3,1.2)*glint*sunlight;
gl_FragColor=vec4(mix(surf,skyTint,smoothstep(70.,330.,length(cameraPosition-oceanPos))),1.);
`,
  );
const surfaceReflect = water.onBeforeRender;
let waterUpdate = -Infinity;
water.onBeforeRender = function () {
  const time = performance.now();
  if (time - waterUpdate < (quality.level >= 3 ? 105 : 180)) return;
  if (reflectionUsed && Number.isFinite(waterUpdate)) return;
  // Let an overdue road reflection have the next frame on slower devices.
  if (mirror.visible && time - lastReflection > 165 && time - waterUpdate < 240)
    return;
  waterUpdate = time;
  refreshReflection(this, mirror, surfaceReflect, arguments);
};
scene.add(water);
