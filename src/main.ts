import {s} from './character'
import {restore,save} from './save'
import {loadActors} from './actors'
import {View} from './view'
import {World} from './world'
import {Interface} from './ui'
import {clamp} from './map'
import {setAudio,sound} from './audio.js'
const board=document.querySelector<HTMLCanvasElement>('#world')!
const load=document.querySelector<HTMLElement>('#loading')!
function controls(g:World,view:View,ui:Interface){
 const act=(slot:number)=>g.issue({kind:'action',slot})
 const audio=()=>{if(s.audio)setAudio(true)}
 document.addEventListener('pointerdown',audio,true)
 document.addEventListener('click',ev=>{
  const btn=(ev.target as Element).closest('button')
  if(!btn){if((ev.target as Element).id==='overlay'&&!ui.locked)ui.close();return}
  if(btn.dataset.do){sound('click');ui.invoke(btn.dataset.do)}
  if(btn.dataset.action!=null)act(+btn.dataset.action)
 })
 let attackPointer:number|undefined
 document.querySelector<HTMLElement>('#abilities')!.onpointerdown=ev=>{
  if((ev.target as Element).closest('[data-action="0"]')){
   g.input.hold=true;attackPointer=ev.pointerId
  }
 }
 board.oncontextmenu=e=>e.preventDefault()
 board.onpointerdown=ev=>{
  if(g.paused||g.over)return
  if(ev.button===2){act(1);return}
  const id=view.pick(ev.clientX,ev.clientY,g)
  const point=view.position(ev.clientX,ev.clientY)
  g.issue({kind:'aim',point})
  if(id&&(g.town||id==='ledger'))g.issue({kind:'talk',key:id})
  else if(id==='exit')g.issue({kind:'move',point:{...g.goal}})
  else if(id)g.issue({kind:'target',id:+id})
  else if(ev.shiftKey)g.attack(Math.atan2(point.z-g.player.z,point.x-g.player.x))
  else g.issue({kind:'move',point})
  board.setPointerCapture(ev.pointerId)
 }
 board.onpointermove=ev=>{
  if(g.paused)return
  const point=view.position(ev.clientX,ev.clientY)
  g.issue({kind:'aim',point})
  board.style.cursor=view.pick(ev.clientX,ev.clientY,g)?'pointer':'crosshair'
  if(ev.buttons===1&&g.input.walk&&!g.input.talk)g.issue({kind:'move',point})
 }
 for(const k of ['pointerup','pointercancel'] as const)window.addEventListener(k,e=>{
  if(e.pointerId===attackPointer){g.input.hold=false;attackPointer=undefined}
 })
 board.onwheel=e=>{e.preventDefault();view.zoom=clamp(view.zoom+e.deltaY*.00085,.7,1.32)}
 const held=new Set<string>()
 addEventListener('keyup',e=>{g.input.keys.delete(e.code);held.delete(e.code)})
 window.addEventListener('keydown',ev=>{
  if(ev.metaKey||ev.ctrlKey||ev.altKey)return
  if(ev.isComposing)return
  const k=ev.code;audio()
  if(ev.target instanceof HTMLInputElement){
   if(k==='Enter'){ev.preventDefault();ui.invoke('commit')}
   if(k==='Escape')ui.close()
   return
  }
  if(ui.panel==='front'){
   if(k==='Enter'&&!ev.repeat&&!(ev.target instanceof HTMLButtonElement))ui.invoke(s.chosen?'resume':'new')
   return
  }
  if(k==='Space'||k.startsWith('Arrow'))ev.preventDefault()
  if(!g.paused&&(['KeyJ','KeyW','KeyA','KeyS','KeyD'].includes(k)||k.startsWith('Arrow')))held.add(k)
  if(ev.repeat)return
  const panel:Record<string,string>={KeyB:'bag',KeyI:'bag',KeyK:'skill',KeyH:'help',KeyM:'map',KeyP:'talent',KeyC:'class',KeyL:'relic',KeyG:'codex'}
  if(g.paused){
   if(ui.panel==='story'&&['Space','Escape','Enter'].includes(k)){ev.preventDefault();ui.invoke('continue');return}
   if(k==='Escape'&&(!ui.locked||ui.panel==='confirm'))ui.close()
   else if(panel[k]&&!ui.locked&&!ui.onFront){if(panel[k]===ui.panel)ui.close();else ui.invoke(panel[k])}
   return
  }
  if(g.over)return
  if(panel[k])return ui.invoke(panel[k])
  if(k==='Escape')return ui.invoke('settings')
  if(k==='KeyF')return ui.interact()
  const slots:Record<string,number>={KeyE:1,KeyQ:2,Space:3,KeyR:4}
  if(k in slots)act(slots[k])
  g.input.keys.add(k)
 })
 window.addEventListener('blur',()=>{held.clear();g.clear()})
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){held.clear();g.clear();save();if(!g.town&&!g.paused&&!g.over)ui.invoke('settings')}
 })
 return held
}
async function start(){
 await Promise.all([restore(),loadActors()])
 const view=new View(board,document.querySelector('#labels')!,document.querySelector('#map')!)
 const g=new World(view.scene)
 const ui=new Interface(g)
 const held=controls(g,view,ui)
 const render=(dt:number)=>{view.draw(g,dt);ui.update()}
 // Avoid rebuilding the town behind a fully opaque title screen.
 if(!ui.onFront)render(.01)
 let last=performance.now(),redraw=false
 window.addEventListener('resize',()=>redraw=true)
 function frame(now:number){
  const dt=Math.min(.1,Math.max(0,(now-last)*.001))
  last=now
  if(!ui.onFront&&!document.hidden&&(!g.paused||redraw)){
   // Bound each movement step, even on slower devices, to keep hits and room transitions reliable.
   const steps=Math.max(1,Math.ceil(dt/.025))
   if(!g.paused)for(const key of held)g.input.keys.add(key)
   for(let i=0;i<steps;i++)g.step(dt/steps)
   render(dt);redraw=false
  }
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
 load.hidden=true
}
start().catch(error=>{
 console.error(error)
 load.classList.add('error')
 load.querySelector('p')!.textContent='無法載入遊戲。請使用支援 WebGL 2 的瀏覽器，並啟用硬體加速。'
})
