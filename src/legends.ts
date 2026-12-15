import {s, type Loot, type Element} from './character'
import {art} from './assets'
import {weapons} from './skills'
import {chapters} from './story'
import {relics} from './relics'
import {angle, dist, offset, type Point} from './map'
import type {Body, World} from './world'

// Equipment keeps stable IDs. Renaming or reordering an entry does not change a saved weapon.
interface Legend {
  id:string
  name:string
  icon:string
  desc:string
  source:number
  attack?:(a:Arsenal,g:World,aim:number)=>void
  hit?:(a:Arsenal,g:World,u:Body,actual:number,crit:boolean,killed:boolean)=>void
}

const steel='#c7c7bb', blood='#c97669', frost='#96c6d7', poison='#a0bd7b', ash='#e09965', dusk='#ab99c1', spark='#acc5de'
const channel:Record<string,Element>={[frost]:'ice',[ash]:'fire',[dusk]:'dark',[poison]:'poison',[spark]:'lightning'}
const xy=(p:Point):Point=>({x:p.x,z:p.z})
const slow=(u:Body,t:number)=>{u.slow=Math.max(t,u.slow)}
const restore=(g:World,n:number)=>{g.mp=Math.min(100,g.mp+n)}

// Source numbers use the order printed in the codex, 1–5 chapters, 6–12 trials, 13 sanctuary.
function sourceLabel(n:number){
  if(n===0)return '各地掉落'
  if(n<6)return '第'+'一二三四五'[n-1]+'章　'+chapters[n-1].boss
  if(n<13)return relics[n-6].saint+'試煉　'+relics[n-6].boss
  return '聖徒安息所'
}
const every=['','每次主攻','每兩次主攻','每三次主攻','每四次主攻','每五次主攻']
function salvo(id:string,name:string,source:number,period:number,slot:string,mods:string[],power:number,desc:string):Legend{
  return {id,name,source,icon:mods[0],desc:every[period]+desc,attack(a,g,aim){
    if(a.count%period===0)g.spell.attack(g,aim,slot,mods,g.stats.power*power)
  }}
}
const entries:Record<string,Legend[]>={
  sword:[
    {id:'winter',name:'凜冬誓言',source:0,icon:'frost',desc:'每兩次主攻凍結身旁小怪，延後其下次行動。首領只會緩速。',attack(a,g){
      if(a.count%2)return
      g.ring(g.player,3.5,frost)
      for(const u of a.around(g,g.player,3.5)){
        slow(u,2)
        if(!u.boss)u.cd=Math.max(u.cd,1.5)
      }
    }},
    {id:'debt',name:'血債',source:0,icon:'blood',desc:'主攻消耗 2% 最大生命，向身邊放出血刃。生命愈低，血刃傷害愈高。',attack(a,g){
      const p=g.player,cost=p.max*.02
      if(p.hp<=cost)return
      p.hp-=cost
      a.burst(g,p,3.1,g.stats.power*(.27+.88*(1-p.hp/p.max)),blood)
    }},
    salvo('reed','河葦',1,3,'sword',['spin','return'],.79,'向四周橫斬並擲出一把迴刃。'),
    {id:'severance',name:'斷頭臺的赦令',source:3,icon:'critical',desc:'命中生命低於 25% 的敵人追加兩倍攻擊傷害。冷卻 1 秒。',hit(a,g,u,_,__,killed){
      if(!killed&&u.hp<u.max*.25&&a.ready(1))a.cut(g,u,2,steel)
    }},
    salvo('vigil','誓言的代價',6,3,'sword',['holy','blood','spin'],.74,'迴旋聖裁，命中時吸收生命。'),
    {id:'oathless',name:'未刻之名',source:13,icon:'shadow',desc:'每三次主攻留下一道殘影，0.4 秒後重演完整主攻，強度 70%。',attack(a,g,aim){
      if(a.count%3)return
      const mods=[...s.mods.sword],n=g.stats.power*.7
      a.after(.4,()=>g.spell.attack(g,aim,'sword',mods,n))
    }},
  ],
  bow:[
    salvo('raven','夜鴉之眼',0,3,'bow',['homing','multi','pierce'],.85,'額外發射三支追蹤穿透箭。'),
    {id:'pines',name:'松林斥候',source:0,icon:'trap',desc:'命中距離至少 5 步的敵人，使其緩速並追加 60% 攻擊傷害。冷卻 0.5 秒。',hit(a,g,u,_,__,killed){
      if(!killed&&dist(u,g.player)>=5&&a.ready(.5)){slow(u,1.6);a.cut(g,u,.6,frost)}
    }},
    {id:'hunt',name:'無盡獵殺',source:1,icon:'chain',desc:'命中後向附近敵人彈射，傷害逐跳提升，最多五跳。冷卻 1.2 秒。',hit(a,g,u){
      if(!a.ready(1.2))return
      const seen=new Set<Body>([u])
      let p=u
      for(let i=0;i<5;i++){
        const next=a.around(g,p,6).find(e=>!seen.has(e))
        if(!next)break
        seen.add(next)
        a.cut(g,next,.45+.2*i,steel,.08*(i+1))
        p=next
      }
    }},
    salvo('ashrain','灰雨',4,3,'bow',['fire','spin','burn'],.6,'射出環形火箭，在落點留下火海。'),
    {id:'lastsight',name:'最後一眼',source:8,icon:'critical',desc:'暴擊後標記目標，0.6 秒後再造成該次傷害的 80%。冷卻 0.5 秒。',hit(a,g,u,actual,crit,killed){
      if(crit&&!killed&&a.ready(.5)){g.ring(u,.8,dusk);a.cut(g,u,actual*.8/g.stats.power,dusk,.6)}
    }},
    salvo('door','門外的獵人',13,2,'bow',['lightning','split','return'],.57,'射出分裂雷箭，折返時再次穿透敵人。'),
  ],
  staff:[
    {id:'tombstone',name:'寒霜墓誌',source:0,icon:'frost',desc:'命中附加寒霜。敵人死後碎裂，冰爆可連鎖引爆附近敵人。',hit(a,g,u,_,__,killed){
      slow(u,1.5)
      if(killed)a.shatter(g,u)
    }},
    {id:'glass',name:'灰燼琉璃',source:0,icon:'blast',desc:'法力至少 70 時，主攻消耗 10 法力追加爆裂魔彈。',attack(a,g,aim){
      if(g.mp<70)return
      g.mp-=10;g.spell.attack(g,aim,'staff',['blast'],g.stats.power*.65)
    }},
    salvo('psalm','群星哀慟',2,3,'tome',['spin','holy'],.53,'降下五道星光聖裁。'),
    {id:'conduct',name:'風暴引路人',source:4,icon:'lightning',desc:'暴擊時引雷，共擊中至多三名目標，回復 8 法力。冷卻 1.5 秒。',hit(a,g,u,_,crit){
      if(!crit||!a.ready(1.5))return
      for(const e of a.around(g,u,5).slice(0,3))a.cut(g,e,.9,spark)
      restore(g,8)
    }},
    salvo('candle','不滅的燈芯',10,4,'staff',['totem','echo','burn'],.86,'召喚守望石並連射兩發灼熱魔彈。'),
    {id:'silversnow',name:'八月雪',source:13,icon:'frost',desc:'每三次主攻在最近敵人處降下三陣冰雹，冰雹持續緩速敵人。',attack(a,g){
      const target=g.nearest()
      if(!target||a.count%3)return
      const p=xy(target)
      for(let i=0;i<3;i++)a.after(.05+i*.42,()=>a.burst(g,p,3.6,g.stats.power*.56,frost,1.5))
    }},
  ],
  axe:[
    salvo('fracture','裂獄屠斧',0,2,'axe',['crack','bleed'],.51,'沿地面劈開一道造成流血的裂縫。'),
    {id:'gallows',name:'絞架木',source:0,icon:'dash',desc:'擊殺敵人後立即重置閃避，並恢復 14 法力。冷卻 2 秒。',hit(a,g,_,__,___,killed){
      if(killed&&a.ready(2)){g.cooldowns[3]=0;restore(g,14)}
    }},
    {id:'crown',name:'王冠之重',source:3,icon:'hammer',desc:'對精英和首領追加 120% 攻擊傷害，並減少聖光爆發 1 秒冷卻。冷卻 1 秒。',hit(a,g,u,_,__,killed){
      if((u.elite||u.boss)&&!killed&&a.ready(1)){
        a.cut(g,u,1.2,steel);g.cooldowns[2]=Math.max(0,g.cooldowns[2]-1)
      }
    }},
    {id:'king',name:'灰燼之王',source:5,icon:'crack',desc:'每兩次主攻撕開火焰裂縫，熔岩沿裂縫連續噴發三輪。',attack(a,g,aim){
      if(a.count%2)return
      const p=xy(g.player),n=g.stats.power
      g.spell.attack(g,aim,'axe',['crack','fire'],n*.45)
      for(let i=0;i<3;i++)for(let j=1;j<=3;j++){
        const vent=offset(p,aim,2*j)
        a.after(.16*j+i*.55,()=>a.burst(g,vent,1.4,n*.26,ash))
      }
    }},
    salvo('shackle','斷罪的囚人',9,3,'axe',['spin','crack','blast'],.65,'轉身震裂三道地縫，命中後引爆。'),
    {id:'mortuary',name:'抬棺者',source:13,icon:'skull',desc:'擊殺會在屍體旁留下一團煞氣，1 秒後爆開並回復 4% 最大生命。冷卻 0.8 秒。',hit(a,g,u,_,__,killed){
      if(!killed||!a.ready(.8))return
      const p=xy(u);g.ring(p,1,dusk)
      a.after(1,()=>{a.burst(g,p,4,g.stats.power*2,dusk);g.heal(g.player.max*.04)})
    }},
  ],
  daggers:[
    {id:'widow',name:'寡婦之吻',source:0,icon:'poison',desc:'刀傷附毒三秒。中毒者死亡時將毒素傳給附近所有敵人。',hit(a,g,u,_,__,killed){
      if(killed)a.spread(g,u)
      else a.inflict(g,u)
    }},
    salvo('twins','罪與罰',0,4,'daggers',['shadow','bleed'],.96,'從側方再刺兩下，造成流血。'),
    {id:'silk',name:'修女的繡線',source:2,icon:'blood',desc:'暴擊縫合傷口，恢復 4% 最大生命。冷卻 1 秒。',hit(a,g,u,_,crit){
      if(crit&&a.ready(1)){g.heal(g.player.max*.04);g.ring(g.player,1,blood)}
    }},
    {id:'grace',name:'窮人的恩典',source:3,icon:'critical',desc:'命中生命高於 80% 的敵人追加 100% 攻擊傷害，短暫遲滯。冷卻 0.6 秒。',hit(a,g,u,actual,_,killed){
      if(!killed&&u.hp+actual>=u.max*.8&&a.ready(.6)){a.cut(g,u,1,steel);slow(u,1.5)}
    }},
    salvo('muzzle','噤聲',11,4,'daggers',['poison','echo','spin'],.7,'迴旋灑毒，並以殘影追擊。'),
    {id:'sunless',name:'無影之日',source:13,icon:'dashstrike',desc:'每五次主攻免疫傷害 0.45 秒並射出穿透幻刃。',attack(a,g,aim){
      if(a.count%5)return
      g.invulnerable=Math.max(g.invulnerable,.45)
      g.spell.attack(g,aim,'daggers',['dashstrike','pierce'],g.stats.power*.86)
    }},
  ],
  spear:[
    salvo('martyr','殉道者',0,3,'spear',['pierce','holy'],.87,'貫穿前方敵人，命中時引發聖裁。'),
    {id:'reach',name:'狼牙籬',source:0,icon:'spear',desc:'擊中 3 步以外的敵人時，再刺穿其周圍小範圍。冷卻 0.6 秒。',hit(a,g,u){
      if(dist(g.player,u)>=3&&a.ready(.6))a.burst(g,u,1.7,g.stats.power*.82,steel)
    }},
    {id:'needle',name:'縫屍針',source:1,icon:'bleed',desc:'命中後在敵人腳下刻痕。1 秒後若牠已移動，造成兩倍追擊傷害。冷卻 0.8 秒。',hit(a,g,u,_,__,killed){
      if(killed||!a.ready(.8))return
      const p=xy(u)
      g.ring(p,1.1,blood)
      a.after(1,()=>a.cut(g,u,dist(p,u)>.35?1.4:.7,blood))
    }},
    salvo('thorn','荊棘之門',4,3,'spear',['trap','multi','poison'],.75,'以扇形毒刺封路並埋下陷阱。'),
    {id:'shepherd',name:'牧羊人',source:7,icon:'heart',desc:'周圍有至少三名敵人時釋放療癒震波，回復 8% 最大生命。冷卻 3 秒。',attack(a,g){
      if(a.around(g,g.player,5).length>=3&&a.ready(3)){
        g.heal(g.player.max*.08);a.burst(g,g.player,5,g.stats.power,steel)
      }
    }},
    salvo('tide','回潮',13,2,'spear',['return','homing','dashstrike'],.59,'發射追蹤迴刃與穿透幻刃。'),
  ],
  hammer:[
    {id:'knell',name:'破鐘者',source:0,icon:'blast',desc:'每兩次主攻敲出餘震，延遲 0.5 秒爆開並使小怪延後攻擊。',attack(a,g,aim){
      if(a.count%2)return
      const p=offset(g.player,aim,2.2)
      a.after(.5,()=>{
        a.burst(g,p,3,g.stats.power*1.15,ash)
        for(const e of a.around(g,p,3))if(!e.boss)e.cd+=.5
      })
    }},
    salvo('hearth','爐渣',0,2,'hammer',['fire','burn'],.58,'以烈火重鎚點燃落點。'),
    {id:'bellrope',name:'引鐘索',source:2,icon:'nova',desc:'暴擊時立刻重置聖光爆發並補充 34 法力。冷卻 5 秒。',hit(a,g,u,_,crit){
      if(crit&&a.ready(5)){g.cooldowns[2]=0;restore(g,34);g.ring(g.player,2,steel)}
    }},
    salvo('gate', '攻城槌',5,3,'hammer',['crack','echo','lightning'],.82,'劈下兩次雷霆重鎚，首擊撕裂大地。'),
    {id:'wraith',name:'失名者的鐵砧',source:12,icon:'summon',desc:'重擊後召喚飛刃。對精英或首領附加一次追擊。冷卻 4 秒。',attack(a,g,aim){
      if(!a.ready(4))return
      g.spell.attack(g,aim,'hammer',['summon'],g.stats.power*.91)
      const hunt=a.around(g,g.player,6).find(u=>u.boss||u.elite)
      if(hunt)a.cut(g,hunt,1.5,dusk)
    }},
    {id:'eight',name:'第八聲',source:13,icon:'echo',desc:'每四次主攻敲響八道餘音，依序震擊最近的敵人。',attack(a,g){
      if(a.count%4)return
      for(let i=0;i<8;i++)a.after(.04+i*.16,()=>{
        const u=g.nearest()
        if(u&&dist(g.player,u)<9)a.burst(g,u,1.5,g.stats.power*.46,steel)
      })
    }},
  ],
  tome:[
    {id:'dead',name:'亡者聖典',source:0,icon:'summon',desc:'擊殺後有 60% 機率將亡魂喚作飛刃僕從，最多兩名。冷卻 1 秒。',hit(a,g,u,_,__,killed){
      if(!killed||Math.random()>=.6||!a.ready(1))return
      g.ring(u,1,dusk)
      const aim=angle(g.player,u)
      a.after(.08,()=>g.spell.attack(g,aim,'tome',['summon'],g.stats.power*.94))
    }},
    salvo('gospel','凋亡福音',0,3,'tome',['poison','trap','bleed'],.8,'在目標腳下寫入流血與劇毒符文。'),
    {id:'tax',name:'冬糧名冊',source:1,icon:'book',desc:'擊殺時收回 12 法力，並為下一次主攻縮短等待時間。',hit(a,g,u,_,__,killed){
      if(killed){restore(g,12);g.cooldowns[0]*=.5}
    }},
    {id:'ember',name:'末日餘燼',source:5,icon:'burn',desc:'每三次主攻在最近敵人處刻下火印。兩秒內燃爆四次。',attack(a,g){
      const u=g.nearest()
      if(!u||a.count%3)return
      const p=xy(u)
      for(let i=1;i<=4;i++)a.after(i*.5,()=>a.burst(g,p,2.5,g.stats.power*.54,ash))
    }},
    salvo('mirror','盲人的禱書',8,3,'tome',['shadow','frost','split'],.58,'投下雙重冰印，向附近敵人彈射。'),
    {id:'blank',name:'空白的末頁',source:13,icon:'tome',desc:'每四次主攻重演副手武器配置，強度 80%。',attack(a,g,aim){
      if(a.count%4===0)g.spell.attack(g,aim,s.off,s.mods[s.off],g.stats.power*.8)
    }},
  ],
}

