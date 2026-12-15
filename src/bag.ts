import { art } from './assets'
import { weapons } from './skills'
import { legendary, setInfo, setStyle, setMark } from './legends'
import {
  affix, attribute, cap, colors, cost, price, qualities, roll, s,
  slots, stats, useWeapon, value, type Loot,
} from './character'

const perPage = 12
const reforgePrice = 200
const weaponSlots = Object.keys(weapons)
const armorSlots = Object.keys(slots).filter(key=>!weapons[key])
let selected: Loot | undefined
let page = 0
let pending: 'salvage' | 'reforge' | undefined

// Keep selection by identity. A new drop can shift every index in the bag.
function pick(item: Loot) {
  selected = item
  pending = undefined
}
function pageCount() { return Math.max(1, Math.ceil(s.bag.length/perPage)) }
function equipped(item: Loot) { return s.gear[item.slot]===item }
function active(item: Loot) { return equipped(item) && (!weapons[item.slot] || item.slot===s.weapon) }
function canReforge(item: Loot) { return item.q===3 && s.cleared>=4 && s.gold>=reforgePrice }

export function bagAction(action: string): void {
  const [verb, arg] = action.split('-')
  if(verb==='gear') {
    if(Object.hasOwn(slots,arg)) pick(s.gear[arg])
    return
  }
  if(verb==='item') {
    const item = s.bag[Number(arg)]
    if(item) pick(item)
    return
  }
  if(verb==='page') {
    const n = Number(arg)
    if(Number.isInteger(n) && n>=0 && n<pageCount()) {
      page=n
      pick(s.bag[page*perPage] || s.gear[s.weapon])
    }
    return
  }
  const item = selected
  if(!item) return
  const i = s.bag.indexOf(item)
  if(i<0 && !equipped(item)) return
  const confirmation = pending
  pending = undefined
  switch(verb) {
    case 'wear':
      // Swap in place, even when all 72 slots are occupied.
      if(i>=0) {
        s.bag[i] = s.gear[item.slot]
        s.gear[item.slot] = item
      }
      if(weapons[item.slot]) useWeapon(item.slot)
      break
    case 'upgrade':
      if(item.rank<cap() && s.gold>=cost(item)) {
        s.gold-=cost(item)
        item.rank++
      }
      break
    case 'salvage':
      if(i>=0) pending='salvage'
      break
    case 'reforge':
      if(canReforge(item)) pending='reforge'
      break
    case 'confirm':
      if(confirmation==='salvage' && i>=0) {
        s.gold+=price(item)
        s.bag.splice(i,1)
        page=Math.min(page,pageCount()-1)
        pick(s.bag[Math.min(i,s.bag.length-1)] || s.gear[s.weapon])
      } else if(confirmation==='reforge' && canReforge(item)) {
        item.mod=roll(3,item.slot,3).mod
        s.gold-=reforgePrice
      }
      break
  }
}

