import type {Drop, Rune, Weapon, Zone} from './contract'
import {
  arms,gear,offer,outfit,primaryName,runes,weapons,rarity,legends,statKeys,stats,
  chainBonus,runeQuality,rankDamage,type Gear,type RecordData
} from './rewards'
import {names} from './floor'
import {tales} from './run'
import {art as artUrl} from '../assets'

export const art=(name:string)=>'<img alt="" draggable="false" src="'+artUrl(name)+'">'
export const action=(id:string,title:string,style='sub')=>
  '<button class="'+style+'" data-go="'+id+'">'+title+'</button>'
const footer=(body:string)=>'<div class="buttons">'+body+'</div>'
const head=(title:string,kicker:string,closable=true)=>
  (closable?'<button class="close" data-go="close" aria-label="關閉">×</button>':'')+
  '<div class="caption">'+kicker+'</div><h2>'+title+'</h2>'
const enter=action('close','返回戰場','primary')
export const identity=(d:RecordData)=>(d.female?'艾蕾娜':'洛恩')+'　·　'+arms[d.weapon].name

function armory(weapon:Weapon,effects:Rune[]=[]){
  const w=arms[weapon]
  return '<div class="armory">'+weapons.map(k=>
    '<button data-go="arm-'+k+'" aria-pressed="'+(weapon===k)+'">'+art(k)+arms[k].name+'</button>'
  ).join('')+'</div><p class="weapon"><em>'+primaryName(weapon,effects)+'　／　'+w.skill+'</em>　'+w.desc+'</p>'
}
export function recruit(female:boolean,weapon:Weapon,saved:boolean){
  return head('選擇傭兵','BLACKPINE　 /　 I')+
    '<p class="lead">軍需官的兒子尼爾與兩名衛兵進村催糧，至今未歸。<br>循著鐘聲找到他們，阻止守鐘騎士敲響第八聲。</p>'+
    '<div class="heroes">'+['洛恩','艾蕾娜'].map((n,i)=>
      '<button data-go="hero-'+i+'" aria-pressed="'+(!!i===female)+'"><span>'+n+'</span></button>'
    ).join('')+'</div>'+armory(weapon)+
    (saved?'<p class="warn">出發將覆蓋上一次的黑松村試玩進度，正式版存檔不受影響。</p>':'')+
    footer(action('begin',saved?'重新出發':'踏入村口','primary'))
}
const percent=(value=0)=>Math.round(value*100)+'%'
function rolls(g:Gear){
  return statKeys.filter(key=>g.rolls?.[key]).map(key=>'<span>'+stats[key][0]+' +'+g.rolls![key]+'%</span>').join('')
}
function item(g:Gear,label=''){
  const passive=g.legend&&legends[g.legend]
  return art(g.icon)+'<span class="trinket">'+
    '<b class="q'+g.quality+'"><small>'+rarity[g.quality]+'</small>'+g.name+'</b>'+
    '<span class="modifiers"><span>攻擊 +'+g.power+'</span><span>生命 +'+g.hp+'</span>'+rolls(g)+'</span>'+
    (passive?'<span class="legend"><em>'+passive[0]+'</em>'+passive[1]+'</span>':'')+
    (label?'<span class="equipped">'+label+'</span>':'')+'</span>'
}
function stone(r:Rune,rank:number,from?:number){
  const grade=from===undefined?rarity[rank]:rarity[from]+' → '+rarity[rank]
  return art(r)+'<span class="stone"><b class="q'+rank+'"><small>'+grade+'</small>'+runes[r][0]+'</b>'+
    runes[r][1]+(rank?'<span class="boost">所有攻擊與技能 +'+rankDamage(rank)+'%</span>':'')+'</span>'
}
function attributes(d:RecordData){
  const set=outfit(d)
  const metric=(name:string,n:number|string)=>'<span>'+name+'<strong>'+n+'</strong></span>'
  const bonus=Object.values(set.runeBonus??{}).reduce((sum,n)=>sum+n,0)
  return '<div class="attributes">'+metric('攻擊',set.power)+metric('生命上限',set.maxHp)+
    metric('主攻速度','+'+percent(set.haste))+metric('暴擊率',percent(set.crit))+
    metric('暴擊傷害','+'+percent(set.critDamage))+metric('元素傷害','+'+percent(set.elemental))+
    '</div><p class="inscription">符文增傷　+'+percent(bonus)+(d.curse?'　·　血誓生效':'')+'</p>'
}

