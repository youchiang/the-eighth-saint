import * as T from 'three'
import {Backdrop} from '../backdrop'
import type {Effect,Point} from './contract'
import {CombatText} from './combatText'
import {Figures} from './figures'
import {Landscape} from './landscape'
import type {Run} from './run'

const tilt=48*Math.PI/180, sin=Math.sin(tilt), cos=Math.cos(tilt)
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
  private kick={at:-1,power:0,angle:0}
  private readonly text=new CombatText()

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
    this.kick.at=-1
    this.text.reset()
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
    const t=f.time-this.kick.at
    const impulse=this.reduced?0:this.kick.power*max(0,1-t/.14)**2/this.scale
    // One damped recoil along the blow, in screen pixels, independent of zoom.
    const angle=this.kick.angle,forward=impulse*Math.cos(t*76),side=.3*impulse*Math.sin(t*92)
    const x=this.focus.x=p.x+this.ahead.x+forward*Math.cos(angle)-side*Math.sin(angle)
    const z=this.focus.z=p.z+this.ahead.z+forward*Math.sin(angle)+side*Math.cos(angle)
    this.camera.position.set(x,36*sin,z+36*cos)
    this.camera.updateMatrixWorld()
  }

  effect(e:Effect){
    const f=this.run.fight
    this.figures.effect(e,f)
    this.text.add(e,f)
    const hit=e.type==='hit'
    const power=e.broken&&e.type==='stagger'?5:!hit?0:
      e.target===0?4:e.perfect||e.critical?3.6:e.heavy?2.5:0
    if(power&&(f.time-this.kick.at>.12||power>this.kick.power)){
      this.kick={at:f.time,power,angle:e.pushAngle??f.player.angle}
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
    const {fight,stageDrops}=this.run
    this.frame()
    this.land.update(this.focus,this.reduced?0:fight.time,fight.player)
    this.figures.update(fight,stageDrops,this.focus,fight.time,this.reduced)
    if(this.cache)this.cache.draw(this.renderer,this.scene,this.land.root,this.land.live,this.camera,true)
    else this.renderer.render(this.scene,this.camera)
    this.canvas2d.clearRect(0,0,this.w,this.h)
    if(destination)this.marker(destination)
    this.text.draw(this.canvas2d,fight,this.project,this.w,this.h,this.scale,this.reduced)
  }
}
