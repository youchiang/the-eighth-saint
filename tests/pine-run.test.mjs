import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles:[bundle]}=await build({
  stdin:{
    resolveDir:fileURLToPath(new URL('../src/pine/',import.meta.url)),
    contents:`
      export {Run} from './run'
      export {Encounter,waves,streakSeconds} from './encounters'
      export {Fight} from './fight'
      export {createRecord,readRecord,saveRecord,checkpointKey,nextCycle,offer,gear} from './rewards'
      export {distance,inShape} from './strikeSpace'
    `
  },
  bundle:true,platform:'node',format:'esm',write:false,
  footer:{js:'//# sourceURL=pine-run-test-bundle.mjs'}
})
const {Run,Encounter,waves,streakSeconds,Fight,createRecord,readRecord,saveRecord,checkpointKey,nextCycle,offer,gear,distance,inShape}=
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
  const f=run.fight,p=f.player,room=run.encounter,before=run.data.kills
  const range={bow:7.5,sword:2,staff:4.5}[run.data.weapon]
  const priority=u=>u.kind==='rope'?-100:distance(p,u)-(u.summoner?5:0)
  // Minimum from authored packs, upper bound from observed reinforcements and
  // revivals. Count distinct enemy bodies, never the rope or a mirror image.
  const spawned=new Set(),visited=new Set()
  let minimum=0
  for(let tick=0;tick<60*300 && run.active;tick++){
    if(!visited.has(room.wave)){
      visited.add(room.wave)
      minimum+=room.current.roles.length
      if(id==='crypt'&&room.wave===waves.crypt.length){
        assert.ok(f.enemies.some(e=>e.kind==='warden'&&e.affix),'Missing hidden elite')
      }
      if(id==='granary'&&room.accepted&&room.wave===room.total-1){
        assert.ok(f.enemies.some(e=>e.kind==='warden'&&e.affix),'Missing chest guardian')
        minimum++
      }
    }
    for(const enemy of f.enemies)if(enemy.kind!=='rope'&&!enemy.clone)spawned.add(enemy.id)
    const aim=f.enemies.slice().sort((a,b)=>priority(a)-priority(b))[0]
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
  const saved=readRecord()
  assert.equal(saved.checkpoint,id)
  assert.equal(visited.size,room.total)
  assert.ok(spawned.size>=minimum,'Missing authored pack in '+id)
  assert.equal(saved.kills-before,spawned.size,'Kill credit in '+id)
  assert.ok(room.peak>0&&room.peak<=spawned.size)
  assert.equal(saved.streaks[id],room.peak)
  assert.equal(saved.bonus?.includes(id)??false,room.accepted)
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
  resume.encounter.choose(true)
  assert.ok(resume.encounter.accepted)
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
  assert.equal(resume.encounter,undefined)
  assert.equal(resume.fight.player.hp,resume.fight.player.max)
  assert.deepEqual(resume.drops,[])
  // Streak-upgraded trinkets can attach an additional rune in the square.
  const affix=saved.bag.find(item=>item.id===saved.equipped).rune
  assert.deepEqual(resume.fight.loadout.runes,[...new Set(['crack',affix].filter(Boolean))])
  visit(resume,'granary')
  assert.equal(resume.encounter.decided,false)
  resume.encounter.choose(false)
  resume.encounter.choose(true)
  assert.equal(resume.encounter.accepted,false,'The challenge cannot be changed mid-encounter')
  clear(resume,'granary')
  collect(resume,'granary','fire')
  assert.equal(resume.data.bonus,undefined)
  assert.deepEqual(resume.data.socketed,['crack','fire'])
})

