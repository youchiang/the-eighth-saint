import type {Drop,Input,Point,Unit,Zone} from './contract'
import type {Run} from './run'
import {inside} from './floor'
import {ahead,angle,bodySize,distance,reach} from './strikeSpace'

const actions=['attack','skill','roll','potion'] as const
type Action=typeof actions[number]
const keyActions:Partial<Record<string,Action>>={KeyJ:'attack',KeyQ:'skill',Space:'roll',KeyR:'potion'}
const directions=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']
type Aim={id:number;clientX:number;clientY:number;target?:Unit}

// The same clearance as normal movement is required even when cutting a corner.
// Starting halfway down a different road may first require returning to its bend.
function pathTo(run:Run,goal:Point){
  const {player,canStand}=run.fight
  const margin=bodySize(player)
  if(!canStand(goal,margin)){
    const heading=angle(player,goal)
    return [ahead(player,heading,reach(canStand,player,heading,distance(player,goal),margin))]
  }
  const bends=new Set<Point>([run.room,...run.routes.map(route=>route.path[1])])
  // A hero may be standing on the threshold before the room locks. Keep a
  // retreat along the ledge available without triggering that encounter.
  const threshold=run.floor.rooms.find(r=>r!==run.room&&inside(r,player,margin)&&!inside(r,goal))
  if(threshold){
    const {x,z,w,h}=threshold
    for(const sx of [-1,1])for(const sz of [-1,1])
      bends.add({x:x+sx*(w/2-.65),z:z+sz*(h/2-.65)})
    const approach=run.routes.find(r=>r.to===threshold.id)?.path[1]
    if(approach){
      const dx=approach.x-x,dz=approach.z-z
      const t=Math.min((w/2-.65)/Math.abs(dx),(h/2-.65)/Math.abs(dz))
      bends.add({x:x+t*dx,z:z+t*dz})
    }
  }
  const pass=(p:Point,m:number)=>canStand(p,m)&&!(threshold&&inside(threshold,p,1))
  const straight=(a:Point,b:Point)=>reach(pass,a,angle(a,b),distance(a,b),margin)
  const queue=[{at:player as Point,path:[] as Point[]}]
  for(const {at,path} of queue){
    if(straight(at,goal)>=distance(at,goal)-1e-6)return [...path,goal]
    for(const bend of bends){
      if(straight(at,bend)<distance(at,bend)-1e-6)continue
      bends.delete(bend)
      queue.push({at:bend,path:[...path,bend]})
    }
  }
  return []
}

export class Controls {
  private keys=new Set<string>()
  private pulses=new Set<Action>()
  private attacks=new Set<number>()
  private aim?:Aim
  private joystick?:number
  private axis={x:0,z:0}
  private thumb:HTMLElement
  private path:Point[]=[]
  private from?:Zone
  private loot?:Drop

