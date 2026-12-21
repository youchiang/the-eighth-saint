import {rng} from '../map'
import type {Battlefield,Effect,Element,Input,Loadout,Monster,Point,Tell,Unit} from './contract'
import {ahead,angle,bodySize,distance,inShape,move,point,reach,segmentDistance,sight,type Passage} from './strikeSpace'
import {Strikes} from './strikePlayer'
import {bellDuration,foes,fps,moves,perfectDuration,perfectTicks,potionDuration,primaryDuration,
  rollDuration,rollTicks,skillDuration,type MoveId} from './strikeMoves'

export {bellDuration,perfectDuration,potionDuration,primaryDuration,rollDuration,skillDuration} from './strikeMoves'

type Enemy=Unit & {kind:Monster}
type Action={name:MoveId;tell:Tell;ticks:number;spent:boolean;repeatBell?:boolean}
type Brain={
  action?:Action; wait:number; slow:number; stagger:number; count:number
}
type Swing={skill:boolean;ticks:number;duration:number;contact:number;direction:number}
type Roll={start:Point;ticks:number;direction:number;perfect:boolean}

const countdown=(seconds:number)=>Math.max(0,(Math.round(seconds*fps)-1)/fps)
function unit(id:number,kind:Unit['kind'],p:Point,hp:number):Unit {
  return {...point(p),id,kind,hp,max:hp,angle:-Math.PI/2,moving:false,attack:-1,roll:-1,flash:0}
}

export class Fight implements Battlefield {
  player:Unit
  enemies:Enemy[]=[]
  tells:Tell[]=[]
  events:Effect[]=[]
  time=0
  skillCd=0
  rollCd=0
  primaryCd=0
  potionCd=0
  potions=3
  perfect=0
  phase=0
  bellTime=0

  private brains=new Map<number,Brain>()
  private strikes=new Strikes(this)
  private random:()=>number
  private serial=0
  private accumulator=0
  private ticks=0
  private immunity=0
  private nextAttack=0
  private skillQueued=0
  private swing?:Swing
  private roll?:Roll
  private rope?:Enemy
  private pending={attack:false,roll:false,potion:false,skill:false}

  constructor(start:Point,female:boolean,public loadout:Loadout,public canStand:Passage,seed:number){
    this.player=unit(0,female?'heroine':'hero',start,loadout.maxHp)
    this.random=rng(seed)
  }

  spawn(kind:Monster,position:Point):Enemy {
    const u:Enemy={...unit(++this.serial,kind,position,foes[kind].hp),kind}
    u.angle=angle(u,this.player)
    this.enemies.push(u)
    this.brains.set(u.id,{wait:9+Math.floor(this.random()*19),slow:0,stagger:0,count:0})
    if(kind==='boss')this.phase=1
    return u
  }

  equip(loadout:Loadout){
    const p=this.player
    if(this.loadout.weapon!==loadout.weapon){
      this.swing=undefined
      this.skillQueued=0
      p.attack=-1
    }
    this.loadout=loadout
    p.max=loadout.maxHp
    p.hp=Math.min(p.hp,p.max)
  }

  // Preserve a short press even when the render frame contains no full tick.
  step(dt:number,input:Input){
    if(!(dt>0)||!Number.isFinite(dt)||this.player.hp<=0)return
    for(const id of ['attack','skill','roll','potion'] as const)this.pending[id] ||= input[id]
    this.accumulator+=dt*fps
    while(this.accumulator>=1-1e-8 && this.player.hp>0){
      this.accumulator-=1
      this.time=++this.ticks/fps
      this.control(input)
      this.pending.roll=this.pending.skill=this.pending.potion=false
      this.pending.attack=input.attack
      this.strikes.tick()
      this.tells.length=0
      for(const u of this.enemies){
        if(this.player.hp<=0)break
        u.flash=Math.max(0,u.flash-1/fps)
        if(u.hp>0 && u.kind!=='rope')this.think(u,this.brains.get(u.id)!)
      }
      this.enemies=this.enemies.filter(u=>{
        if(u.hp>0)return true
        this.brains.delete(u.id)
        return false
      })
      this.pending.attack=false
    }
  }

