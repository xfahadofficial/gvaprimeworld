// Compact distant building silhouettes from the same local OSM footprints
// as the street-level meshes. Keep the largest landmark in each grid cell.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
for(const city of ['dubai','paris','tokyo']){
 const cells=new Map()
 function add(height,points){
 let left=Infinity,right=-Infinity,north=Infinity,south=-Infinity
 for(const [x,z] of points){
   left=Math.min(left,x);right=Math.max(right,x)
   north=Math.min(north,z);south=Math.max(south,z)
 }
 const x=(left+right)*.5,z=(north+south)*.5
 const w=Math.min(120,(right-left)*.84),d=Math.min(120,(south-north)*.84)
 if(w<3||d<3||height<3)return
 const grid=Math.hypot(x,z)<2600?62:city==='paris'?120:155
 const key=grid+':'+Math.floor(x/grid)+':'+Math.floor(z/grid)
 const score=height*Math.sqrt(w*d)
 if((cells.get(key)?.score||0)<score)cells.set(key,{score,span:[x,z,w,d,height]})
 }
 for(const [h,pts] of JSON.parse(readFileSync('terrain/'+city+'.json')).buildings)add(h,pts)
 const root='terrain/regions/'+city+'/'
 for(const key of Object.keys(JSON.parse(readFileSync(root+'index.json')).tiles)){
  for(const [w,pts] of JSON.parse(gunzipSync(readFileSync(root+key+'.gz'))))if(w< -1)add(-w,pts)
 }
 const data=new Int16Array([...cells.values()].flatMap(v=>v.span.map(Math.round)))
 console.log(city,cells.size,data.byteLength)
 writeFileSync('terrain/'+city+'-roofs.bin',data)
}
