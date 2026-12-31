import { drawEffects } from "./effects.js";
import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { quality, lite } from "../quality.js";
const vertexShader = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const pack = (values) =>
  Object.fromEntries(
    Object.entries(values).map(([k, value]) => [k, { value }]),
  );
const pass = (uniforms, fragmentShader, toneMapped = false) =>
  new FullScreenQuad(
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      toneMapped,
    }),
  );
// Focus stays on the road centre and the vehicle. Apply the shutter
// before the cockpit and HUD so the instruments remain legible.
const shutter = `
uniform float motion;
vec3 streak(sampler2D frame,vec2 uv,vec3 center){
 vec2 dir=uv-vec2(.5,.52);
 float gain=motion*smoothstep(.12,.49,length(dir*vec2(1.,.52)));
 if(gain<.01)return center;
 vec2 stepUV=dir*.009*gain;
 return (center*2.+texture2D(frame,uv-stepUV).rgb+texture2D(frame,uv+stepUV).rgb+texture2D(frame,uv-2.*stepUV).rgb+texture2D(frame,uv+2.*stepUV).rgb)/6.;
}
vec3 grade(vec3 rgb){
 float l=dot(rgb,vec3(.2126,.7152,.0722));
 vec3 split=mix(vec3(.95,1.017,1.055),vec3(1.045,1.008,.964),smoothstep(.08,.83,l));
 return clamp((mix(vec3(l),rgb,1.07)*split-.38)*1.035+.38,0.,1.);
}`;
const speedFactor = (speed) =>
  matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : T.MathUtils.smoothstep(speed, 55, 230);
