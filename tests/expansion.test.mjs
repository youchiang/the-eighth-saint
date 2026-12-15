// Run with node --test tests/expansion.test.mjs. Scope the clock-independent
// simulation, its random stream and its journal to this module: npm test also
// runs other suites in the same process.
import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles} = await build({
  stdin:{
    resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),
    contents:`
      export {Scene} from 'three'
      export {World} from './world'
      export {weapons} from './skills'
      export {legendary,hasLegend,codex,getSetBonus} from './legends'
      export {relics,relicAction} from './relics'
      export {s,fresh,roll,stash} from './character'
      export {restore,save} from './save'
      export {rng} from './map'
    `
  },
  bundle:true,platform:'node',format:'esm',write:false,
  banner:{js:`
    const Math=Object.create(globalThis.Math), window={}, indexedDB=undefined
    const disk=new Map()
    const localStorage={getItem:k=>disk.get(k),setItem:(k,v)=>disk.set(k,v),removeItem:k=>disk.delete(k)}
    export {Math as dice,disk}
  `},
  footer:{js:'//# sourceURL=expansion-test-bundle.mjs'},
})
const {Scene,World,weapons,legendary,hasLegend,codex,getSetBonus,relics,relicAction,
  s,fresh,roll,stash,save,restore,rng,dice,disk}
  =await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const slots=Object.keys(weapons),saints=relics.map((_,i)=>i)

function setup(t){
  dice.random=rng(714)
  disk.clear()
  Object.assign(s,fresh(),{chosen:true})
  const scene=new Scene(),g=new World(scene)
  t.after(()=>{
    g.spell.dispose()
    assert.equal(scene.children.length,0)
  })
  return g
}

async function reload(){
  const profile=structuredClone(s)
  Object.assign(s,fresh())
  await restore()
  assert.deepEqual(s,profile)
  if(s.prize)assert.ok(s.bag.includes(s.prize),'restored boss prize must refer to the item in the bag')
}

// Exercise production rolls, not an enumeration of the internal catalogue.
// Only rarity is forced. A boss without an exclusive should yield a world weapon.
function collect(){
  s.cleared=5
  s.relics=[...saints]
  const items=[]
  for(const slot of slots){
    const owned=new Set()
    for(const source of [0,0,...Array.from({length:13},(_,i)=>i+1)]){
      s.trial=source<6?-1:source-6
      s.chapter=s.trial===7?4:relics[s.trial]?.chapter??Math.max(0,source-1)
      const item=roll(3,slot,3,source>0)
      const l=legendary(item.legend)
      assert.equal(item.name,l.name)
      assert.ok(l.desc&&(l.hit||l.attack),l.id)
      assert.ok(hasLegend(item.legend,slot))
      assert.ok(l.source===0||l.source===source,'wrong drop location for '+l.id)
      if(source===13)assert.equal(l.source,13)
      if(source>0){
        assert.equal(legendary(roll(3,slot,3,false).legend).source,0,'non-boss dropped an exclusive')
        if(!l.source)continue
      }
      assert.equal(stash(item),true)
      owned.add(l.id)
      items.push(item)
    }
    assert.equal(owned.size,6,slot)
  }
  s.trial=-1
  return items
}

test('All 48 legendary weapons are obtainable at the advertised sources and survive reload',async t=>{
  setup(t)
  const items=collect()
  assert.equal(new Set(items.map(i=>i.name)).size,48)
  assert.equal(new Set(s.seen).size,48)
  assert.equal(s.seen.length,48)
  assert.equal(items.filter(i=>!legendary(i.legend).source).length,16)
  assert.equal(items.filter(i=>legendary(i.legend).source===13).length,8)
  for(const slot of slots)assert.match(codex(slot),/48\s*\/\s*48/)
  save()
  await reload()
})

function crowd(g){
  s.xp=0 // Level-up healing would mask the actual amount granted by the candle.
  g.start(0)
  g.player.hp*=.64
  g.invulnerable=30
  // Include both distant and close targets, a low-health elite and a finishing blow.
  g.enemies.forEach((u,i)=>Object.assign(u,{
    hp:i===0?15000:100000,max:100000,elite:i===0,cd:30,timer:30,
    x:g.player.x+1.4+i*.82,z:g.player.z,type:'skeleton'
  }))
}

test('Every legendary handles attacks, crits, kills and delayed effects with finite combat state',t=>{
  const g=setup(t)
  for(const item of collect()){
    s.weapon=item.slot
    s.off=s.weapon==='bow'?'sword':'bow'
    s.gear[s.weapon]=item
    crowd(g)
    g.stats.crit=100
    const victim=g.enemies.at(-1)
    g.hit(victim,10,'white')
    g.hit(victim,1e6,'white')
    for(let n=0;n<6;n++){
      g.cooldowns[0]=0
      g.attack(0)
      for(let i=0;i<10;i++)g.step(1/30)
    }
    for(let i=0;i<180;i++)g.step(1/30)
    assert.equal(g.arsenal.count,6,item.legend)
    assert.ok(g.enemies.some(u=>u.hp<(u.elite?15000:100000)),item.legend)
    assert.ok([g.mp,...g.cooldowns,...Object.values(g.stats),
      ...[...g.units.values()].flatMap(u=>[u.hp,u.x,u.z,u.slow,u.cd])]
      .every(Number.isFinite),item.legend)
    assert.equal(s.kills,1,'duplicate kill from '+item.legend)
  }
})

