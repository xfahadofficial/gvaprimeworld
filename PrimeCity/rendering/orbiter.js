import { T } from "../core.js";
// The packed Discovery scan has stretched UV islands across the fuselage.
// Use its native metre coordinates (+Z nose) to keep tile seams continuous.
export function orbiterPaint() {
  const m = new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.09 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 hullPoint;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nhullPoint=position;",
      );
    shader.fragmentShader =
      "varying vec3 hullPoint;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
vec3 p=hullPoint;
float x=abs(p.x);
float belly=-4.33-.052*p.z;
bool underside=p.y<belly || (x>3.0 && p.y<-3.88);
bool exhaust=p.z<-13.55 && p.y<1.0;
bool canopy=p.z>11.25 && p.z<14.5 && p.y>-.99-.28*(p.z-11.25) && p.y<-.16-.28*(p.z-11.25) && x<2.18;
bool dark=underside||exhaust||p.z>16.7||p.y>9.7||x>11.2;
vec3 cell=p*(dark?4.0:1.7);
vec3 edge=abs(fract(cell)-.5);
vec3 lines=smoothstep(vec3(.46),vec3(.5),edge)*clamp(vec3(1.)-fwidth(cell),0.,1.);
float seam=max(lines.x,max(lines.y,lines.z));
vec3 ceramic=dark?vec3(.032,.037,.05):vec3(.86,.86,.83);
if(p.y>1.0 && p.z<-9.0 && p.y<1.38)ceramic=vec3(.04,.075,.21);
if(canopy)ceramic=vec3(.009,.026,.051);
diffuseColor.rgb=ceramic*(1.-.23*seam);
`,
      );
  };
  return m;
}