function directPass(renderer) {
  let frame;
  const u = pack({ frame: null, motion: 0 }),
    size = new T.Vector2();
  const resolve = pass(
    u,
    shutter +
      `varying vec2 v;uniform sampler2D frame;
 void main(){gl_FragColor=vec4(grade(streak(frame,v,texture2D(frame,v).rgb)),1.);}`,
  );
  return (scene, camera, speed = 0) => {
    renderer.render(scene, camera);
    drawEffects(renderer, camera);
    u.motion.value = speedFactor(speed);
    // The direct path uses the already tone-mapped framebuffer only at speed.
    if (u.motion.value < 0.02) return;
    renderer.getDrawingBufferSize(size);
    if (
      !frame ||
      frame.image.width !== size.x ||
      frame.image.height !== size.y
    ) {
      frame?.dispose();
      frame = new T.FramebufferTexture(size.x, size.y);
      frame.magFilter = frame.minFilter = T.LinearFilter;
      u.frame.value = frame;
    }
    renderer.copyFramebufferToTexture(frame);
    resolve.render(renderer);
  };
}
// Render HDR once. A quarter-size target packs bright energy and ambient
// visibility together. Integrate haze and bloom at half width and height,
// then composite over the full-resolution scene (including sharp silhouettes).
export function createPipeline(renderer) {
  const direct = directPass(renderer);
  if (lite || !renderer.extensions.has("EXT_color_buffer_float")) return direct;
  const hdr = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const bright = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const veil = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
  });
  const size = new T.Vector2();
  const u = pack({
    motion: 0,
    colorTex: hdr.texture,
    depthTex: hdr.depthTexture,
    texel: new T.Vector2(),
    nearFar: new T.Vector2(),
    inverseProjection: new T.Matrix4(),
    worldEye: new T.Matrix4(),
    clock: 0,
    haze: new T.Color(),
    airDensity:0,
  });
  const common = `varying vec2 v;uniform sampler2D depthTex,colorTex;uniform vec2 texel,nearFar;
 float depthAt(vec2 p){float d=texture2D(depthTex,p).r;return nearFar.x*nearFar.y/(nearFar.y-d*(nearFar.y-nearFar.x));}`;
  const pre = pass(
    u,
    common +
      `
 vec3 brightPixel(vec2 p){
 vec3 c=min(texture2D(colorTex,p).rgb,vec3(9.));
 return c*smoothstep(.84,1.9,max(c.r,max(c.g,c.b)));
 }
 void main(){
 vec2 d=texel*.85;
 vec3 emission=(brightPixel(v+d)+brightPixel(v-d)+brightPixel(v+vec2(d.x,-d.y))+brightPixel(v+vec2(-d.x,d.y)))*.25;
 float z=depthAt(v),ao=0.;
 vec2 dir=vec2(.92388,.38268);
 // Opposed samples reject a smooth plane. Limit occluders to a local shell.
 for(int i=0;i<4;i++){
 vec2 offset=dir*texel*clamp(134./max(z,1.),2.5,15.);
 float a=z-depthAt(v+offset),b=z-depthAt(v-offset);
 float valley=max(0.,min(a,.65)+min(b,.65));
 ao+=smoothstep(.018,.24,valley)*(1.-smoothstep(.55,1.55,max(a,b)));
 dir=mat2(.7071,.7071,-.7071,.7071)*dir;
 }
 gl_FragColor=vec4(emission,1.-.104*ao);
 }`,
  );
  const integrate = pass(
    { ...u, glow: { value: bright.texture } },
    common +
      `
 uniform sampler2D glow;uniform mat4 inverseProjection,worldEye;uniform float clock;uniform vec3 haze;uniform float airDensity;
 void main(){
 vec3 bloom=texture2D(glow,v).rgb*.2;
 vec2 dir=vec2(1.,0.);
 for(int i=0;i<8;i++){
 bloom+=texture2D(glow,v+dir*texel*4.6).rgb*.065+texture2D(glow,v+dir*texel*10.4).rgb*.035;
 dir=mat2(.7071,.7071,-.7071,.7071)*dir;
 }
 float z=depthAt(v);
 vec4 ray=inverseProjection*vec4(v*2.-1.,1.,1.);
 vec3 march=mat3(worldEye)*ray.xyz/(-ray.z)*min(z,175.)/6.;
 vec3 pt=worldEye[3].xyz+march*.5,inscatter=vec3(0.);
 float tr=1., stepLength=length(march);
 for(int i=0;i<6;i++){
 float layer=exp(-max(0.,pt.y)*.115);
 float cloud=.76+.24*sin(pt.x*.12+clock*.21+sin(pt.z*.13));
 float density=layer*cloud*airDensity;
 float neon=exp(-abs(abs(mod(pt.x+54.,108.)-54.)-10.)*.47);
 float stepT=exp(-stepLength*density);
 inscatter+=tr*(1.-stepT)*(haze+neon*vec3(.84,.08,.41));
 tr*=stepT;pt+=march;
 }
 gl_FragColor=vec4(inscatter+.135*bloom,tr);
 }`,
  );
  const finish = pass(
    { ...u, glow: { value: bright.texture }, veilTex: { value: veil.texture } },
    common +
      shutter +
      `
 uniform sampler2D glow,veilTex;
 void main(){
 vec4 fog=texture2D(veilTex,v);
 vec3 c=texture2D(colorTex,v).rgb;
 // Filter high contrast edges in the HDR resolve, retaining detail on flat surfaces.
 vec3 a=texture2D(colorTex,v+vec2(texel.x,0.)).rgb;
 vec3 b=texture2D(colorTex,v-vec2(texel.x,0.)).rgb;
 vec3 d=texture2D(colorTex,v+vec2(0.,texel.y)).rgb;
 vec3 e=texture2D(colorTex,v-vec2(0.,texel.y)).rgb;
 vec3 w=vec3(.2126,.7152,.0722);
 vec2 gradient=vec2(dot(a-b,w),dot(d-e,w));
 float edge=smoothstep(.15,.55,length(gradient)/(.25+dot(c,w)));
 // Recover fine surface detail without halos or extra texture reads.
 vec3 lo=min(min(a,b),min(d,e)), hi=max(max(a,b),max(d,e));
 c=clamp(c+.23*(1.-edge)*(c-.25*(a+b+d+e)),min(c,lo),max(c,hi));
 c=mix(c,abs(gradient.x)>abs(gradient.y)?.5*(d+e):.5*(a+b),.27*edge);
 c=streak(colorTex,v,c);float ao=texture2D(glow,v).a;
 // Do not let the horizon's haze bleed across a near vehicle edge.
 float opacity=min(1.-fog.a,depthAt(v)*.004);
 float coverage=min(1.,(opacity+.01)/(1.01-fog.a));
 gl_FragColor=vec4(c*ao*(1.-opacity)+fog.rgb*coverage,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb=grade(gl_FragColor.rgb);
 }`,
    true,
  );
  return (scene, camera, speed = 0) => {
    if (quality.level === 0) {
      if (hdr.width > 1) {
        hdr.setSize(1, 1);
        bright.setSize(1, 1);
        veil.setSize(1, 1);
      }
      return direct(scene, camera, speed);
    }
    u.motion.value = speedFactor(speed);
    renderer.getDrawingBufferSize(size);
    hdr.setSize(size.x, size.y);
    bright.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4));
    veil.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    u.texel.value.set(1 / size.x, 1 / size.y);
    u.nearFar.value.set(camera.near, camera.far);
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.clock.value = performance.now() * 0.001;
    u.haze.value.copy(scene.fog.color);u.airDensity.value=scene.fog.density*.4;
    renderer.setRenderTarget(hdr);
    renderer.render(scene, camera);
    u.worldEye.value.copy(camera.matrixWorld);
    drawEffects(renderer, camera);
    renderer.setRenderTarget(bright);
    pre.render(renderer);
    renderer.setRenderTarget(veil);
    integrate.render(renderer);
    renderer.setRenderTarget(null);
    finish.render(renderer);
  };
}