const unit = (id:string) => ['power','hp','regen','armor'].includes(id) ? '' : '%'
const rank = (item:Loot) => item.rank ? ' +'+item.rank : ''
export const escapeName = (item:Loot) => item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function button(id:string,text:string,disabled=false,style='') {
  return `<button type="button" data-do="bag:${id}" class="btn ${style}" ${disabled?'disabled':''}>${text}</button>`
}
function tile(item:Loot, index=-1) {
  const gear = index<0
  const held = gear && item.slot===s.weapon
  const title = `${qualities[item.q]} · ${escapeName(item)}${rank(item)}${held?'（手持）':''}`
  return `<button type="button" class="b-tile" data-do="bag:${gear?'gear-'+item.slot:'item-'+index}" title="${title}" aria-label="${title}" aria-pressed="${item===selected}" style="--quality:${colors[item.q]}">
    <span class="b-art"><img src="${art(item.slot)}" alt="">${setMark(item)}${item.legend?`<img class="b-seal" src="${art(legendary(item.legend).icon)}" alt="">`:''}${item.rank?`<em>${rank(item)}</em>`:''}</span>
    ${gear?`<span class="${held?'b-held':''}">${slots[item.slot]}</span>`:''}
  </button>`
}
function stashGrid() {
  const start=page*perPage
  const cells=Array.from({length:perPage},(_,i)=>{
    const item=s.bag[start+i]
    return item?tile(item,start+i):'<span class="b-empty" aria-hidden="true"></span>'
  })
  return `<div class="b-line"><b>背包　${s.bag.length} / 72</b>
    <div class="b-pager">${button('page-'+(page-1),'‹',page===0)} ${page+1} / ${pageCount()} ${button('page-'+(page+1),'›',page+1>=pageCount())}</div>
  </div><div class="b-grid b-items">${cells.join('')}</div>`
}
function modifiers(item:Loot) {
  const primary=attribute(item.slot)
  const result={...item.mod,[primary]:value(item)+(item.mod[primary]||0)}
  // The base defence of armour pieces is independent of any rolled armour affix.
  if(primary==='hp')result.armor=(result.armor||0)+Math.round(value(item)*.8)
  return result
}
function comparison(item:Loot) {
  const previous = s.gear[item.slot]
  const current = modifiers(item)
  const other = modifiers(previous)
  const keys = new Set([attribute(item.slot), ...Object.keys(current), ...Object.keys(other)])
  const compare = !equipped(item)
  const rows = Array.from(keys,id=>{
    const total=current[id]||0
    const delta=total-(other[id]||0)
    const diff=delta===0?'<small aria-hidden="true"></small>':`<small class="${delta>0?'b-up':'b-down'}">${delta>0?'+':''}${delta}${unit(id)}</small>`
    return `<div><span>${affix[id]}</span><b>${total?'+'+total+unit(id):'—'}</b>${compare?diff:''}</div>`
  })
  return `${compare?`<div class="b-compare">與同部位比較　<span style="color:${colors[previous.q]}">${escapeName(previous)}${rank(previous)}</span></div>`:''}
    <div class="b-rows">${rows.join('')}</div>`
}
function forge(item:Loot) {
  if(pending) {
    const salvage=pending==='salvage'
    const summary=salvage
      ? `分解後獲得 ${price(item)} 金幣，物品將永久消失。`
      : `花費 ${reforgePrice} 金幣重抽所有詞綴，保留基礎屬性與強化等級。`
    return `<div class="b-warn">${summary}</div><div class="b-actions">
      ${button('confirm',salvage?'確認分解':'確認重鑄',false,'b-danger')}${button('cancel','取消')}
    </div>`
  }
  const max=item.rank>=cap()
  const change=value({...item,rank:item.rank+1})-value(item)
  const upgrade=max?`已強化至上限 +${cap()}`:`下次強化　${affix[attribute(item.slot)]} +${change}`
  const equip=active(item)?'已裝備':equipped(item)?'切換武器':weapons[item.slot]?'裝備並切換':'裝備'
  return `<div class="b-next">${upgrade}</div><div class="b-actions">
    ${button('wear',equip,active(item),'b-primary')}
    ${button('upgrade',max?'已滿級':`強化 · ${cost(item)} 金`,max||cost(item)>s.gold)}
    ${item.q===3&&s.cleared>=4?button('reforge',`重鑄 · ${reforgePrice} 金`,!canReforge(item)):''}
    ${!equipped(item)?button('salvage',`分解 +${price(item)} 金`,false,'b-danger'):''}
  </div>`
}
function detail(item:Loot) {
  const tag=active(item)?'已裝備':equipped(item)?'備用':'背包'
  const power=item.legend?legendary(item.legend):null
  return `<div class="b-detail" style="--quality:${colors[item.q]}">
    <div class="b-id"><img src="${art(item.slot)}" alt=""><div>
      <div>${qualities[item.q]} · ${slots[item.slot]}　${tag}</div>
      <b>${escapeName(item)}${rank(item)}</b>
    </div></div>
    ${comparison(item)}
    ${power?`<div class="b-power">${power.desc}</div>`:''}
    ${setInfo(item)}
    ${weapons[item.slot]?`<div class="b-effect">${weapons[item.slot].desc}</div>`:''}
    <div class="b-forge">${forge(item)}</div>
  </div>`
}

