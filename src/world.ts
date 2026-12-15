import type {Scene} from 'three'
import {Seal,relics} from './relics'
import {Arsenal} from './legends'
import {Combat,weapons,hitElement} from './skills'
import {s,stats,xpNeed,roll,stash,type Element,tier,type Loot,slotsOpen} from './character'
import {hub,people,generate,confine,steer,dist,offset,angle,clamp,rng,type Point,type Room} from './map'
import {save} from './save'
import {sound} from './audio.js'
import {crypts,ledgerTable} from './blackpine'
export type Body=Point&{id:number;type:string;angle:number;hp:number;max:number;boss:boolean;elite:boolean;slow:number;flash:number;attack:number;cd:number;timer:number;special:number;moving:boolean;rage:boolean;trait:number}
const body=(id:number,p:Point,type:string,hp:number):Body=>({x:p.x,z:p.z,id,type,angle:1.05,hp,max:hp,boss:type==='boss'||type==='demon',elite:false,slow:0,flash:0,attack:-1,cd:.7,timer:1.8,special:0,moving:false,rage:false,trait:-1})
type Warning=Point&{r:number;life:number;t:number;dmg:number;type:Element}
type TextFx=Point&{t:number;msg:string;color:string;size:number}
type EventSink=(name:string,arg?:string)=>void
export const afflictions=['災厄 · 死亡爆裂','狂獵 · 群魔迅捷','血月 · 敵人強韌','寒夜 · 減緩恢復']
export type Command={kind:'move'|'aim';point:Point}|{kind:'target';id:number}|{kind:'action';slot:number}|{kind:'talk';key:string}
export const modifiers=['迅捷','鐵膚','凋零','霜環','烈葬']
const damageInk={fire:'#ffbc76',ice:'#c2e4ec',lightning:'#baddef',poison:'#b1ca75',dark:'#caaade'}
const enemyElements:Element[]=['dark','fire','poison','ice','lightning']
export class World {
 // The simulation owns entity identifiers. Three objects and labels remain in the view layer.
 units=new Map<number,Body>()
 player=body(0,{x:0,z:0},'hero',1)
 enemies:Body[]=[]
 rooms:Room[]=[hub]
 input={keys:new Set<string>(),hold:false,aim:null as Point|null,walk:null as Point|null,focus:0,talk:''}
 stats=stats()
 seal=new Seal()
 arsenal=new Arsenal()
 private inProc=false
 spell:Combat
 sound=sound
 send:EventSink=()=>{}
 clock=0;mp=100;invulnerable=0;shakeTime=0;quake=0;levelID=0;idle=0
 over=false;paused=false;ghost=0;cast=0
 // The bell only exists during Oswin's final phase. Track time and remaining stagger damage separately.
 bell={time:0,remaining:0,target:0}
 // All input and cooldown decisions remain in simulation time. Damage, sound
 // and particle release use the same point on the clip for either body type.
 motion={duration:.4,nova:false,evade:-1,dx:0,dz:0,aim:0,traits:[] as string[]}
 cooldowns=[0,0,0,0,0]
 warnings:Warning[]=[]
 corpses:Body[]=[]
 texts:TextFx[]=[]
 drops:(Point&{life:number;item:Loot})[]=[]
 rings:(Point&{r:number;life:number;color:string})[]=[]
 constructor(public scene:Scene){
  this.spell=new Combat(scene)
  this.reset()
 }
 get chapter(){return s.chapter}
 get mod(){return s.depth?(s.seed%afflictions.length):-1}
 get town(){return s.stage==='hub'}
 get area(){return this.rooms[s.room]||hub}
 get count(){return s.stage==='boss'?1:6+s.room+Math.min(3,s.chapter)+(s.depth?4:0)}
 get goal(){return this.rooms[s.room+1]||this.area}
 get ledger(){return !this.town&&s.trial<0&&!s.depth&&!s.chapter&&s.room===1&&s.ledger<2?ledgerTable(this.area):null}
 get progress(){return s.dead.length}
 refresh(){
  this.stats=stats()
  this.player.max=this.stats.hp
  this.player.hp=Math.min(this.stats.hp,this.player.hp)
 }
 reset(){
  this.levelID++;this.clock=0;this.clear()
  this.units.clear();this.enemies=[];this.warnings=[];this.corpses=[];this.texts=[];this.drops=[];this.rings=[]
  this.spell.dispose();this.spell=new Combat(this.scene)
  this.bell={time:0,remaining:0,target:0}
  this.seal=new Seal();this.arsenal=new Arsenal();this.cast=0
  this.motion={duration:.4,nova:false,evade:-1,dx:0,dz:0,aim:0,traits:[]}
  this.rooms=this.town?[hub]:generate(s.seed,s.depth)
  // Short optional trials reuse the same seed and checkpoints as a regular dungeon.
  if(s.trial>=0&&s.trial<7)this.rooms=this.rooms.slice(0,3)
  this.stats=stats()
  const p=this.player=body(0,{x:this.area.x,z:this.area.z+(this.town?.25:4.5)},s.female?'heroine':'hero',this.stats.hp)
  this.units.set(0,p)
  if(this.town){
   for(const [k,id] of Object.entries({smith:101,priest:102,daughter:103})){
    const u=body(id,people[k],k==='priest'?'npc':k,1)
    u.angle=angle(u,p);this.units.set(id,u)
   }
  }else if(s.stage!=='won'){p.angle=-1.57;this.spawnRoom()}
  this.mp=100;this.cooldowns.fill(0);this.invulnerable=1.1;this.ghost=0;this.over=false;this.quake=0
 }
 clear(){
  this.input={keys:new Set(),hold:false,aim:null,walk:null,focus:0,talk:''}
  this.player.moving=false
 }
 spawnRoom(){
  const boss=s.stage==='boss'
  const random=rng(s.seed+117*s.room)
  const difficulty=tier()
  for(let i=0;i<this.count;i++){
   const elite=!boss&&s.room>0&&i===0
   const type=boss?([2,4].includes(s.chapter)?'demon':'boss'):['mage','ghoul','skeleton','skeleton'][Math.floor(random()*4)]
   const pos=offset(this.area,i*2.4,2+random()*4)
   pos.z-=1
   const initialCd=.7+random()
   if(s.dead.includes(i))continue
   const scale=[1,1.55,2.45][s.difficulty]
   const hp=Math.round((boss?(1500+difficulty*1150)*(s.trial>=0?1.45:1):(94+difficulty*50+s.room*12)*(elite?2.7:1))*(this.mod===2?1.35:1)*scale)
   const u=body(s.room*100+i+1,boss?{x:this.area.x,z:this.area.z-2}:pos,type,hp)
   u.trait=elite?(s.seed+s.room*7)%modifiers.length:-1;u.elite=elite;u.angle=angle(u,this.player);u.cd=initialCd
   this.enemies.push(u);this.units.set(u.id,u)
  }
 }
 startTrial(id:number){
  if(!Number.isInteger(id)||id<0||id>7)return false
  if(id===7?!relics.every((_,i)=>s.relics.includes(i)):s.cleared<=relics[id].chapter)return false
  this.start(id===7?4:relics[id].chapter,0,id)
  return true
 }
 start(chapter:number,depth=0,trial=-1){
  Object.assign(s,{chapter,depth,trial,seed:Math.floor(Math.random()*0x7fffffff),kills:0,room:0,dead:[],stage:'hunt',prize:null,potions:Math.max(3,s.potions)})
  this.reset();save();sound('magic')
 }
 home(){
  Object.assign(s,{stage:'hub',trial:-1,room:0,dead:[],kills:0,depth:0,chapter:Math.min(4,s.cleared),potions:Math.max(3,s.potions)})
  this.reset();save()
 }
 issue(command:Command){
  if(this.paused||this.over)return
  const i=this.input
  switch(command.kind){
   case 'aim':i.aim=command.point;break
   case 'target':i.focus=command.id;i.walk=null;i.talk='';break
   case 'move':i.focus=0;i.talk='';i.walk={...command.point};confine(this.rooms,i.walk);break
   case 'talk':{
    const dest=command.key==='ledger'?this.ledger:people[command.key]
    if(dest){i.focus=0;i.talk=command.key;i.walk={...dest}}
    break
   }
   case 'action':this.action(command.slot);break
  }
 }
 shake(n:number){if(s.shake){this.quake=Math.max(this.quake,n*.18);this.shakeTime=.18}}
 say(p:Point,msg:string,color='#ffdb95',size=16){
  if(this.texts.length>36)this.texts.shift()
  this.texts.push({x:p.x+(Math.random()-.5)*.75,z:p.z,msg,t:.88,color,size})
 }
 heal(n:number){
  const p=this.player
  if(n<=0||this.over)return
  const amount=n*(this.mod===3?.65:1)
  if(!this.town)this.seal.heal(this,amount)
  p.hp=Math.min(p.max,p.hp+amount)
 }
 inflict(u:Body,type:Exclude<Element,'physical'>,value:number){
  this.hit(u,value,damageInk[type],type)
 }
 hit(u:Body,damage:number,color:string,element:Element=hitElement(color)){
  if(this.over||u.hp<=0)return false
  const crit=Math.random()*100<this.stats.crit
  const resist=element==='physical'?(u.trait===1?.4:0):element===enemyElements[s.chapter]&&u.elite?.22:0
  const bonus=element==='physical'?this.stats.phys:this.stats.magic
  const actual=Math.max(1,Math.round(damage*(1+bonus/100)*(1-resist)*this.seal.multiplier(u)*
    (crit?this.stats.critDmg/100:1)*(.94+Math.random()*.12)))
  if(this.stats.drain)this.heal(Math.min(actual,u.hp)*this.stats.drain/100)
  u.hp-=actual;u.flash=.095
  if(u.boss&&this.bell.time>0){
   this.bell.remaining=Math.max(0,this.bell.remaining-actual)
   if(!this.bell.remaining||u.hp<=0){
    this.bell.time=0;u.cd=2.2;u.timer=2.65;u.slow=2
    this.say(u,'鐘繩斷裂','#e1cd99',19)
    this.sound('snap');this.shake(.48)
   }
  }
  if(s.damage)this.say(u,String(actual),crit?'#ffd271':color,crit?24:17)
  sound('hit')
  const killed=u.hp<=0
  // One event may damage another target. Only the outer event can roll a new trigger.
  if(!this.inProc){
   this.inProc=true
   try{
    this.seal.hit(this,u,actual,crit,killed)
    this.arsenal.hit(this,u,actual,crit,killed)
   }finally{this.inProc=false}
  }
  if(killed)this.kill(u)
  return crit
 }
 kill(u:Body){
  if(!this.units.delete(u.id))return
  u.flash=.55;this.corpses.push(u)
  if(u.trait===4)this.warn(u,2.5,.88,34,'fire')
  if(!u.boss&&this.mod===0)this.warn(u,1.65,.82,21)
  if(s.stage==='hunt'){s.dead.push(u.id-s.room*100-1);s.kills++}
  s.gold+=Math.round((u.boss?180:5+Math.random()*10)*(1+s.difficulty*.4));s.xp+=u.boss?83:12+tier()
  if(s.xp>=xpNeed()){
   s.xp-=xpNeed();s.level++;this.refresh();this.player.hp=this.stats.hp;this.mp=100
   this.send('toast','等級提升　·　Lv. '+s.level+'　天賦 +1　屬性 +2');sound('level')
  }
  if(u.boss||u.elite||s.kills===1||Math.random()<.22+(this.stats.luck/100)+(s.depth?.11:0)){
   const first=s.trial===7?!s.sanctum:s.trial>=0?!s.relics.includes(s.trial):!s.depth&&s.cleared===s.chapter
   const guaranteed=u.boss&&(first||s.trial===7||s.trial>=0&&Math.random()<.36||Math.random()<.14)
   const item=roll(guaranteed?3:u.boss||u.elite?2:0,u.boss?s.weapon:undefined,undefined,u.boss)
   if(u.boss)s.prize=item
   // Persist the drop with its kill, so neither can be duplicated by reloading.
   if(stash(item)){
    this.drops.push({x:u.x,z:u.z,life:3.2,item});sound('loot')
    this.send('loot',item.name)
   }else{
    if(u.boss)s.prize=null
    this.send('toast','背包已滿　·　戰利品已分解')
   }
  }else if(Math.random()<.12&&s.potions<5){s.potions++;this.say(u,'藥水 +1','#ff877f')}
  if(u.boss){
   if(s.trial===7)s.sanctum=true
   else if(s.trial>=0){
    if(!s.relics.includes(s.trial)){
     s.relics.push(s.trial)
     if(s.relics.length===1)s.aspect=s.trial
    }
   }else if(s.depth)s.best=Math.max(s.best,s.depth)
   else s.cleared=Math.max(s.cleared,s.chapter+1)
   s.stage='won';this.bell.time=0;this.over=true;this.ghost=1.3;this.warnings=[];sound('win')
  }
  save()
 }
 hurt(n:number,type:Element='physical'){
  if(this.invulnerable>0||this.over||this.town)return
  const p=this.player,b=this.stats
  this.invulnerable=.38
  if(b.dodge>0&&Math.random()*100<b.dodge){
   Object.assign(this.motion,{evade:0,dx:0,dz:0})
   this.say(p,'閃避');return
  }
  const blocked=b.block>0&&Math.random()*100<b.block
  const reduction=type==='physical'?b.armor/(b.armor+400+tier()*60):b.resist/100
  const incoming=n*(1+tier()*.19)*[1,1.4,1.95][s.difficulty]*(1-b.ward/100)*(1-reduction)*(blocked?.42:1)
  if(blocked)this.say(p,'格擋')
  const damage=Math.round(this.seal.damage(this,incoming))
  if(damage<=0||this.over)return
  p.hp=Math.max(0,p.hp-damage);p.flash=.2;this.invulnerable=.38
  this.say(p,'−'+damage,'#ff7862',19);sound('hurt');this.shake(.32)
  if(p.hp<=0&&this.seal.revive(this))return
  if(p.hp<=0){this.over=true;this.clear();sound('death');this.send('death')}
 }
 warn(p:Point,r:number,t:number,dmg:number,type:Element=enemyElements[s.chapter]){
  this.warnings.push({x:p.x,z:p.z,r,t,life:t,dmg,type})
 }
 special(u:Body){
  const p=this.player,dir=angle(u,p)
  const phase=u.special++
  const shape=s.trial===7?phase%7:s.trial>=0?s.trial:s.chapter===4?phase%4:s.chapter
  if(shape===4){
   for(let i=0;i<8;i++)this.warn(offset(u,dir+i*Math.PI/4,3.6),1.55,.9+i*.09,38,'fire')
   this.warn(p,2,1.88,43,'fire')
  }
  if(shape===5){
   for(let i=-3;i<=3;i++){
    this.warn(offset(p,dir+.55,i*2.3),1.55,1+i*.06,36,'poison')
    this.warn(offset(p,dir-.55,i*2.3),1.55,1.55-i*.06,36,'poison')
   }
  }
  if(shape===6){
   for(let i=0;i<3;i++)this.warn(offset(p,dir,i*2),2,.88+i*.4,39,'dark')
   if(this.enemies.length<3){
    const shade=body(700+phase,offset(u,dir-.6,2),'ghoul',300)
    this.units.set(shade.id,shade);this.enemies.push(shade)
   }
  }
  if(s.trial===0){
   // Three converging fault lines along the guardian's hammer arm. The first is a safe cue.
   for(let j=-1;j<=1;j++)for(let i=1;i<=4;i++)this.warn(offset(u,dir+.57*j,2.4*i),1.32,.82+i*.17,25,'physical')
   if(u.rage)this.warn(p,2.1,2,32,'fire')
  }else if(shape===0){this.warn(u,4.1,1.1,47);this.warn(p,2.2,1.7,34)}
  if(shape===1){for(let j=-3;j<=3;j++)this.warn(offset(p,dir+Math.PI*.5,j*2.8),2,1+j*.08,40)}
  if(shape===2){
   this.warn(p,2.5,1,39)
   for(let j=0;j<9;j++)this.warn(offset(p,j*.698,4.5),1.9,1.65,33)
  }
  if(shape===3){
   for(let j=0;j<6;j++)this.warn(offset(u,dir,j*2),2.1,.74+j*.18,37)
   if(this.enemies.length<3){
    const m=body(500+u.special+Math.floor(this.clock*100),offset(u,dir+.85,2),'skeleton',160)
    this.units.set(m.id,m);this.enemies.push(m)
   }
  }
  u.timer=u.rage?2.6:4;u.cd=1;u.attack=0;sound('boss')
 }
 private walk(u:Body,a:number,d:number){
  u.x+=d*Math.cos(a);u.z+=d*Math.sin(a);u.moving=true;u.angle=a
  confine(this.rooms,u)
  if(!this.town)u.z=Math.max(u.z,this.area.z-(this.enemies.length?7:21))
 }
 private ai(u:Body,dt:number){
  const p=this.player,d=dist(p,u),a=angle(u,p)
  u.moving=false;u.angle=a;u.timer-=dt;u.slow-=dt
  const ranged=u.type==='mage'
  if(u.boss&&u.hp<u.max*.5&&!u.rage){
   u.rage=true;u.timer=0;this.say(u,'狂暴','#ff9b7f',20)
   if(s.chapter===0&&s.trial<0&&!s.depth){
    const target=Math.ceil(u.max*.13)
    this.bell={time:4.5,remaining:target,target}
    this.sound('rope')
   }
  }
  if(u.boss&&this.bell.time>0){
   if(this.bell.time===4.5)this.special(u)
   this.bell.time=Math.max(0,this.bell.time-dt)
   u.attack=.22
   if(!this.bell.time){
    // A missed interrupt has a soft penalty. Reloading the area isn't required.
    this.warn(u,8.6,.75,68,'dark')
    this.sound('toll');this.shake(.62)
    this.say(u,'鐘錘震盪','#ffbf93',19)
    u.cd=1.1;u.timer=2
   }
   return
  }
  if(u.boss&&u.timer<=0)this.special(u)
  if(u.elite&&u.timer<=0){
   this.warn(p,u.trait===3?3:2,1.18,u.trait===2?32:20,u.trait===2?'poison':u.trait===3?'ice':enemyElements[s.chapter])
   u.timer=u.trait===0?2.3:3.5
  }
  if(d>(ranged?6.8:u.boss?2.15:1.27)){
   const speed=(u.boss?2.55:u.type==='ghoul'?2.8:1.72)*(u.rage?1.55:1)*(u.trait===0?1.55:1)*(u.slow>0?.38:1)*(this.mod===1?1.3:1)
   this.walk(u,steer(this.rooms,u,p),dt*speed)
  }else if(u.cd<=0){
   u.attack=0;u.cd=u.boss?1.36:ranged?2.6:1.5+Math.random()*.4
   if(ranged)this.warn(p,1.4,.94,16)
   else if(u.boss)this.warn(offset(u,a,1.7),1.94,.54,27,'physical')
   else this.hurt(u.type==='ghoul'?14:11)
  }
  for(const other of this.units.values()){
   if(other===u)continue
   const gap=(other.boss||u.boss?1.58:.95)-dist(other,u)
   if(gap>0){
    const f=angle(other,u);u.x+=Math.cos(f)*gap*dt*7;u.z+=Math.sin(f)*gap*dt*7
   }
  }
  confine(this.rooms,u)
 }
 nearest(){
  return this.enemies.filter(e=>e.hp>0).sort((a,b)=>dist(a,this.player)-dist(b,this.player))[0]
 }
 attack(a:number){
  if(this.cooldowns[0]>0)return
  const p=this.player
  p.angle=a;p.attack=0;this.cast++
  this.cooldowns[0]=weapons[s.weapon].cooldown/(1+this.stats.speed/100)
  const mods=s.mods[s.weapon].slice(0,slotsOpen(s.cleared))
  const duration=Math.min(.54,this.cooldowns[0]*.86)
  const contact=s.weapon==='bow'?.43:s.weapon==='daggers'&&!mods.includes('crack')?.32:.44
  Object.assign(this.motion,{duration,traits:mods,nova:false,aim:a})
  this.spell.attack(this,a,s.weapon,mods,this.stats.power,duration*contact)
  if(!this.town&&!this.over){
   this.seal.attack(this);this.arsenal.attack(this,a)
  }
 }
 axis(){
  const k=this.input.keys
  const x=Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft'))
  const z=Number(k.has('KeyS')||k.has('ArrowDown'))-Number(k.has('KeyW')||k.has('ArrowUp'))
  return x||z?Math.atan2(z,x):null
 }
 action(idx:number){
  if(this.cooldowns[idx]>0)return
  const i=this.input,p=this.player
  if(idx===0){
   const u=this.nearest()
   if(u){i.focus=u.id;i.walk=null}
   else this.attack(i.aim?angle(p,i.aim):p.angle)
  }
  if(idx===1){
   ;[s.weapon,s.off]=[s.off,s.weapon]
   p.attack=-1;this.refresh();this.cooldowns[1]=.28;sound('click');save();this.send('refresh')
  }
  if(idx===2||idx===3){
   const cost=idx===2?34:14
   if(this.town||!this.seal.cast(this,cost)){
    if(this.mp<cost){this.send('toast','法力不足');return}
    this.mp-=cost
   }
   if(idx===2){
    this.cooldowns[2]=5.5;sound('nova');this.shake(.65);p.attack=0
    Object.assign(this.motion,{duration:.48,traits:[],nova:true,aim:p.angle})
    this.ring(p,6.3,'#ffcb66')
    for(const e of this.enemies)if(dist(e,p)<6.3){e.slow=1.2;this.hit(e,this.stats.power*2.75,'#fff7cc')}
   }else{
    const a=this.axis()??(i.walk||i.aim?angle(p,(i.walk||i.aim)!):p.angle)
    this.invulnerable=.52;this.cooldowns[3]=1.75;sound('dash');i.walk=null;i.focus=0;i.talk=''
    const {x,z}=p
    for(let k=0;k<8;k++){this.ring(p,.85,'#74cfff');this.walk(p,a,.5)}
    Object.assign(this.motion,{evade:0,dx:x-p.x,dz:z-p.z})
   }
  }
  if(idx===4){
   if(!s.potions||p.hp>=p.max){this.send('toast',s.potions?'生命已滿':'沒有生命藥水');return}
   s.potions--;this.heal(p.max*.60);this.cooldowns[4]=2;this.ring(p,1.35,'#63ff9e');sound('potion');save()
  }
 }
 ring(p:Point,r:number,color:string){this.rings.push({x:p.x,z:p.z,r,life:.55,color})}
 private control(dt:number){
  const i=this.input,p=this.player,k=this.axis(),speed=5.7*(1+this.stats.move/100)
  const auto=i.hold||i.keys.has('KeyJ')
  p.moving=false
  if(k!==null){this.walk(p,k,dt*speed);i.walk=null;i.focus=0;i.talk=''}
  const target=this.units.get(i.focus)||undefined
  const u=i.focus&&target?target:auto?this.nearest():undefined
  if(u&&u.hp>0){
   i.walk=null
   if(dist(u,p)>weapons[s.weapon].range-.28){
    if(k===null)this.walk(p,steer(this.rooms,p,u),dt*speed)
   }else this.attack(angle(p,u))
   return
  }
  if(auto&&k===null&&!this.town&&!this.enemies.length)i.walk={...this.goal}
  if(i.walk){
   if(dist(i.walk,p)<(i.talk?1.75:.2)){
    const id=i.talk;i.talk='';i.walk=null
    if(id==='ledger'&&this.ledger){
     s.ledger=2;save();sound('loot');this.send('talk','ledger')
    }else if(id&&this.town)this.send('talk',id)
   }else this.walk(p,steer(this.rooms,p,i.walk),dt*speed)
  }else if(auto&&this.town)this.attack(p.angle)
 }
 step(dt:number){
  if(this.paused)return
  this.clock+=dt;this.shakeTime-=dt;if(this.shakeTime<=0)this.quake=0
  this.texts=this.texts.filter(e=>(e.t-=dt)>0)
  this.rings=this.rings.filter(e=>(e.life-=dt)>0)
  this.drops=this.drops.filter(e=>(e.life-=dt)>0)
  this.corpses=this.corpses.filter(e=>(e.flash-=dt)>0)
  if(this.over){
   if(this.ghost>0&&(this.ghost-=dt)<=0)this.send('end')
   return
  }
  const p=this.player
  this.invulnerable-=dt
  this.mp=Math.min(100,this.mp+dt*(s.profession===2?12:8))
  this.heal((this.stats.regen+(this.town?25:0))*dt)
  for(const u of this.units.values()){
   u.cd-=dt;u.flash-=dt
   if(u.attack>=0&&(u.attack+=dt*(u.id?3.2:1/this.motion.duration))>1)u.attack=-1
  }
  if(this.motion.evade>=0&&(this.motion.evade+=dt/.32)>=1)this.motion.evade=-1
  for(let i=0;i<5;i++)this.cooldowns[i]=Math.max(0,this.cooldowns[i]-dt)
  this.control(dt)
  if(this.paused)return
  this.spell.update(this,dt)
  if(!this.town&&!this.over){this.arsenal.update(this,dt);this.seal.update(this,dt)}
  this.enemies=this.enemies.filter(u=>u.hp>0)
  if(this.over||this.town)return
  for(const u of this.enemies)this.ai(u,dt)
  this.warnings=this.warnings.filter(w=>{
   if((w.life-=dt)>0)return true
   if(dist(w,p)<w.r)this.hurt(w.dmg,w.type)
   this.ring(w,w.r,'#ff5630');sound('crack');return false
  })
  if(!this.enemies.length&&s.stage==='hunt'&&p.z<this.area.z-11.5){
   s.room++;s.dead=[]
   if(s.room===this.rooms.length-1){
    // Enter the sanctum at the same safe location used by a checkpoint reload.
    s.stage='boss';p.hp=p.max;p.x=this.area.x;p.z=this.area.z+4.5;p.angle=-Math.PI/2
    this.mp=100;this.warnings=[];this.send('mid')
   }else if(s.trial<0&&!s.chapter&&!s.depth){
    this.send('clue',crypts[s.room]+'　·　'+['','糧車的輪印一路向北。','教堂的門從外面鎖死了。','鐘繩沿著空棺，垂進地底。'][s.room])
   }else this.send('toast','第 '+(s.room+1)+' 區　·　'+(this.rooms.length-1))
   this.spawnRoom();save()
  }
 }
}
