import type {Weapon,Rune,Zone,Loadout,Legend} from './contract'
import {rng} from '../map'
import {names} from './floor'

export const arms:Record<Weapon,{name:string;main:string;skill:string;desc:string}>={
  sword:{name:'長劍',main:'弧光斬',skill:'裂地斬',desc:'貼身橫掃，重劈地面打斷敵人的攻勢。'},
  bow:{name:'長弓',main:'穿雲箭',skill:'穿心箭雨',desc:'拉開距離連射，以扇形箭雨掃向敵群。'},
  staff:{name:'法杖',main:'星火彈',skill:'冰霜新星',desc:'遠距施放魔彈，被包圍時凍緩四周敵人。'}
}
export const runes:Record<Rune,[string,string]>={
  spin:['迴轉','長劍環斬一周，弓與法杖改向四周齊射。'],
  crack:['裂地','命中時撕開地面，裝上火球後裂縫會噴火。'],
  fire:['火球','命中時爆裂，搭配裂地可引爆整道裂縫。'],
  split:['分裂','命中後彈出兩枚碎片，追擊附近敵人。'],
  lightning:['雷電','召來連鎖閃電，電弧會躍向鄰近目標。'],
  frost:['冰霜','寒氣拖慢敵人，留出時間避開下一擊。'],
  blood:['汲血','每次主攻或技能首次造成傷害時，回復傷害量的 16%，最多 8 點生命。'],
  echo:['迴響','主攻或技能會在原地重現一次，造成 54% 傷害。']
}
export const weapons=Object.keys(arms) as Weapon[]
export const stones=Object.keys(runes) as Rune[]

// The HUD and equipment page use the same active effects, including the trinket.
export function primaryName(weapon:Weapon,traits:readonly Rune[]){
  const has=(r:Rune)=>traits.includes(r)
  if(has('fire')&&has('crack'))return {sword:'熔岩裂斬',bow:'熔岩箭',staff:'地獄火'}[weapon]
  if(has('lightning')&&has('split'))return {sword:'奔雷斬',bow:'連鎖雷箭',staff:'雷暴彈'}[weapon]
  if(has('spin'))return {sword:'迴旋斬',bow:'環射',staff:'星環'}[weapon]
  if(has('crack'))return {sword:'裂隙斬',bow:'碎岩箭',staff:'震地彈'}[weapon]
  if(has('split'))return {sword:'分影斬',bow:'分裂箭',staff:'分裂彈'}[weapon]
  return arms[weapon].main
}

export const rarity=['普通','魔法','稀有','傳奇']
export const legends:Record<Legend,[string,string]>={
  aftershock:['餘震','武器技會在原地再度施放，延遲 0.5 秒，威力 50%。'],
  reaper:['收割','斬殺命中後生命剩 18% 以下的非首領敵人。對第三階段首領增傷 20%。']
}
// Rolls use whole percentage points in storage. Combat consumes fractions.
export const stats={
  haste:['主攻速度',4,11],crit:['暴擊率',2,7],
  critDamage:['暴擊傷害',12,32],elemental:['元素傷害',8,21]
} as const
export type Stat=keyof typeof stats
export const statKeys=Object.keys(stats) as Stat[]
export type Gear={
  id:string;name:string;icon:string;power:number;hp:number;rune?:Rune;quality:number
  rolls?:Partial<Record<Stat,number>>;legend?:Legend
}
export type RecordData={
  version:1;seed:number;female:boolean;weapon:Weapon
  owned:Rune[];socketed:Rune[];bag:Gear[];equipped:string
  cleared:Zone[];claimed:string[];checkpoint:Zone;cycle:number
  kills:number;deaths:number;curse:boolean
  ranks:Partial<Record<Rune,number>>;streaks:Partial<Record<Zone,number>>;bonus?:Zone[]
}
const title=['磨損的銅扣','黑松護符','巡夜者的遺戒','第八枚兵牌']
const gearSources=[
  {id:'square',level:1,claim:'square-gear'},
  {id:'granary',level:2,claim:'granary-chest'},
  {id:'chapel',level:2,claim:'chapel-gear'},
  {id:'crypt',level:3,claim:'crypt-gear'},
  {id:'tower',level:3,claim:null}
]
const rooms=Object.keys(names) as Zone[]
export const chainBonus=(kills:number)=>Math.min(3,Math.floor(kills/5))*12
export const rankDamage=(rank:number)=>rank*3

// These draws depend on the room's secured streak. Pause, equip and retry
// must never re-roll an unclaimed reward or consume the combat RNG.
function qualityRoll(d:RecordData,id:Zone,salt:number){
  const roll=rng(d.seed^Math.imul(rooms.indexOf(id)+1,0x6a09e667)^Math.imul(salt,0x9e3779b9))
  return Math.floor(100*roll())+chainBonus(d.streaks[id]??0)
}