  private heading(aim:Point|null){
    const p=this.player
    if(aim && distance(p,aim)>.08)return angle(p,aim)
    // A distant rope needs explicit aim. Walking to the rope is also a valid
    // controller/touch answer when the nearest regular target is the knight.
    if(this.rope && distance(p,this.rope)<=4.5)return angle(p,this.rope)
    let nearest:Unit|undefined,range=13
    for(const u of this.enemies){
      if(u.hp<=0||u.kind==='rope')continue
      const d=distance(p,u)
      if(d<range&&sight(this.canStand,p,u)){nearest=u;range=d}
    }
    return nearest?angle(p,nearest):p.angle
  }

  private control(input:Input){
    const p=this.player, build=this.loadout
    this.primaryCd=countdown(this.primaryCd)
    this.skillCd=countdown(this.skillCd)
    this.potionCd=countdown(this.potionCd)
    this.rollCd=countdown(this.rollCd)
    this.perfect=countdown(this.perfect)
    if(this.immunity>0)this.immunity--
    p.flash=Math.max(0,p.flash-1/fps)
    p.moving=false
    p.roll=-1
    if(this.pending.potion && this.potionCd===0 && this.potions>0 && p.hp<p.max){
      this.potions--
      this.potionCd=potionDuration
      this.heal(Math.round(p.max*.45))
    }
    const movement=Math.hypot(input.move.x,input.move.z)
    const heading=movement>.01?Math.atan2(input.move.z,input.move.x):undefined
    if(this.pending.roll && this.rollCd===0){
      p.angle=heading??(input.aim ? angle(p,input.aim) : p.angle)
      this.roll={start:point(p),ticks:0,direction:p.angle,perfect:false}
      this.rollCd=rollDuration
      this.swing=undefined
      this.skillQueued=0
      p.attack=-1
      this.events.push({...point(p),type:'roll',owner:0,angle:p.angle,element:'steel',duration:rollTicks/fps})
    }
    if(this.pending.skill && !this.skillCd)this.skillQueued=23
    else if(this.skillQueued>0)this.skillQueued--
    if(this.roll && this.roll.ticks<rollTicks){
      const r=this.roll
      // Sweep each roll in substeps. A large frame cannot tunnel across a door.
      const d=(1.4-.8*r.ticks/(rollTicks-1))*3.85/rollTicks
      move(this.canStand,p,r.direction,d/2)
      move(this.canStand,p,r.direction,d/2)
      p.roll=++r.ticks/rollTicks
      return
    }
    this.roll=undefined
    const skill=this.skillQueued>0 && (!this.swing||this.swing.ticks>=this.swing.contact)
    if(skill||((this.pending.attack||input.attack) && !this.primaryCd && !this.swing)){
      const duration=skill?38:Math.round(primaryDuration[build.weapon]*fps)
      const contact=Math.round(duration*(build.weapon==='bow'?.43:.48))
      this.swing={skill,ticks:0,duration,contact,direction:this.heading(input.aim)}
      this.primaryCd=duration/fps
      if(skill){
        this.skillQueued=0
        this.skillCd=skillDuration[build.weapon]
      }
    }
    const swing=this.swing
    if(heading!==undefined){
      const speed=swing?(swing.ticks<swing.contact?2.55:4.2):6.2
      move(this.canStand,p,heading,speed*Math.min(1,movement)/fps)
      p.moving=true
      p.angle=heading
    }
    if(swing){
      p.angle=swing.direction
      p.attack=++swing.ticks/swing.duration
      if(swing.ticks===swing.contact){
        this.strikes.release(build,swing.direction,swing.skill,this.perfect>0?1.8:1)
        this.perfect=0
      }
      if(swing.ticks>=swing.duration)this.swing=undefined
    }else p.attack=-1
  }

  heal(hp:number){
    const p=this.player
    const amount=Math.min(hp,p.max-p.hp)
    if(p.hp<=0||amount<=0)return
    p.hp+=amount
    this.events.push({...point(p),type:'heal',target:0,owner:0,element:'blood',amount})
  }

  slow(u:Unit){
    const b=this.brains.get(u.id)
    if(b)b.slow=120
  }

