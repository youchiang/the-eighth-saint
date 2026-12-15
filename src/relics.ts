import {art} from './assets'
import {s} from './character'
import {dist} from './map'
import type {World,Body} from './world'

// These positions are save IDs. The same record supplies the trial, inscription, seal and timer.
export const relics=[
 {
  name:'殉道者的心臟',saint:'亞德里安',virtue:'犧牲',boss:'收心人瓦斯',chapter:0,
  intro:'橋頭的石匠把最後一根梁柱扛上城牆，答應替工人守一夜。天亮時，教士把他的心封進一塊空心石。牆後傳來錘擊，一下接著一下。',
  end:'「我是亞德里安。請把我的心交給街尾的石匠鋪。」石縫裡落下一張工錢單。末行寫著，守夜一晚，銀幣兩枚。收心人從未付清。',
  when:'以血施法',condition:'聖光與閃避消耗等量生命，餘血不足三成改用法力',
  gift:'灼血',boon:'3 秒內傷害提高 35%',cost:'另耗 4% 最大生命，至少保留 1 點',cd:4,
 },
 {
  name:'哀悼之淚',saint:'瑟琳娜',virtue:'慈悲',boss:'裹屍修女默妲',chapter:1,
  intro:'救濟院的玻璃罐裡養著一滴眼淚。「每有一人出院，它就輕一點。」裹屍修女鎖上病房，將燙紅的鑰匙吞了下去。',
  end:'「我是瑟琳娜。昨夜有七個孩子發燒，我託人看了一會兒。」燒焦的床牌背面，七種筆跡寫著同一句話。瑟琳娜嬤嬤，我們都好了。',
  when:'累積治療',condition:'累積治療達最大生命的 6%，含溢出治療',
  gift:'庇護',boon:'獲得 12% 生命護盾，溢出治療的一半也會轉為護盾，上限 25%',cost:'觸發消耗 6 法力',cd:4,
 },
 {
  name:'盲目的聖眼',saint:'瓦雷克',virtue:'洞察',boss:'焚卷官歐登',chapter:1,
  intro:'一只漆黑的眼窩朝你轉動。藏書吏在石桌上刻下兩行凸字。上面一行是「晨禱後換防」。焚卷官的鐵靴正壓在下一行。',
  end:'「我是瓦雷克。我摸得出那張契約多了一行。」指尖滑過第二行，一小片改過字的羊皮落下來。新字下仍壓著舊字的筆痕。',
  when:'暴擊',condition:'任一攻擊造成暴擊',
  gift:'識破',boon:'揭示目標弱點 4 秒，對它的傷害提高 35%',cost:'弱點存在時承受傷害提高 10%',cd:4,
 },
 {
  name:'斷罪之鏈',saint:'莫德雷德',virtue:'審判',boss:'絞刑官葛里姆',chapter:2,
  intro:'牢門大開，鐵鏈仍在地上爬。絞刑官念著逃兵的罪名。黑板下方有一條舊粉筆線，旁邊寫著「有人來接班，方可離崗」。',
  end:'「我是莫德雷德。第八天，我才決定自己去找人。」鐐銬裡藏著一張畫像。孩子在城門邊畫了兩個衛兵，一個正向另一個揮手。',
  when:'受擊',condition:'受到敵人的攻擊，護盾吸收也算',
  gift:'還擊',boon:'鐵鏈擊中附近至多 5 人，造成 110% 攻擊傷害，追加累積受傷量的兩倍，上限 200% 攻擊',cost:'觸發消耗 10 法力',cd:3,
 },
 {
  name:'永燃之燭',saint:'伊莎貝拉',virtue:'希望',boss:'熄燈人維特',chapter:2,
  intro:'守燈人的桌上擱著一截短燭。桌曆每天都停在三百年前的同一晚。熄燈人從陰影裡伸出手，要把最後一點火星捏熄。',
  end:'「我是伊莎貝拉。等這支燭燒完，我就回家。」門外的風第一次吹了進來。火苗抖了兩下，燭淚終於沿著燈座滴落。',
  when:'四次主攻',condition:'每發動四次主攻',
  gift:'守火',boon:'恢復 9% 生命。每次出征首次瀕死可自動復甦至 35% 生命，無敵 2 秒',cost:'復甦消耗 1 瓶藥水',cd:5,
 },
 {
  name:'沉默的舌骨',saint:'雷奧尼斯',virtue:'禁忌',boss:'緘口主教利烏',chapter:3,
  intro:'石像的嘴唇上縫著銀線。主教說證人有罪，因為他在聖堂內喊得太響。牆後的回聲仍在問，這一夜究竟有多長？',
  end:'「我是雷奧尼斯。這次，請讓他們全都聽見。」話音越過穹頂，七座石像的嘴都裂開了。每一尊都喊出了自己的名字。',
  when:'異常命中',condition:'擊中緩速敵人，或使用冰霜、劇毒、流血、燃燒特性命中',
  gift:'傳咒',boon:'將緩速、劇毒、流血與燃燒傳給周圍至多 5 人。無異常時傳播緩速',cost:'觸發消耗 8 法力',cd:3,
 },
 {
  name:'無名者的指骨',saint:'奧古斯汀',virtue:'遺忘',boss:'盜名者提博',chapter:4,
  intro:'黑門最深處，一個人正用七副嗓音祈禱。其餘六副嗓音都睡去後，最後一人仍在背誦長長的名冊。他已經忘了從哪裡開始。',
  end:'「我是……奧古斯汀。我替大家簽了交班簿，就用這根指頭。」指骨沾了墨，自己在地上留下指印。黑松村教堂的方向傳來一聲鐘鳴。',
  when:'擊殺',condition:'擊殺任一敵人',
  gift:'借魂',boon:'借用目標的能力 5 秒。骸骨減傷、食屍鬼汲血、術士回魔、精英與首領狂暴',cost:'觸發消耗 5 法力',cd:3,
 }
] as const