for(const branch of ['granary','graves']){
  test('Blackpine plays through '+branch+' and inherits one trophy on replay',t=>{
    isolate(t)
    const run=new Run(createRecord(41,true,'bow'))
    let victories=0,cuts=0
    run.onChange=event=>{if(event==='victory')victories++}
    visit(run,'square')
    clear(run,'square')
    collect(run,'square','split')
    assert.deepEqual(run.routes.map(r=>r.to).sort(),['gate','granary','graves'])
    visit(run,branch)
    const startHp=run.fight.player.hp
    run.encounter.choose(true)
    run.encounter.choose(true)
    assert.equal(run.fight.player.hp,branch==='graves'?Math.ceil(startHp*.75):startHp)
    assert.equal(readRecord().bonus,undefined,'Rewards must wait until the room is safe')
    clear(run,branch)
    collect(run,branch,branch==='granary'?'lightning':'blood')
    if(branch==='graves'){
      assert.ok(run.data.curse)
      assert.ok(run.data.ranks.blood>=2)
      visit(run,'crypt')
      run.encounter.choose(true)
      assert.equal(run.encounter.total,waves.crypt.length+1)
      clear(run,'crypt')
      collect(run,'crypt')
      assert.equal(run.data.bag.find(g=>g.id==='crypt').quality,3)
      visit(run,'graves')
      assert.equal(run.active,null)
    }else{
      assert.equal(run.data.equipped,'granary')
      assert.equal(run.data.bag.find(g=>g.id==='granary').quality,3)
      assert.ok(run.fight.loadout.runes.includes('lightning'))
    }
    visit(run,'chapel')
    assert.ok(run.stageDrops.some(d=>d.type==='shrine'))
    clear(run,'chapel')
    assert.ok(!run.stageDrops.some(d=>d.type==='shrine'))
    collect(run,'chapel')
    assert.ok(!run.data.cleared.includes(branch==='granary'?'graves':'granary'))
    visit(run,'tower')
    const boss=run.fight.enemies.find(e=>e.kind==='boss')
    run.onEffect=e=>{if(e.type==='stagger'&&e.target===boss.id&&!e.broken)cuts++}
    clear(run,'tower')
    assert.equal(cuts,3,'Each bell must be interruptible independently of guard breaks')
    for(let i=0;i<120;i++)run.step({...idle,attack:true})
    assert.equal(victories,1)
    const won=readRecord()
    assert.deepEqual(won.bonus,branch==='granary'?['granary']:['graves','crypt'])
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
    assert.deepEqual(replay.ranks,won.ranks)
    assert.deepEqual(replay.streaks,{})
    assert.equal(replay.bonus,undefined)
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

// Drive the room clock separately to test failure boundaries without depending
// on how aggressively the integration pilot chooses to hunt each summoner.
function encounter(id){
  const f=new Fight({x:0,z:0},false,{weapon:'sword',power:26,maxHp:220,runes:[]},()=>true,41)
  return {f,room:new Encounter({id,x:0,z:0},f,41,1)}
}

test('Blackpine kill chains expire, but keep the best streak for the reward roll',()=>{
  const {f,room}=encounter('square')
  for(let i=0;i<5;i++){
    f.time+=streakSeconds-.1
    room.killed(f.player,'skeleton')
  }
  assert.equal(room.streak,5)
  f.time+=streakSeconds+.1
  room.tick()
  assert.equal(room.streak,0)
  room.killed(f.player,'ghoul')
  assert.equal(room.streak,1)
  assert.equal(room.peak,5)
})

test('Blackpine grave callers revive fallen melee enemies twice per wave, never casters',()=>{
  const {f,room}=encounter('graves')
  while(!f.enemies.some(e=>e.summoner)){
    f.enemies=[]
    assert.ok(room.next(),'Graveyard never fielded a caller')
  }
  room.killed(f.player,'mage')
  room.tick()
  assert.equal(room.reviveIn,0)
  for(let n=0;n<3;n++)room.killed(f.player,'skeleton')
  const initial=f.enemies.length
  for(let n=1;n<=2;n++){
    room.tick()
    assert.ok(room.reviveIn>0)
    f.time+=room.reviveIn+.01
    room.tick()
    assert.equal(f.enemies.length,initial+n)
    assert.equal(f.enemies.at(-1).kind,'skeleton')
  }
  room.tick()
  assert.equal(room.reviveIn,0)
  assert.equal(f.enemies.length,initial+2)
})

test('Blackpine guarding a lamp preserves it across waves, losing one allows the next to light',()=>{
  const {f,room}=encounter('chapel')
  const first={...room.ward}
  f.enemies[0].x=first.x
  f.enemies[0].z=first.z
  const threatened={x:first.x+5,z:first.z}
  Object.assign(f.player,threatened)
  room.tick()
  assert.ok(room.wardLife<100)
  const remaining=room.wardLife
  Object.assign(f.player,{x:first.x,z:first.z})
  assert.ok(room.guarding)
  for(let i=0;i<180;i++)room.tick()
  assert.equal(room.wardLife,remaining)
  for(let i=0;i<2;i++){f.enemies=[];assert.ok(room.next())}
  assert.equal(room.protected,1)
  assert.equal(room.wardLife,100)
  assert.notEqual(room.ward.x,first.x)
  Object.assign(f.player,{x:room.ward.x+5,z:room.ward.z})
  Object.assign(f.enemies[0],{x:room.ward.x,z:room.ward.z})
  for(let i=0;i<60*12;i++)room.tick()
  assert.equal(room.ward,undefined)
  for(let i=0;i<2;i++){f.enemies=[];assert.ok(room.next())}
  assert.equal(room.protected,1)
  assert.ok(room.ward)
  assert.equal(room.wardLife,100)
})
