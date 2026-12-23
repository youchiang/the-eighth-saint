import {dist,rng} from '../map'
import type {Affix,Drop,Monster,Point,Room,Unit,Zone} from './contract'
import {affixNames} from './contract'
import type {Fight} from './fight'

// Relative positions keep the same flank attack meaningful at every entrance.
type Formation='line'|'pincer'|'ring'|'ambush'
type Role=Monster|'caller'
type Wave={title:string;shape:Formation;roles:Role[]}
const wave=(title:string,shape:Formation,...roles:Role[]):Wave=>({title,shape,roles})
const s='skeleton',g='ghoul',m='mage',w='warden',c='caller'
export const waves:Record<Zone,Wave[]>={
  gate:[],
  square:[
    wave('街口的巡兵','line',g,s,s,g),
    wave('兩側來襲','pincer',s,g,s,g,m),
    wave('絞架下的伏兵','ambush',g,g,s,m,s),
    wave('圍獵','ring',s,g,m,s,s,g)
  ],
  granary:[
    wave('守糧隊','line',g,s,s,s,g),
    wave('交叉咒火','pincer',m,g,g,s,s,m),
    wave('梁上的伏兵','ambush',g,g,g,g,s,s),
    wave('封死出口','ring',m,s,g,m,s,g),
    wave('最後一車糧','pincer',s,s,m,s,m,g)
  ],
  graves:[
    wave('空棺','ring',s,s,g,g,c),
    wave('喚醒亡者','pincer',g,s,c,s,w),
    wave('墓園守衛','line',g,w,s,m),
    wave('雙重葬禮','ring',c,s,g,c,s,g),
    wave('墓園伏兵','pincer',g,w,s,s,m,g),
    wave('送葬隊','ambush',g,w,g,s,c)
  ],
  crypt:[
    wave('封印破裂','ambush',m,g,w,g,s),
    wave('第一名守誓者','pincer',s,m,w,g,s,m),
    wave('棺木之間','ring',g,c,g,g,c,s,s),
    wave('最後的誓言','line',s,g,w,s,m,g),
    wave('雙生看守','pincer',w,g,s,m,w)
  ],
  chapel:[
    wave('西側殘燈','pincer',g,s,m,s,g,s),
    wave('祭壇遇襲','ring',s,g,w,s,g,m),
    wave('中殿燭火','ambush',g,c,g,m,s,s,g),
    wave('染血聖壇','pincer',w,g,s,m,s,g),
    wave('東側長明燈','ring',m,s,g,c,g,s,m),
    wave('鐘樓禁衛','line',s,w,g,m,w,s)
  ],
  tower:[wave('守鐘騎士','line','boss')]
}
const secret=wave('隱匿的守墓人','ring',g,m,w,g,s)
const affixes=Object.keys(affixNames) as Affix[]
export const challenges={
  granary:{title:'詛咒寶箱',icon:'chest',body:'糧袋底下的鐵箱，鎖孔裡傳來敲門聲。',risk:'破壞封印，最後一波會多一名精英。',reward:'補給箱內的信物品質提升',accept:'打破封印'},
  graves:{title:'血祭石碑',icon:'blood',body:'石碑上浮出一行小字。「借我一口活人的血，我替你把亡者的名字叫回來。」',risk:'獻出目前生命的四分之一。先殺召魂師，阻止牠喚回亡者。',reward:'墓園的符文品質提升',accept:'獻上鮮血'},
  crypt:{title:'第八座石棺',icon:'relic7',body:'空棺內側還有一道夾層。你摸到一枚冰冷的銅環。',risk:'拉開夾層，清場後須再擊敗隱藏的守墓人。',reward:'無名之證取得最佳屬性',accept:'拉開銅環'}
}
export type TrialZone=keyof typeof challenges
export const streakSeconds=5
export const vigilRadius=3.1
// Later rooms assume a trinket and two to three active runes. Incoming damage
// stays independent of this curve, especially on the shorter granary route.
const scale:Record<Zone,number>={gate:1,square:1,granary:1.32,graves:1.72,crypt:1.98,chapel:2.15,tower:2.05}
// Reserves close in only as the frontline falls. A large initial crowd makes
// ground warnings hard to read, especially on the mobile camera.
const reserves:Partial<Record<Zone,Role[][]>>={
  square:[[],[s,g],[g,m,s],[s,g]],
  granary:[[g,s],[g,g,s],[m,g,s],[s,g,g],[s,m,g]],
  graves:[[g,g,s],[g,s,m],[s,g,c],[m,g,s],[m,g,s],[w,g]],
  crypt:[[s,s,m],[w,g],[s,s,m,g],[w,s],[s,m,s],[w,g,g,w]],
  chapel:[[g,s,s,m],[s,s,g],[m,g,s,w],[s,w],[m,s,g,g],[w,s]]
}
type Grave=Point & {kind:'skeleton'|'ghoul'}

