import type { Effect, Element, Point, Tell } from './contract'
import { Ink, at, up, between, tau, clamp, type Vertex } from './effectsMesh'
import type { Scene } from 'three'

const palette: Record<Element, number> = {
  steel:0xdab688, lightning:0x7daaff, gold:0xf5b75d, frost:0x83dbdf,
  blood:0xad2430, fire:0xff631f, dark:0xcf6094
}
const timing: Record<Effect['type'],number> = {
  slash:.25, arrow:.35, bolt:.43, arc:.22, crack:.54, burst:.42, charge:.55,
  hit:.2, death:.7, roll:.31, perfect:.48, heal:.73, bell:.8, stagger:.53, impact:0
}
const ivory = 0xfff2ca, pale = 0xe2f9ff, ember = 0xf95529
const {cos, sin, PI, max, min} = Math
type Cast = { e:Effect; age:number; duration:number; point?:Vertex; seed:number }
type Socket = (effect:Effect)=>Vertex|undefined

// Seed in world space, so a stopped or repeated frame has identical forks and sparks.
function noise(index:number) {
  const v=sin(index*159.766)*32141.319
  return v-Math.floor(v)
}

export class Effects {
  readonly mark:Ink
  readonly light:Ink
  private casts:Cast[]=[]
  private quiet=false

  constructor(scene:Scene, private readonly low:boolean) {
    this.mark = new Ink(scene,false,low ? 18000:30000)
    this.light = new Ink(scene,true,low ? 33000:64000)
  }

  offer(e: Effect) {
    if(e.type==='impact'){
      this.casts=this.casts.filter(c=>c.e.shotId!==e.shotId)
      return
    }
    if(this.casts.length>=96)this.casts.shift()
    this.casts.push({
      e:{...e,end:e.end&&{x:e.end.x,z:e.end.z}},
      seed:e.x*37+e.z*13+(e.target??0),
      age:-1, duration:e.duration || timing[e.type]
    })
  }

  // Danger marks are rebuilt from active moves every frame, before optional effects
  // can consume the vertex budget. Only the fill advances. The boundary stays put.
  warn(t:Tell) {
    const p=clamp(t.progress), r=t.radius
    const stroke=p>.8?0xffdd99:0xff7754
    const dark=0x872626
    if(t.kind==='line'){
      const side=t.angle+PI*.5
      const width=t.width*.5
      const end=at(t,t.angle,r)
      const a=at(t,side,width), b=at(t,side,-width)
      const c=at(end,side,-width), d=at(end,side,width)
      const l=between(a,d,p), q=between(b,c,p)
      this.mark.quad(a,b,c,d,dark,.38)
      this.mark.quad(a,b,q,l,ember,.09,.28)
      this.mark.stroke(a,d,.065,stroke,.91)
      this.mark.stroke(b,c,.065,stroke,.91)
      this.mark.stroke(c,d,.06,stroke,.85)
      this.light.stroke(l,q,.06,stroke,.6)
      const step=max(2,r/4)
      for(let i=1.6;i<r;i+=step){
        const point=at(t,t.angle,i)
        for(const s of [-1,1]){
          const tail=at(at(point,t.angle,-.47),side,s*min(.58,width*.66))
          this.mark.stroke(point,tail,.082,stroke,.84,.19)
        }
      }
      return
    }
    const span=t.kind==='circle'?tau:t.width
    const start=t.angle-span/2
    const edge=min(.093,r*.049)
    this.mark.arc(t,r,r,dark,.46,start,span,.047,.27)
    this.mark.arc(t,r,edge,stroke,.95,start,span)
    this.mark.arc(t,r*p,min(.54,r*p),ember,.33,start,span,.06,0)
    this.light.arc(t,r*p,edge*.68,stroke,.69,start,span)
    if(t.kind==='arc'){
      for(const a of [start,start+span])this.mark.stroke(up(t,.06),at(t,a,r),edge,stroke,.3,.94)
    }else{
      for(let j=0;j<4;j++){
        const a=j*PI/2
        this.mark.stroke(at(t,a,.82*r),at(t,a,r),edge,stroke,.32,.96)
      }
    }
  }

