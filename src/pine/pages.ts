import type {Drop, Rune, Weapon, Zone} from './contract'
import {arms,gear,offer,outfit,primaryName,runes,weapons,type Gear,type RecordData} from './rewards'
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
const stats=(g:Gear)=>'攻擊 +'+g.power+'　生命 +'+g.hp+(g.rune?'　附加'+runes[g.rune][0]:'')
const rarity=['普通','精良','稀有','傳奇']
const item=(g:Gear)=>art(g.icon)+'<span><b class="q'+g.quality+'">'+rarity[g.quality]+'　'+g.name+'</b>'+stats(g)+'</span>'
const stone=(r:Rune)=>art(r)+'<span><b>'+runes[r][0]+'</b>'+runes[r][1]+'</span>'

export function inventory(d:RecordData,full=false){
  const set=outfit(d)
  const stones=d.owned.map(r=>'<button data-go="socket-'+r+'" aria-pressed="'+d.socketed.includes(r)+'">'+stone(r)+'</button>')
  const items=d.bag.map(g=>'<button data-go="equip-'+g.id+'" aria-pressed="'+(d.equipped===g.id)+'">'+item(g)+'</button>')
  return head('行囊與符文',identity(d))+
    '<p class="stats">攻擊 '+set.power+'　·　生命 '+set.maxHp+(d.curse?'　·　血誓生效':'')+'</p>'+armory(d.weapon,set.runes)+
    '<h3>符文　'+d.socketed.length+' / 3</h3>'+
    (full?'<p class="warn">插槽已滿，請先取下一枚符文。</p>':'')+
    (stones.length?'<div class="choices">'+stones.join('')+'</div>':'<p>清除廣場的亡者，取得第一枚符文。</p>')+
    '<h3>隨身信物　'+(items.length?'已佩戴 1 件':'尚未取得')+'</h3>'+
    (items.length?'<div class="choices">'+items.join('')+'</div><p>信物附加的符文不佔插槽，相同效果不疊加。</p>':'')+
    footer(enter)
}
export function loot(d:RecordData,drop:Drop){
  const zone=drop.id.split('-')[0] as Zone
  const equipped=d.bag.find(g=>g.id===d.equipped)
  if(drop.type==='rune'){
    return head('選取一枚符文',names[zone])+
      '<p>'+(d.socketed.length<3?'選定後立即鑲入武器，可隨時在行囊內替換。':'插槽已滿，新符文會放進行囊。')+'</p>'+
      '<div class="choices">'+offer(d,zone).map(r=>action('take-'+r,stone(r),'')).join('')+'</div>'+footer(action('close','稍後再選'))
  }
  const altar=drop.type==='altar',chest=drop.type==='chest'
  const g=gear(d,zone,drop.quality)
  return head(drop.name,names[zone])+(altar?
    '<p class="lead">墓碑上的名字逐一消失。你可以用自己的血填上最後一行。</p><p class="warn">本輪遠征攻擊 +8，生命上限 −45。立誓後無法反悔。</p>':
    (chest?'<p>回復全部生命並補充兩瓶藥水，上限五瓶。</p>':'')+
    '<div class="item">'+item(g)+'</div>'+(g.rune?'<p>'+runes[g.rune][1]+'</p>':'')+
    '<p>目前佩戴　'+(equipped?equipped.name+'<br>'+stats(equipped):'無')+'</p>')+
    footer(action('close','稍後再來')+action('take',altar?'立下血誓':'拾取並佩戴','primary'))
}

export function ritual(){
  return head('沉鐘地窖','守鐘騎士　·　奧斯溫',false)+
    '<div class="story"></div><p class="lead">騎士抓起尼爾冰冷的手，將拇指按進糧冊。<br>「算上墳裡的，還缺三個。你們倒是來得正好。」</p>'+
    '<p>鐘繩升起時，騎士會免疫傷害。靠近攻擊鐘繩可讓他昏迷。<br>若來不及，翻滾或離開紅圈。鐘聲命中會替他回血，並再度響起。</p>'+
    footer(action('close','迎戰奧斯溫','primary'))
}
export function conclusion(d:RecordData){
  const prize=d.bag.find(g=>g.id==='tower')!
  return head('第八聲沒有響起','BLACKPINE　 /　 '+d.cycle,false)+
    '<div class="story end"></div><p class="lead">'+tales.tower+'<br>你將兵牌交還軍需官。雪地裡，領糧的亡者終於停下了腳步。</p>'+
    '<p class="stats">擊殺 '+d.kills+'　·　倒下 '+d.deaths+'　·　符文 '+d.owned.length+' / 8</p>'+
    '<div class="item">'+item(prize)+'</div><p>下一輪保留符文與遺印，重新生成道路與掉寶。'+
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
      ['治療','R 使用一瓶藥水。清除一區會回血並補充一瓶。'],
      ['探索','點地名可沿路前進。點戰利品或靠近按 F 拾取。'],
      ['符文','B 開行囊。試試裂地配火球，或分裂配雷電。'],
      ['遠征','M 查看地圖和手記，Esc 暫停。每次清區與拾取都會自動儲存。']
    ].map(([label,body])=>'<em>'+label+'</em><span>'+body+'</span>').join('')+'</div>'+
    footer(action('close','返回','primary'))
}
