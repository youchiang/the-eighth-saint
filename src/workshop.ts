import {art} from './assets'
import {s, fresh, slotsOpen, stats, useWeapon} from './character'
import {legendary} from './legends'
import {weapons, traits, skillName} from './skills'

const recommended = fresh().mods
let detailed = false

// A saved sequence is also the replacement order. Switching the active weapon
// must never reset the skills of its predecessor.
export function skillAction(action:string):void {
  const mods = s.mods[s.weapon]
  const available = slotsOpen(s.cleared)
  if (action === 'detail') detailed = !detailed
  if (action === 'clear') mods.length = 0
  if (action === 'default') s.mods[s.weapon] = recommended[s.weapon].slice(0,available)
  if (action.startsWith('weapon-')) {
    const id = action.slice(7)
    if (Object.hasOwn(weapons,id)) useWeapon(id)
  }
  if (action.startsWith('remove-')) {
    const index=mods.indexOf(action.slice(7))
    if(index>=0)mods.splice(index,1)
  }
  if (action.startsWith('trait-')) {
    const id = action.slice(6)
    if (!Object.hasOwn(traits,id)) return
    const index = mods.indexOf(id)
    if (index>=0) mods.splice(index,1)
    else {
      if(mods.length >= available) mods.splice(0,mods.length-available+1)
      mods.push(id)
    }
  }
}

const image = (id:string)=>`<img src="${art(id)}" alt="" draggable="false">`
const columns = ['spin','crack','multi','split','pierce','return',
                 'fire','lightning','frost','poison','holy','blood',
                 'homing','echo','critical','blast','chain','dashstrike',
                 'bleed','burn','shadow','totem','trap','summon']
const lock = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 11V8a6 6 0 0 1 12 0v3M4 11h16v11H4zM12 15v3"/></svg>'

function weaponStrip(){
  return Object.entries(weapons).map(([id,w])=>{
    const selected=s.weapon===id, off=s.off===id
    const status=selected?'主手':off?'副手':'切換主手'
    return `<button class="ws-weapon" data-do="skill:weapon-${id}" aria-pressed="${selected}" title="${w.name} · ${status}　${w.desc}">
      ${image(id)}<span>${w.name}</span>${selected||off?`<i>${status}</i>`:''}</button>`
  }).join('')
}

function sockets(mods:string[],n:number){
  return Array.from({length:5},(_,i)=>{
    const id=mods[i]
    if(id) return `<button class="ws-gem" data-do="skill:remove-${id}" title="${traits[id].desc}　點擊卸下" aria-label="卸下${traits[id].name}">
      ${image(id)}<small>${traits[id].name}</small></button>`
    const locked=i>=n
    return `<span class="ws-gem ${locked?'ws-lock':''}">
      <i>${locked?lock:'＋'}</i><small>${!locked?'空槽':i===3?'第一章':'第三章'}</small></span>`
  }).join('')
}

function glyph(id:string,mods:string[]){
  const {name,desc}=traits[id]
  const order=mods.indexOf(id)
  return `<button data-do="skill:trait-${id}" class="ws-trait" aria-pressed="${order>=0}" aria-label="${name}。${desc}">
    ${image(id)}<span>${name}${order>=0?`<i>${order+1}</i>`:''}<small>${desc}</small></span>
    <em><b>${name}</b>　${desc}</em>
  </button>`
}

function describe(id:string,mods:string[]){
  const has=(trait:string)=>mods.includes(trait)
  const distant=weapons[id].range>5
  if(has('crack')&&has('fire'))return distant?'命中處撕開裂縫，火球從中躍出。':'重擊撕開大地，從裂縫中迸射火球。'
  if(has('split')&&has('lightning'))return '命中後彈射碎片，落雷連鎖附近敵人。'
  if(has('spin')&&has('crack')&&!distant)return '環形攻擊撕裂地面，裂縫向四周延伸。'
  if(has('spin')&&has('fire'))return '向四周攻擊，命中時引爆火球。'
  if(has('spin'))return distant?'向四周同時發動攻擊。':'迴轉一周，掃擊周圍所有敵人。'
  if(has('multi')&&has('homing')&&distant)return '追加兩道追蹤攻擊，自動尋找目標。'
  if(has('return')&&has('pierce'))return '貫穿敵人後折返，再次造成傷害。'
  if(has('shadow')&&has('bleed'))return '殘影協同攻擊，敵人移動時流血加劇。'
  if(has('summon')&&has('totem'))return '召喚飛刃精靈，並立起發射靈箭的圖騰。'
  if(has('crack'))return traits.crack.desc
  return weapons[id].desc
}

