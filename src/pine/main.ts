import {loadActors} from '../actors'
import {setAudio,sound} from '../audio.js'
import {Run,tales,type GameEvent} from './run'
import {View} from './view'
import {Controls} from './controls'
import {Hud,el} from './hud'
import {drawAtlas} from './atlas'
import {names} from './floor'
import {createRecord,readRecord,saveRecord,nextCycle,runes,stones,weapons,type RecordData} from './rewards'
import type {Drop,Effect,Rune,Weapon,Zone} from './contract'
import * as pages from './pages'

const stage=el<HTMLCanvasElement>('#stage'),world=el('#world'),lobby=el('#lobby')
const modal=el('#modal'),panel=el('#panel'),wait=el('#wait')
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
let run:Run,view:View,hud:Hud
let active=false,audio=true,saved=true,female=true,weapon:Weapon='sword'
let pickup:Drop|undefined
let lastTime=0,lag=0,ringing=false
let savedData=readRecord()
const enabled=()=>active&&modal.hidden&&wait.hidden
const controls=new Controls(stage,el('#stick'),()=>run,(x,y)=>view.unproject(x,y),enabled,d=>{
  pickup=d
  show('loot',pages.loot(run.data,d))
})

function home(){
  active=false
  controls.clear()
  modal.hidden=world.hidden=true
  lobby.hidden=false
  savedData=readRecord()
  const save=savedData
  const main=save?pages.action('resume',save.cleared.includes('tower')?'查看結局':'繼續遠征','primary'):
    pages.action('new','進入黑松村','primary')
  el('#start').innerHTML=main+(save?'<small>'+pages.identity(save)+'　·　'+names[save.checkpoint]+'</small>'+
    pages.action('new','新的遠征','link'):'')
  lobby.classList.toggle('saved',!!save)
}
function show(id:string,body:string){
  const scroll=modal.dataset.page===id&&!modal.hidden?panel.scrollTop:0
  controls.clear()
  modal.dataset.page=id
  modal.hidden=false
  panel.innerHTML=body
  panel.scrollTop=scroll
  panel.tabIndex=-1
  panel.focus({preventScroll:true})
  lobby.inert=world.inert=true
}
function dismiss(){
  if(!modal.hidden&&['fallen','won'].includes(modal.dataset.page!))return
  modal.hidden=true
  lobby.inert=world.inert=false
  lastTime=performance.now()
}
function pause(){
  if(active)show('pause',pages.pause(run.data,audio,view.reduced,saved))
}
function recruit(){show('recruit',pages.recruit(female,weapon,!!savedData))}
function bag(full=false){show('bag',pages.inventory(run.data,full))}
function map(){
  show('map',pages.atlas(run.data))
  drawAtlas(el('#chart'),run.floor,run.fight.player,run.data.cleared,run.drops,run.fight.enemies,true)
}

function changed(event:GameEvent,detail?:string){
  switch(event){
    case 'storage': saved=false;hud.toast('無法寫入瀏覽器，離開前請留意進度。');break
    case 'entry':
      hud.refresh()
      hud.toast('')
      if(run.active)sound(detail==='tower'?'boss':'rope')
      if(detail==='tower')show('ritual',pages.ritual())
      break
    case 'wave': hud.toast('更多亡者正在靠近',1.1);break
    case 'clear':
      sound('level')
      hud.refresh()
      hud.toast(tales[detail as Zone],6)
      break
    case 'take':
      sound('loot')
      hud.refresh()
      hud.toast('已取得　'+(stones.includes(detail as Rune)?runes[detail as Rune][0]:detail),2)
      break
    case 'full': bag(true);break
    case 'dead': sound('death');show('fallen',pages.fallen(run.data));break
    case 'victory': sound('win');show('won',pages.conclusion(run.data));break
  }
}

function effect(e:Effect){
  view.effect(e)
  switch(e.type){
    case 'hit': sound(e.target===0?'hurt':'hit');break
    case 'heal': if((e.amount||0)>20)sound(e.target?'toll':'potion');break
    case 'burst': sound(e.target?'snap':e.element==='fire'?'fire':'nova');break
    case 'stagger': if((e.duration??0)>1)hud.toast('鐘繩已斷　趁現在追擊',1.8);break
    case 'perfect': sound('snap');break
    case 'death': if(e.target)sound('coin');break
    case 'impact': break
    default:
      sound(({slash:'swing',arrow:'arrow',roll:'dash',arc:'zap',charge:'dash',crack:'crack',bell:'eighth',bolt:'magic'})[e.type])
  }
}
async function start(data:RecordData){
  if(!wait.hidden)return
  wait.hidden=false
  modal.hidden=true
  active=false
  lobby.inert=world.inert=false
  controls.clear()
  try{
    await loadActors()
    view??=new View(stage,el('#overlay'))
    run=new Run(data)
    view.begin(run)
    hud=new Hud(run,view)
    run.onChange=changed
    run.onEffect=effect
    ringing=false
    lobby.hidden=true
    world.hidden=false
    view.draw()
    hud.draw(false)
    // Commit only after a successful first frame. A failed model download must
    // not overwrite a previous expedition the player could still resume.
    saved=saveRecord(data)
    hud.toast(saved?tales[run.room.id]:'瀏覽器禁止儲存，離開後進度將遺失。',6)
    active=true
    if(data.cleared.includes('tower'))show('won',pages.conclusion(data))
    sound('toll')
    lag=0
    lastTime=performance.now()
  }catch(error){
    console.error(error)
    home()
    show('error','<h2>場景載入失敗</h2><p>請確認網路連線與瀏覽器的 WebGL 2 支援，再重新載入頁面。原存檔已保留。</p>'+pages.action('reload','重新載入','primary'))
  }finally{
    wait.hidden=true
  }
}