const style=`
${setStyle}
#backpack{--brass:#82633f;--muted:#b8ae9e;color:#e4dbca;font:14px/1.55 var(--font,serif);text-align:left;container-type:inline-size}
#backpack *{box-sizing:border-box}
#backpack img,#backpack .b-tile span,#backpack em{pointer-events:none}
#backpack .b-layout{display:grid;grid-template-columns:1.25fr 1fr;gap:20px}
#backpack .b-line,#backpack .b-rows div,#backpack .b-id,#backpack .b-pager,#backpack .b-actions{display:flex;align-items:center}
#backpack .b-line{justify-content:space-between;color:var(--muted);gap:4px;font-size:13px;margin:7px 0}
#backpack .b-line b,#backpack .b-power,#backpack .b-held{color:var(--gold,#e3bf84)}
#backpack .b-line b{letter-spacing:.08em;font-size:15px}
#backpack .b-stats{display:grid;grid-template-columns:repeat(5,1fr);gap:4px 18px;padding:10px 12px;border-block:1px solid #71583a77;background:linear-gradient(90deg,transparent,#0004,transparent);margin-bottom:10px;font-size:13px;color:var(--muted)}
#backpack .b-stats div{display:flex;justify-content:space-between;white-space:nowrap;align-items:baseline}
#backpack .b-stats b{font-size:15px;color:#f3e4cc;font-variant-numeric:tabular-nums}
#backpack .b-stats .b-coins,#backpack .b-coins b{color:#ffce73}
#backpack .b-grid{display:grid;gap:8px}
#backpack .b-tools{grid-template-columns:repeat(8,1fr)}
#backpack .b-armor{grid-template-columns:repeat(5,1fr);width:78%}
#backpack .b-items{grid-template-columns:repeat(6,1fr)}
#backpack .b-tile{background:none;outline:none;border:none;padding:0;line-height:1.5;font-size:12px;text-align:center;cursor:pointer;color:var(--muted);position:relative;min-width:0}
#backpack .b-art,#backpack .b-empty{display:block;position:relative;aspect-ratio:1;border:1px solid var(--quality);padding:2px;background:#161617;box-shadow:inset 0 0 0 1px #000,0 2px 5px #0007}
#backpack .b-empty{background:radial-gradient(ellipse,#12171c,#090c0e);border-color:#48443b}
#backpack .b-empty:after{content:'';position:absolute;inset:42%;transform:rotate(45deg);border:1px solid #85745538}
#backpack .b-art img,#backpack .b-id img{width:100%;height:100%;max-width:none;object-fit:cover;display:block}
#backpack .b-art img{position:absolute;inset:2px;width:calc(100% - 4px);height:calc(100% - 4px)}
#backpack .b-art img.b-seal{width:39%;height:39%;border:1px solid #bd9259;inset:1px auto auto 1px}
#backpack .b-art .b-mark{position:absolute;inset:1px auto auto 1px;padding:1px 3px;font:600 12px/1.25 var(--font);background:#16231c;color:#bfd7ad}
#backpack .b-art em{position:absolute;right:1px;bottom:1px;color:#ffe2a1;background:#080706d9;font:700 12px/17px serif;padding-inline:3px}
#backpack .b-tile:hover .b-art,#backpack .b-tile:focus-visible .b-art,#backpack [aria-pressed=true] .b-art{outline:1px solid #ffc466;outline-offset:2px;box-shadow:0 0 12px #cc873b73}
#backpack .b-held:before{content:'◆';font-size:9px;vertical-align:middle;padding-right:1px}
#backpack .b-detail{display:flex;flex-direction:column;gap:10px;background:linear-gradient(150deg,#20252a,#0c0f13 65%);border:1px solid #66533c;padding:16px;box-shadow:inset 0 0 20px #0005}
#backpack .b-id{gap:14px;border-bottom:1px solid #8b71464a;padding-bottom:14px;color:var(--muted);font-size:13px}
#backpack .b-id img{width:64px;height:64px;border:2px ridge var(--quality);box-shadow:0 0 9px #000}
#backpack .b-id b{color:var(--quality);font-size:18px;font-weight:600}
#backpack .b-compare,#backpack .b-effect,#backpack .b-next{font-size:13px;color:var(--muted)}
#backpack .b-rows div{gap:8px}
#backpack .b-rows b{margin-left:auto;color:#f4e8d6}
#backpack .b-rows small{font-size:13px;min-width:48px;text-align:right}
#backpack .b-up{color:#93d6a1}
#backpack .b-down,#backpack .b-warn{color:#ffa695}
#backpack .b-forge{margin-top:auto;border-top:1px solid #8b71464a;padding-top:9px}
#backpack .b-actions{gap:7px;margin-top:9px;flex-wrap:wrap}
#backpack .btn{font-size:14px;flex:1 0 45%;padding:7px 5px;min-height:36px;white-space:nowrap;color:#eedbc1;background:linear-gradient(#323537,#191b1c);border:1px solid #856d4b;cursor:pointer}
#backpack .b-primary{background:linear-gradient(#614328,#332113);border-color:#ce9a59}
#backpack .b-danger{color:#ffbfab;background:linear-gradient(#492523,#251517);border-color:#8f5243}
#backpack .btn:hover:not(:disabled){filter:brightness(1.3)}
#backpack .btn:disabled{cursor:default;color:#a59b8d;opacity:.58;filter:grayscale(.7)}
#backpack .b-pager{gap:9px}
#backpack .b-pager .btn{font:22px/1 serif;flex:none;padding:0;width:32px;min-height:30px}
#backpack .b-line .b-codex{flex:0 0 auto;padding:2px 8px;font-size:13px;min-height:29px;color:#ecc491}
#backpack img{filter:saturate(.68) brightness(.92)}
@container (max-width:675px){
  #backpack .b-stats{grid-template-columns:repeat(3,1fr);padding:7px 0;gap:3px 12px;font-size:12px}
  #backpack .b-stats b{font-size:13px}
  #backpack .b-layout{grid-template-columns:1fr;gap:14px}
  #backpack .b-grid{gap:6px}
  #backpack .b-stats .b-coins{grid-column:1/-1;justify-content:flex-end;gap:10px}
  #backpack .b-detail{padding:12px;gap:7px}
  #backpack .b-actions .btn{min-height:41px}
}
@container (max-width:355px){
  #backpack .b-tools{grid-template-columns:repeat(4,1fr)}
  #backpack .b-armor{width:100%}
  #backpack .b-line{font-size:12px}
}
`

