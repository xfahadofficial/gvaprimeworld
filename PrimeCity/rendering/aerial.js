import {T,scene} from '../core.js'
import {metros,hubs} from '../terrain/hubs.js'
import {bearing} from './decks.js'

// Keep the survey road network and shorelines visible beyond streaming range.
// A single cached image per metro avoids creating distant collision bodies.
const regions=[],blocks=[]
export async function prepareAerial(){
 for(const city of metros){
 const [w,n,e,s]=city.bounds
 const sheet=document.createElement('canvas')
 sheet.width=sheet.height=1536
 const ctx=sheet.getContext('2d',{willReadFrequently:true})
 ctx.setTransform(sheet.width/(e-w),0,0,sheet.height/(s-n),-(city.x+w)*sheet.width/(e-w),-(city.z+n)*sheet.height/(s-n))
 ctx.fillStyle=({dubai:'#b89b76',paris:'#969786',tokyo:'#707e82'})[city.id]
 ctx.fillRect(city.x+w,city.z+n,e-w,s-n)
 ctx.strokeStyle='#434c56';ctx.lineWidth=24;ctx.stroke(city.atlas)
 ctx.strokeStyle='#fed59b';ctx.lineWidth=8;ctx.stroke(city.atlas)
 if(city.sea){ctx.fillStyle='#174664';ctx.fill(city.sea,'evenodd')}
 const map=new T.CanvasTexture(sheet)
 map.colorSpace=T.SRGBColorSpace
 const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const plane=new T.Mesh(new T.PlaneGeometry(e-w,s-n),mat)
 plane.rotation.x=-Math.PI/2
 plane.position.set(city.x+(w+e)/2,.04,city.z+(s+n)/2)
 plane.visible=false;plane.renderOrder=-2
 scene.add(plane);regions.push(plane)
 // Only render the coarse survey outlines from above. Near the ground,
 // real facades and collision meshes are streamed by terrain/regions.
 const file=await fetch('/terrain/'+city.id+'-roofs.bin')
 if(!file.ok)continue
 const data=new Int16Array(await file.arrayBuffer())
 const material=new T.MeshLambertMaterial({color:0xffffff})
 // Scale windows by each surveyed footprint, sharing a single instanced draw.
 material.onBeforeCompile = shader => {
   const varying = "varying vec3 vFacade; varying float vRoof;\n";
   shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>", `
      #include <begin_vertex>
      float span=abs(normal.x)>.5?instanceMatrix[2].z:instanceMatrix[0].x;
      vRoof=abs(normal.y);
      vFacade=vec3(uv*max(vec2(1.),floor(vec2(span/2.65,instanceMatrix[1].y/3.4))),instanceMatrix[3].x);
   `);
   shader.fragmentShader = varying + shader.fragmentShader.replace("#include <color_fragment>", `
      #include <color_fragment>
      vec2 cell=abs(fract(vFacade.xy)-.5);
      vec2 aa=clamp(fwidth(vFacade.xy),vec2(.01),vec2(.45));
      vec2 panes=1.-smoothstep(vec2(.35,.31)-aa,vec2(.35,.31)+aa,cell);
      float tint=fract(sin(vFacade.z*.104)*495.23);
      vec3 facade=mix(diffuseColor.rgb,vec3(.064,.114,.17)+tint*.09,panes.x*panes.y*.88);
      diffuseColor.rgb=mix(facade,diffuseColor.rgb*(.42+.41*tint),vRoof);
   `);
 };
 const geometry=new T.BoxGeometry()
 const cluster=new T.InstancedMesh(geometry,material,data.length/5)
 const transform=new T.Matrix4(),color=new T.Color()
 for(let i=0;i<data.length;i+=5){
   const x=data[i],z=data[i+1],height=data[i+4]
   transform.makeScale(data[i+2],height,data[i+3]).setPosition(x,height*.5,z)
   cluster.setMatrixAt(i/5,transform)
   color.set(city.id==='paris'?0xcbc0ae:city.id==='tokyo'?0xa7adb2:0xc4b5a4)
   color.multiplyScalar(.56+.055*(i%13))
   cluster.setColorAt(i/5,color)
 }
 cluster.position.set(city.x,0,city.z)
 cluster.visible=false;scene.add(cluster);blocks.push(cluster)
 }
}
export function airView(ride,camera,p){
 const flying=ride?.kind==='plane'||ride?.glide
 const altitude=flying?Math.max(0,p.y):0
 const t=T.MathUtils.smoothstep(altitude,35,380)
 camera.far=1400+t*Math.max(15000,altitude*3)
 camera.near=.04+t*Math.min(2,.5+altitude*.0003)
 for(const block of blocks){
   block.visible=altitude>130
   if(block.visible)block.scale.y=T.MathUtils.smoothstep(altitude,130,310)
 }
 for(const m of regions){
  m.visible=altitude>90
  m.material.opacity=.94*T.MathUtils.smoothstep(altitude,90,360)
 }
}
export function flightMap(ctx,r){
 const p=r.root.position,b=bearing(r)
 const radius=Math.max(450,Math.min(7500,r.speed*5+p.y*1.5))
 ctx.fillStyle='#10344a';ctx.fillRect(0,0,260,260)
 ctx.save();ctx.translate(130,130);ctx.rotate(r.yaw)
 const k=130/radius
 ctx.scale(k,k);ctx.translate(-p.x,-p.z)
 for(const c of metros){
  const [w,n,e,s]=c.bounds
  ctx.fillStyle='#385954';ctx.fillRect(c.x+w,c.z+n,e-w,s-n)
  if(c.sea){ctx.fillStyle='#10344a';ctx.fill(c.sea,'evenodd')}
 }
 ctx.fillStyle='#839cab';ctx.fillRect(4324,-1601,100676,34)
 for(const [,x,z] of hubs){
  ctx.fillStyle='#6c8788';ctx.fillRect(x-400,z-540,870,1080)
  ctx.fillStyle='#ffffff';ctx.fillRect(x+435-2/k,z-520,4/k,1040)
 }
 ctx.restore()
 const angle=b.angle+r.yaw
 ctx.save();ctx.translate(130,130);ctx.rotate(angle)
 const len=Math.min(112,b.range*k)
 ctx.strokeStyle='#ff8cd8';ctx.lineWidth=4;ctx.setLineDash([8,6])
 ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(0,-len);ctx.stroke()
 ctx.fillStyle='#ffbceb';ctx.beginPath();ctx.moveTo(0,-len-10);ctx.lineTo(9,-len+7);ctx.lineTo(-9,-len+7);ctx.fill();ctx.restore()
}