// Only checkpoint a completed room. A retry discards every temporary
// resurrection, risk decision, chain and ward charge together.
export class Encounter {
  wave=0
  wait=0
  kills=0
  streak=0
  peak=0
  expiry=0
  accepted=false
  decided=false
  ward?:Drop
  wardLife=100
  protected=0
  private healing=0
  private nextRaising=0
  private graves:Grave[]=[]
  private revivals=0
  private elite=0
  private reserve:Role[]=[]
  private flank=1

  constructor(readonly room:Room,private readonly battle:Fight,private readonly seed:number,private readonly cycle:number){
    this.deploy()
  }

  get challenge(){
    const id=this.room.id
    return id in challenges?challenges[id as TrialZone]:null
  }
  get total(){return waves[this.room.id].length+Number(this.room.id==='crypt'&&this.accepted)}
  get current(){return waves[this.room.id][this.wave]??secret}
  get nextTitle(){return (waves[this.room.id][this.wave+1]??secret).title}
  get timeLeft(){return Math.max(0,this.expiry-this.battle.time)}
  get reviveIn(){return this.nextRaising?Math.max(0,this.nextRaising-this.battle.time):0}
  get guarding(){return !!this.ward&&this.wardLife>0&&dist(this.ward,this.battle.player)<=vigilRadius}
  choose(accept:boolean){
    if(this.decided)return
    this.decided=true
    this.accepted=!!this.challenge&&accept
    if(accept&&this.room.id==='graves'){
      const p=this.battle.player
      p.hp=Math.ceil(p.hp*.75)
    }
  }

  private spawn(kind:Role,p:Point){
    const enemy=this.battle.spawn(kind==='caller'?'mage':kind,p)
    const multiplier=1+Math.min(1,(this.cycle-1)*.25)
    enemy.hp=enemy.max=Math.round(enemy.max*multiplier*scale[this.room.id])
    if(kind==='caller'){
      enemy.summoner=true
      enemy.hp=enemy.max=Math.round(enemy.max*1.45)
    }
    if(kind==='warden'){
      const start=Math.floor(rng(this.seed+this.room.id.charCodeAt(1)*307)()*affixes.length)
      enemy.affix=affixes[(start+this.elite++)%affixes.length]
    }
    return enemy
  }

