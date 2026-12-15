import {chooseLegend,chooseSet,legendary,getSetBonus} from './legends'
import {weapons} from './skills'
import {benefits} from './talent'
export const colors=['#f3e8d6','#75bfff','#cc92ff','#ffab4c']
export const qualities=['普通','魔法','稀有','傳奇']
export const slots:Record<string,string>={...Object.fromEntries(Object.entries(weapons).map(([id,w])=>[id,w.name])),armor:'胸甲',helm:'戰盔',boots:'戰靴',ring:'戒指',amulet:'護符'}
export const classes=[
 {name:'守誓者',weapon:'sword',off:'bow',desc:'生命 +40　傷害減免 +5%',lore:'曾在北境城牆宣誓守衛平民的老兵。'},
 {name:'獵巫人',weapon:'bow',off:'daggers',desc:'暴擊 +8%　移速 +10%',lore:'被教廷逐出聖城的夜行獵手。'},
 {name:'祕法師',weapon:'staff',off:'tome',desc:'攻擊 +6　法力恢復 +50%',lore:'以禁書換取第二次生命的學者。'}
]
export const rewards=['第四個特性槽','裝備強化上限 +6','第五個特性槽','傳奇重鑄','破碎界域']
export const affix:Record<string,string>={crit:'暴擊',speed:'攻速',luck:'尋寶',ward:'減傷',move:'移速',hp:'生命',power:'攻擊',regen:'每秒恢復',drain:'吸血',resist:'全元素抗性',dodge:'閃避',block:'格擋',critDmg:'暴擊傷害',phys:'物理增傷',magic:'元素增傷',armor:'護甲'}
const heirlooms:Record<string,string>={armor:'失名者殮衣',helm:'黑棘冠冕',boots:'巡夜者',ring:'晨星之戒',amulet:'瑪塔的銀鐘'}
export const difficulties=['普通','苦難','煉獄']
export const attrs=['力量','敏捷','智慧','體質']
export const elements={physical:'物理',fire:'火焰',ice:'冰霜',lightning:'雷電',poison:'毒素',dark:'暗影'}
export type Element=keyof typeof elements
export type Loot={legend?:string,set?:string,slot:string,name:string,q:number,rank:number,base:number,mod:Record<string,number>}
export const value=(i:Loot)=>i.base+i.rank*(i.slot==='armor'?20:4)
export const price=(i:Loot)=>14+i.q*18+i.rank*28
export const cost=(i:Loot)=>60+55*i.rank
export const attribute=(slot:string)=>['armor','helm','boots'].includes(slot)?'hp':'power'
const pick=<T>(arr:T[])=>arr[Math.floor(Math.random()*arr.length)]
export const slotsOpen=(cleared:number)=>3+Number(cleared>=1)+Number(cleared>=3)
export type Stage='hub'|'hunt'|'boss'|'won'
const equipment:()=>Record<string,Loot>=()=>Object.fromEntries(Object.entries(slots).map(([slot,label])=>[slot,{slot,name:'守夜'+label,q:0,rank:0,base:weapons[slot]?12:attribute(slot)==='hp'?10:2,mod:{}}]))
const setup:()=>Record<string,string[]>=()=>({sword:['spin','fire'],bow:['split','lightning','chain'],staff:['multi','homing','frost'],axe:['crack','fire','blast'],daggers:['shadow','bleed','critical'],spear:['pierce','return','poison'],hammer:['crack','echo','holy'],tome:['summon','totem','trap']})
export const fresh=()=>({
 version:1,chapter:0,cleared:0,stage:'hub' as Stage,seed:0,depth:0,best:0,room:0,kills:0,dead:[] as number[],prize:null as Loot|null,
 playerName:'艾蕾娜',female:true,difficulty:0,points:[0,0,0,0],decisions:[-1,-1,-1,-1,-1],ending:-1,
 trial:-1,relics:[] as number[],seen:[] as string[],trigger:-1,effect:-1,aspect:0,cosmetic:true,sanctum:false,
 profession:0,chosen:false,level:1,xp:0,gold:180,potions:3,ledger:0,weapon:'sword',off:'bow',mods:setup(),
 bag:[] as Loot[],gear:equipment(),nodes:[] as number[],audio:true,shake:true,damage:true,quality:1
})
export type Profile=ReturnType<typeof fresh>
export const s=fresh()
export const talentPoints=()=>1+s.level+s.cleared*2-s.nodes.length
export const xpNeed=()=>75+s.level*22
export const tier=()=>s.depth?4+s.depth:s.trial<0?s.chapter:s.trial===7?7:1+Math.floor(s.trial*.75)
export const available=()=>s.level*2-s.points.reduce((a,b)=>a+b,0)
export function reputation(){
 const result=[0,0,0,0]
 for(const faction of s.decisions)if(faction>=0)result[faction]++
 return result
}
export const cap=()=>s.cleared>=2?6:3
export function stats(){
 const b:Record<string,number>={power:11+3*s.level,hp:190+20*s.level,crit:5,move:0,speed:0,luck:0,ward:0,regen:0,drain:0,armor:0,resist:0,dodge:0,block:0,critDmg:175,phys:0,magic:0}
 function apply(values:Record<string,number>){for(const [id,v] of Object.entries(values))b[id]=(b[id]||0)+v}
 apply(benefits(s.nodes));apply([{hp:40,ward:5},{crit:8,move:10},{power:6}][s.profession])
 const [str,dex,int,vit]=s.points
 apply({phys:str*3,armor:str*5,crit:dex,speed:dex*2,magic:int*4,resist:int*2,hp:vit*14,block:Math.floor(vit/2)})
 apply(getSetBonus())
 const rep=reputation()
 apply({hp:rep[0]*15,armor:rep[1]*20,luck:rep[2]*4,magic:rep[3]*5})
 for(const item of Object.values(s.gear)){
  if(weapons[item.slot]&&item.slot!==s.weapon)continue
  if(attribute(item.slot)==='hp')b.armor+=Math.round(value(item)*.8)
  b[attribute(item.slot)]+=value(item);apply(item.mod)
 }
 b.dodge=Math.min(38,b.dodge);b.block=Math.min(40,b.block);b.resist=Math.min(70,b.resist)
 b.ward=Math.min(65,b.ward);b.crit=Math.min(80,b.crit);b.speed=Math.min(120,b.speed)
 return b
}
const names=['狂熱','怨靈','暮光','暗血','血誓','異端','亡者','悔罪','裁決','深淵']
const suffix=['鷹眼','疾風','夜梟','壁壘','逐影','獅心','獵殺','春泉','血牙','石膚','疾影','堅盾','屠戮','裂甲','幽火','鋼鐵']
export function roll(min=0,slot=pick([s.weapon,s.weapon,...Object.keys(slots)]),locked?:number,boss=false):Loot{
 const n=Math.random()+Math.min(.15,s.depth*.009+s.difficulty*.023+(boss?.04:0))
 const q=locked??Math.max(min,n>.974?3:n>.76?2:n>.37?1:0)
 const base=11+Math.ceil(Math.random()*6)+(tier()+s.difficulty)*5+q*5
 const mod:Record<string,number>={}
 const keys=Object.keys(affix)
 for(let i=0;i<q;i++){
  const k=pick(keys.filter(k=>!(k in mod)))
  mod[k]=Math.ceil((.4+Math.random()*.6)*[6,8,11,4,7,28,6,3,2,9,5,6,18,14,16,40][keys.indexOf(k)])
 }
 const legend=q===3&&weapons[slot]?chooseLegend(slot,boss):undefined
 const set=q>=2&&!weapons[slot]?chooseSet():undefined
 const name=q===3?(legend?legendary(legend).name:heirlooms[slot]):(q?pick(names):'鐵灰')+slots[slot]+(q===2?' · '+suffix[keys.indexOf(Object.keys(mod)[1])]:'')
 return {slot,q,rank:0,name,...(legend?{legend}:{}),...(set?{set}:{}),base:Math.round(base*(weapons[slot]?1:slot==='armor'?2:attribute(slot)==='hp'?1.1:.35)),mod}
}
export function stash(item:Loot){
 if(s.bag.length>=72){
  const score=(a:Loot)=>a.q*500+value(a)+a.rank*50
  // Never recycle equipment already upgraded or a legendary earned from a one-time quest.
  const victim=s.bag.filter(x=>!x.rank&&x.q<3).sort((a,b)=>score(a)-score(b))[0]
  if(!victim||score(victim)>score(item)){s.gold+=price(item);return false}
  s.bag.splice(s.bag.indexOf(victim),1);s.gold+=price(victim)
 }
 if(item.legend&&!s.seen.includes(item.legend))s.seen.push(item.legend)
 s.bag.unshift(item);return true
}
export function useWeapon(id:string){
 if(!weapons[id]||id===s.weapon)return
 s.off=s.weapon;s.weapon=id
}