export function inventory(d:RecordData,full=false){
  const set=outfit(d)
  const stones=d.owned.map(r=>'<button data-go="socket-'+r+'" aria-pressed="'+d.socketed.includes(r)+'">'+stone(r,d.ranks[r]??0)+'</button>')
  const items=d.bag.map(g=>'<button data-go="equip-'+g.id+'" aria-pressed="'+(d.equipped===g.id)+'">'+
    item(g,g.id==='heirloom'?'上一輪遺印':'')+'</button>')
  return head('行囊與符文',identity(d))+attributes(d)+armory(d.weapon,set.runes)+
    '<h3>符文　'+d.socketed.length+' / 3</h3>'+
    (full?'<p class="warn">插槽已滿，請先取下一枚符文。</p>':'')+
    (stones.length?'<div class="choices stones">'+stones.join('')+'</div>':'<p>清除廣場的亡者，取得第一枚符文。</p>')+
    '<h3>隨身信物　'+(items.length?'已佩戴 1 件':'尚未取得')+'</h3>'+
    (items.length?'<div class="choices">'+items.join('')+'</div><p>信物附加的符文不佔插槽。若已持有同名符文，採用其品質，效果只計一次。</p>':'')+
    footer(enter)
}

function comparison(g:Gear,old:Gear){
  const change=(label:string,n:number,unit='')=>n?'<span class="'+(n>0?'gain':'loss')+'">'+label+' '+(n>0?'+':'')+n+unit+'</span>':''
  return '<div class="comparison">換下 '+old.name+
    '<div class="modifiers">'+change('攻擊',g.power-old.power)+change('生命',g.hp-old.hp)+
    statKeys.map(k=>change(stats[k][0],(g.rolls?.[k]??0)-(old.rolls?.[k]??0),'%')).join('')+'</div>'+
    (old.legend&&old.legend!==g.legend?'<span class="loss">失去「'+legends[old.legend][0]+'」</span>':'')+'</div>'
}
function spoils(d:RecordData,zone:Zone){
  const peak=d.streaks[zone]??0
  const bonus=d.bonus?.includes(zone)?{granary:'詛咒寶箱　傳奇信物',graves:'獻血儀式　保底稀有',crypt:'隱藏菁英　滿值詞條'}[zone as 'granary'|'graves'|'crypt']:''
  const chain=chainBonus(peak)?'最高 '+peak+' 連殺　品質判定 +'+chainBonus(peak):''
  return bonus||chain?'<p class="inscription">'+[chain,bonus].filter(Boolean).join('　·　')+'</p>':''
}

export function loot(d:RecordData,drop:Drop){
  const zone=drop.id.split('-')[0] as Zone
  const equipped=d.bag.find(g=>g.id===d.equipped)
  if(drop.type==='rune'){
    const picks=offer(d,zone)
    return head('選取一枚符文',names[zone])+spoils(d,zone)+
      '<p>'+(picks.some(r=>d.owned.includes(r))?'選擇同名符文可永久提升品質，無須重複鑲嵌。':
      d.socketed.length<3?'選定後立即鑲入武器，可隨時在行囊內替換。':'插槽已滿，新符文會放進行囊。')+'</p>'+
      '<div class="choices">'+picks.map(r=>action('take-'+r,
        stone(r,runeQuality(d,zone,r),d.owned.includes(r)?d.ranks[r]??0:undefined),'')).join('')+'</div>'+footer(action('close','稍後再選'))
  }
  if(drop.type==='altar'){
    return head(drop.name,names[zone])+
      '<p class="lead">墓碑上的名字逐一消失。你可以用自己的血填上最後一行。</p><p class="warn">本輪遠征攻擊 +8，生命上限 −45。立誓後無法反悔。</p>'+
      footer(action('close','稍後再來')+action('take','立下血誓','primary'))
  }
  const chest=drop.type==='chest',g=gear(d,zone,drop.quality)
  return head(chest?drop.name:'拾獲信物',names[zone])+spoils(d,zone)+
    (chest?'<p>回復全部生命並補充兩瓶藥水，上限五瓶。</p>':'')+
    '<div class="item">'+item(g)+'</div>'+(g.rune?'<p><em>附加'+runes[g.rune][0]+'</em>　'+runes[g.rune][1]+'</p>':'')+
    (equipped?comparison(g,equipped):'')+
    footer(action('close','稍後再來')+action('take','拾取並佩戴','primary'))
}

