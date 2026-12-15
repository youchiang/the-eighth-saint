import {s,classes,talentPoints,difficulties,available,xpNeed,rewards,fresh,colors,qualities} from './character'
import {weapons,skillName} from './skills'
import {talents,allocate} from './talent'
import {workshop,skillAction} from './workshop'
import {bag,bagAction,escapeName} from './bag'
import {button,img,lines,chap,chapter,Creator,trial,roomHint,areaName,characterSheet,allegiance,diffButtons,escapeText} from './screens'
import {relics,relicAction,shrine} from './relics'
import {codex} from './legends'
import {chapters,townDialogue,choices,factions,endings,objectives} from './story'
import {people,dist} from './map'
import {art} from './assets'
import {World,afflictions} from './world'
import {persistence,save} from './save'
import {sound,setAudio} from './audio.js'
import {aftermath,crypts,takeRing,homeLines,ledgerLines} from './blackpine'
const $=(q:string)=>document.querySelector<HTMLElement>(q)!
const names=['主攻','切換武器','聖光爆發','閃避','生命藥水']
const touch=matchMedia('(pointer:coarse)').matches
const keys=touch?['攻擊','切換','聖光','閃避','藥水']:['左鍵','右鍵','Q','Space','R']
export class Interface{
 panel='';locked=false;creator=new Creator();onFront=true
 proceed:()=>void=()=>{}
 toastID=0
 items:HTMLElement[]=[]
 private quest=''
 constructor(public g:World){
  g.send=(name,arg='')=>{
   if(name==='talk')this.talk(arg)
   if(name==='toast'||name==='clue')this.toast(arg)
   if(name==='refresh')this.refresh()
   if(name==='mid'||name==='end')this.script(name)
   if(name==='death')this.death()
   if(name==='loot'){
    const item=s.bag[0]
    const el=document.createElement('div')
    el.style.color=colors[item.q];el.textContent='＋ '+item.name
    const list=$('#loot');list.append(el);if(list.children.length>4)list.firstChild?.remove()
    setTimeout(()=>el.remove(),3200)
    $('nav [data-do=bag]').classList.add('new')
   }
  }
  this.refresh()
  $('#embers').innerHTML=Array.from({length:48},(_,i)=>`<i style="left:${(i*37%109)-9}%;animation-delay:-${i*19%21}s;animation-duration:${12+i*7%11}s"></i>`).join('')
  this.front()
 }
 front(){
  this.g.clear();this.g.paused=true;this.onFront=true;this.locked=true;this.panel='front'
  $('#overlay').hidden=true;$('#hud').inert=true;$('#hud').hidden=true
  $('#front').hidden=false
  $('#front [data-do="resume"]').hidden=!s.chosen
  $('#front [data-do="new"]').textContent=s.chosen?'建立新角色':'開始遊戲'
  $('#saved-info').textContent=s.chosen?s.playerName+'　·　Lv. '+s.level+'　·　'+(this.g.town?'黑松村外營地':chapter().zone):''
 }
 play(){
  $('#front').hidden=true;this.onFront=false;$('#hud').hidden=false
  this.close()
 }
 toast(message:string){
  const el=$('#toast');el.hidden=false;el.textContent=message;clearTimeout(this.toastID)
  this.toastID=window.setTimeout(()=>el.hidden=true,2300)
 }
 refresh(){
  this.g.refresh();this.quest=''
  $('#options').classList.toggle('silent',!s.audio)
  $('#front-audio').classList.toggle('silent',!s.audio)
  $('#face').classList.toggle('woman',s.female)
  $('#name').textContent=s.playerName
  $('#profile').title=classes[s.profession].name+'　·　屬性點 '+available()
  $('#chapter').textContent=areaName()
  $('h1').textContent=this.g.town?'黑松村外營地':chapter().zone
  $('#quest strong').textContent=chapter().title
  $('#boss strong').textContent=chapter().boss
  $('#tip').hidden=true
  $('#abilities').innerHTML=[s.weapon,s.off,'nova','dash','potion'].map((id,i)=>`<button class="action" aria-label="${names[i]}" data-action="${i}">${img(id)}<b>${keys[i]}</b><em></em>${i===4?'<span></span>':''}</button>`).join('')
  this.items=[...document.querySelectorAll<HTMLElement>('.action em')]
  document.querySelectorAll<HTMLElement>('.action').forEach((el,i)=>{
   el.onpointerenter=ev=>{
    if(ev.pointerType==='touch')return
    const tips=[
     [skillName(s.weapon,s.mods[s.weapon]),weapons[s.weapon].desc+'　按住 J 追擊最近的敵人'],
     ['切換至'+weapons[s.off].name,skillName(s.off,s.mods[s.off])+'　·　右鍵或 E 切換武器'],
     ['聖光爆發','造成 275% 範圍傷害並緩速　·　34 法力'],
     ['閃避','朝移動或游標方向突進，短暫無敵　·　14 法力'],
     ['生命藥水','回復 60% 生命　·　回城補給至 3 瓶']
    ]
    $('#tip').innerHTML=`<b>${tips[i][0]}</b>${tips[i][1]}`;$('#tip').hidden=false
   }
   el.onpointerleave=()=>$('#tip').hidden=true
  })
  this.update()
 }
 update(){
  const g=this.g,p=g.player,boss=g.enemies.find(e=>e.boss&&e.hp>0)
  const set=(key:string,v:number|string)=>{const el=$(key);if(el.textContent!==String(v))el.textContent=String(v)}
  set('#seal-state',g.seal.status())
  set('#lv',s.level);set('#gold',s.gold.toLocaleString('en-US'));set('nav b',talentPoints()||'')
  $('.xp i').style.width=(100*s.xp/xpNeed())+'%'
  set('.life b',Math.ceil(p.hp)+' / '+p.max);set('.mana b',Math.floor(g.mp)+' / 100')
  $('.life i').style.setProperty('--fill',p.hp*100/p.max+'%')
  $('.mana i').style.setProperty('--fill',g.mp+'%')
  set('.action span',s.potions)
  this.items.forEach((el,i)=>{
   const v=i>1&&g.cooldowns[i]>0?g.cooldowns[i].toFixed(1):''
   if(el.textContent!==v)el.textContent=v
  })
  $('#red').style.opacity=String(Math.max(0,p.flash*2.3))
  $('#title').hidden=!!boss||(!g.town&&g.clock>3.6);$('#boss').hidden=!boss
  if(boss)$('#boss i').style.width=boss.hp/boss.max*100+'%'
  $('#chime').hidden=!boss||g.bell.time<=0
  if(g.bell.time>0){
   set('#chime span','攻擊奧斯溫，打斷敲鐘　'+g.bell.time.toFixed(1)+' 秒')
   ;($('#chime progress') as HTMLProgressElement).value=100*(1-g.bell.remaining/g.bell.target)
  }
  const objective=g.town?'穿過村門，前往'+chapter().zone:
   s.stage==='won'?'委託完成':boss?'擊敗'+chapter().boss:g.enemies.length?
   `清剿${chapter().mob}　${s.dead.length} / ${g.count}`:'沿道路向北前進　▲'
  const area=s.depth||s.chapter||s.trial>=0?'第 '+(s.room+1)+' 區':crypts[s.room]
  const side=g.town&&s.ledger===2?'將糧冊交給布蘭特':g.ledger?'調查西北角的糧冊':s.ledger===1&&g.town?'支線　·　少了一個名字':g.town&&s.relics.length===7&&!s.sanctum?'第八聲鐘響　·　開啟聖器選單':''
  const text=objective+(g.town?`<small>${roomHint()}</small>`:'')+(g.town||boss?'':`<small>${area}　·　已擊殺 ${s.kills}${s.depth?'　'+afflictions[g.mod]:''}</small>`)+(side?'<small>◇　'+side+'</small>':'')
  if(this.quest!==text){this.quest=text;$('#quest span').innerHTML=text}
 }
 show(id:string,title:string,content:string,lock=false,sub='第八聖徒',layout='small'){
  const panel=$('#panel'),scroll=id===this.panel?panel.scrollTop:0
  this.g.clear();this.g.paused=true;this.panel=id;this.locked=lock
  $('#hud').inert=true
  $('#overlay').hidden=false;$('#tip').hidden=true;panel.className=layout
  panel.innerHTML=`${lock?'':'<button class="close" data-do="close" aria-label="關閉">×</button>'}<div class="ornament">${sub}</div><h2>${title}</h2><div class="trim"></div>${content}`
  panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollTop=scroll
 }
 close(){
  if(this.onFront){this.front();return}
  this.panel='';this.locked=false;$('#overlay').hidden=true;$('#panel').innerHTML='';$('#hud').inert=false
  this.g.paused=false;this.refresh()
  if(s.stage==='won'&&this.g.ghost<=0)this.victory()
 }
 confirm(txt:string,fn:()=>void){
  this.proceed=fn
  this.show('confirm','確認操作',`<p class="lead">${txt}</p><footer>${button('close','取消')}${button('continue','確定',true)}</footer>`,true)
 }
 create(){
  this.show('select','建立角色',this.creator.draw(),false,'北境傭兵公會','wide')
 }
 character(){
  this.show('class',escapeText(s.playerName),characterSheet(),false,'人物能力　·　'+difficulties[s.difficulty],'wide')
 }
 talk(id:string){
  if(id==='gate'){
   if(s.relics.length===7&&!s.sanctum){
    this.show('gate','第八聲鐘響',`<p class="lead">七件聖器在背囊裡輕輕震動。黑松村的廢墟下，有人在等你。</p><footer>${button('enter:'+s.chapter,'繼續旅程')}${button('trial:7','回到黑松村',true)}</footer>`,false,'鐘樓地窖')
    return
   }
   return this.request(s.chapter)
  }
  if(id==='ledger'){
   this.show('town','少了一個名字',lines(ledgerLines)+'<div class="boon">回城後，把糧冊帶給軍需官布蘭特。</div><footer>'+button('close','收下糧冊',true)+'</footer>',false,'支線　·　舊糧倉','story')
   return
  }
  const smith=id==='smith',priest=id==='priest'
  const title=s.cleared&&id==='daughter'?'瑪塔修女':people[id].title
  const dialogue=smith?(s.ledger===3?aftermath.smith:s.ledger===2?homeLines:townDialogue.smith):s.cleared?aftermath[id]:townDialogue[id]
  const extra=smith&&s.ledger<2?'<p class="lead">少了一個名字　·　前往黑松村第二區，在舊糧倉西北角調查糧冊。</p>':smith&&s.ledger===2?'<p class="lead">'+(s.bag.length>=72?'請先在背包騰出一格。':'獎勵　·　傳奇戒指「無名之證」')+'</p>':''
  if(smith&&!s.ledger){s.ledger=1;save()}
  this.show('town',title,lines(dialogue)+extra+`<footer>${button('close','告別')}${button(smith?'bag':priest?'talent':'quest',smith?'鍛造裝備':priest?'研習天賦':'啟程',true)}${smith&&s.ledger===2?button('ring','交付糧冊',true,s.bag.length>=72):''}</footer>`,false,'黑松村外營地','story')
 }
 request(i:number,depth=0,id=-1){
  if(i>s.cleared||depth&&s.cleared<5)return
  const go=()=>{
   if(depth){this.g.start(i,depth);this.close();this.toast(afflictions[this.g.mod]);return}
   this.script('intro',false,i,id)
  }
  if(!this.g.town&&s.stage!=='won')this.confirm('離開會重置本次副本。已拾取的裝備與解鎖進度將保留。',go)
  else go()
 }
 script(phase:'intro'|'mid'|'end',review=false,i=s.chapter,id=s.trial){
  const c=id>=0?trial(id):chapters[i]
  if(!review&&phase==='intro'&&id===7)sound('eighth')
  const fromMap=this.panel==='map'
  const done=id===7?s.sanctum:id>=0?s.relics.includes(id):i<s.cleared
  const rows=review?[...c.intro,...(done||i===s.chapter&&id===s.trial&&s.stage==='boss'?c.mid:[]),...(done?c.end:[])]:c[phase]
  this.proceed=()=>{
   if(review){if(fromMap)this.book();else this.close();return}
   if(phase==='intro'){
    if(id===-1)this.g.start(i)
    else if(!this.g.startTrial(id))return this.invoke('relic')
   }
   if(phase==='mid')sound('boss')
   if(phase==='end'){this.victory();return}
   this.close()
  }
  const label=id===7?'隱藏篇章':id>=0?'聖器試煉':chap(i)
  const picture=id>=0?img('relic'+(id===7?8:id),'sigil'):img(i?'lore'+i:'tale'+(review||phase==='intro'?0:phase==='mid'?1:2),'banner')
  this.show('story',c.title,picture+lines(rows)+(phase==='mid'&&i===0&&id<0&&!review?'<p class="tiny">奧斯溫拉緊鐘繩時，集中攻擊即可打斷。留意地上的兩次紅圈。</p>':'')+`<footer>${button('continue',review?'返回':phase==='intro'?'進入'+c.zone:phase==='mid'?'挑戰首領':'戰後結算',true)}</footer>`,!review,label+'　·　'+c.zone,'story')
 }
 victory(){
  const c=chapter(),i=s.chapter,normal=s.trial<0&&!s.depth
  // Choices survive a reload on the victory screen. Replaying a chapter cannot farm reputation.
  if(normal&&s.decisions[i]===-1){
   const options=choices[i].map((o,k)=>`<button class="pick" data-do="faction:${k}"><div><b>${o.label}</b><p>${factions[o.faction].name}　聲望 +1</p></div><span>›</span></button>`).join('')
   return this.show('faction','戰後的抉擇',`<p class="lead">這次決定將留在章節紀事中，每章只能選擇一次。</p>${options}`,true,chap(i)+'　·　'+c.title)
  }
  if((normal&&i===4&&s.ending<0)||(s.trial===7&&s.ending!==3)){
   const options=endings.map((e,k)=>(s.trial===7?k===3:k<3)?`<button class="pick" data-do="ending:${k}"><div><b>${e.choice}</b></div><span>›</span></button>`:'').join('')
   return this.show('ending','封印的代價',options,true,c.zone)
  }
  const item=s.prize,collected=item&&s.bag.indexOf(item)!==-1
  const note=normal?choices[i].find(o=>o.faction===s.decisions[i])?.result:''
  const bonus=s.trial===7?'隱藏結局　·　'+endings[3].title:s.trial>=0?'聖器入藏　·　'+relics[s.trial].name+'　'+s.relics.length+' / 7':s.depth?'深度　'+s.depth:'已解鎖　'+rewards[i]
  const replay=s.trial>=0?button('trial:'+s.trial,'再次挑戰'):s.depth?'':button('enter:'+i,'重遊本章')
  this.show('victory',s.trial>=0?'試煉完成':s.depth?'界域征服':'章節完成',`<p class="lead">已擊敗　${c.boss}　·　清剿 ${s.kills} 名敵人</p>
  ${item?`<div class="pick">${img(item.slot)}<div><b style="color:${colors[item.q]}">${escapeName(item)}</b><p>${qualities[item.q]}　·　首領戰利品</p></div>${button(collected?'bag:item-'+s.bag.indexOf(item):'bag','背包')}</div>`:'<p class="lead">背包已滿，首領掉落物已分解為金幣。</p>'}
  <div class="boon">${bonus}</div>
  ${note?`<p class="lead">${note}</p>`:''}
  ${normal&&i===0?`<p class="tiny">${s.ledger===2?'回營交付糧冊，可獲得傳奇戒指。 ':''}按 L 開啟第一聖徒的試煉。</p>`:''}
  <footer>${button('home','回到營地')}${replay}${button('relic','七聖器',s.trial>=0)}${s.trial>=0?'':i===4||s.depth?button('endless','破碎界域',true):button('enter:'+(i+1),'下一章',true)}</footer>`,true,c.zone,'story')
 }
 ending(index:number){
  const e=endings[index]
  this.show('record',e.title,lines(e.lines)+'<footer>'+button('close',s.stage==='won'?'查看獎勵':'返回',true)+'</footer>',false,'終章　·　封印的代價','story')
 }
 death(){
  this.show('death','誓火熄滅',`<p class="lead">死亡沒有帶走你的戰利品。<br>復甦後會回到本區入口並補給藥水。</p><footer>${button('home','回到營地')}${button('revive','復甦',true)}</footer>`,true)
 }
 book(){
  const list=chapters.map((c,i)=>{
   const open=i<=s.cleared,active=!this.g.town&&s.trial<0&&!s.depth&&i===s.chapter&&s.stage!=='won'
   return `<div class="row">${img(i?'lore'+i:'tale0')}<div><b>${chap(i)}　${c.title}</b><p>${open?objectives[i]+'　·　':''}${rewards[i]}</p></div>${open?button('read:'+i,'劇情'):''}${button(active?'close':'enter:'+i,!open?'未解鎖':active?'繼續':i<s.cleared?'重遊':'前往',true,!open)}</div>`
  }).join('')
  this.show('map','章節紀事',list+`<footer>${this.g.town?'':button('home','回營')}${button('allegiance','陣營聲望')}${button('relic','七聖器')}${s.ending>=0?button('record','重溫結局'):''}${s.cleared===5?button('endless','破碎界域　·　深度 '+(s.best+1),true):''}</footer>`,false,'已完成　'+s.cleared+' / 5','wide')
 }
 settings(){
  const switches=([['audio','音樂與音效'],['shake','畫面震動'],['damage','傷害數字'],['quality','高畫質與陰影']] as const)
  this.show('settings','遊戲設定',switches.map(([k,title])=>`<div class="row"><div>${title}</div>${button('toggle:'+k,s[k]?'開啟':'關閉',!!s[k])}</div>`).join('')+
   (this.g.town&&s.chosen?diffButtons(s.difficulty,'difficulty'):'')+
   `<p class="lead">本機自動存檔　·　${persistence}</p><footer>${this.onFront?'':button('front','主選單')+button('help','操作指南')}${button('close',this.onFront?'返回':'繼續遊戲',true)}</footer>`)
 }
 help(){
  this.show('help','操作指南',lines([
   ['委託 714','北境傭兵公會委託你前往黑松村，查明三名衛兵的下落。從營地點選村門或左側任務出發。'],
   ['移動','點地面或按 WASD 移動，滾輪縮放。點人物或靠近後按 F 交談。'],
   ['戰鬥','點敵人追擊，或按住 J 持續追擊並前進。清場後往北走或按 F。觸控可長按下方首格攻擊。'],
   ['閃避','紅圈收滿前按空白鍵閃避，Q 施放聖光爆發，R 喝藥。右鍵或 E 切換主副手。'],
   ['流派','按 K 更換武器和特性。長弓配分裂、雷電可彈射落雷。戰斧配裂地、火球可從裂縫噴出火球。'],
   ['戰利品','按 B 裝備、強化與分解，G 查傳奇圖鑑。72 格滿後優先分解較弱的未強化非傳奇裝備，無空位則將新掉落換成金幣。'],
   ['成長','按 C 分配屬性、P 選天賦、M 查看章節與陣營。營地可調整難度。每章首次通關會獲得主手類型的傳奇武器。'],
   ['聖器','按 L 開啟試煉。第一章開始逐步解鎖七件聖器。集齊後可自訂第八聖印並進入聖徒安息所。'],
   ['存檔','每次擊殺與換裝都會儲存。讀檔重建本區戰鬥，保留已擊殺的小怪進度。主動回營會關閉副本。']
  ])+`<footer>${button('close','返回',true)}</footer>`,false,'第八聖徒','story')
 }
 invoke(key:string){
  const [id,arg]=key.split(':')
  const g=this.g
  switch(id){
   case 'continue':this.proceed();break
   case 'close':this.close();break
   case 'front':this.front();break
   case 'new':{
    const create=()=>{this.creator=new Creator();this.create()}
    if(s.chosen)this.confirm('建立新角色並確認出發後，會取代本機《第八聖徒》的角色及全部收藏。',create)
    else create()
    break
   }
   case 'resume':if(s.chosen)this.play();break
   case 'class':this.character();break
   case 'mode':case 'avatar':case 'choose':this.creator.update(id,arg);this.create();break
   case 'commit':{
    if(this.panel!=='select')return
    const field=$('#player-name') as HTMLInputElement
    if(!field.value.trim()){field.focus();field.placeholder='請輸入傭兵姓名';return}
    const {female,hero,difficulty}=this.creator,c=classes[hero]
    Object.assign(s,fresh(),{female,profession:hero,chosen:true,playerName:field.value.trim().slice(0,12),difficulty,weapon:c.weapon,off:c.off,audio:s.audio,quality:s.quality,damage:s.damage,shake:s.shake})
    g.reset();this.play();break
   }
   case 'faction':{
    if(this.panel!=='faction'||s.decisions[s.chapter]>=0)return
    s.decisions[s.chapter]=choices[s.chapter][+arg].faction
    this.victory();break
   }
   case 'ending':if(this.panel==='ending'){s.ending=+arg;this.ending(+arg)}break
   case 'record':this.ending(s.ending);break
   case 'difficulty':if(g.town){s.difficulty=+arg;this.settings()}break
   case 'allegiance':this.show('allegiance','陣營聲望',allegiance(),false,'維爾海姆','story');break
   case 'trial':this.request(+arg===7?4:relics[+arg].chapter,0,+arg);break
   case 'codex':this.show('codex','傳奇圖鑑',codex(arg),false,'已發現　'+s.seen.length+' / 48','wide');break
   case 'relic':
    if(arg)relicAction(arg)
    this.show('relic','七聖器',shrine(),false,'第八聖徒','wide');break
   case 'add':case 'subtract':
    if(id==='add'&&available()>0)s.points[+arg]++
    if(id==='subtract'&&s.points[+arg]>0)s.points[+arg]--
    this.character();break
   case 'quest':g.town?this.talk('gate'):this.script('intro',true);break
   case 'ring':if(takeRing()){sound('level');this.invoke('bag:item-0')}break
   case 'home':{
    const home=()=>{g.home();this.close()}
    if(s.stage==='won'||this.panel==='death')home()
    else this.confirm('回城將重置本次副本，裝備與角色成長會保留。',home)
    break
   }
   case 'revive':s.potions=Math.max(3,s.potions);g.reset();save();this.close();break
   case 'enter':this.request(+arg);break
   case 'endless':this.request(s.best%5,s.best+1);break
   case 'read':this.script('intro',true,+arg,-1);break
   case 'map':this.book();break
   case 'bag':
    if(this.panel!=='bag')bagAction('cancel')
    if(arg)bagAction(arg)
    $('nav [data-do=bag]').classList.remove('new')
    this.show('bag','背包與鍛造',bag(),false,'金幣　'+s.gold,'wide');break
   case 'skill':
    if(arg)skillAction(arg)
    this.show('skill','技能配置',workshop(),false,'主手　·　'+weapons[s.weapon].name,'wide');break
   case 'node':
    if(allocate(s.nodes,+arg,talentPoints()))sound('magic')
    this.invoke('talent');return
   case 'talent':
    this.show('talent','天賦星圖',talents(s.nodes,talentPoints()),false,'等級　'+s.level,'wide');break
   case 'help':this.help();break
   case 'settings':this.settings();break
   case 'audio':s.audio=!s.audio;setAudio(s.audio);this.toast(s.audio?'已開啟音效':'已靜音');break
   case 'toggle':
    if(arg==='quality')s.quality=1-s.quality
    if(arg==='audio'||arg==='damage'||arg==='shake')s[arg]=!s[arg]
    setAudio(s.audio);this.settings();break
  }
  this.refresh()
  if(this.g.town)this.g.player.hp=this.g.stats.hp
  save()
 }
 interact(){
  const g=this.g
  if(!g.town){
   if(!g.enemies.length&&g.ledger)g.issue({kind:'talk',key:'ledger'})
   else if(!g.enemies.length)g.issue({kind:'move',point:{...g.goal}})
   else g.issue({kind:'action',slot:0})
  }else{
   const id=Object.keys(people).sort((a,b)=>dist(g.player,people[a])-dist(g.player,people[b])).find(k=>dist(g.player,people[k])<2.4)
   if(id)this.talk(id);else g.issue({kind:'talk',key:'gate'})
  }
 }
}
