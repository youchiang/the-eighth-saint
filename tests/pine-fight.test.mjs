import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles:[bundle]}=await build({
  stdin:{
    resolveDir:fileURLToPath(new URL('../src/pine/',import.meta.url)),
    contents:`
      export {Fight} from './fight'
      export {fps,moves,rollTicks,perfectTicks,bellDuration} from './strikeMoves'
    `
  },
  bundle:true,platform:'node',format:'esm',write:false,
  footer:{js:'//# sourceURL=pine-fight-test.mjs'}
})
const {Fight,fps,moves,rollTicks,perfectTicks,bellDuration}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))

const origin={x:0,z:0},right={x:1,z:0},left={x:-1,z:0}
const idle={attack:false,skill:false,potion:false,roll:false,aim:null,move:origin}
const room=(p,m)=>Math.abs(p.x)<=11.5-m&&Math.abs(p.z)<=10.5-m
const start=(weapon='sword',runes=[])=>new Fight(origin,true,{weapon,runes,power:30,maxHp:220},room,41)
const tick=(g,n=1,input={})=>g.step(n/fps,{...idle,...input})
const events=(g,type)=>g.events.filter(e=>e.type===type)
const hits=(g,target)=>events(g,'hit').filter(e=>e.target===target.id).map(e=>e.amount)
function until(g,predicate,limit=120,input={}){
  for(let i=0;i<limit&&!predicate();i++)tick(g,1,input)
  assert.ok(predicate(),'timed out after '+limit+' ticks at '+g.time+'s')
}
function ready(g,kind='boss',x=2){
  const u=g.spawn(kind,{x,z:0})
  until(g,()=>g.tells.length)
  assert.equal(g.tells[0].progress,0)
  return u
}

test('Blackpine attack taps survive sub-tick frames and repeated hits require fresh swings',()=>{
  const g=start()
  const enemy=g.spawn('skeleton',{x:1.5,z:0})
  tick(g,.5,{attack:true})
  tick(g,11.5)
  assert.equal(enemy.hp,enemy.max)
  tick(g)
  assert.deepEqual(hits(g,enemy),[38])
  tick(g,30)
  assert.deepEqual(hits(g,enemy),[38])
})

test('Blackpine all three starting weapons sustain comparable damage against one target',()=>{
  const damage=['sword','bow','staff'].map(weapon=>{
    const g=start(weapon)
    const boss=g.spawn('boss',{x:2,z:0})
    tick(g,5*fps,{attack:true})
    assert.ok(g.player.hp>0)
    return boss.max-boss.hp
  })
  assert.ok(Math.min(...damage)>0)
  assert.ok(Math.max(...damage)/Math.min(...damage)<1.2,'five-second damage: '+damage)
})

for(const [weapon,effect,count] of [['sword','crack',1],['bow','arrow',7],['staff','burst',1]]){
  test('Blackpine '+weapon+' skill interrupts a warden and hits once per enemy',()=>{
    const g=start(weapon)
    const enemy=ready(g,'warden',1.5)
    tick(g,1,{skill:true})
    until(g,()=>events(g,'stagger').length,moves.crush.wind)
    assert.equal(g.tells.length,0)
    assert.equal(events(g,'stagger')[0].target,enemy.id)
    tick(g,moves.crush.wind,{skill:true})
    assert.equal(events(g,effect).length,count)
    assert.equal(hits(g,enemy).length,1)
    assert.equal(g.player.hp,g.player.max)
    assert.ok(g.skillCd>0)
  })
}

test('Blackpine a roll cancels skill windup and cannot tunnel through a wall',()=>{
  const g=start()
  g.canStand=(p,m)=>p.x<1-m||p.x>1.5+m
  tick(g,6,{skill:true,aim:right})
  tick(g,rollTicks,{roll:true,move:right})
  tick(g,rollTicks,{roll:true,move:right})
  assert.ok(g.player.x>0&&g.player.x<1)
  assert.equal(events(g,'roll').length,1)
  assert.equal(events(g,'crack').length,0)
})