  wound(u:Unit,raw:number,element:Element,disrupt:boolean){
    if(u.hp<=0 || (u.kind==='boss' && this.bellTime>0))return 0
    const brain=this.brains.get(u.id)!
    const amount=Math.min(u.hp,Math.round(raw*(brain.stagger>0?1.35:1)))
    u.hp-=amount
    u.flash=.09
    this.events.push({...point(u),type:'hit',amount,element,target:u.id,owner:0})
    if(u.hp<=0){
      // The rope is a destructible objective. Only enemy deaths earn kills.
      if(u.kind==='rope'){
        this.events.push({...point(u),type:'burst',element:'gold',target:u.id,owner:0,radius:1.5})
        if(u===this.rope)this.snap()
      }else this.events.push({...point(u),type:'death',element,target:u.id,owner:0})
      if(u.kind==='boss'){this.bellTime=0;this.rope=undefined}
    }else if(disrupt && u.kind!=='boss' && u.kind!=='rope' && brain.stagger<=0){
      this.stun(u,brain,u.kind==='warden'?31:40)
    }
    return amount
  }

  private stun(u:Unit,b:Brain,ticks:number){
    b.action=undefined
    b.stagger=ticks
    b.wait=0
    u.attack=-1
    this.events.push({...point(u),type:'stagger',element:'gold',owner:0,target:u.id,duration:ticks/fps})
  }

  private snap(){
    this.rope=undefined
    this.bellTime=0
    const boss=this.enemies.find(e=>e.kind==='boss')
    if(boss)this.stun(boss,this.brains.get(boss.id)!,126)
  }

  private summon(u:Enemy,b:Brain){
    const side=this.random()<.5?1:-1
    const facing=angle(u,this.player)
    // Pick a flank away from the current line of fire with a free approach.
    for(const radius of [5.9,4.5,3.1]){
      for(const offset of [1.48,-1.48,2.35,-2.35,.75,-.75,Math.PI,0]){
        const p=ahead(u,facing+offset*side,radius)
        if(!this.canStand(p,.85)||!sight(this.canStand,this.player,p))continue
        this.rope=this.spawn('rope',p)
        this.bellTime=bellDuration
        this.begin(u,b,'bell')
        return
      }
    }
  }

  private think(u:Enemy,b:Brain){
    u.moving=false
    if(b.slow>0)b.slow--
    if(b.stagger>0){b.stagger--;return}
    if(b.action){
      this.advance(u,b,b.action)
      return
    }
    u.attack=-1
    if(b.wait>0){b.wait--;return}
    const boss=u.kind==='boss', elite=u.kind==='warden'
    if(boss){
      if(this.phase===1 && u.hp<=u.max*.55){
        this.phase=2
        this.summon(u,b)
        if(b.action)return
      }
      if(this.phase===2 && u.hp<=u.max*.3)this.phase=3
    }
    const p=this.player, foe=foes[u.kind],d=distance(u,p)
    u.angle=angle(u,p)
    const charge=(boss||elite) && d>(boss?3.7:3.2) && d<(boss?12:8.1)
    const ready=boss||elite||this.ticks>=this.nextAttack
    if(ready && (d<=foe.reach || charge) && sight(this.canStand,u,p)){
      let name:MoveId
      if(boss)name=charge?'charge':this.phase===3?'double':'sweep'
      else if(elite)name=charge?'rush':'crush'
      else name=u.kind==='mage'?'sigil':u.kind==='ghoul'?'claw':'cut'
      this.begin(u,b,name)
      if(!boss&&!elite)this.nextAttack=this.ticks+17
      return
    }
    if(d<=foe.reach*.78)return
    const speed=foe.speed*(b.slow>0?(boss?.78:.46):1)
    let dx=Math.cos(u.angle),dz=Math.sin(u.angle)
    for(const other of this.enemies){
      if(u===other||other.hp<=0)continue
      const gap=distance(u,other),space=bodySize(u)+bodySize(other)+.35
      if(gap>=space)continue
      const push=(space-gap)/(gap||1)
      dx+=(u.x-other.x)*push
      dz+=(u.z-other.z)*push
    }
    move(this.canStand,u,Math.atan2(dz,dx),speed/fps)
    u.moving=true
  }

