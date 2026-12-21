import * as T from 'three'
import {Backdrop} from '../backdrop'
import type {Effect,Element,Monster,Point} from './contract'
import {Figures} from './figures'
import {Landscape} from './landscape'
import type {Run} from './run'

const tilt=48*Math.PI/180, sin=Math.sin(tilt), cos=Math.cos(tilt)
const height:Record<Monster,number>={ghoul:1.35,mage:2.52,skeleton:2.23,warden:2.97,boss:3.95,rope:2.68}
const ink:Record<Element,string>={
  steel:'#fff0d1',gold:'#ffdb85',blood:'#ffada4',fire:'#ffb171',
  frost:'#a3f6ff',lightning:'#b2ccff',dark:'#ff7466'
}
type NumberMark=Point & {time:number;target:number;amount:number;label?:string;color:string;heal:boolean;y:number}
const {min,max}=Math

function softwareWebGL(){
  const probe=document.createElement('canvas').getContext('webgl2')
  const info=probe?.getExtension('WEBGL_debug_renderer_info')
  const detected=!!info&&/swiftshader|llvmpipe|software/i.test(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL))
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  return detected
}

export class View {
  reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly low:boolean
  private readonly renderer:T.WebGLRenderer
  private readonly canvas2d:CanvasRenderingContext2D
  private readonly camera=new T.OrthographicCamera(-1,1,1,-1,.2,75)
  private readonly cache?:Backdrop
  private scene!:T.Scene
  private land!:Landscape
  private figures!:Figures
  private run!:Run
  private w=0
  private h=0
  private density=1
  private scale=1
  private focus={x:0,z:0}
  private ahead={x:0,z:0}
  private previous=0
  private hurt=-1
  private marks:NumberMark[]=[]

  constructor(canvas:HTMLCanvasElement,overlay:HTMLCanvasElement){
    const software=softwareWebGL()
    this.low=software||matchMedia('(pointer: coarse)').matches
    this.renderer=new T.WebGLRenderer({canvas,antialias:!this.low,powerPreference:'high-performance'})
    this.renderer.shadowMap.enabled=!this.low
    this.renderer.shadowMap.type=T.PCFShadowMap
    if(software){
      // Reuse the static colour and depth between camera translations on CPU WebGL.
      this.cache=new Backdrop()
      T.DefaultLoadingManager.onLoad=()=>this.cache?.invalidate()
      canvas.addEventListener('webglcontextrestored',()=>this.cache?.invalidate())
    }
    this.canvas2d=overlay.getContext('2d')!
    this.camera.rotation.x=-tilt
    this.resize()
  }

  begin(run:Run){
    this.land?.dispose()
    this.figures?.dispose()
    this.run=run
    this.scene=new T.Scene()
    this.scene.background=new T.Color(0x111820)
    this.scene.fog=new T.Fog(0x414e5b,34,57)
    this.land=new Landscape(this.scene,run.floor,this.low)
    this.figures=new Figures(this.scene,this.low)
    this.reset()
  }

  reset(){
    this.cache?.invalidate()
    this.figures.reset()
    this.hurt=-1
    this.marks.length=0
    this.previous=this.run.fight.time
    this.ahead={x:0,z:this.lead()}
    this.frame()
  }

  private resize(){
    const w=this.w=max(1,innerWidth), h=this.h=max(1,innerHeight)
    this.density=devicePixelRatio
    const pixels=this.cache?415000:this.low?1080000:2960000
    this.renderer.setPixelRatio(min(this.density,2,Math.sqrt(pixels/(w*h))))
    this.renderer.setSize(w,h,false)
    const c=this.canvas2d
    const dpi=min(this.density,2)
    c.canvas.width=Math.round(w*dpi)
    c.canvas.height=Math.round(h*dpi)
    c.setTransform(dpi,0,0,dpi,0,0)
    c.textAlign='center'
    c.lineJoin='round'
    this.scale=max(w/40,h/27,min(h/14.8,w/14.4))
    const right=w/(this.scale*2), top=h/(this.scale*2)
    Object.assign(this.camera,{right,top,left:-right,bottom:-top})
    this.camera.updateProjectionMatrix()
    this.cache?.invalidate()
  }

  // The floor is horizontal and the camera is orthographic. Use the same
  // transform for picking, the terrain cache and all screen-space overlays.
  project=(p:Point,y=0)=>({
    x:this.w/2+this.scale*(p.x-this.focus.x),
    y:this.h/2+this.scale*((p.z-this.focus.z)*sin-y*cos)
  })
  unproject=(x:number,y:number):Point=>({
    x:this.focus.x+(x-this.w/2)/this.scale,
    z:this.focus.z+(y-this.h/2)/(this.scale*sin)
  })

  private lead(){
    if(this.run.room.id!=='gate')return -1.55
    // Frame the bell over the opening gate until the player approaches it.
    const roomToPan=min(1,max(0,(this.h-500)/200))
    return -1.55-roomToPan*min(2.36,max(0,this.run.fight.player.z-this.run.room.z+1.36))
  }