const all=()=>relics.every((_,i)=>s.relics.includes(i))
const equipped=()=>s.relics.includes(s.effect)&&relics[s.effect]?s.effect:-1
const trigger=()=>s.trigger!==s.effect&&s.trigger>=0&&relics[s.trigger]&&all()?s.trigger:equipped()
const states=['poison','burn','bleed','frost']
type Pulse={effect:number; target?:Body}
type Infection={enemy:Body;type:'fire'|'poison'|'dark';dots:number;next:number;power:number}
const steel='#b9c9cd',ivory='#ded2ac'
const targetOf=(g:World,u?:Body)=>u&&u.hp>0?u:g.nearest()

export class Seal {
 shield=0
 private cooldown=0
 private weakness?:Body
 private exposure=0
 private fervor=0
 private stolen=''
 private borrowed=0
 private nextHeal=0
 private blows=0
 private wounds=0
 private spent=false
 private inside=false
 private queued?:Pulse
 private ailments:Infection[]=[]
 private lastEffect=-1
 private lastTrigger=-1

 // Replacing the seal removes its temporary boons, without refreshing its cooldown or a spent candle.
 private sync(){
  const effect=equipped(),source=trigger()
  if(this.lastEffect!==effect||this.lastTrigger!==source){
   this.shield=this.fervor=this.exposure=this.borrowed=this.nextHeal=this.blows=this.wounds=0
   this.weakness=undefined;this.queued=undefined;this.ailments=[]
   this.lastEffect=effect;this.lastTrigger=source
  }
  return effect
 }