  private scatter(cast:Cast, p:Vertex, t:number, color:number, size:number) {
    const count=this.quiet?3:this.low?5:10
    for(let i=0;i<count;i++){
      const f=noise(i+cast.seed), a=i*2.4+cast.seed
      const v=(.26+f)*size
      const height=(1.5+f)*size
      const piece=(x:number)=>at(p,a,x*v,max(.06,p.y+(height*x-2.6*x*x*size)))
      this.light.stroke(piece(t),piece(max(0,t-.15)),.029+f*.023,i%3?color:ivory,1-t,.05)
    }
  }

  private slash(cast:Cast,t:number,color:number,core:number) {
    const {e}=cast
    const span=e.width??2.28
    const sweep=e.angle??0
    const r=e.radius??2.4
    const progress=1-(1-t)**2
    const start=sweep-.5*span
    const y=e.owner?1.04:.99
    const side=cast.point?Math.sin(Math.atan2(cast.point.z-e.z,cast.point.x-e.x)-sweep):1
    const reverse=side<0
    const steps=span>4?40:21
    // Rise vertically toward the center of the blade, then taper to a point on recovery.
    let last:Vertex|undefined, inside:Vertex|undefined
    for(let i=0;i<=steps;i++){
      const f=i/steps
      const u=(.83+.17*progress)*f
      const a=start+span*(reverse?1-u:u)
      const power=sin(f*PI)**.65
      const height=y+(.54-f)*.6+.18*power
      const outer=at(e,a,r*(.79+.12*progress+.055*power),height)
      const inner=at(e,a,r*(.79+.12*progress-.2*power),height-.125*power)
      if(last&&inside){
        const fade=(1-t)**1.4*power
        this.light.quad(last,outer,inner,inside,color,fade*.56,0)
        this.light.stroke(last,outer,.044+power*.029,core,fade*.86)
      }
      last=outer
      inside=inner
    }
    this.light.arc(e,r*.92,.18,color,.115*(1-t),start,span,.075,0)
  }

  private projectile(cast:Cast,t:number,color:number,core:number){
    const {e}=cast
    if(!e.end)return
    const bolt=e.type==='bolt'
    const dest=up(e.end,e.owner ? .63:.94)
    const origin=cast.point??up(e,1.08)
    const head=between(origin,dest,t)
    const length=Math.hypot(dest.x-origin.x,dest.z-origin.z)||1
    const behind=(distance:number)=>between(origin,dest,max(0,t-distance/length))
    const tail=behind(bolt?1.4:1.95)
    this.light.stroke(head,tail,bolt?.29:.088,color,.56,0)
    this.light.stroke(head,tail,.036,core,.94,0)
    this.light.spot(head,bolt?.368:.138,color,.86)
    this.light.spot(up(head,.062),bolt?.91:.39,color,bolt?.24:.13,true)
    if(bolt){
      this.light.crystal(head,.115,.15,core,.81,cast.seed+t*6)
      for(let j=0;j<(this.quiet?1:4);j++){
        const sp=behind(.27+j*.22)
        sp.y+=sin(t*9+j*2)*.11
        this.light.spot(sp,.11-.019*j,color,.62)
      }
    }else{
      const angle=Math.atan2(dest.z-origin.z,dest.x-origin.x)
      const shaft=behind(.99)
      this.mark.stroke(shaft,head,.044,0x945931,.98)
      this.light.stroke(shaft,head,.022,core,.81)
      const tip=behind(.17)
      this.mark.triangle(head,at(tip,angle+1.57,.063,tip.y),at(tip,angle-1.57,.063,tip.y),core,.92)
    }
  }

  private branch(cast:Cast,t:number,color:number,core:number){
    const {e,seed}=cast
    if(!e.end)return
    const fault=e.type==='crack'
    const d=Math.hypot(e.end.x-e.x,e.end.z-e.z)
    const start=up(e,fault?.075:1.03), end=up(e.end,fault?.075:.91)
    const angle=Math.atan2(end.z-start.z,end.x-start.x)+PI/2
    const steps=this.low?10:16
    let a=start
    for(let j=1;j<=steps;j++){
      const u=j/steps
      const base=between(start,end,u)
      const v=noise(seed+j)
      const variation=sin(PI*u)*(v-.5)*min(d*.26,.84)
      const b=at(base,angle,variation,base.y+(fault?0:variation*.5))
      const glow=(1-t)**1.27
      if(fault){
        this.mark.stroke(a,b,.29,0x26120f,glow)
        this.light.spot(b,.49,color,glow*.28,true)
        if(j%2)this.light.crystal(b,.09,(.25+v*.39)*(1-t),color,glow*.62,seed+j)
      }
      this.light.stroke(a,b,fault?.145:.195,color,glow*.53)
      this.light.stroke(a,b,fault?.071:.039,core,glow)
      if(j%4===2){
        const branch=at(b,angle+1,v>.5?.68:-.67,b.y+(fault?0:v*.33))
        this.light.stroke(b,branch,.029,color,glow,.08)
      }
      a=b
    }
  }

