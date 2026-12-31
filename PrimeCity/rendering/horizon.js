import { T, scene } from "../core.js";
import { hubs } from "../terrain/hubs.js";

// Local east/up/south frame at each launch pad. The distant Earth is sampled
// analytically so its real radius never enters the local depth buffer.
const sites = {
  Prime: [25.78, -80.19],
  "South Beach": [25.78, -80.13],
  Dubai: [25.25, 55.36],
  Paris: [49, 2.55],
  Tokyo: [35.55, 139.78],
};
export function orbitalHorizon(earth) {
  const map = earth?.getObjectByName("Object_4")?.material.map;
  if (!map) return () => {};
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => Math.random() * 256),
    256,
    256,
    T.RedFormat,
  );
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const uniforms = {
    land: { value: map },
    field: { value: noise },
    heightKm: { value: 0 },
    site: { value: new T.Vector2() },
    amount: { value: 0 },
  };
  const layer = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
    varying vec3 sight;
    void main(){
      vec2 v=position.xy;
      sight=vec3(v.x/projectionMatrix[0][0],v.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      // Retain shuttle, exhaust and station geometry in the foreground.
      vec4 z=projectionMatrix*vec4(0.,0.,-138.,1.);
      gl_Position=vec4(v,z.z/z.w,1.);
    }`,
      fragmentShader: `
    varying vec3 sight;
    uniform sampler2D land,field;
    uniform float heightKm,amount;
    uniform vec2 site;
    float f(vec2 p){return texture2D(field,p/256.).r;}
    float clouds(vec2 p){
      p+=vec2(f(p*.42),f(p*.36+17.))*1.8;
      mat2 turn=mat2(1.71,1.13,-1.13,1.71);
      float a=0.,w=.46;
      for(int i=0;i<6;i++){a+=w*f(p);p=turn*p;w*=.55;}
      return smoothstep(.46,.77,a);
    }
    void main(){
      vec3 ray=normalize(sight);
      float R=6371.,r=R+heightKm;
      float tangent=-sqrt(1.-R*R/(r*r));
      float above=ray.y-tangent;
      float wide=max(.0005,fwidth(above));
      // Solve the near intersection along each ray, including grazing angles.
      float b=r*min(ray.y,tangent);
      float t=-b-sqrt(max(0.,b*b-heightKm*(2.*R+heightKm)));
      vec3 n=normalize(ray*t+vec3(0.,r,0.));
      float lat=asin(clamp(n.y*sin(site.x)-n.z*cos(site.x),-1.,1.));
      float lon=site.y+atan(n.x,n.y*cos(site.x)+n.z*sin(site.x));
      vec2 uv=vec2(fract(.59+lon/6.2831853),.5-lat/3.14159265);
      vec3 base=texture2D(land,uv).rgb;
      float ocean=1.-smoothstep(.005,.041,base.g+base.r);
      vec3 ground=mix(base*.87+vec3(.03,.055,.09),vec3(.004,.045,.139),ocean);
      vec2 km=vec2(lon*cos(lat),lat)*R;
      float cloud=clouds(km*vec2(.009,.019));
      float detail=f(km*.37);
      ground*=1.-.26*clouds((km+vec2(9.,6.))*vec2(.009,.019));
      ground=mix(ground,vec3(.82,.91,1.)*(.68+.32*detail),cloud);
      float haze=pow(1.-clamp(dot(-ray,n),0.,1.),3.);
      ground=mix(ground,vec3(.26,.54,.93),haze*.88);
      float thickness=clamp(32./sqrt(heightKm*(12742.+heightKm)),.002,.044);
      float limb=exp(-abs(above)/thickness);
      vec3 sky=vec3(.0006,.001,.004)+vec3(.015,.16,.59)*exp(-max(0.,above)/(thickness*1.7));
      vec3 c=mix(ground,sky,smoothstep(-wide,wide,above));
      c+=vec3(.29,.64,1.)*limb;
      // Fade through the upper cloud deck as the local city loses detail.
      float veil=4.*amount*(1.-amount);
      c=mix(c,vec3(.45,.64,.84),veil*.68);
      gl_FragColor=vec4(c,amount);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  layer.name = "Orbital horizon";
  layer.visible = layer.frustumCulled = false;
  layer.renderOrder = -1000;
  scene.add(layer);
  return (p, h, ride) => {
    const descent = ride?.heat > 0;
    layer.visible = h > (descent ? 39 : 70);
    if (!layer.visible) return;
    uniforms.heightKm.value = h;
    uniforms.amount.value = T.MathUtils.smoothstep(
      h,
      descent ? 39 : 70,
      descent ? 87 : 123,
    );
    const [city] = hubs.reduce((a, b) =>
      Math.abs(p.x - a[1]) < Math.abs(p.x - b[1]) ? a : b,
    );
    uniforms.site.value
      .fromArray(sites[city] || sites.Prime)
      .multiplyScalar(Math.PI / 180);
    if (ride?.orbitPhase) {
      const v = uniforms.site.value,
        phase = ride.orbitPhase,
        tilt = 0.52;
      const a =
        Math.sin(v.x) * Math.cos(phase) +
        Math.cos(v.x) * Math.sin(phase) * Math.sin(tilt);
      v.y +=
        Math.atan2(
          Math.sin(phase) * Math.cos(tilt),
          Math.cos(v.x) * Math.cos(phase) -
            Math.sin(v.x) * Math.sin(phase) * Math.sin(tilt),
        ) -
        ride.orbitTime * 7.292115e-5;
      v.x = Math.asin(a);
    }
  };
}