function go(id:string){
  const [key,value]=id.split('-')
  if(key==='audio'){
    audio=!audio
    document.body.classList.toggle('muted',!audio)
    el('[data-go="audio"]').setAttribute('aria-pressed',String(audio))
    if(active)pause()
  }
  setAudio(audio)
  sound('click')
  switch(key){
    case 'screen':
      (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>{})
      break
    case 'close':dismiss();break
    case 'home':lobby.inert=world.inert=false;home();break
    case 'reload':location.reload();break
    case 'help':show('help',pages.guide());break
    case 'new':recruit();break
    case 'hero':female=!!Number(value);recruit();break
    case 'begin':void start(createRecord(seed(),female,weapon));break
    case 'resume':if(savedData)void start(savedData);break
    case 'cycle':void start(nextCycle(run.data,seed()));break
    case 'retry':
      run.retry()
      view.reset()
      hud=new Hud(run,view)
      ringing=false
      modal.dataset.page='retry'
      dismiss()
      break
    case 'map':map();break
    case 'pause':pause();break
    case 'motion':view.reduced=!view.reduced;pause();break
    case 'bag':bag();break
    case 'arm':
      if(!weapons.includes(value as Weapon))break
      if(active){run.switchWeapon(value as Weapon);hud.refresh();bag()}
      else {weapon=value as Weapon;recruit()}
      break
    case 'socket':{
      const r=value as Rune
      if(run.data.socketed.length>=3&&!run.data.socketed.includes(r)){bag(true);break}
      run.toggleRune(r);hud.refresh();bag()
      break
    }
    case 'equip':run.equipGear(value);hud.refresh();bag();break
    case 'walk':controls.travel(value as Zone);break
    case 'drop':{
      const drop=run.drops.find(d=>d.id===id.slice(5))
      if(drop)controls.collect(drop)
      break
    }
    case 'take':
      if(pickup)run.take(pickup.id,value as Rune|undefined)
      pickup=undefined
      dismiss()
      break
  }
}
document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||!wait.hidden)return
  const btn=e.target.closest<HTMLElement>('[data-go]')
  if(btn)go(btn.dataset.go!)
  else if(e.target===modal)dismiss()
})
window.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||!wait.hidden)return
  const key=e.code
  if(!modal.hidden){
    if(key==='Escape'||(key==='KeyB'&&modal.dataset.page==='bag')||(key==='KeyM'&&modal.dataset.page==='map'))dismiss()
    return
  }
  if(!active)return
  if(key==='Escape')pause()
  if(key==='KeyB')bag()
  if(key==='KeyM')map()
  if(key==='KeyF'){
    const d=run.nearest()
    if(d)controls.collect(d)
  }
})
function suspend(){if(enabled())pause()}
window.addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
window.addEventListener('resize',()=>{
  if(!modal.hidden&&modal.dataset.page==='map')map()
})

function frame(now:number){
  requestAnimationFrame(frame)
  if(!enabled())return
  // Run all hit windows, movement and cooldowns on one clock. Bound catch-up on
  // a slow frame so that resuming a hidden tab cannot simulate a whole fight.
  lag+=Math.max(0,Math.min(.15,(now-lastTime)/1000))
  lastTime=now
  while(lag>=1/60&&enabled()){
    const input=controls.read()
    if(enabled())run.step(input)
    lag-=1/60
  }
  const bell=run.fight.bellTime>0
  if(!ringing&&bell){sound('rope');hud.toast('鐘聲命中會吸血，騎士將再次敲鐘。',3)}
  ringing=bell
  view.draw(controls.destination)
  hud.draw(controls.walking)
}
el('#snow').innerHTML=Array.from({length:52},(_,i)=>'<i style="left:'+Math.random()*104+'%;animation-delay:-'+Math.random()*24+'s;animation-duration:'+(8+i%15)+'s"></i>').join('')
if(!document.fullscreenEnabled)el('[data-go="screen"]').hidden=true
home()
requestAnimationFrame(frame)
