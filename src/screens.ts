import {s,classes,difficulties,attrs,available,reputation,stats,xpNeed} from './character'
import {factions,choices,chapters,sanctum,type Scene,type Chapter,objectives} from './story'
import {relics} from './relics'
import {art} from './assets'

export const escapeText=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const button=(cmd:string,txt:string,on=false,off=false)=>`<button class="btn ${on?'primary':''}" data-do="${cmd}" ${off?'disabled':''}>${txt}</button>`
export const img=(id:string,cls='')=>`<img src="${art(id)}" alt="" class="${cls}" draggable="false">`
export const lines=(rows:string[][])=>`<div class="lines">${rows.map(([a,b])=>`<p class="${a==='旁白'?'aside':''}"><b>${a==='傭兵'?escapeText(s.playerName):a}</b><span>${escapeText(b.replaceAll('{姓名}',()=>s.playerName))}</span></p>`).join('')}</div>`
export const chap=(n:number)=>'第'+'一二三四五'[n]+'章'
export const trial=(id:number):Chapter=>{
 if(id===7)return sanctum
 const r=relics[id]
 return {title:r.name,zone:r.saint+'的試煉',boss:r.boss,mob:'聖器守衛',intro:[['聖器殘憶',r.intro],['試煉',`擊敗${r.boss}，取回「${r.name}」。`]],mid:[['旁白',`石門在你身後闔上。守護「${r.name}」的${r.boss}走下祭壇。`],[r.saint,'別讓他抹去我的名字。']],end:[[r.saint,r.end]]}
}
export const chapter=()=>s.trial>=0?trial(s.trial):chapters[s.chapter]
export const areaName=()=>s.trial>=0?(s.trial===7?'隱藏篇章':'聖器試煉'):s.depth?'破碎界域　'+s.depth:chap(s.chapter)
export const diffButtons=(current:number,cmd:string)=>`<div class="diff">${difficulties.map((d,i)=>button(cmd+':'+i,d,current===i)).join('')}</div>
 <p class="tiny">${['適合初次踏入北境。可於營地調整難度。','敵人生命 +55%　傷害 +40%　金幣 +40%　提高裝備品質','敵人生命 +145%　傷害 +95%　金幣 +80%　大幅提高裝備品質'][current]}</p>`

export class Creator {
 hero=0
 female=true
 name='艾蕾娜'
 difficulty=0
 update(action:string,value:string){
  const field=document.querySelector<HTMLInputElement>('#player-name')
  if(field)this.name=field.value
  if(action==='avatar'){
   this.female=value==='1'
   if(!this.name.trim()||['艾蕾娜','洛恩'].includes(this.name))this.name=this.female?'艾蕾娜':'洛恩'
  }
  if(action==='choose')this.hero=+value
  if(action==='mode')this.difficulty=+value
 }
 draw(){
  const list=classes.map((cl,i)=>`<button class="pick ${i===this.hero?'selected':''}" data-do="choose:${i}" aria-pressed="${i===this.hero}">${img(cl.weapon)}<div><b>${cl.name}</b><p>${cl.desc}</p></div>${i===this.hero?'<span>◆</span>':''}</button>`).join('')
  return `<div class="enroll"><div><div class="portraits">
   ${['洛恩','艾蕾娜'].map((name,i)=>`<button data-do="avatar:${i}" class="portrait ${i?'woman':''}" aria-pressed="${!!i===this.female}"><span>${name}</span></button>`).join('')}</div>
   <label>傭兵姓名<input autocomplete="off" id="player-name" spellcheck="false" maxlength="12" value="${escapeText(this.name)}"></label>
   <div class="tiny">姓名會刻在你的公會銅牌上。</div></div>
   <div>${list}<div class="tiny">${classes[this.hero].lore} 所有職業皆可使用八種武器。</div>
   ${diffButtons(this.difficulty,'mode')}</div></div>
   <footer>${button('close','返回')}${button('commit','前往黑松村外營地',true)}</footer>`
 }
}

export function characterSheet(){
 const b=stats()
 const entries=[['生命',b.hp],['攻擊',b.power],['護甲',b.armor],['減傷',b.ward+'%'],['暴擊',b.crit+'%'],['暴擊傷害',b.critDmg+'%'],['物理增傷',b.phys+'%'],['元素增傷',b.magic+'%'],['元素抗性',b.resist+'%'],['攻速',b.speed+'%'],['閃避',b.dodge+'%'],['格擋',b.block+'%']]
 const desc=['物理傷害 +3%　護甲 +5','暴擊 +1%　攻速 +2%','元素傷害 +4%　抗性 +2%','生命 +14　每兩點格擋 +1%']
 return `<div class="hero-card"><div class="portrait ${s.female?'woman':''}"></div><div><h3>${classes[s.profession].name}　Lv. ${s.level}</h3><div class="tiny">經驗　${s.xp} / ${xpNeed()}　　${classes[s.profession].desc}</div>
 <div class="numbers">${entries.map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div></div></div>
 <div class="boon">可分配屬性　${available()} 點</div>
 <div class="attribute-list">${attrs.map((a,i)=>`<div class="row"><div><b>${a}　${s.points[i]}</b><p>${desc[i]}</p></div>${button('subtract:'+i,'−',false,!s.points[i])}${button('add:'+i,'+',true,available()<1)}</div>`).join('')}</div>
 <p class="tiny">每級獲得兩點，可自由退點。元素涵蓋火焰、冰霜、雷電、毒素與暗影。</p>
 <footer>${button('talent','天賦星圖',true)}${button('relic','七聖器')}${button('codex','傳奇圖鑑')}</footer>`
}
export function allegiance(){
 const rep=reputation()
 const perks=['生命 +15','護甲 +20','尋寶 +4%','元素增傷 +5%']
 return factions.map((f,i)=>`<div class="row"><div><b>${f.name}　·　聲望 ${rep[i]}</b><p>${f.creed}</p></div><small>每點 ${perks[i]}</small></div>`).join('')+
  `<h3>決策紀錄</h3>`+lines(s.decisions.flatMap((id,i):Scene=>id<0?[]:[[chap(i),choices[i].find(c=>c.faction===id)!.result]]))+
  `<footer>${button('map','章節紀事')}</footer>`
}
export function roomHint(){
 return s.trial>=0?'擊敗'+chapter().boss:s.depth?'擊敗界域首領':objectives[s.chapter]
}