 status(){
  if(this.lastEffect<0)return ''
  const active=this.shield>=1?'護盾 '+Math.floor(this.shield):this.fervor>0?'灼血':this.exposure>0?'識破':this.borrowed>0?this.stolen:relics[this.lastEffect].gift
  return active+(this.cooldown>0?' · '+Math.ceil(this.cooldown)+'s':'')
 }
 multiplier(u:Body){
  this.sync()
  return 1+(this.fervor>0||this.exposure>0&&u===this.weakness ? .35 : 0)
    +(this.borrowed>0&&this.stolen==='狂暴'?.25:0)
 }
 cast(g:World,cost:number){
  const p=g.player
  if(g.town||g.over||this.sync()<0||this.lastTrigger!==0||p.hp-cost<p.max*.3)return false
  p.hp-=cost
  g.say(p,'獻血 −'+cost,'#d5988e',14)
  this.signal(g,0)
  return true
 }
 attack(g:World){
  if(this.sync()<0||g.town||g.over||this.lastTrigger!==4)return
  if(++this.blows>=4){this.blows=0;this.signal(g,4)}
 }
 hit(g:World,u:Body,actual:number,crit:boolean,killed:boolean){
  if(this.inside||this.sync()<0||g.town||g.over)return
  if(this.borrowed>0&&this.stolen==='汲血')g.heal(Math.min(actual*.06,g.player.max*.03))
  if(crit)this.signal(g,2,u)
  if(this.lastTrigger===5&&(u.slow>0||s.mods[s.weapon].some(x=>states.includes(x))))this.signal(g,5,u)
  if(killed)this.signal(g,6,u)
 }
 damage(g:World,n:number){
  if(this.sync()<0||n<=0||g.town||g.over)return n
  if(this.exposure>0)n=Math.round(n*1.1)
  if(this.borrowed>0&&this.stolen==='骨甲')n=Math.round(n*.75)
  const blocked=Math.min(Math.floor(this.shield),n)
  this.shield-=blocked
  if(blocked)g.say(g.player,'格擋 '+blocked,steel,14)
  this.wounds=Math.min(g.stats.power,this.wounds+n-blocked)
  this.signal(g,3)
  return n-blocked
 }
 heal(g:World,amount:number){
  if(this.inside||amount<=0||g.town||g.over||this.sync()<0)return
  const p=g.player
  if(this.lastEffect===1)this.protect(p,.5*Math.max(0,p.hp+amount-p.max))
  if(this.lastTrigger!==1)return
  this.nextHeal+=amount
  if(this.nextHeal>=p.max*.06){
   this.nextHeal=0
   this.signal(g,1)
  }
 }
 private protect(p:Body,n:number){
  this.shield=Math.min(p.max*.25,this.shield+n)
 }
 revive(g:World){
  if(this.sync()!==4||this.spent||s.potions<=0||g.player.hp>0)return false
  this.spent=true;s.potions--
  g.player.hp=Math.ceil(g.player.max*.35);g.invulnerable=2
  g.ring(g.player,2.8,ivory);g.say(g.player,'永燃之燭',ivory,19)
  g.sound('potion')
  return true
 }