  private begin(u:Enemy,b:Brain,name:MoveId){
    const motion=moves[name]
    const tell:Tell={...point(u),kind:motion.kind,owner:u.id,progress:0,
      angle:u.angle,radius:motion.radius,width:motion.width}
    b.action={name,tell,ticks:0,spent:false}
    b.count++
    this.advance(u,b,b.action)
  }

  private advance(u:Enemy,b:Brain,action:Action){
    const {name,tell}=action,m=moves[name],t=action.ticks++
    if(t<m.wind){
      if(t<m.track){
        u.angle=angle(u,this.player)
        tell.angle=u.angle
        if(name==='sigil')Object.assign(tell,point(this.player))
        if(m.kind==='line'){
          const desired=Math.min(m.radius,distance(u,this.player)+.7)
          tell.radius=reach(this.canStand,u,u.angle,desired,bodySize(u))
        }
      }
      if(name==='bell')this.bellTime=(m.wind-t)/fps
      tell.progress=t/m.wind
      u.attack=.24*tell.progress+.18*Math.pow(tell.progress,6)
      this.tells.push(tell)
      return
    }
    const active=t-m.wind
    if(active<m.active){
      if(!active)this.release(u,name,tell)
      u.attack=.45+.1*active/m.active
      if(m.kind==='line'){
        const previous=point(u)
        const next=ahead(tell,tell.angle,tell.radius*(active+1)/m.active)
        if(this.canStand(next,bodySize(u)))Object.assign(u,next)
        u.moving=true
        this.contact(u,action,target=>segmentDistance(target,previous,u)<=tell.width*.5)
      }else this.contact(u,action,target=>inShape(tell,target))
      return
    }
    u.attack=Math.min(1,.55+.45*(active-m.active)/Math.min(m.recover,32))
    if(active+1>=m.active+m.recover){
      b.action=undefined
      if(name==='double')this.begin(u,b,'return')
      if(action.repeatBell)this.summon(u,b)
    }
  }

  private release(u:Enemy,name:MoveId,tell:Tell){
    const {angle:direction,width,radius}=tell
    if(name==='bell'){
      this.bellTime=0
      if(this.rope)this.rope.hp=0
      this.rope=undefined
    }
    const type=name==='bell'?'bell':tell.kind==='circle'?'burst':tell.kind==='line'?'charge':'slash'
    const end=type==='charge'?ahead(tell,direction,radius):undefined
    this.events.push({...point(tell),owner:u.id,element:'dark',type,angle:direction,width,radius,
      end,duration:type==='charge'?moves[name].active/fps:.31})
  }

  private contact(u:Enemy,action:Action,overlap:(p:Point)=>boolean){
    if(action.spent)return
    const p=this.player,r=this.roll
    const perfect=r && r.ticks<=perfectTicks && !r.perfect
    if(!overlap(p) && !(perfect&&overlap(r.start)))return
    if(!sight(this.canStand,u,p))return
    action.spent=true
    if(r){
      if(perfect){
        r.perfect=true
        this.perfect=perfectDuration
        this.events.push({...point(p),owner:0,target:0,element:'gold',type:'perfect',text:'完美閃避'})
      }
      return
    }
    if(this.immunity)return
    const amount=Math.min(p.hp,moves[action.name].damage)
    p.hp-=amount
    p.flash=.09
    this.immunity=18
    this.events.push({...point(p),type:'hit',owner:u.id,target:0,element:'dark',amount})
    // Only a damaging toll feeds the knight. Escaping the circle or rolling
    // through it ends the ritual, while cutting the rope also earns a stun.
    if(action.name==='bell' && p.hp>0){
      const siphon=Math.min(u.max-u.hp,Math.round(u.max*.12))
      u.hp+=siphon
      action.repeatBell=true
      this.events.push({...point(u),type:'heal',owner:u.id,target:u.id,element:'blood',
        amount:siphon,text:'汲血 +'+siphon})
    }
    if(!p.hp)this.events.push({...point(p),type:'death',owner:u.id,target:0,element:'dark'})
  }
}
