import type {Effect,Element,Loadout,Point,Unit} from './contract'
import {ahead,angle,bodySize,distance,point,reach,segmentDistance,sight,type Passage} from './strikeSpace'

export type Strike = Loadout & {
  origin:Point; angle:number; skill:boolean; echo:boolean; element:Element
  critical:boolean; perfect:boolean
  struck:Set<number>; triggered:boolean
}
type Projectile = {
  strike:Strike; origin:Point; destination:Point; age:number; duration:number
  damage:number; pierce:boolean; shotId:number
}
interface Arena {
  player:Unit
  enemies:Unit[]
  events:Effect[]
  canStand:Passage
  wound(u:Unit,raw:number,element:Element,disrupt:boolean,strike:Strike,direct:boolean):number
  slow(u:Unit):void
  heal(hp:number):void
}

function hue(build:Loadout,skill:boolean):Element {
  if(skill&&build.weapon==='staff')return 'frost'
  if(build.runes.includes('fire'))return 'fire'
  if(build.runes.includes('lightning'))return 'lightning'
  if(build.runes.includes('frost'))return 'frost'
  if(build.runes.includes('blood'))return 'blood'
  return skill||build.weapon==='staff'?'gold':'steel'
}

// Capture the release point, aim and gear. Changing equipment cannot retarget
// an airborne projectile or grant extra rune triggers to an existing volley.
export class Strikes {
  private serial=0
  private echoes:{ticks:number;strike:Strike}[]=[]
  private shots:Projectile[]=[]
  private swings:{ticks:number;strike:Strike;width:number;radius:number}[]=[]

  constructor(private arena:Arena,private roll:()=>number){}

  release(build:Loadout,aim:number,skill:boolean,multiplier:number){
    // One roll per release. Multi-shot, echoes and delayed effects cannot reroll it.
    const critical=this.roll()<(build.crit??0)
    const bonus=build.runes.reduce((sum,id)=>sum+(build.runeBonus?.[id]??0),0)
    const power=build.power*multiplier*(1+bonus)*(critical?1+(build.critDamage??.65):1)
    const strike:Strike={
      ...build, runes:[...build.runes], power, critical, perfect:multiplier>1,
      origin:point(this.arena.player), angle:aim, skill, echo:false,
      element:hue(build,skill), triggered:false, struck:new Set()
    }
    this.cast(strike)
    const repeat=(ticks:number,ratio:number)=>this.echoes.push({
      ticks,strike:{...strike,echo:true,power:power*ratio,struck:new Set(),triggered:true}
    })
    if(strike.runes.includes('echo'))repeat(17,.54)
    if(skill&&strike.legend==='aftershock')repeat(30,.5)
  }

  tick(){
    this.echoes=this.echoes.filter(e=>{
      if(--e.ticks>0)return true
      this.cast(e.strike)
      return false
    })
    this.swings=this.swings.filter(swing=>{
      const {strike,width,radius}=swing
      for(const u of this.arena.enemies){
        if(u.hp<=0 || strike.struck.has(u.id))continue
        const d=distance(strike.origin,u)
        if(d>radius+bodySize(u)*.5 || (d>.5 && Math.cos(angle(strike.origin,u)-strike.angle)<Math.cos(width*.5)))continue
        if(sight(this.arena.canStand,strike.origin,u))this.hit(strike,u,strike.power*1.26)
      }
      return --swing.ticks>0
    })
    this.shots=this.shots.filter(shot=>this.advance(shot))
  }

  private cast(s:Strike){
    const {weapon,angle:aim,origin,element,skill}=s
    const spin=s.runes.includes('spin')
    if(skill && weapon==='sword'){
      this.rift(s,origin,aim,8.6,2.8,s.power*3.2)
      return
    }
    if(skill && weapon==='staff'){
      this.burst(origin,5.9,'frost')
      for(const u of this.near(origin,5.9)){
        this.arena.slow(u)
        this.hit(s,u,s.power*2.65)
      }
      return
    }
    if(weapon==='sword'){
      const width=spin?Math.PI*2:Math.PI*.86
      const radius=spin?3.1:2.95
      this.arena.events.push({...origin,type:'slash',element,owner:0,angle:aim,radius,width,duration:.21})
      this.swings.push({ticks:5,strike:s,width,radius})
      return
    }
    if(skill){
      for(let i=-3;i<=3;i++)this.fire(s,origin,aim+i*.173,11.6,s.power*3.25,true)
    }else{
      this.fire(s,origin,aim,weapon==='bow'?11.6:10.5,s.power*(weapon==='bow'?1.04:1.4))
      if(spin){
        for(let i=1;i<8;i++)this.fire(s,origin,aim+i*Math.PI/4,8.25,s.power*.72)
      }
    }
  }

  private fire(strike:Strike,origin:Point,aim:number,range:number,damage:number,pierce=false){
    const d=reach(this.arena.canStand,origin,aim,range,.06)
    if(d<.05)return
    const destination=ahead(origin,aim,d)
    const bow=strike.weapon==='bow'
    const duration=Math.ceil(d/(bow?29:22)*60)
    const shotId=++this.serial
    this.shots.push({strike,origin,destination,duration,age:0,damage,pierce,shotId})
    this.arena.events.push({...origin,type:bow?'arrow':'bolt',angle:aim,end:destination,owner:0,
      element:strike.element,duration:duration/60,shotId})
  }