  private frame(){
    const f=this.run.fight,p=f.player
    let dx=0,dz=0,total=0
    for(const e of f.enemies){
      const weight=e.kind==='rope'?3:1
      dx+=(e.x-p.x)*weight
      dz+=(e.z-p.z)*weight
      total+=weight
    }
    // Pan a little into a fight without lagging behind the player's dodge.
    const blend=1-Math.exp(-5*max(0,f.time-this.previous))
    const bound=(value:number)=>min(2.8,max(-2.8,value*.39/total))
    this.ahead.x+=((total?bound(dx):0)-this.ahead.x)*blend
    this.ahead.z+=((total?bound(dz)-.68:this.lead())-this.ahead.z)*blend
    this.previous=f.time
    const t=f.time-this.hurt
    const shake=this.reduced?0:max(0,1-t/.16)**2*min(.106,4/this.scale)
    const x=this.focus.x=p.x+this.ahead.x+shake*Math.cos(t*130)
    const z=this.focus.z=p.z+this.ahead.z+shake*Math.sin(t*93)
    this.camera.position.set(x,36*sin,z+36*cos)
    this.camera.updateMatrixWorld()
  }

  effect(e:Effect){
    this.figures.effect(e)
    const f=this.run.fight
    if(e.type==='hit'&&e.target===0)this.hurt=f.time
    const foe=f.enemies.find(u=>u.id===e.target)
    const label=e.text??(e.type==='stagger'&&foe?.kind==='boss'?'破綻':undefined)
    if(!e.amount&&!label)return
    const target=e.target??0,heal=e.type==='heal'
    // A single skill can release several damage types on the same tick.
    // Combine these at source so one target doesn't produce a wall of text.
    if(!label){
      const recent=this.marks.find(m=>m.target===target&&!m.label&&m.heal===heal&&f.time-m.time<.12)
      if(recent){recent.amount+=e.amount??0;return}
    }
    this.marks.push({x:e.x,z:e.z,y:foe?height[foe.kind]:2.36,
      time:f.time,target,heal,amount:e.amount??0,label,
      color:heal?'#9ceab0':ink[e.element]})
  }

  private numbers(){
    const c=this.canvas2d,time=this.run.fight.time
    this.marks=this.marks.filter(m=>{
      const age=(time-m.time)/(m.label?.96:.72)
      if(age>=1)return false
      const p=this.project(m,m.y)
      const size=(m.label||!m.target||m.amount>100?19:16)*min(1.3,max(.85,this.h/820))
      c.font='bold '+Math.round(size)+'px Georgia, serif'
      const value=m.label??((m.heal?'+':m.target?'':'−')+Math.round(m.amount))
      const x=p.x+(m.heal?15:0)
      const y=p.y-(m.label?26:10)-size*(this.reduced?.6:3.1*Math.sqrt(age))
      c.globalAlpha=min(1,(1-age)*3.1)
      c.strokeStyle='#130d0a'
      c.lineWidth=3
      c.strokeText(value,x,y)
      c.fillStyle=m.color
      c.fillText(value,x,y)
      return true
    })
    c.globalAlpha=1
  }

  private health(){
    const c=this.canvas2d
    for(const u of this.run.fight.enemies){
      const rope=u.kind==='rope',boss=u.kind==='boss',elite=u.kind==='warden'
      const head=this.project(u,height[u.kind])
      const width=Math.round(min(55,max(30,this.scale*.98))*(boss?1.8:elite||rope?1.35:1))
      const bar=elite||rope||boss?5:3
      const x=Math.round(head.x-width/2),y=Math.round(head.y)
      if(!rope&&(x+width<0||x>this.w||y>this.h||y<0))continue
      c.fillStyle=rope?'#c08c45':elite||boss?'#ac865a':'#7b6760'
      c.fillRect(x-2,y-2,width+4,bar+4)
      c.fillStyle='#190d0d'
      c.fillRect(x-1,y-1,width+2,bar+2)
      c.fillStyle=u.flash>0?'#ffddaf':rope?'#ffcf59':boss&&this.run.fight.bellTime?'#a7c1d8':'#ba3229'
      c.fillRect(x,y,Math.ceil(width*u.hp/u.max),bar)
      if(!rope)continue
      const cx=min(this.w-50,max(50,head.x)),cy=min(this.h*.78,max(this.h*.19,y-17))
      c.font='bold 14px serif'
      c.strokeStyle='#160e07'
      c.lineWidth=4
      const direction= head.x<0?'← ':head.x>this.w?' →':head.y<0?' ↑':head.y>this.h?' ↓':''
      const label='斬斷鐘繩'+direction
      c.strokeText(label,cx,cy)
      c.fillStyle='#ffdf91'
      c.fillText(label,cx,cy)
    }
  }

  private marker(point:Point){
    const c=this.canvas2d,{x,y}=this.project(point),r=min(19,max(11,this.scale*.34))
    c.beginPath()
    c.ellipse(x,y,r,r*sin,0,0,Math.PI*2)
    c.strokeStyle='#100f0bb5'
    c.lineWidth=3
    c.stroke()
    c.strokeStyle='#ffe8ac'
    c.lineWidth=1.5
    c.stroke()
    c.beginPath()
    c.ellipse(x,y,3,3*sin,0,0,Math.PI*2)
    c.fillStyle='#ffe8ac'
    c.fill()
  }

  draw(destination?:Point){
    if(this.w!==innerWidth||this.h!==innerHeight||this.density!==devicePixelRatio)this.resize()
    const {fight,drops}=this.run
    this.frame()
    this.land.update(this.focus,this.reduced?0:fight.time,fight.player)
    this.figures.update(fight,drops,this.focus,fight.time,this.reduced)
    if(this.cache)this.cache.draw(this.renderer,this.scene,this.land.root,this.land.live,this.camera,true)
    else this.renderer.render(this.scene,this.camera)
    this.canvas2d.clearRect(0,0,this.w,this.h)
    if(destination)this.marker(destination)
    this.health()
    this.numbers()
  }
}