  // One instance survives retries and new games. Always obtain live simulation
  // objects through getRun rather than binding events to one specific character.
  constructor(canvas:HTMLCanvasElement,stick:HTMLElement,private getRun:()=>Run,
              private unproject:(clientX:number,clientY:number)=>Point,
              private enabled:()=>boolean,private interact:(d:Drop)=>void){
    this.thumb=stick.querySelector('span')!
    window.addEventListener('keydown',e=>{
      if(!this.enabled()||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
      const action=keyActions[e.code]
      if(!action&&!directions.includes(e.code))return
      e.preventDefault()
      if(e.repeat)return
      this.keys.add(e.code)
      if(action)this.pulses.add(action)
      else this.stop()
    })
    window.addEventListener('keyup',e=>this.keys.delete(e.code))

    document.addEventListener('pointerdown',e=>{
      if(!this.enabled()||e.button!==0||!(e.target instanceof Element))return
      const action=e.target.closest<HTMLElement>('[data-action]')?.dataset.action as Action
      if(!actions.includes(action))return
      e.preventDefault()
      this.pulses.add(action)
      if(action==='attack')this.attacks.add(e.pointerId)
    })
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('pointerdown',e=>{
      if(!this.enabled()||(e.button!==0&&e.button!==2))return
      e.preventDefault()
      const {clientX,clientY,pointerId:id}=e
      const point=this.unproject(clientX,clientY)
      const target=this.pick(point,e.pointerType==='touch')
      if(e.button===0&&!target){
        this.walk(point)
        return
      }
      canvas.setPointerCapture(id)
      this.stop()
      this.aim={id,clientX,clientY,target}
      this.pulses.add('attack')
      this.attacks.add(id)
    })
    canvas.addEventListener('pointermove',e=>{
      const aim=this.aim
      if(!aim||aim.id!==e.pointerId||!this.attacks.has(aim.id))return
      if(aim.target&&Math.hypot(e.clientX-aim.clientX,e.clientY-aim.clientY)<10)return
      aim.clientX=e.clientX
      aim.clientY=e.clientY
      aim.target=this.pick(this.unproject(e.clientX,e.clientY),e.pointerType==='touch')
    })
    stick.addEventListener('pointerdown',e=>{
      if(!this.enabled()||this.joystick!==undefined)return
      e.preventDefault()
      stick.setPointerCapture(e.pointerId)
      this.joystick=e.pointerId
      this.stop()
      this.steer(stick,e)
    })
    stick.addEventListener('pointermove',e=>{
      if(e.pointerId===this.joystick)this.steer(stick,e)
    })
    const release=(e:PointerEvent)=>{
      this.attacks.delete(e.pointerId)
      if(this.joystick===e.pointerId)this.center()
    }
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
  }

  private steer(stick:HTMLElement,e:PointerEvent){
    const box=stick.getBoundingClientRect(),radius=box.width*.32
    const dx=e.clientX-box.left-box.width/2,dz=e.clientY-box.top-box.height/2
    const length=Math.hypot(dx,dz)
    const scale=length<radius*.12?0:1/Math.max(radius,length)
    this.axis={x:dx*scale,z:dz*scale}
    this.thumb.style.translate=this.axis.x*radius+'px '+this.axis.z*radius+'px'
  }
  private center(){
    this.joystick=undefined
    this.axis={x:0,z:0}
    this.thumb.style.translate=''
  }

  private pick(point:Point,touch:boolean){
    let best:Unit|undefined,score=Infinity
    for(const u of this.getRun().fight.enemies){
      // Ground projection places a click on a character's head north of its feet.
      const height=u.kind==='ghoul'?.95:u.kind==='boss'?2.7:u.kind==='rope'?2.1:1.65
      const dx=point.x-u.x,dz=point.z-u.z
      const d=Math.hypot(dx,Math.max(0,dz,-height-dz))
      if(d>bodySize(u)+(touch?.43:.16))continue
      const rank=d+Math.abs(dz+height/2)*.2
      if(rank<score){best=u;score=rank}
    }
    return best
  }
  private stop(){
    this.path=[]
    this.loot=undefined
    this.from=undefined
  }
  private walk(goal:Point,loot?:Drop){
    const run=this.getRun()
    this.from=run.room.id
    this.path=pathTo(run,goal)
    this.loot=loot
  }
  travel(to:Zone){
    const route=this.getRun().routes.find(r=>r.to===to)
    if(route)this.walk(route.path[route.path.length-1])
  }
  collect(d:Drop){
    const run=this.getRun()
    if(run.active||!run.drops.includes(d))return
    if(run.inReach(d)){this.stop();this.interact(d)}
    else this.walk(d,d)
  }
  get walking(){return this.path.length>0}
  get destination():Point|undefined{return this.path[0]}
  clear(){
    this.keys.clear()
    this.attacks.clear()
    this.pulses.clear()
    this.aim=undefined
    this.center()
    this.stop()
  }

  private movement(){
    const down=(key:string,arrow:string)=>Number(this.keys.has(key)||this.keys.has(arrow))
    const x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    const z=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')
    if(x||z||this.joystick!==undefined){
      this.stop()
      return this.joystick===undefined?{x,z}:this.axis
    }
    const run=this.getRun(),p=run.fight.player
    if(this.from!==undefined&&this.from!==run.room.id)this.stop()
    if(this.loot&&run.inReach(this.loot)){
      const item=this.loot
      this.stop()
      this.interact(item)
    }
    while(this.destination&&distance(p,this.destination)<.13)this.path.shift()
    const dest=this.destination
    if(!dest)return {x:0,z:0}
    const length=distance(p,dest)
    return {x:(dest.x-p.x)/length,z:(dest.z-p.z)/length}
  }
  read():Input{
    const move=this.movement()
    // Preserve taps that ended before the first simulation tick following them.
    const pointer=this.aim
    const aim=pointer&&(!pointer.target||pointer.target.hp>0)
      ?pointer.target??this.unproject(pointer.clientX,pointer.clientY):null
    if(pointer&&!this.attacks.has(pointer.id))this.aim=undefined
    const input={move,aim,attack:this.keys.has('KeyJ')||this.attacks.size>0||this.pulses.has('attack'),
      skill:this.pulses.has('skill'),roll:this.pulses.has('roll'),potion:this.pulses.has('potion')}
    if(input.roll)this.stop()
    this.pulses.clear()
    return input
  }
}