const all=Object.values(entries).flat()
const byId=new Map(all.map(l=>[l.id,l]))
export const hasLegend=(id:string,slot?:string)=>byId.has(id)&&(!slot||!!entries[slot]?.some(l=>l.id===id))
export function legendary(id:string):Legend{
  return byId.get(id)??{id:'',name:'失傳兵器',desc:'銘文已磨損。',source:0,icon:'sword'}
}

function pick<T>(arr:T[]):T{return arr[Math.floor(Math.random()*arr.length)]}
export function chooseLegend(slot:string,boss:boolean):string{
  const row=entries[slot]
  if(!row)return ''
  const source=s.trial>=0?6+s.trial:s.chapter+1
  const unique=boss&&row.find(l=>l.source===source)
  // With a matching weapon a boss grants its exclusive design. World drops can never leak a boss item.
  if(unique)return unique.id
  const open=row.filter(l=>l.source===0)
  const missing=open.filter(l=>!s.seen.includes(l.id))
  return pick(missing.length?missing:open).id
}

type SetBonus={need:number,stats:Record<string,number>,desc:string}
const sets:Record<string,{name:string,bonuses:SetBonus[]}>={
  pine:{name:'黑松遊騎',bonuses:[
    {need:2,stats:{move:9},desc:'移速 +9%'},
    {need:3,stats:{crit:8},desc:'暴擊 +8%'},
    {need:5,stats:{speed:22,luck:14},desc:'攻速 +22%　尋寶 +14%'},
  ]},
  crown:{name:'鐵冠衛隊',bonuses:[
    {need:2,stats:{hp:55},desc:'生命 +55'},
    {need:3,stats:{ward:7},desc:'減傷 +7%'},
    {need:5,stats:{regen:8,hp:90},desc:'每秒恢復 +8　生命 +90'},
  ]},
  wick:{name:'燃燭異端',bonuses:[
    {need:2,stats:{power:9},desc:'攻擊 +9'},
    {need:3,stats:{drain:3},desc:'吸血 +3%'},
    {need:5,stats:{power:24,crit:6},desc:'攻擊 +24　暴擊 +6%'},
  ]},
}
const setIds=Object.keys(sets)
export function chooseSet():string{return pick(setIds)}
export function hasSet(id:string){return Object.hasOwn(sets,id)}
function worn(id:string){
  return Object.values(s.gear).filter(i=>!weapons[i.slot]&&i.set===id).length
}
export function getSetBonus():Record<string,number>{
  const total:Record<string,number>={}
  for(const id of setIds){
    const n=worn(id)
    for(const {need,stats} of sets[id].bonuses)if(n>=need){
      for(const [k,b] of Object.entries(stats))total[k]=(total[k]||0)+b
    }
  }
  return total
}

