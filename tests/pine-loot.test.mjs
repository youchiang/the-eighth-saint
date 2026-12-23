import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const {outputFiles:[module]}=await build({
  entryPoints:[fileURLToPath(new URL('../src/pine/rewards.ts',import.meta.url))],
  platform:'node',format:'esm',bundle:true,write:false
})
const {
  checkpointKey,createRecord,readRecord,saveRecord,nextCycle,offer,gear,gearQuality,stats,
  chainBonus,stones,outfit,learnRune,runeQuality
}=await import('data:text/javascript;base64,'+Buffer.from(module.contents).toString('base64'))

function storage(t){
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const slots=new Map([['eighth-saint-v1','real campaign']])
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>slots.get(key)??null,setItem:(key,value)=>slots.set(key,value)
  }})
  t.after(()=>{
    if(before)Object.defineProperty(globalThis,'localStorage',before)
    else delete globalThis.localStorage
    assert.equal(slots.get('eighth-saint-v1'),'real campaign')
    assert.deepEqual([...slots.keys()],['eighth-saint-v1',checkpointKey])
  })
  return slots
}
function seed(i){return Math.imul(i,2654435761)>>>0}

test('Blackpine secures a room’s peak chain and never rerolls an unclaimed drop on load',t=>{
  storage(t)
  assert.deepEqual([0,4,5,9,10,14,15,45].map(chainBonus),[0,0,12,12,24,24,36,36])
  const samples=new Set(),gearTiers=new Set()
  let improved=0
  for(let i=0;i<100;i++){
    const d=createRecord(seed(i),false,'sword')
    d.cleared.push('square')
    let last=-1,previous=0
    for(const n of [0,5,10,15]){
      d.streaks.square=n
      const rank=runeQuality(d,'square','crack')
      samples.add(rank)
      const item=gear(d,'square')
      gearTiers.add(item.quality)
      assert.equal(item.quality,gearQuality(d,'square'))
      assert.ok(rank>=last&&item.quality>=previous)
      if(last>=0&&rank>last)improved++
      last=rank;previous=item.quality
      assert.ok(saveRecord(d))
      const restored=readRecord()
      assert.deepEqual(gear(restored,'square'),item)
      assert.equal(runeQuality(restored,'square','crack'),rank)
    }
  }
  assert.ok(improved>0)
  assert.deepEqual(samples,new Set([0,1,2,3]))
  assert.deepEqual(gearTiers,new Set([1,2]))
})

test('Blackpine offers higher grades to a complete collection and inherits them without duplicating sockets',()=>{
  const d=createRecord(41,true,'bow')
  d.owned=[...stones]
  d.socketed=['split','lightning','blood']
  const starting=structuredClone(d.socketed)
  const expected=runeQuality(d,'square','split')
  assert.ok(expected>=1)
  assert.equal(learnRune(d,'square','split'),true)
  assert.equal(d.ranks.split,expected)
  assert.deepEqual(d.socketed,starting)
  assert.deepEqual(d.owned,stones)
  d.claimed.push('square-rune')
  assert.equal(learnRune(d,'square','split'),false)
  const next=nextCycle(d,42)
  assert.deepEqual(next.ranks,d.ranks)
  assert.notEqual(next.ranks,d.ranks)
  next.ranks=Object.fromEntries(stones.map(id=>[id,3]))
  next.ranks.echo=2
  assert.deepEqual(offer(next,'granary'),['echo'])
  assert.equal(learnRune(next,'granary','echo'),true)
  assert.deepEqual(offer(next,'chapel'),[])
  assert.deepEqual(next.socketed,starting)
  assert.equal(outfit(next).runeBonus.split,.09)
})

