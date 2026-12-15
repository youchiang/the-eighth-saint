// Run from the project root with  node --test tests/*.test.mjs
// Bundle the production modules in memory: no browser, build directory or disk save.
import {test,after,afterEach} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles} = await build({
  stdin:{
    resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),
    contents:`
      export {Scene} from 'three'
      export {World} from './world'
      export {Combat,traits,weapons} from './skills'
      export {allocate} from './talent'
      export {s,fresh,stash,slotsOpen,value,cost,cap,talentPoints} from './character'
      export {dist,rng} from './map'
    `,
  },
  bundle:true, platform:'node', format:'esm', write:false,
  footer:{js:'//# sourceURL=world-test-bundle.mjs'}
})
const {Scene,World,Combat,traits,weapons,s,fresh,stash,slotsOpen,value,cost,cap,talentPoints,allocate,dist,rng}
  = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))

const nativeRandom=Math.random
const nativeStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
let saved
Object.defineProperty(globalThis,'localStorage',{
  configurable:true,
  value:{setItem(_key,text){saved=JSON.parse(text)}},
})
afterEach(()=>{Math.random=nativeRandom})
after(()=>{
  if(nativeStorage)Object.defineProperty(globalThis,'localStorage',nativeStorage)
  else delete globalThis.localStorage
})

function prepare(t,weapon='sword',seed=1){
  Math.random=rng(seed)
  saved=undefined
  Object.assign(s,fresh(),{
    weapon,off:weapon==='sword'?'bow':'sword',
    profession:['bow','daggers'].includes(weapon)?1:['staff','tome'].includes(weapon)?2:0
  })
  const scene=new Scene()
  const world=new World(scene)
  const events=[]
  world.send=(name,arg)=>events.push([name,arg])
  t.after(()=>{
    world.spell.dispose()
    assert.equal(scene.children.length,0,'changing scenes must release the previous spell batches')
  })
  return {world,events}
}

test('Town interactions, pause, keyboard movement and action cooldowns',t=>{
  const {world:g,events}=prepare(t)
  for(const key of ['daughter','gate']){
    g.home()
    g.issue({kind:'talk',key})
    for(let i=0;i<150;i++)g.step(1/30)
    assert.equal(events.filter(([name,arg])=>name==='talk'&&arg===key).length,1)
  }
  g.start(0)
  const x=g.player.x
  g.paused=true
  g.input.keys.add('KeyD')
  g.issue({kind:'action',slot:2})
  g.step(.05)
  assert.equal(g.mp,100)
  assert.equal(g.player.x,x)
  g.paused=false
  g.step(.05)
  assert.ok(g.player.x>x)
  g.issue({kind:'action',slot:3})
  assert.ok(g.player.x>x+4)
  assert.equal(g.mp,86)
  g.issue({kind:'action',slot:3})
  assert.equal(g.mp,86)
  g.issue({kind:'action',slot:2})
  assert.equal(g.mp,52)
  g.issue({kind:'action',slot:1})
  assert.equal(s.weapon,'bow')
  g.issue({kind:'action',slot:1})
  assert.equal(s.weapon,'bow')
  g.clear()
  const enemy=g.nearest()
  g.issue({kind:'target',id:enemy.id})
  assert.equal(g.input.focus,enemy.id)
  g.issue({kind:'move',point:{x:3,z:2}})
  assert.equal(g.input.focus,0)
  assert.deepEqual(g.input.walk,{x:3,z:2})
})

test('Checkpoint retains loot and survivor identities after an early kill',t=>{
  const {world:g}=prepare(t,'sword',2)
  g.start(0)
  const shape=e=>[e.id,e.type,e.x,e.z,e.cd]
  const expected=g.enemies.slice(1).map(shape)
  g.hit(g.enemies[0],2000,'white')
  assert.equal(saved.kills,1)
  assert.deepEqual(saved.dead,[0])
  assert.equal(saved.bag.length,1)
  g.reset()
  assert.deepEqual(g.enemies.map(shape),expected)
  assert.equal(s.bag.length,1)
})

test('Held J crosses cleared rooms and winding passages at different frame rates',t=>{
  const {world:g}=prepare(t)
  for(let i=1;i<=32;i++){
    Math.random=rng(i*96869)
    g.start(i%5,i%2)
    g.input.keys.add('KeyJ')
    const dt=[.016,.033,.05,.052][i%4]
    for(let elapsed=0;elapsed<34&&s.stage!=='boss';elapsed+=dt){
      // Isolate traversal from damage rolls. Full combat is exercised separately.
      for(const e of g.enemies)g.units.delete(e.id)
      g.enemies=[]
      g.step(dt)
    }
    assert.equal(s.stage,'boss','route blocked at seed '+s.seed)
    assert.equal(s.room,g.rooms.length-1)
  }
})

