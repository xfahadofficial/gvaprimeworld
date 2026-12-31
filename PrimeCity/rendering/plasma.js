import { T } from "../core.js";
// Reusable shock layer, hottest at the stagnation point. Turbulence streams aft.
const plasma = new T.Mesh(
  new T.SphereGeometry(1, 48, 32),
  new T.ShaderMaterial({
    uniforms: { heat: { value: 0 }, clock: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec3 v;varying vec3 n;varying vec3 eye;
 uniform float clock;
 void main(){
 v=position;
 float aft=1.-smoothstep(-.9,.75,v.y);
 float wave=sin(18.*v.x+clock*13.+v.y*14.)*sin(15.*v.z+clock*7.);
 vec3 p=v;
 p.xz*=1.+aft*(.45+.13*wave);
 p.y-=aft*(.28+.16*wave);
 vec4 q=modelViewMatrix*vec4(p,1.);
 n=normalMatrix*normal;eye=-q.xyz;
 gl_Position=projectionMatrix*q;
 }`,
    fragmentShader: `varying vec3 v;varying vec3 n;varying vec3 eye;
 uniform float clock,heat;
 void main(){
 float a=atan(v.x,v.z);
 float turbulent=.5+.27*sin(17.*a+clock*5.+v.y*8.)+.18*sin(37.*a+clock*11.+v.y*18.);
 float rim=pow(1.-abs(dot(normalize(eye),normalize(n))),2.);
 float hot=smoothstep(.65,1.,v.y);
 vec3 c=mix(vec3(1.9,.13,.008),vec3(3.,1.9,.6),hot);
 float fade=smoothstep(-.94,.4,v.y+.45*turbulent);
 gl_FragColor=vec4(c,heat*fade*(.09+.86*rim+.36*hot)*(.5+turbulent));
 }`,
  }),
);
plasma.renderOrder = 6;
export function plasmaTrail(r, dt) {
  if (!r?.heat) {
    plasma.removeFromParent();
    return;
  }
  if (plasma.parent !== r.g) r.g.add(plasma);
  plasma.scale.set(r.space ? 8.7 : 4.6, 26, r.space ? 6.1 : 4.6);
  plasma.position.set(0, r.space ? 14 : 19, r.space ? 1 : 0);
  plasma.material.uniforms.heat.value = r.heat;
  plasma.material.uniforms.clock.value += dt;
}