  private advance(shot:Projectile){
    const {origin,destination,strike:s}=shot
    const sample=(t:number)=>({
      x:origin.x+(destination.x-origin.x)*t/shot.duration,
      z:origin.z+(destination.z-origin.z)*t/shot.duration
    })
    const from=sample(shot.age),to=sample(++shot.age)
    if(!sight(this.arena.canStand,from,to))return this.impact(shot,from)
    const radius=s.weapon==='staff'?.46:shot.pierce?.57:.31
    const contacts=this.arena.enemies.filter(u=>u.hp>0 && !s.struck.has(u.id) &&
      segmentDistance(u,from,to)<=bodySize(u)+radius && sight(this.arena.canStand,from,u))
    contacts.sort((a,b)=>distance(from,a)-distance(from,b))
    for(const u of contacts){
      if(u.hp<=0)continue
      this.hit(s,u,shot.damage)
      if(s.weapon==='staff'){
        this.burst(u,1.72,s.element)
        for(const other of this.near(u,1.72)){
          if(!s.struck.has(other.id))this.hit(s,other,shot.damage*.53)
        }
      }
      if(!shot.pierce)return this.impact(shot,to)
    }
    return shot.age<shot.duration
  }

  private impact(shot:Projectile,p:Point){
    this.arena.events.push({...point(p),type:'impact',shotId:shot.shotId,owner:0,element:shot.strike.element})
    return false
  }

  private burst(p:Point,radius:number,element:Element){
    this.arena.events.push({...point(p),type:'burst',radius,element,owner:0,duration:.32})
  }

  private near(p:Point,radius:number){
    return this.arena.enemies.filter(u=>u.hp>0 && distance(p,u)<=radius &&
      sight(this.arena.canStand,p,u)).sort((a,b)=>distance(p,a)-distance(p,b))
  }

  private hurt(s:Strike,u:Unit,power:number,element=s.element,direct=false){
    const magical=s.weapon==='staff'||element==='fire'||element==='lightning'||element==='frost'
    const raw=power*(magical?1+(s.elemental??0):1)
    return this.arena.wound(u,raw,element,direct&&s.skill,s,direct)
  }

  private rift(s:Strike,origin:Point,dir:number,range:number,width:number,power:number){
    const length=reach(this.arena.canStand,origin,dir,range,.1)
    const end=ahead(origin,dir,length)
    this.arena.events.push({...origin,end,type:'crack',element:s.element,angle:dir,width,owner:0,duration:.35})
    for(const u of this.arena.enemies){
      if(u.hp<=0 || segmentDistance(u,origin,end)>width/2+bodySize(u)*.5 || !sight(this.arena.canStand,origin,u))continue
      if(s.skill && s.weapon==='sword')this.hit(s,u,power)
      else this.hurt(s,u,power)
    }
    if(s.runes.includes('fire')){
      const burned=new Set<number>()
      for(let d=1;d<length;d+=1.9){
        const p=ahead(origin,dir,d)
        this.burst(p,1.65,'fire')
        for(const u of this.near(p,1.65)){
          if(burned.has(u.id))continue
          burned.add(u.id)
          this.hurt(s,u,s.power*.56,'fire')
        }
      }
    }
  }

  private hit(s:Strike,u:Unit,damage:number){
    if(s.struck.has(u.id))return
    s.struck.add(u.id)
    const dealt=this.hurt(s,u,damage,s.element,true)
    if(!dealt)return
    const runes=s.runes
    if(runes.includes('frost'))this.arena.slow(u)
    // Procs are per cast. A ricochet can never start another echo or chain.
    if(s.triggered)return
    s.triggered=true
    if(runes.includes('blood'))this.arena.heal(Math.min(8,Math.ceil(dealt*.16)))
    const hasRift=s.skill&&s.weapon==='sword'
    if(runes.includes('crack')&&!hasRift){
      const start=s.weapon==='sword'?s.origin:point(u)
      this.rift(s,start,s.angle,5.6,1.8,s.power*.65)
    }else if(runes.includes('fire')&&!hasRift){
      this.burst(u,2.15,'fire')
      for(const other of this.near(u,2.15))this.hurt(s,other,s.power*.52,'fire')
    }
    const split=runes.includes('split')
    const lightning=runes.includes('lightning')
    if(!split&&!lightning)return
    const seen=new Set([u.id])
    let source=u
    if(lightning && u.hp>0)this.hurt(s,u,s.power*.28,'lightning')
    if(lightning)this.burst(u,1.14,'lightning')
    const count=lightning?(split?5:3):2
    for(let i=0;i<count;i++){
      const victim=this.near(source,5.4).find(next=>!seen.has(next.id))
      if(!victim)break
      seen.add(victim.id)
      const element=lightning?'lightning':s.element
      this.arena.events.push({...point(source),end:point(victim),owner:0,type:'arc',element,duration:.19})
      // Preserve the first jump, but a full chain shouldn't erase a flank at once.
      const falloff=lightning&&split ? .87 * .86 ** i : .56
      this.hurt(s,victim,s.power*falloff,element)
      if(runes.includes('frost'))this.arena.slow(victim)
      if(lightning)source=victim
    }
  }
}