interface Timer{wait:number;run:()=>void}
export class Arsenal {
  private level=-1
  private held=''
  private live=false
  private timers:Timer[]=[]
  private poison=new Map<Body,number>()
  private cooldown=0
  count=0

  private current(g:World){
    const id=s.gear[s.weapon].legend||''
    if(this.level!==g.levelID||this.held!==id){
      // Old weapon procs must not hit the next room's enemies on a swap or a resurrection.
      this.held=id;this.level=g.levelID;this.count=0;this.cooldown=0
      this.timers=[];this.poison.clear()
    }
    if(!g.over&&!g.town&&id)return byId.get(id)
  }
  attack(g:World,aim:number){
    const item=this.current(g)
    if(!item)return
    this.count++
    item.attack?.(this,g,aim)
  }
  hit(g:World,u:Body,actual:number,crit:boolean,killed:boolean){
    if(this.live)return
    this.current(g)?.hit?.(this,g,u,actual,crit,killed)
  }
  ready(cd:number){
    if(this.cooldown>0)return false
    this.cooldown=cd
    return true
  }
  after(wait:number,run:()=>void){
    if(this.timers.length<96)this.timers.push({wait,run})
  }
  around(g:World,p:Point,radius:number){
    return g.enemies.filter(u=>u.hp>0&&dist(u,p)<radius).sort((a,b)=>dist(a,p)-dist(b,p))
  }
  cut(g:World,u:Body,multiplier:number,tint:string,delay=0){
    const amount=g.stats.power*multiplier
    this.after(delay,()=>{
      if(u.hp<=0||!g.enemies.includes(u))return
      g.ring(u,.76,tint)
      this.damage(g,u,amount,tint)
    })
  }
  private damage(g:World,u:Body,n:number,tint:string){
    if(g.over||u.hp<=0)return
    g.hit(u,n,tint,channel[tint]||'physical')
    // Only the two propagating curses may chain, one delayed effect per new corpse.
    if(u.hp<=0&&!g.over){
      if(this.held==='tombstone')this.shatter(g,u)
      if(this.held==='widow')this.spread(g,u)
    }
  }
  burst(g:World,position:Point,radius:number,amount:number,tint:string,chill=0){
    const p=xy(position)
    this.after(0,()=>{
      g.ring(p,radius,tint)
      for(const u of this.around(g,p,radius)){
        if(chill)slow(u,chill)
        this.damage(g,u,amount,tint)
      }
    })
  }
  shatter(g:World,u:Body){
    const p=xy(u)
    this.after(.09,()=>this.burst(g,p,3.6,g.stats.power*1.05,frost,2))
  }
  inflict(g:World,u:Body){
    // One tick sequence per victim. Refreshing a poison never stacks its timers.
    if(!this.poison.has(u)){
      const tick=()=>{
        if(u.hp<=0||!g.enemies.includes(u)){this.poison.delete(u);return}
        const n=(this.poison.get(u)||0)-1
        this.damage(g,u,g.stats.power*.22,poison)
        if(n>0&&u.hp>0){this.poison.set(u,n);this.after(.5,tick)}
        else this.poison.delete(u)
      }
      this.after(.5,tick)
    }
    this.poison.set(u,6)
  }
  spread(g:World,u:Body){
    g.ring(u,3.6,poison)
    for(const other of this.around(g,u,3.6))this.inflict(g,other)
  }
  update(g:World,dt:number){
    if(!this.current(g))return
    this.cooldown=Math.max(0,this.cooldown-dt)
    if(!this.timers.length)return
    // Defer secondary hits until the engine has finalized the original kill and its save.
    const batch=this.timers
    this.timers=[];this.live=true
    try{
      for(const timer of batch){
        if(g.over)break
        if((timer.wait-=dt)<=0)timer.run()
        else this.timers.push(timer)
      }
    }finally{this.live=false}
  }
}

