// Test both the camera cone and direction of travel (they differ in reverse,
// drifting or free look). Distances are metres, velocity is m/s.
export function spawnClear(p,x,z,sight){
 if(!sight)return true
 const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
 if(d<(sight.driving?20:8))return false
 const {velocity:v,view}=sight
 const speed=Math.hypot(v.x,v.z)
 const ahead=dx*v.x+dz*v.z
 if(speed>2 && ahead>0 && Math.abs(dx*v.z-dz*v.x)<speed*(9+.24*d) && d<Math.min(330,48+speed*3.2))return false
 return (dx*view.x+dz*view.z)<d*.43||d>=(sight.driving?158:72)
}
// Predict crossings, letting agents already in the lane finish crossing.
export function shouldYield(target,v,p,dir,pace){
 const speed=Math.hypot(v.x,v.z)
 if(speed<5||Math.abs(p.y-target.y)>3)return false
 const x=p.x-target.x,z=p.z-target.z
 const along=(x*v.x+z*v.z)/speed
 if(along<2||along>speed*2.1+6)return false
 const offset=(x*v.z-z*v.x)/speed
 const cross=(dir.x*v.z-dir.z*v.x)/speed
 return Math.abs(offset)>2.4 && offset*cross<0 &&
 Math.abs(offset)<3.2+Math.abs(cross)*pace*Math.min(2.1,along/speed+.45)
}