export function bag():string {
  if(!selected || (!equipped(selected) && !s.bag.includes(selected))) pick(s.gear[s.weapon])
  page=Math.min(page,pageCount()-1)
  if(selected && !equipped(selected)) page=Math.floor(s.bag.indexOf(selected)/perPage)
  const b=stats()
  const values=['power','hp','crit','speed','ward','move','regen','drain','luck']
    .map(key=>`<div>${affix[key]}<b>${b[key]}${unit(key)}</b></div>`).join('')
  return `<div id="backpack"><style>${style}</style>
    <div class="b-stats">${values}<div class="b-coins">金幣<b>${s.gold}</b></div></div>
    <div class="b-layout">
      <div>
        <div class="b-line"><b>武器</b><span>僅主手生效</span><button class="btn b-codex" data-do="codex:${s.weapon}">傳奇圖鑑　${s.seen.length} / 48</button></div>
        <div class="b-grid b-tools">${weaponSlots.map(k=>tile(s.gear[k])).join('')}</div>
        <div class="b-line"><b>防具與飾品</b><button class="btn b-codex" data-do="codex:sets">套裝加成</button></div>
        <div class="b-grid b-armor">${armorSlots.map(k=>tile(s.gear[k])).join('')}</div>
        ${stashGrid()}
      </div>
      ${detail(selected || s.gear[s.weapon])}
    </div>
  </div>`
}
