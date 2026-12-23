// Run after npm run build:pine. No web server or production debug hooks needed.
const {chromium}=require('playwright')
const {build}=require('esbuild')
const http=require('node:http')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..','build','web')
const src=path.resolve(__dirname,'..','src','pine')

async function browserBundle(){
  const main=fs.readFileSync(path.join(src,'main.ts'),'utf8')
  // Only the test page owns the clock. Real UI events drive travel, drops,
  // checkpointing and replay. The pilot submits ordinary combat inputs.
  const harness=`
    import {distance,inShape} from './strikeSpace'
    const requestAnimationFrame=()=>0
    const crypto={getRandomValues:()=>[41]}
    ${main}
    window.advance=(mode,ticks)=>{
      const f=run.fight,p=f.player
      const boss=f.enemies.find(e=>e.kind==='boss')
      const effects=run.onEffect
      const combat=mode==='bell'||mode==='break'||mode==='win'
      let kills=0, cuts=0, breaks=0
      // Count resolved events independently of the save. Summons, clones and
      // the destructible rope make fixed per-room enemy counts unreliable.
      run.onEffect=e=>{
        if(e.type==='death'&&e.target!==0&&!e.clone&&e.kind!=='rope')kills++
        if(e.type==='stagger'&&e.kind==='boss'){
          if(e.broken)breaks++
          else cuts++
        }
        effects(e)
      }
      for(let i=0;i<ticks&&enabled();i++){
        if(mode==='walk'&&!controls.walking)break
        if(mode==='bell'&&f.bellTime>0)break
        if(mode==='break'&&breaks)break
        if(combat&&!run.active)break
        const input=controls.read()
        if(!enabled())break
        if(combat&&f.enemies.length){
          const aim=f.enemies.find(e=>e.kind==='rope')||
            f.enemies.slice().sort((a,b)=>distance(p,a)-distance(p,b))[0]
          const d=distance(p,aim)
          input.aim=aim
          input.attack=true
          input.skill=!f.skillCd&&d<10
          input.potion=!f.potionCd&&p.hp<p.max*.52
          input.roll=!f.rollCd&&f.tells.some(t=>t.progress>=.88&&inShape(t,p))
          if(d>8)input.move={x:(aim.x-p.x)/d,z:(aim.z-p.z)/d}
        }
        run.step(input)
      }
      run.onEffect=effects
      frame(lastTime)
      return {room:run.room.id,active:!!run.active,clock:f.time,shot:f.primaryCd,save:readRecord(),
        kills,cuts,breaks,hp:p.hp,max:p.max,poise:boss?.poise,loadout:f.loadout}
    }
  `
  const result=await build({stdin:{contents:harness,resolveDir:src,loader:'ts'},bundle:true,write:false})
  return result.outputFiles[0].text
}