test('Armor set bonuses use equipped pieces only and accumulate at 2, 3 and 5',t=>{
  setup(t)
  const armor=['armor','helm','boots','ring','amulet']
  for(const id of ['pine','crown','wick']){
    const bonuses=[]
    for(const slot of armor){
      s.gear[slot].set=id
      bonuses.push(getSetBonus())
    }
    assert.deepEqual(bonuses[0],{})
    assert.notDeepEqual(bonuses[1],bonuses[0])
    assert.notDeepEqual(bonuses[2],bonuses[1])
    assert.deepEqual(bonuses[3],bonuses[2])
    assert.notDeepEqual(bonuses[4],bonuses[3])
    for(const slot of armor)delete s.gear[slot].set
  }
})

function trigger(g,id){
  const u=g.enemies[0]
  switch(id){
    case 0:g.action(2);break
    case 1:g.heal(g.player.max*.07);break
    case 2:g.stats.crit=100;g.hit(u,1,'white');break
    case 3:g.invulnerable=0;g.hurt(4);break
    case 4:
      for(let n=0;n<4;n++){g.cooldowns[0]=0;g.attack(0)}
      break
    case 5:u.slow=.2;g.hit(u,1,'white');break
    case 6:g.hit(u,1e6,'white');break
  }
}

test('All 42 ordered seals trigger their selected effect and respect cooldowns',t=>{
  const g=setup(t)
  s.cleared=5
  s.relics=[...saints]
  s.mods.sword=[]
  let count=0
  for(const from of saints)for(const to of saints){
    if(from===to)continue
    const label=relics[from].when+' → '+relics[to].gift
    crowd(g)
    for(const u of g.enemies)u.elite=false
    g.stats.crit=0
    relicAction('clear')
    relicAction('equip-'+to)
    relicAction('trigger-'+from)
    assert.deepEqual([s.trigger,s.effect],[from,to],label)
    trigger(g,from)
    const life=g.player.hp,before=new Map(g.enemies.map(e=>[e,e.hp]))
    g.step(1/30)
    assert.ok(g.texts.some(m=>m.msg===relics[to].gift),label)
    switch(to){
      case 0:assert.ok(g.player.hp<life&&g.seal.multiplier(g.enemies[0])>1,label);break
      case 1:assert.ok(g.seal.shield>0,label);break
      case 2:assert.equal(g.enemies.filter(u=>g.seal.multiplier(u)>1).length,1,label);break
      case 3:assert.ok(g.enemies.some(e=>e.hp<before.get(e)),label);break
      case 4:assert.ok(g.player.hp>life,label);break
      case 5:assert.ok(g.enemies.filter(e=>e.slow>2).length>=2,label);break
      case 6:assert.ok(g.seal.damage(g,40)<40,label);break
    }
    g.texts=[]
    trigger(g,from)
    g.step(1/30)
    assert.ok(!g.texts.some(m=>m.msg===relics[to].gift),'ignored cooldown '+label)
    count++
  }
  assert.equal(count,42)
})

test('Without seven relics only an owned blessing can be equipped, and its trigger stays native',t=>{
  const g=setup(t)
  s.relics=[0,1]
  relicAction('equip-4')
  assert.equal(s.effect,-1)
  relicAction('equip-1')
  relicAction('trigger-0')
  assert.deepEqual([s.effect,s.trigger],[1,-1])
  crowd(g)
  trigger(g,0)
  g.step(1/30)
  assert.equal(g.seal.shield,0)
  trigger(g,1)
  g.step(1/30)
  assert.ok(g.seal.shield>0)
  relicAction('clear')
  g.step(1/30)
  assert.equal(g.seal.shield,0)
})

test('Seven gated trials, repeat clear and sanctuary preserve chapter progress and save once per relic',async t=>{
  const g=setup(t)
  for(const id of [-1,8,.5,...saints,7])assert.equal(g.startTrial(id),false)
  assert.equal(s.stage,'hub')
  for(const id of [...saints,0,7]){
    if(!s.relics.includes(id)&&id!==7){
      assert.equal(g.startTrial(7),false)
      s.cleared=relics[id].chapter
      assert.equal(g.startTrial(id),false)
      s.cleared++
    }
    const cleared=s.cleared,before=[...s.relics]
    // Leave room for fresh drops over repeated runs.
    s.bag=[]
    s.weapon=['sword','spear','bow','axe','staff','daggers','hammer','tome'][id]
    s.off=s.weapon==='bow'?'sword':'bow'
    assert.equal(g.startTrial(id),true)
    assert.equal(s.trial,id)
    assert.equal(g.rooms.length,id===7?5:3)
    for(let i=0;i<g.rooms.length-1;i++){
      assert.equal(s.room,i)
      assert.equal(s.stage,'hunt')
      for(const u of g.enemies)g.hit(u,1e6,'white')
      g.player.z=g.area.z-12
      g.step(1/30)
    }
    assert.equal(s.stage,'boss')
    assert.deepEqual(s.relics,before)
    await reload()
    g.reset()
    const boss=g.enemies[0]
    assert.ok(boss.boss)
    g.special(boss)
    assert.ok(g.warnings.length>0)
    g.hit(boss,1e6,'white')
    assert.equal(s.stage,'won')
    assert.equal(s.cleared,cleared)
    assert.equal(s.sanctum,id===7)
    assert.deepEqual(s.relics,id===7?saints:[...new Set([...before,id])])
    if(!before.includes(id)){
      assert.equal(s.prize.q,3)
      assert.equal(legendary(s.prize.legend).source,6+id)
    }
    await reload()
    g.home()
    assert.equal(s.trial,-1)
  }
  relicAction('equip-6')
  relicAction('trigger-4')
  relicAction('aspect-3')
  save()
  await reload()
  assert.deepEqual([s.effect,s.trigger,s.aspect],[6,4,3])
})