 // Never call hit or heal recursively from combat hooks. Defer one bounded pulse until after
 // the current damage transaction, so a killing blow can grant its drop before another hit.
 private signal(g:World,event:number,target?:Body){
  if(this.inside||this.lastTrigger!==event||this.cooldown>0||this.queued||g.town||g.over)return
  const effect=this.lastEffect
  const cost=[0,6,0,10,0,8,5][effect]
  if(effect<0||g.mp<cost)return
  g.mp-=cost
  this.queued={effect,target}
  this.cooldown=relics[effect].cd
 }
 private pulse(g:World,{effect,target}:Pulse){
  const p=g.player,enemy=targetOf(g,target)
  const mark=enemy??p
  g.say(p,relics[effect].gift,ivory,14)
  switch(effect){
   case 0:
    p.hp=Math.max(1,p.hp-Math.ceil(p.max*.04))
    this.fervor=3;g.ring(p,1.3,'#c48072');break
   case 1:
    this.protect(p,p.max*.12)
    g.ring(p,1.7,steel);break
   case 2:
    this.weakness=enemy;this.exposure=enemy?4:0
    g.ring(mark,.9,ivory);break
   case 3:{
    const power=g.stats.power*1.1+Math.min(this.wounds,g.stats.power)*2
    this.wounds=0
    g.ring(p,7,steel)
    for(const e of this.nearby(g,p,7))g.inflict(e,'lightning',power)
    break
   }
   case 4:
    g.heal(p.max*.09);g.ring(p,1.9,ivory);break
   case 5:
    this.spread(g,target??mark);break
   case 6:{
    const victim=target??enemy
    if(!victim)break
    this.stolen=victim.elite||victim.boss?'狂暴':victim.type==='mage'?'回魔':victim.type==='ghoul'?'汲血':'骨甲'
    this.borrowed=5;g.ring(p,1.3,'#a8a2bc')
    g.say(victim,this.stolen,'#c0b8d5',14);break
   }
  }
 }
 private nearby(g:World,at:Body,radius:number){
  return g.enemies.filter(e=>e.hp>0&&dist(e,at)<radius).sort((a,b)=>dist(a,at)-dist(b,at)).slice(0,5)
 }
 private spread(g:World,at:Body){
  const traits=s.mods[s.weapon],types:Infection['type'][]=[]
  if(traits.includes('poison'))types.push('poison')
  if(traits.includes('burn'))types.push('fire')
  if(traits.includes('bleed'))types.push('dark')
  g.ring(at,5.5,'#a7b49c')
  for(const enemy of this.nearby(g,at,5.5)){
   if(!types.length||at.slow>0||traits.includes('frost'))enemy.slow=Math.max(enemy.slow,2.5)
   for(const type of types)this.ailments.push({enemy,type,power:g.stats.power*.22,dots:3,next:.3})
  }
 }

 update(g:World,dt:number){
  if(this.sync()<0||g.over||g.town)return
  this.cooldown=Math.max(0,this.cooldown-dt)
  this.exposure=this.weakness&&this.weakness.hp>0?Math.max(0,this.exposure-dt):0
  this.fervor=Math.max(0,this.fervor-dt)
  this.borrowed=Math.max(0,this.borrowed-dt)
  if(this.borrowed>0&&this.stolen==='回魔')g.mp=Math.min(100,g.mp+dt*15)
  if(!this.queued&&!this.ailments.length)return
  this.inside=true
  try{
   if(this.queued){
    const pulse=this.queued;this.queued=undefined
    this.pulse(g,pulse)
   }
   this.ailments=this.ailments.filter(dot=>{
    if(g.over||dot.enemy.hp<=0)return false
    dot.next-=dt
    if(dot.next<=0){dot.dots--;dot.next+=.75;g.inflict(dot.enemy,dot.type,dot.power)}
    return dot.dots>0&&dot.enemy.hp>0
   })
  }finally{this.inside=false}
 }
}

