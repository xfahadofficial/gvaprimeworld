import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome'})
try {
 const p=await browser.newPage()
 await p.route('http://127.0.0.1:5050/music-test',route=>route.fulfill({contentType:'text/html',body:'<body><script type="module" src="/music.js"></script></body>'}))
 await p.goto('http://127.0.0.1:5050/music-test')
 await p.locator('.reveal').click()
 for(const width of [1280,844]){
  await p.setViewportSize({width,height:width===844?390:720})
  const links=p.locator('.spotifyLinks a')
  assert.equal(await links.count(),2)
  for(const a of await links.all()){
   await a.click({trial:true,timeout:3000})
   const u=new URL(await a.getAttribute('href'))
   assert.equal(u.searchParams.get('continue')||u.href,'https://open.spotify.com/collection/playlists')
   assert.equal(await a.getAttribute('target'),'_blank')
  }
 }
 console.log('PASS desktop and landscape Spotify link targets and clickability')
}finally{await browser.close()}