export function ritual(){
  return head('沉鐘地窖','守鐘騎士　·　奧斯溫',false)+
    '<div class="story"></div><p class="lead">騎士抓起尼爾冰冷的手，將拇指按進糧冊。<br>「算上墳裡的，還缺三個。你們倒是來得正好。」</p>'+
    '<p>騎士會三次升起鐘繩，儀式期間免疫傷害。<br>五秒內擊斷鐘繩使他昏迷，或翻滾、離開紅圈避開鐘聲。<br>鐘聲擊中你會替騎士回血，並讓他再度敲鐘。</p>'+
    footer(action('close','迎戰奧斯溫','primary'))
}
export function conclusion(d:RecordData){
  const prize=d.bag.find(g=>g.id==='tower')!
  return head('第八聲沒有響起','BLACKPINE　 /　 '+d.cycle,false)+
    '<div class="story end"></div><p class="lead">'+tales.tower+'<br>你將兵牌交還軍需官。雪地裡，領糧的亡者終於停下了腳步。</p>'+
    '<p class="stats">擊殺 '+d.kills+'　·　倒下 '+d.deaths+'　·　最高連殺 '+Math.max(0,...Object.values(d.streaks))+'　·　符文 '+d.owned.length+' / 8</p>'+
    '<div class="item">'+item(prize)+'</div><p>下一輪繼承符文、品質與遺印，重新生成道路與掉寶。'+
    (d.cycle<5?'敵人生命提高至初始的 '+(100+d.cycle*25)+'%。':'敵人生命已達初始的兩倍。')+'</p>'+
    footer(action('home','回到標題')+action('cycle','再次遠征','primary'))
}
export function fallen(d:RecordData){
  return head('你倒在雪地裡','MEMENTO MORI',false)+
    '<p class="lead">從「'+names[d.checkpoint]+'」再出發，保留所有已取得的裝備與符文。</p>'+
    '<p>在敵人出手的瞬間翻滾，完美閃避能讓下一擊造成 1.8 倍傷害。</p>'+
    footer(action('home','回到標題')+action('retry','重返戰場','primary'))
}
export function atlas(d:RecordData){
  return head('黑松村','第 '+d.cycle+' 輪遠征　／　探索 '+d.cleared.length+' / 7')+
    '<canvas id="chart"></canvas><h3>調查手記</h3>'+
    d.cleared.map(z=>'<p class="journal"><em>'+names[z]+'</em>'+tales[z]+'</p>').join('')+footer(enter)
}
export function pause(d:RecordData,audio:boolean,reduced:boolean,saved:boolean){
  return head('遠征暫停',identity(d))+
    '<p class="lead">'+(saved?'已記錄至「'+names[d.checkpoint]+'」，繼續遠征會從此處出發。':'瀏覽器無法儲存本次進度，離開後將遺失變更。')+'</p>'+
    '<div class="settings">'+action('bag','行囊與符文')+action('help','操作指南')+
    action('audio',audio?'音效　開':'音效　關')+action('motion',reduced?'畫面震動　關':'畫面震動　開')+
    action('screen','切換全螢幕')+action('home','回到標題')+'</div>'+footer(enter)
}
export function guide(){
  return head('操作指南','FIELD GUIDE')+
    '<div class="guide">'+[
      ['移動','WASD、方向鍵或點地面。觸控可拖曳左側搖桿。'],
      ['攻擊','按住 J 或主攻鍵自動瞄準。按住敵人或滑鼠右鍵可指定方向。'],
      ['武器技','按 Q 施展。更換武器會同時改變主攻和武器技。'],
      ['閃避','空白鍵翻滾。臨近命中時閃避，下一擊強化 80%。'],
      ['破防','持續攻擊菁英和首領削減韌性。武器技與完美閃避反擊特別有效，破防時趁隙追擊。'],
      ['菁英','汲血命中會回血，冰爆會凍結地面，鏡像會召喚分身。狂暴在半血後加速，護盾可從側後突破。'],
      ['連殺','五秒內再擊殺可延續連殺。最高連殺達 5、10、15 時，本區符文與信物的品質判定各提高 12 點，最多 36 點。'],
      ['治療','R 使用一瓶藥水。清除一區會回血並補充一瓶。'],
      ['探索','點地名可沿路前進。點戰利品或靠近按 F 拾取。'],
      ['符文','B 開行囊。普通、魔法、稀有、傳奇每階多 3% 增傷。試試裂地配火球，或分裂配雷電。'],
      ['遠征','M 查看地圖和手記，Esc 暫停。每次清區與拾取都會自動儲存。']
    ].map(([label,body])=>'<em>'+label+'</em><span>'+body+'</span>').join('')+'</div>'+
    footer(action('close','返回','primary'))
}