function equipUpgrades(g){
  const score=x=>value(x)+Object.entries(x.mod).reduce((a,[k,v])=>a+v*({drain:5,regen:4,hp:.28}[k]||1),0)
  for(const [i,item] of s.bag.entries()){
    if(score(item)>score(s.gear[item.slot])){
      s.bag[i]=s.gear[item.slot]
      s.gear[item.slot]=item
    }
  }
  for(const k of [1,2,3,4,5,6,25,26,27,28,29,30,19,20,21,22,23,24]){
    if(!s.nodes.includes(k)&&talentPoints())allocate(s.nodes,k,talentPoints())
  }
  const weapon=s.gear[s.weapon]
  while(weapon.rank<cap()&&s.gold>=cost(weapon)){
    s.gold-=cost(weapon)
    weapon.rank++
  }
  g.refresh()
}

function playChapter(g,events,i,upgrade){
  events.length=0
  if(upgrade)equipUpgrades(g)
  g.start(i)
  g.input.keys.add('KeyJ')
  let room=0
  for(let frame=0;frame<30*180&&!g.over;frame++){
    if(g.player.hp<g.player.max*.45&&s.potions&&!g.cooldowns[4])g.issue({kind:'action',slot:4})
    const near=g.enemies.filter(e=>e.hp>0&&dist(e,g.player)<6.2)
    if((near.length>=2||near.some(e=>e.boss||e.elite))&&!g.cooldowns[2])g.issue({kind:'action',slot:2})
    g.step(1/30)
    if(s.room!==room){
      assert.equal(s.room,++room)
      if(upgrade)equipUpgrades(g)
    }
    assert.ok(Number.isFinite(g.player.hp+g.player.x+g.player.z+g.mp))
  }
  assert.equal(s.stage,'won',s.weapon+' failed at chapter '+(i+1)+' room '+s.room)
  assert.equal(s.cleared,i+1)
  assert.equal(s.room,g.rooms.length-1)
  assert.equal(events.filter(([name])=>name==='mid').length,1)
  assert.equal(s.prize.q,3)
  assert.deepEqual(saved,s,'grant loot and persist the clear before the victory delay')
  for(let k=0;k<65;k++)g.step(1/30)
  assert.equal(events.filter(([name])=>name==='end').length,1)
}
for(const weapon of Object.keys(weapons)){
  test('Chapter 1, starter equipment, J + Q + R, '+weapon,t=>{
    const {world,events}=prepare(t,weapon)
    playChapter(world,events,0,false)
  })
}

test('Campaign with gear and talent upgrades, including town and unlocks',t=>{
  const {world,events}=prepare(t,'sword',4093)
  for(let i=0;i<5;i++){
    playChapter(world,events,i,true)
    assert.equal(slotsOpen(s.cleared),i<2?4:5)
    world.home()
    assert.equal(s.stage,'hub')
    assert.equal(s.cleared,i+1)
  }
})

test('Skill combinations strike multiple targets, finish their effects and dispose',()=>{
  Math.random=rng(1234)
  const scene=new Scene(),spells=new Combat(scene)
  const player={x:0,z:0}
  const combinations=[
    ['sword',['spin']],
    ['sword',['crack','fire']],
    ['bow',['split','lightning']],
    ['staff',['multi','pierce','homing','return','frost']],
    ['tome',['trap','totem','summon','burn','chain']],
    ['spear',['bleed','poison','dashstrike','critical','echo']],
    ['hammer',['holy','blast','crack','spin','shadow']],
    ['daggers',['blood','split','lightning','shadow','multi']],
    ['axe',['spin','crack','fire','split','lightning']]
  ]
  const covered=new Set()
  for(const [id,mods] of combinations){
    for(const m of mods)covered.add(m)
    const enemies=[1.5,2.4,4.5,-1.6].map(x=>({x,z:0,hp:10000,boss:false,slow:0}))
    const game={
      player,enemies,heal(){},shake(){},sound(){},
      hit(e,n){assert.ok(n>0&&Number.isFinite(n));e.hp-=n;return true}
    }
    spells.attack(game,0,id,mods,30)
    for(let i=0;i<240;i++)spells.update(game,.05)
    assert.ok(enemies.filter(e=>e.hp<10000).length>=2,id+' failed to damage a group')
    if(id==='sword'&&mods.includes('spin'))assert.ok(enemies[3].hp<10000)
    if(id==='sword'&&mods.includes('crack'))assert.ok(enemies[2].hp<10000)
    assert.equal(scene.children[0].visible,false,'lingering effect after '+id)
  }
  assert.deepEqual([...covered].sort(),Object.keys(traits).sort())
  spells.dispose()
  assert.equal(scene.children.length,0)
})

test('Full bag retains existing legendary and upgraded loot',t=>{
  prepare(t)
  const ring={...s.gear.ring,q:3,name:'爐邊故人'}
  const sword={...s.gear.sword,base:150,q:3}
  s.bag=[ring,...Array.from({length:71},()=>({...s.gear.helm,rank:1}))]
  const gold=s.gold
  assert.equal(stash(sword),false)
  assert.ok(s.gold>gold)
  assert.equal(s.bag[0],ring)
  s.bag[71].rank=0
  assert.equal(stash(sword),true)
  assert.equal(s.bag.length,72)
  assert.ok(s.bag.includes(ring)&&s.bag.includes(sword))
})