  private collapse(cast:Cast,t:number,color:number){
    const {e,seed}=cast
    const fade=1-t
    const a=e.pushAngle??0
    const p=up(e,e.kind==='ghoul'?.64:1)
    this.mark.spot(up(e,.063),.91,0x381615,.6*fade,true)
    if(this.quiet){
      this.light.spot(p,.5,color,.43*fade)
      return
    }
    const count=this.low?6:10
    if(e.element==='fire'){
      for(let j=0;j<count;j++){
        const pulse=noise(j+seed)
        const head=at(e,j*2.4,.19+pulse*.49,t*(1.57+pulse*1.42))
        const tail=up(head,head.y-.35*fade)
        this.light.stroke(tail,head,.065,color,0,fade)
        this.light.spot(head,.09,ivory,fade)
        this.mark.spot(tail,.32,0x291d15,.61*fade)
      }
    }else if(e.element==='frost'){
      for(let j=0;j<count;j++){
        const pulse=noise(j+seed)
        const v=at(e,j*2.4,t*(1+pulse),max(.08,.9+t*(1.55+pulse)-4*t*t))
        this.mark.crystal(v,.13*fade,.31*fade,0x5a879c,.91*fade,j)
        this.light.crystal(v,.069*fade,.25*fade,color,.77*fade,j)
      }
    }else if(e.element==='lightning'){
      for(let j=0;j<3;j++){
        const r=a+j*tau/3
        const middle=at(e,r+.41,.36+t,.57)
        const end=at(e,r,1+t*.48,.09)
        this.light.stroke(p,middle,.066,color,.86*fade**3)
        this.light.stroke(middle,end,.052,pale,.89*fade**3)
      }
    }else{
      this.scatter(cast,p,t,color,.83)
      if(e.weapon==='bow'){
        // Two splinters turn away from the arrow's original travel line.
        for(const side of [-1,1]){
          const base=at(e,a+side*.7,t,max(.05,.9+t-3*t*t))
          this.mark.stroke(base,at(base,a+side*t*5,.36,base.y+.16),.076,0xc49866,fade)
        }
      }else if(e.weapon==='staff'){
        this.light.arc(e,.36+t,.047,color,fade**2,0,tau,.85-t*.57)
      }else{
        const width=.32+min(.72,t*1.9)
        this.light.stroke(at(e,a-1.57,width,.7),at(e,a+1.57,width,1.36),.075,ivory,fade**5)
      }
    }
  }