test('Blackpine sweep has one contact and only well-timed rolls earn one empowered shot',()=>{
  for(const lead of [0,perfectTicks,perfectTicks+1]){
    const g=start('bow')
    // Keep the player inside the sweep so immunity alone must prevent damage.
    g.canStand=(p,m)=>p.x>=-.5+m
    const boss=ready(g)
    tick(g,moves.sweep.wind-lead)
    if(lead){
      assert.equal(g.player.hp,g.player.max)
      tick(g,1,{roll:true,move:left})
    }
    tick(g,rollTicks)
    assert.deepEqual(hits(g,g.player),lead?[]:[moves.sweep.damage])
    const perfect=lead===perfectTicks
    assert.equal(events(g,'perfect').length,perfect?1:0)
    tick(g,50,{attack:true,aim:boss})
    assert.deepEqual(hits(g,boss),[perfect?56:31,31])
    assert.equal(g.perfect,0)
  }
})

test('Blackpine charge locks direction before release and misses a sidestep',()=>{
  const g=start()
  const boss=ready(g,'boss',8)
  const {angle,kind}=g.tells[0]
  assert.equal(kind,'line')
  tick(g,moves.charge.track)
  tick(g,moves.charge.wind-moves.charge.track-1,{move:{x:0,z:1}})
  assert.equal(g.tells[0].angle,angle)
  tick(g,moves.charge.active)
  assert.equal(events(g,'charge').length,1)
  assert.ok(boss.x<0)
  assert.equal(g.player.hp,g.player.max)
})

function ringing(weapon){
  const g=start(weapon)
  const boss=g.spawn('boss',{x:2,z:0})
  assert.equal(g.phase,1)
  boss.hp=Math.floor(boss.max*.55)
  until(g,()=>g.bellTime>0)
  assert.equal(g.phase,2)
  assert.equal(g.bellTime,bellDuration)
  const rope=g.enemies.find(e=>e.kind==='rope')
  assert.ok(rope)
  return {g,boss,rope}
}

test('Blackpine every weapon can break the rope, cancel the bell and punish the exposed knight',()=>{
  for(const weapon of ['sword','bow','staff']){
    const {g,boss,rope}=ringing(weapon)
    const first=boss.hp
    tick(g,30,{attack:true,aim:boss})
    assert.equal(boss.hp,first)
    const d=Math.hypot(rope.x,rope.z)
    tick(g,Math.floor((d-1.5)*fps/6.2),{move:{x:rope.x/d,z:rope.z/d}})
    until(g,()=>!g.bellTime,Math.floor(g.bellTime*fps)-1,{attack:true,aim:rope})
    assert.ok(!g.enemies.includes(rope))
    assert.equal(events(g,'death').length,0)
    assert.ok(events(g,'burst').some(e=>e.target===rope.id))
    assert.equal(events(g,'stagger')[0]?.target,boss.id)
    assert.ok(g.wound(boss,20,'steel',false)>20)
    tick(g,bellDuration*fps)
    assert.equal(events(g,'bell').length,0)
  }
})

test('Blackpine rope flash fades and a failed interrupt can be retried after the toll',()=>{
  const {g,boss,rope}=ringing('bow')
  const hp=boss.hp
  tick(g,1,{attack:true,aim:rope})
  until(g,()=>rope.flash>0)
  tick(g,10)
  assert.equal(rope.flash,0)
  until(g,()=>!g.bellTime,bellDuration*fps)
  assert.equal(boss.hp,hp+Math.round(boss.max*.12))
  assert.equal(events(g,'heal')[0].target,boss.id)
  until(g,()=>g.bellTime>0)
  const next=g.enemies.find(e=>e.kind==='rope')
  assert.notEqual(next.id,rope.id)
  until(g,()=>!g.bellTime,3*fps,{attack:true,aim:next})
  assert.equal(events(g,'stagger')[0].target,boss.id)
  assert.equal(events(g,'bell').length,1)
})