async function test(){
  fs.accessSync(path.join(root,'blackpine.html'))
  const bundle=await browserBundle()
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.woff2':'font/woff2',
    '.glb':'model/gltf-binary','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'}
  const server=http.createServer((req,res)=>{
    const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname)
    if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream')
    fs.createReadStream(file).pipe(res)
  })
  let browser
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
    const url='http://127.0.0.1:'+server.address().port+'/blackpine.html'
    browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
      args:['--no-sandbox','--enable-unsafe-swiftshader']})
    const p=await browser.newPage({viewport:{width:1280,height:800}})
    p.setDefaultTimeout(120000)
    const errors=[]
    const report=message=>{console.error(message);errors.push(message)}
    p.on('pageerror',e=>report(e.stack||e.message))
    p.on('console',m=>{if(m.type()==='error')report(m.text())})
    p.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())})
    await p.route('**/blackpine.js',route=>route.fulfill({contentType:'application/javascript',body:bundle}))
    const click=id=>p.locator('[data-go="'+id+'"]:visible').first().click()
    const press=key=>p.keyboard.press(key)
    const advance=(mode='idle',ticks=60*300)=>p.evaluate(([mode,n])=>window.advance(mode,n),[mode,ticks])
    const visible=selector=>p.locator(selector).waitFor({state:'visible'})
    const panel=id=>visible('#modal[data-page="'+id+'"]')
    async function visit(id){
      console.log('Entering',id)
      await click('walk-'+id)
      const state=await advance('walk',600)
      assert.equal(state.room,id)
      assert.ok(state.active,id+' should open an encounter')
    }
    let credited=0
    async function clear(){
      const state=await advance('win')
      credited+=state.kills
      assert.ok(state.hp>0&&!state.active,'Failed to clear '+state.room)
      assert.equal(state.save.checkpoint,state.room)
      assert.equal(state.save.kills,credited)
      assert.ok(state.save.streaks[state.room]>0)
      return state.save
    }
    async function collect(id,choice='take'){
      await click('drop-'+id)
      await advance('walk',600)
      await panel('loot')
      await click(choice)
      const state=await advance('idle',1)
      assert.ok(state.save.claimed.includes(id),id)
      return state
    }
    await p.goto(url)
    // The accelerated pilot would otherwise play several minutes of effects
    // within a single audio buffer.
    await click('audio')
    await p.evaluate(()=>localStorage.setItem('eighth-saint-v1','campaign-sentinel'))
    await click('help')
    await panel('help')
    await press('Escape')
    await click('new')
    await click('hero-1')
    await click('arm-bow')
    await click('begin')
    await visible('#world')
    await press('j')
    const start=await advance('idle',10)
    assert.ok(start.shot>0&&start.save.female&&start.save.weapon==='bow')
    await press('m')
    await visible('#chart')
    assert.equal((await advance()).clock,start.clock,'map must pause the clock')
    await press('Escape')
    await visit('square')
    const square=await clear()
    assert.equal(Number(await p.locator('#streak strong').textContent()),square.streaks.square)
    await collect('square-rune','take-split')
    await collect('square-gear')
    await press('b')
    await visible('#panel .attributes')
    await visible('#panel .modifiers')
    await click('socket-split')
    assert.deepEqual((await advance()).save.socketed,[])
    await click('socket-split')
    await press('Escape')
    await p.reload()
    await click('resume')
    await visible('#world')
    const restored=await advance('idle',1)
    assert.equal(restored.room,'square')
    assert.deepEqual(restored.save.socketed,['split'])
    assert.ok(restored.loadout.runes.includes('split'))
    assert.ok(Number.isInteger(restored.save.ranks.split))
    await visit('granary')
    await panel('challenge')
    await click('accept')
    const fallen=await advance() // No input. The encounter must be lethal.
    assert.equal(fallen.hp,0)
    assert.equal(fallen.save.kills,credited)
    assert.ok(!fallen.save.bonus?.includes('granary'))
    await panel('fallen')
    await click('retry')
    assert.equal((await advance('idle',1)).room,'square')
    await visit('granary')
    await panel('challenge')
    await click('accept')
    const granary=await clear()
    assert.ok(granary.bonus.includes('granary'))
    await collect('granary-rune','take-lightning')
    const reward=await collect('granary-chest')
    const legendary=reward.save.bag.find(g=>g.id==='granary')
    assert.equal(legendary.quality,3)
    assert.ok(legendary.legend&&reward.loadout.legend===legendary.legend)
    assert.equal(reward.hp,reward.max)
    assert.equal(Number(await p.locator('#life strong').textContent()),reward.max)
    assert.equal(await p.locator('#life small').textContent(),'／ '+reward.max)
    await visit('chapel')
    assert.match(await p.locator('#tactic').textContent(),/守燈/)
    await clear()
    await collect('chapel-gear')
    await visit('tower')
    await panel('ritual')
    await click('close')
    const exposed=await advance('break')
    assert.equal(exposed.breaks,1)
    assert.equal(exposed.poise,0)
    await visible('#boss.vulnerable')
    assert.equal(await p.locator('#guard i').evaluate(node=>node.style.width),'0%')
    const firstBell=await advance('bell')
    assert.ok(firstBell.active&&firstBell.hp>0)
    await visible('#boss.ringing')
    const finish=await advance('win')
    const won=finish.save
    assert.equal(exposed.cuts+firstBell.cuts+finish.cuts,3)
    await panel('won')
    console.log('Victory, checking replay')
    assert.equal(won.kills,credited+1)
    assert.equal(won.deaths,1)
    assert.equal(won.equipped,'tower')
    await click('home')
    await click('resume')
    await panel('won')
    await click('cycle')
    await p.locator('#modal').waitFor({state:'hidden'})
    const replay=(await advance('idle',1)).save
    assert.equal(replay.cycle,2)
    assert.equal(replay.equipped,'heirloom')
    assert.deepEqual(replay.cleared,['gate'])
    assert.deepEqual(replay.socketed,['split','lightning'])
    assert.deepEqual(replay.ranks,won.ranks)
    assert.deepEqual(replay.streaks,{})
    assert.equal(await p.evaluate(()=>localStorage.getItem('eighth-saint-v1')),'campaign-sentinel')
    assert.deepEqual(errors,[])
    console.log('Blackpine creation, combat, loot, reload, death, retry, bell, victory and replay passed.')
  }finally{
    await browser?.close()
    server.close()
  }
}
test().catch(error=>{console.error(error);process.exitCode=1})