test('Revival preserves cleared enemies and their unique drops and resets temporary damage',t=>{
  const {world:g,events}=prepare(t)
  g.start(0)
  g.hit(g.enemies[0],5000,'white')
  const reward=s.bag[0],earned=s.gold
  g.invulnerable=0
  g.warn(g.player,2,.3,25)
  g.hurt(10000)
  assert.equal(g.over,true)
  assert.equal(events.filter(([key])=>key==='death').length,1)
  g.reset()
  assert.equal(g.over,false)
  assert.equal(g.player.hp,g.player.max)
  assert.equal(g.warnings.length,0)
  assert.equal(g.enemies.length,5)
  assert.equal(s.kills,1)
  assert.equal(s.bag.length,1)
  assert.equal(s.bag[0],reward)
  assert.equal(s.gold,earned)
})

test('Oswin enters rage below half health, warns before the two slams, and resets on retry',t=>{
  const {world:g}=prepare(t)
  g.start(0)
  s.room=g.rooms.length-1
  s.stage='boss'
  g.reset()
  const boss=g.enemies[0]
  assert.ok(boss.boss&&!boss.rage)
  boss.hp=Math.floor(boss.max*.45)
  g.step(1/30)
  assert.ok(boss.rage)
  assert.equal(g.warnings.length,2)
  assert.ok(g.warnings[0].life>1&&g.warnings[1].life>g.warnings[0].life)
  assert.equal(g.player.hp,g.player.max)
  assert.equal(g.warnings[1].z,g.player.z)
  g.reset()
  assert.equal(g.warnings.length,0)
  assert.equal(g.enemies[0].hp,boss.max)
  assert.ok(!g.enemies[0].rage)
})

test('Oswin can be staggered by breaking the rope before the bell lands',t=>{
 const {world:g}=prepare(t)
 g.start(0)
 s.room=g.rooms.length-1
 s.stage='boss'
 g.reset()
 const boss=g.enemies[0]
 boss.hp=boss.max*.49
 g.step(1/30)
 assert.ok(g.bell.time>4&&g.bell.target>0)
 const needed=g.bell.target
 g.hit(boss,10,'white')
 assert.ok(g.bell.remaining<needed&&g.bell.time>0)
 g.hit(boss,needed*1.1,'white')
 assert.equal(g.bell.time,0)
 assert.ok(boss.hp>0&&boss.slow>0)
 g.reset()
 g.enemies[0].hp=g.enemies[0].max*.45
 for(let i=0;i<140;i++)g.step(1/30)
 assert.equal(g.bell.time,0)
 assert.ok(g.warnings.some(w=>w.r>8&&w.life>0))
})

test('First chapter always drops a legendary of the current type before unlocking a trial',t=>{
 const {world:g}=prepare(t,'tome',414)
 g.start(0)
 s.room=g.rooms.length-1
 s.stage='boss'
 g.reset()
 g.hit(g.enemies[0],1e6,'white')
 assert.ok(s.prize.legend)
 assert.equal(s.prize.slot,'tome')
 assert.equal(s.cleared,1)
 assert.equal(g.startTrial(0),true)
 assert.equal(g.startTrial(1),false)
})


test('Wind-up releases once, pauses with the world and cannot hit across scene resets',t=>{
 const {world:g}=prepare(t)
 g.start(0)
 g.stats.crit=0
 s.mods.sword=[]
 const victim=g.enemies[0]
 const position=()=>Object.assign(g.enemies[0],{x:g.player.x+1,z:g.player.z,cd:10,slow:2})
 position()
 const hp=victim.hp
 g.attack(0)
 const duration=g.motion.duration
 assert.equal(victim.hp,hp)
 g.step(duration*.25)
 assert.equal(victim.hp,hp)
 g.paused=true
 g.step(duration)
 assert.equal(g.player.attack,.25)
 assert.equal(victim.hp,hp)
 g.paused=false
 g.step(duration*.21)
 const hit=victim.hp
 assert.ok(hit<hp)
 g.step(duration*.11)
 assert.equal(victim.hp,hit)
 g.cooldowns[0]=0
 g.attack(0)
 g.reset()
 const next=position(),max=next.hp
 g.step(duration*.46)
 assert.equal(next.hp,max)
 assert.equal(g.player.attack,-1)
 assert.equal(g.motion.evade,-1)
})

test('The body selection leaves attack intervals, contact timing and dodge travel unchanged',t=>{
 const {world:g}=prepare(t)
 for(const weapon of Object.keys(weapons)){
   const samples=[]
   for(const female of [false,true]){
     Object.assign(s,{weapon,female})
     g.reset()
     g.attack(.3)
     g.step(.06)
     g.input.keys.add('KeyD')
     g.action(3)
     samples.push([g.cooldowns[0],g.motion.duration,g.player.attack,g.motion.dx,g.motion.dz,g.invulnerable,g.mp])
     assert.equal(g.motion.evade,0)
     g.step(.18)
     assert.ok(g.motion.evade>0&&g.motion.evade<1)
     g.step(.15)
     assert.equal(g.motion.evade,-1)
   }
   assert.deepEqual(samples[0],samples[1],weapon)
 }
})
