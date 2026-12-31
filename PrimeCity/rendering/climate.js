// Local simulated weather, independent of the device's clock display.
// Smooth transitions keep visibility stable during a high-speed approach.
const profiles={clear:[0,0,.36],mist:[0,.84,.55],rain:[1,.52,2.1],overcast:[.08,.24,1.1]}
const sequence=['clear','overcast','rain','overcast','clear','mist']
export const climate={mode:'auto',rain:0,haze:0,wind:.36}
export function forecast(seconds){
 const phase=seconds/210
 const i=Math.floor(phase)%sequence.length
 const mode=profiles[climate.mode]
 const from=mode||profiles[sequence[i]],to=mode||profiles[sequence[(i+1)%sequence.length]]
 const t=Math.max(0,(phase%1-.75)*4),fade=t*t*(3-2*t)
 climate.rain=from[0]+(to[0]-from[0])*fade
 climate.haze=from[1]+(to[1]-from[1])*fade
 climate.wind=from[2]+(to[2]-from[2])*fade
 return climate
}
