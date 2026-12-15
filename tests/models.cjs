// Run after npm run build. Exercise both the hosted viewer and the offline file.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function check(){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
   args:['--no-sandbox','--enable-unsafe-swiftshader']})
 try{
  for(const mobile of [true,false]){
   const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:860},isMobile:mobile,hasTouch:mobile})
   const failures=[]
   page.on('pageerror',error=>failures.push(error.message))
   page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,100))})
   if(mobile){
    // Load exactly the shipped single HTML file with networking denied,
    // matching the game's offline browser check on managed Chromium.
    const offline=fs.readFileSync('../Eighth-Saint-Models.html','utf8')
    await page.route(/^https?:/,r=>{
     if(r.request().isNavigationRequest())return r.fulfill({contentType:'text/html',body:offline})
     failures.push(r.request().url())
     return r.abort()
    })
   }
   page.setDefaultTimeout(240000)
   await page.goto(mobile?'http://localhost/model-inspection':'http://127.0.0.1:3000/models.html')
   await page.waitForSelector('#loading',{state:'hidden'})
   const click=async s=>mobile?page.tap(s):page.click(s)
   await click('#play')
   assert.match(await page.locator('#percent').innerText(),/^(100|[1-9]?[0-9])%$/)
   const snap=async id=>{
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await page.screenshot({path:'/tmp/saint-model-'+id+'.jpg',quality:95})
   }
   const width=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth])
   assert.ok(width[0]<=width[1]+1,width.join('/'))
   assert.equal(await page.locator('#weapons button').count(),8)
   assert.equal(await page.locator('.name:visible').count(),2)
   assert.equal(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0)),true)
   await snap(mobile?'phone':'desktop')
   await click('[data-id="heroine"]')
   await click('[data-id="bow"]')
   await click('[data-id="skill"]')
   await page.locator('#track').evaluate(el=>{el.value='340';el.dispatchEvent(new Event('input'))})
   assert.equal(await page.locator('#percent').innerText(),'34%')
   assert.equal(await page.locator('.name:visible').count(),1)
   await snap(mobile?'phone-bow':'bow')
   await click('[data-id="both"]')
   await click('#clay')
   await click('#above')
   await click('[data-id="run"]')
   await snap(mobile?'phone-run':'run')
   assert.equal(await page.locator('#clay').getAttribute('aria-pressed'),'true')
   await click('#reset')
   await click('#clay')
   if(!mobile){
    // Batch selection checks. The GLB tests already step every weapon through 41 poses.
    const states=await page.evaluate(()=>{
     const ids=['spear','daggers','axe','hammer','staff','tome','sword','attack','dash','hurt','spin','idle']
     return ids.map(id=>{
      const b=document.querySelector('[data-id="'+id+'"]')
      b.click()
      return b.getAttribute('aria-pressed')
     })
    })
    assert.ok(states.every(value=>value==='true'))
   }
   await click('#play')
   assert.equal(await page.locator('#play').getAttribute('aria-label'),'暫停')
   assert.deepEqual(failures,[])
   await page.close()
   console.log((mobile?'Offline touch':'Hosted desktop')+' viewer passed.')
  }
 }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