export function workshop():string{
  const id=s.weapon, w=weapons[id], mods=s.mods[id]
  const available=slotsOpen(s.cleared), selected=mods.at(-1)
  const full=mods.length>=available
  const values=stats()
  const equipped=s.gear[id].legend
  const bonus=equipped?legendary(equipped):null
  const guidance=full?`已滿，新增將替換「${traits[mods[0]].name}」`:'點選特性裝入空槽，再點一次卸下'
  // Preserve the intentional reading order but keep new traits discoverable.
  const ordered=columns.filter(k=>traits[k]).concat(Object.keys(traits).filter(k=>!columns.includes(k)))
  return `<style>${styles}</style>
  <section id="workshop" class="${detailed?'ws-expanded':''}">
    <div class="ws-weapons">${weaponStrip()}</div>
    <div class="ws-loadout">
      <div class="ws-summary">
        <strong>${skillName(id,mods)}</strong>
        <span>攻擊 ${values.power}　間隔 ${(w.cooldown/(1+values.speed/100)).toFixed(2)} 秒</span>
        <div>${describe(id,mods)}</div>
        ${bonus?`<div class="ws-power">${bonus.name}　${bonus.desc}</div>`:''}
      </div>
      <div class="ws-slots">${sockets(mods,available)}</div>
    </div>
    <div class="ws-controls">
      <b>特性槽　${mods.length} / ${available}</b>
      <span>${guidance}</span>
      <button data-do="skill:detail" aria-pressed="${detailed}">${detailed?'精簡顯示':'特性說明'}</button>
    </div>
    <div class="ws-grid">
      ${ordered.map(k=>glyph(k,mods)).join('')}
      <em>${selected?`<b>${traits[selected].name}</b>　${traits[selected].desc}`:'選擇特性，改變主攻技能的效果。'}</em>
    </div>
    <div class="ws-actions">
      <span>每種武器各自保存組合</span>
      <button data-do="skill:clear" ${mods.length?'':'disabled'}>全部卸下</button>
      <button data-do="skill:default">套用推薦</button>
    </div>
  </section>`
}