export function gearQuality(d:RecordData,id:Zone){
  const min=gearSources.find(g=>g.id===id)?.level??0
  if(id==='granary'&&d.bonus?.includes(id))return 3
  return min===0||min===3?min:min+Number(qualityRoll(d,id,0)>=100)
}
function baseGear(id:string,level:number,bonus:boolean,rune?:Rune):Gear{
  const name=id==='tower'?'守鐘人的遺印':id==='crypt'?'無名之證':title[level]
  return {id,name:rune?name+' · '+runes[rune][0]:name,icon:level===1?'amulet':level===2?'ring':'relic7',
    power:level*3+(bonus?4:0),hp:12*level+(bonus?0:23),rune,quality:level}
}
export function gear(data:RecordData,id:Zone,minimum=0):Gear{
  const level=Math.max(minimum,gearQuality(data,id))
  const rand=rng(data.seed^Math.imul(id.length+level,72479)^id.charCodeAt(0))
  const maxRoll=id==='crypt'&&data.bonus?.includes(id)
  const bonus=level===3||rand()>.67
  const rune=level>1?stones[Math.floor(rand()*stones.length)]:undefined
  const item=baseGear(id,level,bonus,rune)
  item.power+=maxRoll?2:Math.floor(rand()*3)
  item.rolls={}
  const pool=statKeys.slice()
  for(let i=0;i<Math.min(2,level);i++){
    const [key]=pool.splice(Math.floor(rand()*pool.length),1)
    const [,lo,hi]=stats[key]
    const roll=Math.min(1,rand()+chainBonus(data.streaks[id]??0)/100)
    item.rolls[key]=maxRoll?hi:Math.min(hi,lo+Math.floor(roll*(hi-lo+1)))
  }
  if(level===3)item.legend=rand()<.5?'aftershock':'reaper'
  return item
}

export function createRecord(seed:number,female:boolean,weapon:Weapon):RecordData{
  return {version:1,seed,female,weapon,owned:[],socketed:[],bag:[],equipped:'',
    cleared:['gate'],claimed:[],checkpoint:'gate',cycle:1,kills:0,deaths:0,curse:false,
    ranks:{},streaks:{}}
}
export function nextCycle(previous:RecordData,seed:number){
  const d=createRecord(seed,previous.female,previous.weapon)
  d.cycle=previous.cycle+1
  d.owned=previous.owned.slice()
  d.socketed=previous.socketed.slice()
  d.ranks={...previous.ranks}
  const trophy=previous.bag.find(g=>g.id===previous.equipped)
  if(trophy){
    d.equipped='heirloom'
    d.bag.push({...trophy,id:d.equipped,...(trophy.rolls&&{rolls:{...trophy.rolls}})})
  }
  return d
}

export function outfit(d:RecordData):Loadout{
  const equipped=d.bag.find(g=>g.id===d.equipped)
  const effects=new Set(d.socketed)
  if(equipped?.rune)effects.add(equipped.rune)
  const bonus=(stat:Stat)=>(equipped?.rolls?.[stat]??0)/100
  const runeBonus:Partial<Record<Rune,number>>={}
  for(const r of effects)runeBonus[r]=rankDamage(d.ranks[r]??0)/100
  return {weapon:d.weapon,power:26+(equipped?.power||0)+(d.curse?8:0),
    maxHp:220+(equipped?.hp||0)-(d.curse?45:0),runes:[...effects],runeBonus,
    crit:.08+bonus('crit'),critDamage:.65+bonus('critDamage'),haste:bonus('haste'),
    elemental:bonus('elemental'),legend:equipped?.legend}
}
export function offer(d:RecordData,id:Zone){
  const pairs:Record<Weapon,Rune[]>={sword:['spin','crack'],bow:['split','lightning'],staff:['frost','fire']}
  const others:Rune[]=d.weapon==='sword'?['fire','blood']:d.weapon==='bow'?['lightning','split']:['crack','echo']
  const rand=rng(d.seed+id.charCodeAt(0)*7+id.length)
  const pool=stones.map(rune=>({rune,key:rand()})).sort((a,b)=>a.key-b.key).map(s=>s.rune)
  const priority:Rune[]=id==='square'?pairs[d.weapon]:id==='granary'?others:id==='graves'?['blood','echo']:[]
  const order=[...new Set([...priority,...pool])]
  const fresh=order.filter(r=>!d.owned.includes(r))
  const upgrades=order.filter(r=>d.owned.includes(r)&&(d.ranks[r]??0)<3)
  return [...fresh,...upgrades].slice(0,2)
}

export function runeQuality(d:RecordData,id:Zone,r:Rune){
  const roll=qualityRoll(d,id,1+stones.indexOf(r))
  const base=roll>=97?3:roll>=79?2:roll>=44?1:0
  const blessing=id==='graves'&&d.bonus?.includes(id)?2:0
  const upgrade=d.owned.includes(r)?Math.min(3,(d.ranks[r]??0)+1):0
  return Math.max(base,blessing,upgrade)
}