test('Blackpine risk rewards grant a guaranteed legendary, rare rune or perfect affix roll',t=>{
  storage(t)
  const keys=new Set(),powers=new Set()
  for(let i=0;i<80;i++){
    const d=createRecord(seed(i),false,'staff')
    d.cleared.push('square','granary','graves','crypt')
    d.bonus=['granary','graves','crypt']
    const prize=gear(d,'granary')
    assert.equal(prize.quality,3)
    assert.equal(prize.quality,gearQuality(d,'granary'))
    assert.equal(prize.legend==='aftershock'||prize.legend==='reaper',true)
    powers.add(prize.legend)
    for(const r of offer(d,'graves'))assert.ok(runeQuality(d,'graves',r)>=2)
    const crypt=gear(d,'crypt')
    assert.equal(crypt.power,15)
    assert.equal(Object.keys(crypt.rolls).length,2)
    for(const [k,n] of Object.entries(crypt.rolls)){
      keys.add(k)
      assert.equal(n,stats[k][2])
    }
    d.claimed.push('granary-chest','crypt-gear')
    d.bag=[prize,crypt]
    d.equipped='crypt'
    // An owned socket and the trinket may refer to the same rune.
    d.owned.push(crypt.rune)
    d.ranks[crypt.rune]=2
    d.socketed.push(crypt.rune)
    const set=outfit(d)
    assert.deepEqual(set.runes,[crypt.rune])
    assert.equal(set.runeBonus[crypt.rune],.06)
    assert.equal(set.legend,crypt.legend)
    for(const [k,n] of Object.entries(crypt.rolls)){
      const base=k==='crit'?.08:k==='critDamage'?.65:0
      assert.equal(set[k],base+n/100)
    }
    assert.ok(saveRecord(d))
    const next=nextCycle(readRecord(),seed(i+1))
    assert.deepEqual(next.streaks,{})
    assert.equal(next.bonus,undefined)
    assert.ok(saveRecord(next))
    assert.deepEqual(outfit(readRecord()),set)
  }
  assert.equal(powers.size,2)
  assert.deepEqual(keys,new Set(Object.keys(stats)))
})

test('Blackpine v0.1 saves preserve original gear, claims and ranks even when new validation is active',t=>{
  const slots=storage(t)
  const legacy={
    version:1,seed:41,weapon:'staff',female:true,cycle:1,deaths:1,kills:14,
    owned:['frost','echo'],socketed:['echo'],checkpoint:'granary',cleared:['gate','square','granary'],
    claimed:['square-gear','square-rune','granary-chest','granary-rune'],equipped:'granary',curse:false,
    bag:[{id:'square',name:'黑松護符',icon:'amulet',quality:1,power:4,hp:35},
      {id:'granary',name:'巡夜者的遺戒 · 迴響',icon:'ring',quality:2,power:8,hp:47,rune:'echo'}]
  }
  const raw=JSON.stringify(legacy)
  slots.set(checkpointKey,raw)
  const d=readRecord()
  assert.deepEqual(d,{...legacy,ranks:{},streaks:{}})
  assert.equal(slots.get(checkpointKey),raw)
  assert.deepEqual(outfit(d).runes,['echo'])
  assert.equal(outfit(d).runeBonus.echo,0)
  assert.ok(saveRecord(d))
  assert.deepEqual(readRecord(),d)
  for(const patch of [{ranks:{echo:4}},{ranks:{axe:0}},{ranks:null},{ranks:{frost:1.5}},
    {streaks:{granary:-1}},{streaks:{tower:8}},{bonus:['tower']},{bonus:['crypt']},{bonus:['granary','granary']}]){
    saveRecord({...d,...patch})
    assert.equal(readRecord(),null,JSON.stringify(patch))
  }
  const valid=gear(d,'granary')
  for(const field of [{rolls:null},{rolls:{haste:999,crit:2}},{rolls:{crit:4,unknown:15}},
    {legend:'reaper'},{legend:'unknown'}]){
    saveRecord({...d,bag:[d.bag[0],{...valid,...field}]})
    assert.equal(readRecord(),null)
  }
})