// Each impression is drawn once as a die in the visual language of the reliquary.
const dies=[
 'M24 40C19 34 7 26 7 17C7 9 18 6 24 15C30 6 41 9 41 17C41 26 29 34 24 40ZM24 4V33M19 8H29M12 17Q11 21 16 26M32 27L36 21M16 18L24 27L32 18',
 'M24 4C20 13 11 21 11 29A13 13 0 0 0 37 29C37 21 28 13 24 4ZM24 15Q10 31 23 37Q33 34 31 26M6 13L10 17M42 13L38 17M6 26H3M42 26H45',
 'M3 24Q24 1 45 24Q24 47 3 24ZM17 24A7 7 0 1 0 31 24A7 7 0 1 0 17 24M24 20V28M24 4V9M24 39V44M9 7L14 13M39 7L34 13M9 41L14 35M39 41L34 35',
 'M29 24L39 14C44 7 36 1 30 6L19 17Q14 24 21 28M22 22L33 10Q36 8 37 11L31 18M19 24L9 34C4 41 12 47 18 42L29 31Q34 24 27 20M26 26L15 38Q12 40 11 37L17 30M6 19L12 21M12 9L15 15M36 33L39 39M42 28L36 27',
 'M24 3Q12 17 24 19Q34 16 24 3ZM24 17V23M16 24H32V39H16ZM16 27Q19 33 21 28L23 37L25 28L32 29M9 40H39L34 44H14ZM13 11L9 6M35 11L39 6M13 17H6M35 17H42',
 'M9 9C10 27 17 35 24 36C31 35 38 27 39 9Q44 30 30 40L24 43L18 40Q4 30 9 9ZM19 7Q24 3 29 7V23Q24 32 19 23ZM19 12L29 15M19 18L29 21M14 28L17 25M34 28L31 25',
 'M17 38C14 45 7 43 8 38Q3 36 7 31L14 30L20 23L25 28ZM24 19L30 11Q28 5 35 6Q39 2 42 8Q45 16 37 16L30 24ZM20 13L14 7M12 16L6 14M28 35L34 41M36 32L42 34M20 19L29 28'
]
const numerals=['I','II','III','IV','V','VI','VII']
function die(i:number) {
 return `<svg aria-hidden="true" viewBox="0 0 48 48" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${dies[i]}"/></svg>`
}
const image=(i:number)=>`<img src="${art('relic'+i)}" draggable="false" alt="">`
let inspecting=-1
export function relicAction(arg:string){
 const [verb,num]=arg.split('-')
 const id=Number(num)
 if(verb==='clear'){s.effect=s.trigger=-1;return}
 if(verb==='native'){s.trigger=-1;return}
 if(verb==='cosmetic'){s.cosmetic=!s.cosmetic;return}
 if(!Number.isInteger(id)||!relics[id])return
 inspecting=id
 if(verb==='view'||!s.relics.includes(id))return
 if(verb==='aspect'){s.aspect=id;s.cosmetic=true}
 if(verb==='equip'){
  if(s.trigger===id)s.trigger=-1
  s.effect=id
 }
 if(verb==='trigger'&&all()&&equipped()>=0&&id!==s.effect)s.trigger=id
}

const button=(id:string,name:string,disabled=false,major=false)=>`<button class="sr-action${major?' sr-main':''}" data-do="${id}"${disabled?' disabled':''}>${name}</button>`
const open=(i:number)=>s.cleared>relics[i].chapter
const chapterOf=(i:number)=>'第'+'一二三四五'[relics[i].chapter]+'章'
function strip(active:number){
 return `<div class="sr-strip">${relics.map((r,i)=>{
  const obtained=s.relics.includes(i)
  const note=s.effect===i?'祝福':s.trigger===i?'觸發':obtained?'持有':open(i)?'試煉':chapterOf(i)
  return `<button class="sr-slot ${obtained?'sr-owned':open(i)?'sr-open':''}" data-do="relic:view-${i}" aria-pressed="${i===active}" title="${r.name}"><i>${numerals[i]}</i>${image(i)}<b>${r.virtue}</b><small>${note}</small></button>`
 }).join('')}</div>`
}

function plate(i:number){
 const r=relics[i],owned=s.relics.includes(i)
 return `<section class="sr-plate">
  <div class="sr-name">${die(i)}<div><small>第${'一二三四五六七'[i]}聖徒　·　${r.saint}</small><strong>${r.name}</strong></div></div>
  <p class="sr-story">${owned?r.end:r.intro}</p>
  <div class="sr-tail"><p>守衛　${r.boss}</p>
  ${button('trial:'+i,owned?'重遊試煉':open(i)?'前往試煉':'完成'+chapterOf(i)+'解鎖',!open(i),!owned&&open(i))}
  </div>
 </section>
 <section class="sr-rites">
  <p><b>觸發　</b>${r.condition}</p>
  <p><b>祝福　</b>${r.boon}</p>
  <p class="sr-cost">${r.cost}　·　冷卻 ${r.cd} 秒</p>
  <div class="sr-tail">${owned?
   button('relic:equip-'+i,s.effect===i?'已啟用祝福':'啟用祝福',s.effect===i,true)+
   (all()?button('relic:trigger-'+i,s.trigger===i?'已設為觸發':'設為觸發',s.trigger===i||s.effect===i||equipped()<0):'')+
   button('relic:aspect-'+i,s.aspect===i&&s.cosmetic?'幻化中':'套用幻化',s.aspect===i&&s.cosmetic)
   :'<p>擊敗守衛後永久取得，可啟用祝福與幻化。</p>'}</div>
 </section>`
}