test('Blackpine an unbroken rope detonates at the advertised time and respects the circle',()=>{
  for(const escape of [false,true]){
    const {g,rope}=ringing('sword')
    tick(g,bellDuration*fps-1,{move:escape?left:origin})
    assert.equal(g.player.hp,g.player.max)
    assert.ok(g.bellTime>0)
    tick(g)
    assert.equal(events(g,'bell').length,1)
    assert.ok(!g.enemies.includes(rope))
    assert.equal(g.bellTime,0)
    tick(g,moves.bell.active)
    assert.deepEqual(hits(g,g.player),escape?[]:[moves.bell.damage])
    tick(g,moves.bell.recover)
    assert.equal(g.bellTime>0,!escape)
  }
})

test('Blackpine five potions cannot bypass the bell, but a single deliberate roll can',()=>{
  for(const weapon of ['sword','bow','staff'])for(const dodge of [false,true]){
    const g=new Fight(origin,false,{weapon,power:43,maxHp:256,runes:['crack','fire','blood']},room,41)
    const boss=g.spawn('boss',{x:2,z:0})
    g.potions=5
    while(g.time<60&&boss.hp>0&&g.player.hp>0){
      tick(g,1,{
        attack:true,skill:!g.skillCd,aim:boss,potion:g.player.hp<g.player.max*.55,
        roll:dodge&&g.bellTime>0&&g.bellTime<.14
      })
    }
    assert.equal(boss.hp===0,dodge,weapon)
    assert.equal(g.player.hp>0,dodge,weapon)
    assert.equal(events(g,'roll').length,dodge?1:0)
  }
})

test('Blackpine final phase follows the first swing with a separate damaging backhand',()=>{
  const {g,boss,rope}=ringing('sword')
  g.wound(rope,rope.hp,'steel',false)
  boss.hp=Math.floor(boss.max*.3)
  until(g,()=>g.phase===3,3*fps)
  tick(g,moves.double.wind+moves.double.active+moves.double.recover)
  assert.deepEqual(hits(g,g.player),[moves.double.damage])
  assert.equal(g.tells[0].owner,boss.id)
  tick(g,moves.return.wind+moves.return.active)
  assert.deepEqual(hits(g,g.player),[moves.double.damage,moves.return.damage])
})

test('Blackpine split lightning and delayed echo keep their original gear without recursive chains',()=>{
  const g=start('bow',['split','lightning','echo'])
  const first=g.spawn('warden',{x:5,z:0})
  for(let i=1;i<=5;i++)g.spawn('mage',{x:5,z:i*1.4})
  tick(g,1,{attack:true,aim:first})
  until(g,()=>events(g,'arrow').length)
  assert.equal(first.hp,first.max)
  g.equip({...g.loadout,power:100,weapon:'staff',runes:[]})
  tick(g,45)
  assert.equal(events(g,'arrow').length,2)
  assert.equal(events(g,'arc').length,5)
  assert.deepEqual(events(g,'impact').map(e=>e.shotId),events(g,'arrow').map(e=>e.shotId))
  assert.deepEqual(hits(g,first),[31,8,17])
})

test('Blackpine spinning sword catches rear enemies and ignites the rift ahead without hitting through walls',()=>{
  const g=start('sword',['spin','crack','fire'])
  g.canStand=(p,m)=>p.x<3-m||p.x>3.5+m
  const back=g.spawn('mage',{x:-2,z:0})
  const front=g.spawn('mage',{x:2,z:0})
  const hidden=g.spawn('mage',{x:4,z:0})
  tick(g,25,{attack:true,aim:right})
  assert.ok(back.hp<back.max)
  assert.ok(front.hp<back.hp)
  assert.equal(hidden.hp,hidden.max)
  assert.equal(events(g,'crack').length,1)
  assert.ok(events(g,'burst').some(e=>e.element==='fire'))
})
