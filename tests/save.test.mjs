// Run with node --test tests/save.test.mjs. A controllable DB models races that are
// otherwise difficult to reproduce reliably by closing a real browser tab.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {runInNewContext} from 'node:vm'

const bundle=await build({
 stdin:{resolveDir:fileURLToPath(new URL('../src/',import.meta.url)),
  contents:"export * from './save'; export {s,fresh} from './character'"},
 bundle:true,write:false,format:'iife',globalName:'game',
})

function setup(){
 const state={pending:[]}
 const storage={
  getItem(){return state.json??null},
  setItem(_,text){if(state.quota)throw Error();state.json=text},
  removeItem(){delete state.json}
 }
 const db={
  close(){},
  transaction(){
   const tx={objectStore:()=>({
    get(){
     const r={result:structuredClone(state.disk)}
     queueMicrotask(()=>r.onsuccess())
     return r
    },
    put(data){
     const snapshot=structuredClone(data)
     state.pending.push({
      commit(){state.disk=snapshot;tx.oncomplete()},
      abort(){tx.onabort()},
     })
    }
   })}
   return tx
  }
 }
 const indexedDB={open(){
  if(state.blocked)throw Error()
  const r={result:db}
  queueMicrotask(()=>r.onsuccess())
  return r
 }}
 const game=runInNewContext(bundle.outputFiles[0].text+';game',{localStorage:storage,indexedDB,AbortController})
 return {state,game}
}

test('A truncated or unsupported fallback must not hide valid progress',async()=>{
 const {state,game}=setup()
 state.disk={...game.fresh(),gold:980}
 delete state.disk.ledger
 for(const json of ['{','{"version":2}', '{"version":1,"gear":{},"mods":{}}']){
  state.json=json
  game.s.gold=0
  await game.restore()
  assert.equal(game.s.gold,980)
  assert.equal(game.s.ledger,0)
 }
})

test('A fast exit or a newer abort keeps the last snapshot despite an older commit',async()=>{
 const {state,game}=setup()
 await game.restore()
 game.s.gold=900
 game.save()
 game.s.gold=901
 game.s.ledger=3
 game.save()
 state.pending[0].commit()
 assert.equal(JSON.parse(state.json).gold,901)
 game.s.gold=999
 state.pending[1].abort()
 assert.equal(game.persistence,'本機儲存')
 await game.restore()
 assert.equal(game.s.gold,901)
 assert.equal(game.s.ledger,3)
 assert.equal(Object.hasOwn(game.s,'savedAt'),false)
 game.save()
 state.pending[2].commit()
 assert.equal(game.persistence,'IndexedDB')
 assert.equal(state.json,undefined)
})

test('A stale local copy after a quota failure loses to the newer disk record',async()=>{
 const {state,game}=setup()
 await game.restore()
 game.save()
 state.pending[0].abort()
 state.quota=true
 game.s.level=16
 game.save()
 state.pending[1].commit()
 game.s.level=1
 await game.restore()
 assert.equal(game.s.level,16)
})

test('Fallback JSON restores the bag reference used for a boss prize',async()=>{
 const {state,game}=setup()
 state.blocked=true
 await game.restore()
 game.s.prize={...game.s.gear.bow,q:3}
 game.s.bag.push(game.s.prize)
 game.save()
 game.s.prize=null
 await game.restore()
 assert.equal(game.s.prize.q,3)
 assert.equal(game.s.bag.indexOf(game.s.prize),0)
 state.quota=true
 game.save()
 assert.match(game.persistence,/無法儲存/)
})

test('A newer save with an impossible room or talent falls back to the previous usable save',async()=>{
 const {state,game}=setup()
 state.disk={...game.fresh(),gold:822,savedAt:25}
 for(const corrupt of [{room:7},{room:-1},{nodes:[37]},{nodes:[1,1]},{cleared:6}]){
  state.json=JSON.stringify({...game.fresh(),gold:17,savedAt:26,...corrupt})
  game.s.gold=0
  await game.restore()
  assert.equal(game.s.gold,822)
 }
})