function loadout(){
 const source=trigger(),effect=equipped()
 const inscription=effect<0?'尚未啟用祝福':`${relics[source].when}　→　${relics[effect].gift}`
 const note=effect<0?'選擇一件已取得的聖器，啟用它的祝福。':`${relics[source].condition}。${relics[effect].boon}。${relics[effect].cost}。`
 return `<div class="sr-mix">
   <div class="sr-tail"><b>${image(7)}${s.trigger>=0?'第八聖印':'聖器祝福'}　<span>${inscription}</span></b>
    <div>${s.trigger>=0?button('relic:native','原生觸發'):''}${effect>=0?button('relic:clear','卸下'):''}</div></div>
   <p>${note}</p>
   ${all()?'<small>選擇另一件聖器設為觸發，即可替換原生條件。共 42 種配對。</small>':''}
  </div>`
}

export function shrine(){
 const count=s.relics.length
 const selected=inspecting<0?(equipped()>=0?s.effect:s.relics[0]??0):inspecting
 const milestones=[[1,'幻化'],[3,'聖痕'],[5,'披風與銘文'],[7,'聖徒姿態']] as const
 return `<style>${styles}</style>
 <section id="saints">
  <div class="sr-intro"><b>聖器收藏　${count} / 7</b><span>${all()?'第八聖印已開啟':'完成各章解鎖試煉，集齊七件可自由組合聖印。'}</span></div>
  ${strip(selected)}
  <div class="sr-grid">${plate(selected)}</div>
  ${loadout()}
  <div class="sr-tail sr-cos"><span>${milestones.map(([n,label])=>`<small class="${count>=n?'sr-lit':''}">${n} 件 · ${label}</small>`).join('')}</span>
  ${button('relic:cosmetic',s.cosmetic?'隱藏幻化':'顯示幻化',!count)}</div>
  ${all()?`<div class="sr-tail sr-bell"><span>${image(8)}${s.sanctum?'聖徒安息所　·　已歸還七個名字':'黑松村的鐘樓又響了一次。'}</span>${button('trial:7',s.sanctum?'重返安息所':'第八聲鐘響',false,true)}</div>`:''}
 </section>`
}

