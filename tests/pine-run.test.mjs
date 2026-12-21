import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles:[bundle]}=await build({
  stdin:{
    resolveDir:fileURLToPath(new URL('../src/pine/',import.meta.url)),
    contents:`
      export {Run} from './run'
      export {createRecord,readRecord,saveRecord,checkpointKey,nextCycle,offer,gear} from './rewards'
      export {distance,inShape} from './strikeSpace'
    `
  },
  bundle:true,platform:'node',format:'esm',write:false,
  footer:{js:'//# sourceURL=pine-run-test-bundle.mjs'}
})
const {Run,createRecord,readRecord,saveRecord,checkpointKey,nextCycle,offer,gear,distance,inShape}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))

// npm test shares one process with the main campaign's storage mock.
function isolate(t){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const campaign='eighth-saint-v1', original='{"level":23}'
  const slots=new Map([[campaign,original]])
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>slots.get(key)??null,
    setItem:(key,value)=>slots.set(key,value)
  }})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'localStorage',before)
    else delete globalThis.localStorage
    assert.equal(slots.get(campaign),original)
    assert.deepEqual([...slots.keys()],[campaign,checkpointKey])
  })
  assert.equal(readRecord(),null)
}

// Only send ordinary inputs. Never place a hero in a room or edit an enemy's HP.
const idle={move:{x:0,z:0},aim:null,attack:false,skill:false,roll:false,potion:false}
const toward=(p,q)=>({x:(q.x-p.x)/distance(p,q),z:(q.z-p.z)/distance(p,q)})
function walk(run,target){
  const p=run.fight.player
  for(let tick=0;tick<60*8;tick++){
    if(run.active||distance(p,target)<.15)return
    run.step({...idle,move:toward(p,target)})
  }
  assert.fail('Blocked on the road from '+run.room.id)
}

function visit(run,id){
  const route=run.routes.find(r=>r.to===id)
  assert.ok(route,run.room.id+' has no exit to '+id)
  for(const node of route.path)walk(run,node)
  assert.equal(run.room.id,id)
  if(run.active)assert.deepEqual(run.routes,[])
}

function clear(run,id){
  assert.equal(run.active?.id,id)
  const f=run.fight,p=f.player
  const range={bow:8,sword:2,staff:4}[run.data.weapon]
  for(let tick=0;tick<60*90 && run.active;tick++){
    const aim=f.enemies.find(u=>u.kind==='rope')||
      f.enemies.slice().sort((a,b)=>distance(p,a)-distance(p,b))[0]
    if(!aim){run.step(idle);continue}
    const roll=!f.rollCd && f.tells.some(t=>t.progress>=.88 && inShape(t,p))
    run.step({
      move:distance(p,aim)>range?toward(p,aim):idle.move,
      aim,attack:true,skill:!f.skillCd && distance(p,aim)<range+2,
      roll,potion:p.hp<p.max*.52 && !f.potionCd
    })
    assert.ok(p.hp>0,'Hero fell in '+id)
  }
  assert.equal(run.active,null,'Timed out in '+id)
  assert.equal(readRecord().checkpoint,id)
}

function collect(run,zone,rune=offer(run.data,zone)[0]){
  walk(run,run.zone(zone))
  for(const {id,type} of run.drops.filter(d=>d.id.startsWith(zone+'-'))){
    const choice=type==='rune'?rune:undefined
    run.take(id,choice)
    assert.ok(run.data.claimed.includes(id),id)
    const saved=structuredClone(run.data)
    run.take(id,choice)
    assert.deepEqual(run.data,saved)
  }
  assert.equal(run.drops.length,0)
  assert.deepEqual(readRecord(),JSON.parse(JSON.stringify(run.data)))
}

test('Blackpine rejects damaged checkpoints and gear without altering the campaign',t=>{
  isolate(t)
  const valid=createRecord(41,false,'staff')
  valid.cleared.push('square')
  valid.checkpoint='square'
  valid.claimed.push('square-gear')
  valid.bag.push(gear(valid,'square',1))
  valid.equipped='square'
  assert.ok(saveRecord(valid))
  assert.equal(new Run(readRecord()).room.id,'square')
  for(const patch of [
    {version:2},{seed:null},{cycle:0},{deaths:-1},{kills:1.5},{female:'yes'},{weapon:'wand'},
    {checkpoint:'tower'},{cleared:['gate','bog'],checkpoint:'bog'},{cleared:'gate-square'},
    {cleared:['gate','square','tower'],checkpoint:'tower'},{claimed:[]},{curse:true},
    {claimed:['crypt-gear']},{claimed:['square-gear','square-gear']},{claimed:['square-unknown']},
    {owned:['ember']},{owned:['spin','spin']},{socketed:['spin']},
    {owned:['spin','crack','fire','echo'],socketed:['spin','crack','fire','echo']},
    {bag:[null]},{bag:[...valid.bag,...valid.bag]},{equipped:'missing'}
  ]){
    saveRecord({...valid,...patch})
    assert.equal(readRecord(),null,JSON.stringify(patch))
  }
  for(const field of [
    {id:'bog'},{name:'fake'},{icon:'fake'},{rune:'fire'},{quality:3},{hp:0},{power:999},{power:4.5}
  ]){
    saveRecord({...valid,bag:[{...valid.bag[0],...field}]})
    assert.equal(readRecord(),null,JSON.stringify(field))
  }
  localStorage.setItem(checkpointKey,'{')
  assert.equal(readRecord(),null)
})