const styles=`
#workshop{--ws-edge:#7b6341;--ws-lit:#f7cd83;--ws-steel:#302e2a;--ws-pale:#fbe9c5;container-type:inline-size;color:#d3caba;font:14px/1.5 system-ui,sans-serif;text-align:left;letter-spacing:.02em}
#workshop *{box-sizing:border-box}
#workshop button{cursor:pointer;min-width:0;min-height:0;margin:0;padding:0;color:inherit;height:auto;line-height:1.5;position:static;letter-spacing:.04em;text-shadow:0 1px 2px black;font:700 15px var(--font);filter:none;transform:none;transition:border-color .14s,background-color .14s}
#workshop button:focus-visible{outline:2px solid var(--ws-lit);outline-offset:1px}
#workshop button:disabled{opacity:.48}
#workshop img{display:block;object-fit:cover;flex-shrink:0}
#workshop .ws-weapons{display:grid;grid-template-columns:repeat(8,1fr);gap:7px}
#workshop .ws-weapon,#workshop .ws-trait{display:flex;align-items:center;background:linear-gradient(135deg,#141b20,#0a0c0f);border:1px solid #4d473c;box-shadow:inset 0 0 0 2px #101011}
#workshop .ws-weapon{position:relative;flex-direction:column;gap:4px;padding:7px 0 4px}
#workshop .ws-weapon img{width:48px;height:48px;box-shadow:0 0 0 1px var(--ws-edge),0 0 0 3px #030405}
#workshop .ws-weapon i{position:absolute;top:2px;right:1px;background:#181b21;border:1px solid #806c52;color:#e5ddcd;padding:2px 4px;font:600 11px system-ui}
#workshop .ws-weapon[aria-pressed=true] i{background:#dbc28a;color:#35200f;text-shadow:none}
#workshop button[aria-pressed=true]{color:var(--ws-pale);border-color:#d3ae69;background:linear-gradient(124deg,#573a1e,#2a2015 74%,#37281b);box-shadow:inset 0 0 0 2px #16100c,inset 0 0 15px #eda2362b}
#workshop .ws-loadout{display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap;padding:15px 9px;margin-top:13px;border-block:1px solid #b392584d;background:radial-gradient(ellipse 55% 140% at 38% 105%,#9f6a2829,transparent)}
#workshop .ws-summary{flex:1 1 310px;min-width:0}
#workshop .ws-summary strong{color:var(--ws-pale);font:700 20px var(--font);letter-spacing:.09em;text-shadow:0 1px 5px black}
#workshop .ws-summary span{color:#cfb68b;display:inline-block;margin-left:13px;font-size:13px}
#workshop .ws-summary div{margin-top:5px;line-height:1.4}
#workshop .ws-summary .ws-power{color:#e1ba8c;font-size:13px}
#workshop img{filter:saturate(.63) brightness(.9)}
#workshop .ws-slots{display:flex;align-items:flex-start;justify-content:space-between;width:min(100%,300px);position:relative;isolation:isolate}
#workshop .ws-slots:before{position:absolute;content:"";height:4px;top:21px;inset-inline:5%;border-block:1px solid #86683f;background:#130e09;z-index:-1}
#workshop .ws-gem{display:grid;justify-items:center;gap:4px;background:none;border:none;box-shadow:none;align-items:center;padding:0;width:45px;color:var(--ws-pale)}
#workshop .ws-gem img,#workshop .ws-gem i{display:grid;place-items:center;width:42px;height:42px;border-radius:50%;border:2px ridge #c8a66b;outline:1px solid #433823;outline-offset:1px;background:#0a0c0e;box-shadow:0 0 12px #fcbb4e45}
#workshop .ws-gem i{font:normal 19px system-ui;color:#bfa77e;border-color:#766346;box-shadow:none}
#workshop .ws-gem small{font:13px/1.45 system-ui;color:var(--gold);white-space:nowrap}
#workshop .ws-lock small{color:#9f978a}
#workshop .ws-lock i{border-color:#4e4840;outline-color:#3a322c}
#workshop .ws-gem svg{display:block;width:18px;height:18px;fill:none;stroke:#908572;stroke-linejoin:round;stroke-width:1.7}
#workshop .ws-controls,#workshop .ws-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px 12px}
#workshop .ws-controls{margin:11px 0 8px}
#workshop .ws-controls b,#workshop .ws-grid b{font:700 15px var(--font);color:var(--gold)}
#workshop .ws-controls span,#workshop .ws-actions span{font-size:13px;color:#bfb5a5;margin-right:auto}
#workshop .ws-actions button,#workshop .ws-controls button{font-size:14px;line-height:1.3;padding:7px 13px;border:1px solid var(--ws-edge);color:#e4d2ae;background:linear-gradient(#222121,#11110f);box-shadow:inset 0 0 0 2px #0a0908}
#workshop .ws-actions button:last-child{color:#ffe4aa;border-color:#b48d50;background:linear-gradient(#674321,#302010)}
#workshop .ws-grid{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:53px}
#workshop .ws-trait{gap:8px;padding:4px 6px;font-size:14px;text-align:left}
#workshop .ws-trait img{width:32px;height:32px;border:1px solid #71624b;box-shadow:0 0 0 1px #050505}
#workshop .ws-trait span{flex:1}
#workshop .ws-trait i{float:right;color:var(--ws-lit);font:700 14px/1.5 Georgia}
#workshop .ws-trait small{display:none}
#workshop .ws-grid em{position:absolute;left:0;right:0;top:calc(100% + 7px);background:linear-gradient(90deg,transparent,#bc813718,transparent);font:14px/1.6 system-ui;color:#d8cbb8;text-align:center;padding:6px 0;border-block:1px solid #90734040;pointer-events:none}
#workshop .ws-trait em{display:none}
#workshop.ws-expanded .ws-grid{grid-template-columns:repeat(3,1fr);margin-bottom:12px}
#workshop.ws-expanded .ws-trait{align-items:flex-start;padding:8px}
#workshop.ws-expanded .ws-trait small{display:block;font:13px/1.5 system-ui;color:#c9c2b7;letter-spacing:0;margin-top:4px}
#workshop.ws-expanded .ws-grid em{display:none}
@media(hover:hover) and (pointer:fine){
  #workshop .ws-weapon:hover,#workshop .ws-trait:hover,#workshop .ws-controls button:hover,#workshop .ws-actions button:hover{border-color:#efc986;background-color:#443627;color:#fff3d0}
  #workshop .ws-gem:hover img{border-color:#fff2ce}
  #workshop:not(.ws-expanded) .ws-grid:has(.ws-trait:is(:hover,:focus-visible))>em{display:none}
  #workshop:not(.ws-expanded) .ws-trait:is(:hover,:focus-visible) em{display:block}
}
@container(max-width:680px){
  #workshop .ws-loadout{justify-content:center;gap:10px;text-align:center}
  #workshop .ws-summary{flex-basis:100%}
  #workshop .ws-grid{grid-template-columns:repeat(4,1fr)}
  #workshop.ws-expanded .ws-grid{grid-template-columns:repeat(2,1fr)}
  #workshop .ws-grid em{font-size:13px}
  #workshop .ws-weapon img{width:41px;height:41px}
}
@container(max-width:530px){
  #workshop .ws-weapons{grid-template-columns:repeat(4,1fr);gap:5px}
  #workshop .ws-weapon{padding:5px 0;flex-direction:row;gap:7px;justify-content:center;font-size:13px}
  #workshop .ws-weapon i{top:-5px;right:-3px;font-size:10px;padding:0 3px}
  #workshop .ws-weapon img,#workshop .ws-trait img{width:30px;height:30px}
  #workshop .ws-loadout{padding:10px 0;margin-top:9px}
  #workshop .ws-summary div{font-size:13px}
  #workshop .ws-summary strong{font-size:17px}
  #workshop .ws-grid{grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:74px}
  #workshop .ws-controls b{margin-right:auto}
  #workshop .ws-controls span{width:100%;order:3}
  #workshop .ws-trait{padding:5px;gap:5px;font-size:13px;min-height:44px}
  #workshop .ws-actions{justify-content:center}
  #workshop .ws-actions span{width:100%;text-align:center}
  #workshop.ws-expanded .ws-grid{grid-template-columns:1fr}
}
@container(max-width:345px){
  #workshop .ws-weapon{flex-direction:column;gap:2px}
  #workshop .ws-trait i{display:none}
  #workshop .ws-gem{width:39px}
  #workshop .ws-gem img,#workshop .ws-gem i{width:36px;height:36px}
  #workshop .ws-summary span{margin-left:6px}
}
`
