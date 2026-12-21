import type {Weapon,Rune,Zone,Loadout} from './contract'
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
export type Gear={id:string;name:string;icon:string;power:number;hp:number;rune?:Rune;quality:number}
export type RecordData={
  version:1;seed:number;female:boolean;weapon:Weapon
  owned:Rune[];socketed:Rune[];bag:Gear[];equipped:string
  cleared:Zone[];claimed:string[];checkpoint:Zone;cycle:number
  kills:number;deaths:number;curse:boolean
}
const title=['磨損的銅扣','黑松護符','巡夜者的遺戒','第八枚兵牌']
const gearSources=[
  {id:'square',level:1,claim:'square-gear'},
  {id:'granary',level:2,claim:'granary-chest'},
  {id:'chapel',level:2,claim:'chapel-gear'},
  {id:'crypt',level:3,claim:'crypt-gear'},
  {id:'tower',level:3,claim:null}
]
function baseGear(id:string,level:number,bonus:boolean,rune?:Rune):Gear{
  const name=id==='tower'?'守鐘人的遺印':id==='crypt'?'無名之證':title[level]
  return {id,name:rune?name+' · '+runes[rune][0]:name,icon:level===1?'amulet':level===2?'ring':'relic7',
    power:level*3+(bonus?4:0),hp:12*level+(bonus?0:23),rune,quality:level}
}
export function gear(data:RecordData,id:string,level:number):Gear{
  const rand=rng(data.seed^Math.imul(id.length+level,72479)^id.charCodeAt(0))
  const bonus=level===3||rand()>.67
  const rune=level>1?stones[Math.floor(rand()*stones.length)]:undefined
  const item=baseGear(id,level,bonus,rune)
  item.power+=Math.floor(rand()*3)
  return item
}

export function createRecord(seed:number,female:boolean,weapon:Weapon):RecordData{
  return {version:1,seed,female,weapon,owned:[],socketed:[],bag:[],equipped:'',
    cleared:['gate'],claimed:[],checkpoint:'gate',cycle:1,kills:0,deaths:0,curse:false}
}
export function nextCycle(previous:RecordData,seed:number){
  const d=createRecord(seed,previous.female,previous.weapon)
  d.cycle=previous.cycle+1
  d.owned=previous.owned.slice()
  d.socketed=previous.socketed.slice()
  const trophy=previous.bag.find(g=>g.id===previous.equipped)
  if(trophy){
    d.equipped='heirloom'
    d.bag.push({...trophy,id:d.equipped})
  }
  return d
}

export function outfit(d:RecordData):Loadout{
  const equipped=d.bag.find(g=>g.id===d.equipped)
  const effects=new Set(d.socketed)
  if(equipped?.rune)effects.add(equipped.rune)
  return {weapon:d.weapon,power:30+(equipped?.power||0)+(d.curse?8:0),
    maxHp:220+(equipped?.hp||0)-(d.curse?45:0),runes:[...effects]}
}

export function offer(d:RecordData,id:Zone){
  const pairs:Record<Weapon,Rune[]>={sword:['spin','crack'],bow:['split','lightning'],staff:['frost','fire']}
  const opener=pairs[d.weapon]
  const others:Rune[]=d.weapon==='sword'?['fire','blood']:d.weapon==='bow'?['lightning','split']:['crack','echo']
  const rand=rng(d.seed+id.charCodeAt(0)*7+id.length)
  const pool=stones.map(rune=>({rune,key:rand()})).sort((a,b)=>a.key-b.key).map(s=>s.rune)
  const priority=id==='square'?opener:id==='granary'?others:id==='graves'?['blood','echo'] as Rune[]:[]
  return [...new Set([...priority,...pool])].filter(r=>!d.owned.includes(r)).slice(0,2)
}

export const checkpointKey='the-eighth-saint.blackpine.1'

const rooms=Object.keys(names) as Zone[]
const claims=['square-rune','granary-rune','graves-rune','graves-altar','chapel-rune',
  ...gearSources.flatMap(source=>source.claim?[source.claim]:[])]
function subset<T>(list:T[],pool:T[]){
  return Array.isArray(list)&&list.length<=pool.length&&new Set(list).size===list.length&&
    list.every(value=>pool.includes(value))
}
function validGear(item:Gear){
  if(!item || !Number.isInteger(item.power) ||
     (item.quality===1?item.rune!==undefined:!item.rune||!stones.includes(item.rune)))return false
  // An heirloom keeps the previous seed's roll. Validate its possible sources
  // against the same item templates as new loot instead of rerolling it.
  const inherited=item.id==='heirloom'
  return gearSources.some(({id,level})=>{
    if((!inherited&&item.id!==id)||level!==item.quality)return false
    return (level===3?[true]:[false,true]).some(bonus=>{
      const base=baseGear(id,level,bonus,item.rune)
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
  // A missing claim would respawn an item the player already owns on reload.
  return gearSources.every(({id,claim})=>held.has(id)===(claim?d.claimed.includes(claim):d.cleared.includes('tower')))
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
    return d
  }catch{return null}
}

export function saveRecord(d:RecordData){
  try{
    localStorage.setItem(checkpointKey,JSON.stringify(d))
    return true
  }catch{return false}
}
