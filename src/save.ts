import {hasLegend,hasSet} from './legends'
import {s, fresh, slots, classes, type Profile, type Loot} from './character'
import {traits, weapons} from './skills'

const key='eighth-saint-v1'
const local='本機儲存', unavailable='無法儲存，請允許瀏覽器儲存資料'
type Snapshot=Profile & {savedAt?:number}
let db:IDBDatabase|undefined
let lastWrite:number|undefined
export let persistence='IndexedDB'

function validItem(item:Loot){
 return item && Object.hasOwn(slots,item.slot) && typeof item.name==='string' &&
  Number.isFinite(item.base) && Number.isFinite(item.rank) && Number.isInteger(item.q) &&
  (!item.legend||hasLegend(item.legend,item.slot)) && (!item.set||hasSet(item.set)) &&
  item.q>=0 && item.q<=3 && item.mod && Object.values(item.mod).every(Number.isFinite)
}

function profile(data:Snapshot|undefined){
 if(data?.version!==1 || !data.gear || !data.mods)return
 // Copy only profile fields. New optional fields use their initial value in older v1 saves.
 const p=fresh()
 for(const field of Object.keys(p) as (keyof Profile)[]){
  if(!Object.hasOwn(data,field))continue
  const value=data[field]
  if(typeof value!==typeof p[field] || (typeof value==='number'&&!Number.isFinite(value)))return
  Object.assign(p,{[field]:value})
 }
 if(!['hub','hunt','boss','won'].includes(p.stage)||!classes[p.profession]||
    !Number.isInteger(p.ledger)||p.ledger<0||p.ledger>3||
    !Number.isInteger(p.chapter)||p.chapter<0||p.chapter>4||
    !Object.hasOwn(weapons,p.weapon)||!Object.hasOwn(weapons,p.off))return
 // An out-of-range room breaks navigation. Discard that snapshot before constructing a scene.
 if(!Number.isSafeInteger(p.depth)||p.depth<0||!Number.isInteger(p.cleared)||p.cleared<0||p.cleared>5||
    !Number.isInteger(p.room)||p.room<0||p.room>(p.depth?5:4)||
    !Number.isInteger(p.level)||p.level<1)return
 const between=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max
 if(!between(p.difficulty,0,2)||!between(p.trial,-1,7)||!between(p.ending,-1,3)||
    !Array.isArray(p.relics)||!p.relics.every(i=>between(i,0,6))||new Set(p.relics).size!==p.relics.length||
    !Array.isArray(p.seen)||!p.seen.every(id=>hasLegend(id))||
    !Array.isArray(p.points)||p.points.length!==4||!p.points.every(n=>between(n,0,2*p.level))||
    p.points.reduce((a,b)=>a+b,0)>2*p.level||!between(p.aspect,0,6)||
    !Array.isArray(p.decisions)||p.decisions.length!==5||!p.decisions.every(i=>between(i,-1,3))||
    p.playerName.length>16||(p.effect!==-1&&!p.relics.includes(p.effect))||
    (p.trigger!==-1&&(p.relics.length!==7||!p.relics.includes(p.trigger)||p.trigger===p.effect))||
    (p.trial>=0&&p.trial<7&&p.room>2)||(p.trial===7&&p.relics.length!==7))return
 if(![p.nodes,p.dead].every(list=>Array.isArray(list)&&list.every(Number.isInteger))||
    p.nodes.some(id=>id<1||id>36)||new Set(p.nodes).size!==p.nodes.length||
    !Array.isArray(p.bag)||!p.bag.every(validItem)||(p.prize&&!validItem(p.prize)))return
 if(Object.keys(p.gear).length!==Object.keys(slots).length||
    !Object.keys(slots).every(id=>p.gear[id]?.slot===id&&validItem(p.gear[id]))||
    !Object.keys(weapons).every(id=>Array.isArray(p.mods[id])&&p.mods[id].every(v=>Object.hasOwn(traits,v))))return
 // JSON loses shared references. The victory screen locates its drop by identity.
 if(p.prize&&!p.bag.includes(p.prize)){
  const prize=JSON.stringify(p.prize)
  p.prize=p.bag.find(item=>JSON.stringify(item)===prize)??p.prize
 }
 return p
}

function openDatabase(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open(key,1)
  let blocked=false
  request.onupgradeneeded=()=>request.result.createObjectStore('saves')
  request.onerror=()=>reject(request.error)
  request.onblocked=()=>{blocked=true;reject()}
  request.onsuccess=()=>{
   if(blocked)request.result.close()
   else resolve(request.result)
  }
 })
}

export async function restore(){
 db?.close()
 db=undefined
 let disk:Snapshot|undefined, cached:Snapshot|undefined
 let canRead=false
 try{
  const json=localStorage.getItem(key)
  canRead=true
  if(json)cached=JSON.parse(json)
 }catch{}
 try{
  const connection=db=await openDatabase()
  connection.onversionchange=()=>connection.close()
  disk=await new Promise<Snapshot|undefined>((resolve,reject)=>{
   const r=connection.transaction('saves').objectStore('saves').get(0)
   r.onsuccess=()=>resolve(r.result)
   r.onerror=()=>reject(r.error)
  })
  persistence='IndexedDB'
 }catch{
  db?.close()
  db=undefined
  persistence=canRead?local:unavailable
 }
 // Legacy v1 saves have no timestamp. In that case local storage held failed writes.
 const time=(v?:Snapshot)=>v?.savedAt && Number.isSafeInteger(v.savedAt)?v.savedAt:0
 lastWrite=Math.max(time(cached),time(disk))
 const diskNewer=time(disk)>0 && time(disk)>=time(cached)
 const selected=diskNewer?profile(disk)??profile(cached):profile(cached)??profile(disk)
 if(selected)Object.assign(s,selected)
}

export function save(){
 // Journal synchronously before starting a transaction. A closing tab may never see
 // onabort or oncomplete, and older transactions must not delete a later checkpoint.
 const stamp=lastWrite===undefined?undefined:Math.max(Date.now(),lastWrite+1)
 lastWrite=stamp
 const snapshot={...s,savedAt:stamp}
 const json=JSON.stringify(snapshot)
 let journaled=false
 try{localStorage.setItem(key,json);journaled=true}catch{}
 const failed=()=>{
  if(stamp===lastWrite)persistence=journaled?local:unavailable
 }
 if(!db)return failed()
 try{
  const tx=db.transaction('saves','readwrite')
  tx.objectStore('saves').put(snapshot,0)
  tx.onabort=failed
  tx.oncomplete=()=>{
   if(stamp!==lastWrite)return
   persistence='IndexedDB'
   try{if(localStorage.getItem(key)===json)localStorage.removeItem(key)}catch{}
  }
 }catch{failed()}
}