const setName=(item:Loot)=>item.set&&hasSet(item.set)?sets[item.set].name:''
export function setMark(item:Loot){
  const name=setName(item)
  return name?`<i class="b-mark" title="${name}套裝">${name[0]}</i>`:''
}
function setCard(id:string){
  const n=worn(id),set=sets[id]
  const bonuses=set.bonuses.map(b=>`<div class="b-bonus" data-active="${n>=b.need}">${b.need} 件　${b.desc}</div>`).join('')
  return `<div class="b-set"><b>${set.name}　${n} / 5</b>${bonuses}</div>`
}
export function setInfo(item:Loot){
  return item.set&&hasSet(item.set)?setCard(item.set):''
}
export const setStyle=`
.b-set{padding:7px 10px;font:13px/1.55 system-ui;color:#ccd2bd;border-left:2px solid #6d866e;background:#7695640d}
.b-set b{font-family:var(--font);font-size:15px;color:#b3c89f}
.b-set .b-bonus{color:#a6a49a}
.b-set .b-bonus[data-active=true]{color:#b8d692}
.b-set .b-bonus[data-active=true]:before{content:'✓ '}
`
const codexStyle=`
#codex{container-type:inline-size;text-align:left;font:14px/1.6 system-ui;color:#d6cebc}
#codex .legend-tabs{display:grid;grid-template-columns:repeat(9,1fr);gap:5px;margin-bottom:12px}
#codex .legend-tabs button{background:#0a0e0eab;min-inline-size:0;display:grid;justify-items:center;padding:5px;border:1px solid #59564d;color:#d4cebf;font-size:14px;letter-spacing:.03em}
#codex .legend-tabs button[aria-pressed=true],#codex .legend-tabs button:hover{background:#473d2f;border-color:#bf9f73;color:#ffe2b5}
#codex img{width:33px;height:33px;border:1px solid #847865;filter:brightness(.85) saturate(.65)}
#codex .legend-tabs small{color:#c3b9a3;font:12px Georgia,serif}
#codex .legend-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#codex .legend-card{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;padding:12px;border:1px solid #4c493e;background:#141617b3}
#codex .owned{border-left:3px solid #c59861}
#codex .legend-card img{width:42px;height:42px;align-self:center}
#codex .legend-card b{font:600 17px var(--font);color:#dec398}
#codex .legend-card small{font:13px/1.5 system-ui;color:#baaf9b;display:block}
#codex .legend-card span{grid-column:1/-1;font-size:14px;line-height:1.55}
#codex .legend-card:not(.owned) img{filter:grayscale(.9) brightness(.8)}
#codex .legend-card:not(.owned) b{color:#cdc2af}
#codex .legend-foot{display:flex;margin:16px 0 0;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:9px}
#codex .legend-foot span{color:#baaf9b;font-size:13px;flex:1 0 185px}
#codex .b-set{padding:14px;font-size:15px}
@container(max-width:585px){
  #codex .legend-tabs{grid-template-columns:repeat(3,1fr)}
  #codex .legend-tabs button{display:flex;align-items:center;justify-content:center;gap:4px;font-size:13px}
  #codex .legend-tabs img{width:22px;height:22px}
  #codex .legend-grid{grid-template-columns:1fr}
}
@container(max-width:310px){#codex .legend-tabs img{display:none}}
`
export function codex(filter=''){
  const key=Object.hasOwn(entries,filter)||filter==='sets'?filter:s.weapon
  const owned=(l:Legend)=>s.seen.includes(l.id)
  const n=all.filter(owned).length
  const tabs=[...Object.keys(entries),'sets'].map(id=>{
    const setsTab=id==='sets',progress=setsTab?'':entries[id].filter(owned).length+' / 6'
    return `<button data-do="codex:${id}" aria-pressed="${id===key}"><img src="${art(setsTab?'armor':id)}" alt=""><span>${setsTab?'套裝':weapons[id].name}</span><small>${progress}</small></button>`
  }).join('')
  const contents=key==='sets'?setIds.map(setCard).join(''):entries[key].map(l=>{
    const found=owned(l),secret=l.source===13&&!found
    return `<div class="legend-card ${found?'owned':''}">
      <img src="${art(secret?'skull':l.icon)}" alt="">
      <div><b>${secret?'隱藏銘文':l.name}</b><small>${found?'已收錄':'未收錄'}　·　${sourceLabel(l.source)}</small></div>
      <span>${secret?'集齊七件聖器，回到黑松村敲響第八聲鐘。':l.desc}</span>
    </div>`
  }).join('')
  const hint=key==='sets'?'稀有與傳奇防具、戒指和護符可組成套裝。裝備後各階加成累計。':'已收錄 '+n+' / '+all.length+'　·　持'+weapons[key].name+'擊敗指定首領，若掉落傳奇武器，必為限定款。'
  return `<style>${setStyle}${codexStyle}</style>
    <div id="codex"><div class="legend-tabs">${tabs}</div><div class="legend-grid">${contents}</div>
      <div class="legend-foot"><span>${hint}</span><button class="btn" data-do="bag">回到背包</button></div>
    </div>`
}