export function learnRune(d:RecordData,id:Zone,r:Rune){
  if(d.claimed.includes(id+'-rune')||!offer(d,id).includes(r))return false
  d.ranks[r]=runeQuality(d,id,r)
  if(!d.owned.includes(r)){
    d.owned.push(r)
    if(d.socketed.length<3)d.socketed.push(r)
  }
  return true
}

export const checkpointKey='the-eighth-saint.blackpine.1'
const claims=['square-rune','granary-rune','graves-rune','graves-altar','chapel-rune',
  ...gearSources.flatMap(source=>source.claim?[source.claim]:[])]
function subset<T>(list:T[],pool:T[]){
  return Array.isArray(list)&&list.length<=pool.length&&new Set(list).size===list.length&&
    list.every(value=>pool.includes(value))
}
function validGear(item:Gear){
  if(!item || !Number.isInteger(item.power) || ![1,2,3].includes(item.quality) ||
     (item.quality===1?item.rune!==undefined:!item.rune||!stones.includes(item.rune)))return false
  if(item.rolls!==undefined){
    if(!item.rolls || typeof item.rolls!=='object' || Array.isArray(item.rolls) ||
      Object.keys(item.rolls).length!==Math.min(item.quality,2))return false
    for(const [stat,n] of Object.entries(item.rolls)){
      if(!Object.hasOwn(stats,stat))return false
      const [,min,max]=stats[stat as Stat]
      if(!Number.isInteger(n)||n<min||n>max)return false
    }
    if(item.quality===3&&(!item.legend||!Object.hasOwn(legends,item.legend)))return false
  }
  if(item.legend!==undefined&&(item.quality!==3||!item.rolls||typeof item.legend!=='string'))return false
  // An heirloom keeps the previous seed's roll. Validate its possible sources
  // against the item template, without re-rolling it against today's seed.
  const inherited=item.id==='heirloom'
  return gearSources.some(({id,level})=>{
    if((!inherited&&item.id!==id)||item.quality<level||item.quality>level+(item.rolls?1:0))return false
    return (item.quality===3?[true]:[false,true]).some(bonus=>{
      const base=baseGear(id,item.quality,bonus,item.rune)
      return item.name===base.name&&item.icon===base.icon&&item.hp===base.hp&&
        item.power>=base.power&&item.power<base.power+3
    })
  })
}
function validLoot(d:RecordData){
  if(!subset(d.claimed,claims)||d.claimed.some(id=>!d.cleared.includes(id.split('-')[0] as Zone))
     || d.curse!==d.claimed.includes('graves-altar')
     || !Array.isArray(d.bag)||d.bag.length>gearSources.length+1||!d.bag.every(validGear))return false
  const held=new Set(d.bag.map(g=>g.id))
  if(held.size!==d.bag.length || (held.has('heirloom')&&d.cycle<2)
     || (d.equipped!==''&&!held.has(d.equipped)))return false
  return gearSources.every(({id,claim})=>held.has(id)===(claim?d.claimed.includes(claim):d.cleared.includes('tower')))
}

function validValues(table:Partial<Record<string,number>>,allowed:string[],max:number){
  return table&&typeof table==='object'&&!Array.isArray(table)&&
    Object.entries(table).every(([k,n])=>allowed.includes(k)&&typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=max)
}
export function readRecord():RecordData|null{
  try{
    const d:RecordData=JSON.parse(localStorage.getItem(checkpointKey)??'null')
    if(!d || d.version!==1 || !Number.isSafeInteger(d.seed) || !weapons.includes(d.weapon)
       || typeof d.female!=='boolean'
       || ![d.cycle,d.kills,d.deaths].every(n=>Number.isSafeInteger(n)&&n>=0) || !d.cycle
       || !subset(d.cleared,rooms) || !d.cleared.includes(d.checkpoint) || !d.cleared.includes('gate')
       || !subset(d.owned,stones) || !subset(d.socketed,d.owned) || d.socketed.length>3
       || !validLoot(d))return null
    // v0.1 uses the same key. Missing rank entries mean ordinary runes.
    // Do not rewrite storage on read or change any already-rolled trinket.
    if(d.ranks===undefined)d.ranks={}
    if(d.streaks===undefined)d.streaks={}
    if(!validValues(d.ranks,d.owned,3)||!validValues(d.streaks,d.cleared,10000))return null
    if(d.bonus!==undefined&&(!subset(d.bonus,['granary','graves','crypt'])||!subset(d.bonus,d.cleared)))return null
    return d
  }catch{return null}
}
export function saveRecord(d:RecordData){
  try{
    localStorage.setItem(checkpointKey,JSON.stringify(d))
    return true
  }catch{return false}
}