  private deploy(){
    const {room:r,battle:f,wave:i}=this
    this.revivals=0
    this.nextRaising=0
    this.graves=[]
    this.ward=undefined
    const {roles,shape}=this.current
    this.reserve=reserves[r.id]?.[i]??[]
    const pack:Role[]=r.id==='granary'&&this.accepted&&i===this.total-1?[...roles,w]:roles
    const roll=rng(this.seed+r.id.charCodeAt(1)*143+i*17)
    const dir=Math.atan2(f.player.z-r.z,f.player.x-r.x)+Math.PI
    const orientation=roll()>.5?1:-1
    this.flank=orientation
    const angle=(j:number)=>{
      if(shape==='line')return (j-(pack.length-1)/2)*.61
      if(shape==='pincer')return (j%2===0?1:-1)*(1+Math.floor(j/2)*.48)
      if(shape==='ambush')return j%2===0?.55*j-.8:Math.PI+.51*(j-3)
      return j*2*Math.PI/pack.length
    }
    for(let j=0;j<pack.length;j++){
      const kind=pack[j]
      const a=dir+angle(j)*orientation+(roll()-.5)*.12
      const radius=kind==='boss'?2:4.5+roll()*1.6
      const at=(a:number)=>({x:r.x+radius*Math.cos(a),z:r.z+radius*Math.sin(a)})
      let p=at(a)
      // Do not materialize an ambush under someone's feet or stack the wardens.
      for(let t=1;t<23&&(dist(f.player,p)<3.6||f.enemies.some(u=>dist(u,p)<1.55));t++)p=at(a+t*.31)
      this.spawn(kind,p)
    }
    if(r.id==='chapel'){
      if(i%2===0){this.wardLife=100;this.healing=0}
      if(this.wardLife>0)this.ward={x:r.x+(Math.floor(i/2)-1)*3,z:r.z,id:'vigil',type:'shrine',quality:3,name:'長明燈'}
    }
  }

  private reinforce(){
    const f=this.battle,r=this.room
    const facing=Math.atan2(f.player.z-r.z,f.player.x-r.x)
    for(const [i,kind] of this.reserve.entries()){
      let a=facing+this.flank*(1.12+.58*i)
      const flank=()=>({x:r.x+5.6*Math.cos(a),z:r.z+5.6*Math.sin(a)})
      for(let n=0;n<12 && f.enemies.some(u=>dist(flank(),u)<1.55);n++)a+=this.flank*.32
      this.spawn(kind,flank())
    }
    this.reserve=[]
  }

  killed(at:Point,kind?:Unit['kind']){
    this.kills++
    if(kind==='ghoul'||kind==='skeleton')this.graves.push({x:at.x,z:at.z,kind})
    this.streak=this.timeLeft>0?this.streak+1:1
    this.peak=Math.max(this.peak,this.streak)
    this.expiry=this.battle.time+streakSeconds
  }

  // A caster can call back only fallen melee enemies, twice per wave at most.
  // Stopping the cast is a way to reduce the fight, never a mandatory wait.
  private raise(){
    const f=this.battle
    const caster=f.enemies.find(u=>u.summoner)
    if(!caster||!this.graves.length||this.revivals>=2){this.nextRaising=0;return}
    if(!this.nextRaising)this.nextRaising=f.time+4.5
    if(this.nextRaising>f.time)return
    const corpse=this.graves.pop()!
    const u=this.spawn(corpse.kind,corpse)
    u.hp=u.max=Math.ceil(u.max*.7)
    this.revivals++
    this.nextRaising=0
    f.events.push({type:'arc',element:'dark',x:caster.x,z:caster.z,end:{x:u.x,z:u.z},duration:.42},
      {type:'burst',x:u.x,z:u.z,element:'dark',radius:1.2,duration:.45})
  }

  private defend(){
    const f=this.battle,ward=this.ward
    if(!ward)return
    if(this.guarding){
      if(++this.healing>=150){
        this.healing=0
        f.heal(Math.ceil(f.player.max*.055))
      }
    }else if(f.enemies.some(u=>dist(u,ward)<vigilRadius)){
      this.wardLife=Math.max(0,this.wardLife-12/60)
      if(!this.wardLife){
        this.ward=undefined
        f.events.push({x:ward.x,z:ward.z,type:'burst',element:'dark',radius:2})
        return '燈火熄滅　下一座祭壇仍能守住'
      }
    }
  }

  tick(){
    if(!this.timeLeft)this.streak=0
    if(this.reserve.length&&this.battle.enemies.length<=2){
      this.reinforce()
      return '側翼增援'
    }
    if(this.battle.enemies.length){
      this.raise()
      return this.defend()
    }
  }
  next(){
    if(this.ward&&(this.wave%2===1))this.protected++
    if(this.wave+1===this.total)return false
    this.wave++
    this.wait=0
    this.deploy()
    return true
  }
}