const styles=`
#saints{--sr-muted:#b3ac9f;--sr-ink:#e8decb;--sr-brass:#d0b585;--sr-rule:#504839;font:14px/1.6 system-ui,sans-serif;color:var(--sr-ink);text-align:left;container-type:inline-size}
#saints .sr-intro,#saints .sr-tail{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
#saints .sr-intro{margin-bottom:9px;color:var(--sr-muted);font-size:13px}
#saints b{font:700 16px/1.5 var(--font);color:var(--sr-brass)}
#saints small{display:inline-block;color:var(--sr-muted);font:13px/1.6 system-ui,sans-serif}
#saints .sr-strip{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
#saints button{cursor:pointer;min-width:0;text-shadow:none}
#saints button:disabled{opacity:.57;cursor:default}
#saints .sr-slot{position:relative;display:flex;align-items:center;flex-direction:column;padding:10px 3px 6px;gap:0;background:linear-gradient(#171a1c,#101113);border:1px solid #403c34;letter-spacing:.05em}
#saints .sr-slot img{display:block;object-fit:cover;width:clamp(30px,7.3cqw,63px);aspect-ratio:1;filter:saturate(.12) brightness(.72);border:1px solid #554839}
#saints .sr-slot i{position:absolute;left:4px;top:4px;min-width:17px;padding:2px 3px;background:#121418e6;color:#c4b598;font:13px Georgia;z-index:1}
#saints .sr-slot b{color:var(--sr-muted);margin-top:4px}
#saints .sr-slot small{font-size:12px;letter-spacing:0}
#saints .sr-slot.sr-owned,#saints .sr-slot[aria-pressed=true]{border-color:#806945}
#saints .sr-owned img,#saints .sr-open img,#saints .sr-slot[aria-pressed=true] img{filter:saturate(.82)}
#saints .sr-owned small{color:#acc4b3}
#saints .sr-open small,#saints .sr-lit{color:var(--sr-brass)}
#saints .sr-slot[aria-pressed=true]{border-color:#baa273;background:linear-gradient(#352f25,#25221d);box-shadow:inset 0 -2px #baa273}
#saints .sr-slot[aria-pressed=true] b{color:var(--sr-ink)}
#saints .sr-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px;padding:14px 0 11px}
#saints .sr-plate,#saints .sr-rites{display:flex;flex-direction:column;align-items:stretch;gap:8px}
#saints .sr-plate{border-right:1px solid var(--sr-rule);padding-right:13px}
#saints .sr-name{display:flex;align-items:center;gap:10px}
#saints .sr-name svg{width:42px;height:42px;color:var(--sr-brass)}
#saints .sr-name strong{display:block;letter-spacing:.12em;font:bold 20px/1.5 var(--font)}
#saints .sr-story{font:15px/1.75 var(--font);color:#ccc4b5}
#saints .sr-tail p{font-size:13px;color:var(--sr-muted)}
#saints .sr-grid .sr-tail{margin-top:auto}
#saints .sr-rites .sr-tail{justify-content:flex-start}
#saints .sr-rites .sr-cost{color:#d4a695;font-size:13px}
#saints .sr-action{border:1px solid #605640;background:#1c1d1d;color:#d7ccba;padding:7px 12px;min-height:36px;font:700 14px/1.45 var(--font);white-space:nowrap}
#saints .sr-main{background:#4d3e2d;border-color:#a58a64;color:#f2dfbf}
#saints .sr-tail div{display:flex;gap:5px}
#saints .sr-mix{padding:9px 12px 12px;background:linear-gradient(90deg,#161819,#1d201e,#161819);border-block:1px solid var(--sr-rule)}
#saints .sr-mix p{margin-top:4px}
#saints .sr-mix span{color:var(--sr-ink)}
#saints .sr-tail img{display:inline-block;vertical-align:middle;width:33px;height:33px;object-fit:cover;filter:saturate(.65);margin-right:9px}
#saints .sr-cos{padding-top:10px}
#saints .sr-cos small{margin-right:14px;font-size:13px}
#saints .sr-bell{padding-top:10px;border-top:1px solid var(--sr-rule);margin-top:9px;font:700 16px var(--font)}
@container(max-width:675px){
 #saints .sr-grid{display:block;padding:13px 0}
 #saints .sr-plate{border:0;padding:0 0 12px;margin-bottom:9px;border-bottom:1px solid var(--sr-rule)}
 #saints .sr-slot i{font-size:11px;top:0;left:0}
 #saints .sr-slot b{font-size:14px}
 #saints .sr-slot img{width:8cqw}
 #saints .sr-rites{gap:5px}
}
@container(max-width:445px){
 #saints .sr-strip{gap:2px}
 #saints .sr-slot{padding:12px 1px 4px}
 #saints .sr-slot b{font-size:13px;letter-spacing:0}
 #saints .sr-slot small{font-size:11px;line-height:1.45}
 #saints .sr-action{min-height:40px;padding:6px 9px;font-size:13px}
 #saints .sr-name strong{font-size:18px}
 #saints .sr-story{font-size:14px}
 #saints .sr-mix{padding:9px 6px}
 #saints .sr-tail b,#saints .sr-bell{font-size:14px}
 #saints .sr-cos small{margin-right:10px}
}
`
