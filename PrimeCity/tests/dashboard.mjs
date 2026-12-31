import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({channel:"chrome"});
try{
  const p=await browser.newPage();
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost:5058/**",async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==="/")return route.fulfill({contentType:"text/html",body:'<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><canvas></canvas><div id="perf"></div>'});
    if(!["/dashboard.css","/dashboard.js","/quality.js","/node_modules/three/build/three.module.js","/node_modules/three/build/three.core.js"].includes(path))return route.abort();
    return route.fulfill({body:await readFile("."+path),contentType:path.endsWith(".css")?"text/css":"text/javascript"});
  });
  await p.goto("http://localhost:5058/");
  await p.evaluate(async()=>{
    const d=window.d=await import("/dashboard.js"),T=await import("three");
    const s={inside:true},car=new T.Group();
    d.setupDashboard(s,()=>!d.paused(),()=>{},document.getElementById("perf"),document.querySelector("canvas"),()=>window.recovered=true,()=>({x:1,y:2,z:3}));
    d.instruments(s,{steer:.25,boost:true},car,4);
    if(!car.children[0]?.visible) throw Error("Missing exhaust");
  });
  await p.keyboard.press("Escape");
  assert(await p.locator("#options").isVisible());
  await p.selectOption("#fpsCap","30");
  assert.equal(await p.evaluate(()=>Array.from({length:60},(_,i)=>d.skipFrame(i*1000/60)).filter(Boolean).length),30);
  await p.check("#mobileMode");
  await p.fill("#command","position"); await p.press("#command","Enter");
  assert.equal(await p.textContent("#reply"),"1.0 / 2.0 / 3.0");
  await p.keyboard.press("Escape");
  assert(!await p.locator("#options").isVisible());
  assert(await p.locator("#pads").isVisible());
  await p.keyboard.press("r");
  assert(await p.evaluate(()=>window.recovered));
  assert.deepEqual(errors,[]);
  console.log("PASS Settings, console, touch, FPS cap, R, exhaust.");
}finally{await browser.close()}