test('Blackpine requires movement, preserves loot and rolls back a failed encounter',t=>{
  isolate(t)
  const run=new Run(createRecord(41,false,'sword'))
  const {x,z}=run.fight.player
  for(let i=0;i<60*10;i++)run.step({...idle,attack:true})
  assert.equal(distance({x,z},run.fight.player),0)
  assert.deepEqual(run.data.cleared,['gate'])
  visit(run,'square')
  clear(run,'square')
  walk(run,run.zone('square'))
  run.take('square-rune','lightning')
  assert.deepEqual(run.data.claimed,[])
  run.take('square-rune','crack')
  const resume=new Run(readRecord())
  assert.deepEqual(resume.drops.map(d=>d.id),['square-gear'])
  collect(resume,'square')
  const saved=readRecord()
  visit(resume,'granary')
  for(let i=0;i<60*12 && !resume.runKills;i++)resume.step({...idle,attack:true})
  assert.ok(resume.runKills>0)
  for(let i=0;i<60*90 && resume.fight.player.hp>0;i++)resume.step(idle)
  assert.equal(resume.fight.player.hp,0)
  resume.step(idle)
  assert.deepEqual(readRecord(),{...saved,deaths:1})
  resume.retry()
  assert.equal(resume.room.id,'square')
  assert.equal(resume.active,null)
  assert.equal(resume.runKills,0)
  assert.equal(resume.fight.player.hp,resume.fight.player.max)
  assert.deepEqual(resume.drops,[])
  assert.deepEqual(resume.fight.loadout.runes,['crack'])
  visit(resume,'granary')
  clear(resume,'granary')
  collect(resume,'granary','fire')
  assert.equal(resume.data.kills,14)
  assert.deepEqual(resume.data.socketed,['crack','fire'])
})

for(const branch of ['granary','graves']){
  test('Blackpine plays through '+branch+' and inherits one trophy on replay',t=>{
    isolate(t)
    const run=new Run(createRecord(41,true,'bow'))
    let victories=0,interrupted=false
    run.onChange=event=>{if(event==='victory')victories++}
    visit(run,'square')
    clear(run,'square')
    collect(run,'square','split')
    assert.deepEqual(run.routes.map(r=>r.to).sort(),['gate','granary','graves'])
    visit(run,branch)
    clear(run,branch)
    collect(run,branch,branch==='granary'?'lightning':'blood')
    if(branch==='graves'){
      assert.ok(run.data.curse)
      visit(run,'crypt')
      clear(run,'crypt')
      collect(run,'crypt')
      assert.equal(run.data.bag.find(g=>g.id==='crypt').quality,3)
      visit(run,'graves')
      assert.equal(run.active,null)
    }else{
      assert.equal(run.data.equipped,'granary')
      assert.ok(run.fight.loadout.runes.includes('lightning'))
    }
    visit(run,'chapel')
    clear(run,'chapel')
    collect(run,'chapel')
    assert.ok(!run.data.cleared.includes(branch==='granary'?'graves':'granary'))
    visit(run,'tower')
    const boss=run.fight.enemies.find(e=>e.kind==='boss')
    run.onEffect=e=>{if(e.type==='stagger'&&e.target===boss.id)interrupted=true}
    clear(run,'tower')
    assert.ok(interrupted,'Cutting the rope should stagger the boss')
    for(let i=0;i<120;i++)run.step({...idle,attack:true})
    assert.equal(victories,1)
    const won=readRecord()
    // The bell rope is scenery. Only count the boss and regular packs.
    assert.equal(won.kills,branch==='granary'?24:30)
    assert.equal(won.bag.filter(g=>g.id==='tower').length,1)
    assert.equal(won.equipped,'tower')
    const resumed=new Run(won)
    resumed.step(idle)
    assert.deepEqual(won,readRecord())
    const replay=nextCycle(won,42)
    assert.equal(replay.cycle,2)
    assert.equal(replay.seed,42)
    assert.deepEqual(replay.bag,[{...won.bag.find(g=>g.id==='tower'),id:'heirloom'}])
    assert.equal(replay.equipped,'heirloom')
    assert.deepEqual(replay.owned,won.owned)
    assert.deepEqual(replay.socketed,won.socketed)
    assert.deepEqual(replay.cleared,['gate'])
    assert.deepEqual(replay.claimed,[])
    assert.equal(replay.curse,false)
    assert.deepEqual(won,readRecord())
    assert.ok(saveRecord(replay))
    const again=new Run(readRecord())
    assert.equal(again.room.id,'gate')
    assert.deepEqual(again.data,replay)
    visit(again,'square')
    clear(again,'square')
    t.diagnostic(Math.round(run.fight.time)+' s, '+won.kills+' kills')
  })
}