  private paint(cast:Cast) {
    const {e,seed}=cast
    const t=clamp(cast.age/cast.duration)
    const fade=1-t
    const color=palette[e.element]
    const core=e.element==='lightning'||e.element==='frost'?pale:ivory
    const radius=e.radius??1.2
    const center=up(e,.074)
    switch(e.type){
      case 'slash':this.slash(cast,t,color,core);break
      case 'arrow':case 'bolt':this.projectile(cast,t,color,core);break
      case 'crack':case 'arc':this.branch(cast,t,color,core);break
      case 'burst':case 'bell': {
        const r=radius*(1-.96*fade**3)
        this.light.arc(e,r,min(.43,r*.53),color,.53*fade,0,tau,.094,0)
        this.light.arc(e,r,.069,core,fade*.77)
        if(e.type==='bell'){
          this.light.arc(e,r*.84,.08,color,.67*fade)
          this.light.arc(e,r*.72,.044,color,.39*fade)
          break
        }
        this.light.spot(center,min(radius,1.74),color,.49*fade,true)
        if(e.element==='fire'){
          // Hot cores leave the fissure, then fall back inside its damage area.
          for(let j=0;j<(this.quiet?1:3);j++){
            const a=seed+j*2.1
            const height=1.15+.8*noise(seed+j)
            const flight=(s:number)=>at(e,a,s*radius*.86,.12+4*s*(1-s)*height)
            const head=flight(t)
            this.light.stroke(flight(max(0,t-.16)),head,.12,color,.2,.86)
            this.light.spot(head,.32,color,.86*fade)
            this.light.crystal(head,.10,.18,ivory,.9*fade,a)
          }
        }
        const count=this.quiet?4:this.low?7:12
        for(let j=0;j<count;j++){
          const a=j*2.4+seed, n=noise(seed*4+j)
          const p=at(e,a,r*(.54+.37*n),.101)
          const h=fade*(.3+.74*n)
          if(e.element==='frost'){
            this.mark.crystal(p,.13,h,color,.91*fade,a)
            this.light.stroke(p,at(p,a,.081,p.y+h),.052,pale,.64*fade)
          }else{
            const tip=at(p,a,.14+h*.24,h)
            this.light.triangle(at(p,a+1.57,.14),at(p,a-1.57,.14),tip,color,.36*fade,.58*fade,0)
            this.light.spot(tip,.138,color,.67*fade)
          }
        }
        break
      }
      case 'death':this.collapse(cast,t,color);break
      case 'hit':{
        const point=cast.point??up(e,.96)
        const strong=e.critical||e.perfect||e.heavy
        if(strong&&!this.quiet){
          for(const side of [-1,1]){
            const direction=(e.pushAngle??0)+side*.79
            const tip=at(point,direction,.46+t*.63,point.y+side*.52)
            this.light.stroke(point,tip,.085,core,fade**2,0)
          }
        }
        this.scatter(cast,point,t,color,strong?1.08:.72)
        this.light.spot(point,.36+fade*.21,color,.64*fade**2)
        this.light.spot(point,.157,core,.93*fade)
        this.light.spot(center,1.06,color,.19*fade,true)
        break
      }
      case 'roll':case 'charge':{
        const a=e.angle??(e.end?Math.atan2(e.end.z-e.z,e.end.x-e.x):0)
        const dest=e.end??at(e,a,2.4)
        const front=between(center,up(dest,.06),t)
        const r=e.type==='roll'?.32:.64
        for (const side of [-1,1]){
          const line=at(front,a+side*PI/2,r,.08)
          const start=at(e,a+side*PI/2,r,.08)
          this.light.stroke(start,line,.068,color,0,.32*fade)
          this.mark.spot(line,.42,0xc5b29a,.25*fade,true)
        }
        break
      }
      case 'stagger':case 'perfect':case 'heal':{
        const r=(e.type==='stagger'?1.87:1.02)*(1-.32*fade**2)
        if(e.broken){
          for(let i=0;i<5;i++){
            const a=i*tau/5
            this.light.arc(e,r,.085,0xffad4b,fade,a+t*.36,.75)
            this.mark.crystal(at(e,a,r*.8,.1+.4*fade),.12,.28*fade,0xd29c49,.91*fade,a)
          }
          break
        }
        this.light.arc(e,r,.062,color,.65*fade)
        for(let j=0;j<(this.quiet?3:8);j++){
          const angle=seed+tau*j/8
          const start=at(e,angle,r*.79,t*(.7+noise(j)*1.2))
          this.light.stroke(start,up(start,start.y+.45),color===palette.gold?.052:.041,color,.8*fade,.01)
        }
        break
      }
    }
  }

  draw(dt:number, reduced:boolean, getSocket:Socket){
    this.quiet=reduced
    let retained=0
    for(const cast of this.casts){
      if(cast.age<0){
        cast.point = getSocket(cast.e)
        cast.age=0
      }else cast.age+=dt
      if(cast.age>=cast.duration)continue
      this.paint(cast)
      this.casts[retained++]=cast
    }
    this.casts.length=retained
    this.mark.flush()
    this.light.flush()
  }

  reset(){
    this.casts.length=0
    this.mark.flush()
    this.light.flush()
  }

  dispose(){
    this.mark.dispose()
    this.light.dispose()
    this.casts.length=0
  }
}
