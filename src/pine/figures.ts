import * as T from 'three'
import {actor,pose,regalia} from '../actors'
import type {Battlefield,Drop,Effect,Point,Unit} from './contract'
import {Effects} from './effects'
import {at,clamp,tau,up,type Vertex} from './effectsMesh'
import {RelicShapes} from './effectsProps'
import {skillDuration} from './strikeMoves'

const {cos,sin,PI,max,min}=Math
const quality=[0xd4c3a1,0x84cfff,0xc693ee,0xffad4b]
const size:Record<Unit['kind'],number>={
  hero:1.115,heroine:1.14,boss:1.56,warden:1.16,ghoul:.98,skeleton:.985,mage:1,rope:1
}
type Puppet={
  model:T.Object3D; kind:Unit['kind']; attack:number; reverse:boolean; special:boolean
  lastSeen:number; fall:number
}
type ObjectSlot={mesh:T.Mesh;lastSeen:number}

export class Figures {
  private readonly puppets=new Map<number,Puppet>()
  private readonly items=new Map<string,ObjectSlot>()
  private readonly props=new RelicShapes()
  private readonly fx:Effects
  private frame=0
  private previous=0
  private reduced=false

  constructor(private readonly scene:T.Scene, low:boolean) {
    this.fx=new Effects(scene,low)
  }

  effect(event:Effect) {
    if(event.type==='death' && event.target!==undefined){
      const puppet=this.puppets.get(event.target)
      if(puppet && puppet.fall<0)puppet.fall=0
    }
    this.fx.offer(event)
  }

  private make(unit:Unit) {
    const kind=unit.kind
    const model=kind==='rope'?this.props.create('rope'):actor(kind==='warden'?'boss':kind)
    model.rotation.order='YXZ'
    model.scale.setScalar(size[kind])
    this.scene.add(model)
    const puppet:Puppet={model, kind, attack:-1, reverse:true, special:false, lastSeen:0, fall:-1}
    this.puppets.set(unit.id,puppet)
    return puppet
  }

  private remove(id:number,puppet:Puppet) {
    puppet.model.removeFromParent()
    puppet.model.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose()})
    this.puppets.delete(id)
  }

  private shadow(p:Point, size:number) {
    this.fx.mark.spot(up(p,.026),size,0x06070b,.78,true)
    this.fx.mark.spot(up(p,.03),size*.57,0x09090b,.54,true)
  }

  private animate(u:Unit,battle:Battlefield,clock:number) {
    const puppet=this.puppets.get(u.id)??this.make(u)
    const model=puppet.model
    const {mark,light}=this.fx
    puppet.lastSeen=this.frame
    model.position.set(u.x,.02,u.z)
    this.shadow(u,size[u.kind]*1.04)
    if(u.kind==='rope'){
      model.rotation.z=this.reduced?0:sin(clock*7)*.036
      mark.arc(u,.8,.063,0xffbb48,.91)
      light.spot(up(u,1.02),.68,0xffb448,u.flash>0?.76:.34)
      for(const side of [-1,1]) {
        const foot=at(u,0,side*.18,.17)
        light.stroke(foot,up(foot,2.27),.083,0xffbc57,.76,0)
      }
      return
    }

    const special=u.kind==='warden'||u.kind==='boss'
    model.rotation.y=PI/2-u.angle
    model.userData.tier=special?2:0
    if(!u.id){
      const {weapon,runes}=battle.loadout
      if(u.attack>=0 && (puppet.attack<0||u.attack<puppet.attack)){
        puppet.reverse=!puppet.reverse
        puppet.special=battle.skillCd>skillDuration[weapon]-.32
      }
      puppet.attack=u.attack
      const skill=puppet.special&&u.attack>=0
      const traits=skill?(weapon==='bow'?['multi']:[]):runes
      Object.assign(model.userData, {
        tier:min(runes.length,3), traits, reverse:puppet.reverse, evade:u.roll,
        slam:skill&&weapon==='sword', nova:skill&&weapon==='staff'
      })
      // A low interrupted ring keeps the feet readable in crowds and points along aim.
      for(const side of [-1,1]){
        mark.arc(u,.705,.037,0xedd3a3,.74,u.angle+side*.46,side*2.24)
        mark.stroke(at(u,u.angle,.95),at(u,u.angle+side*.195,.71),.049,0xffe3a2,.86)
      }
      if(battle.perfect>0){
        light.arc(u,.84,.07,0xffdf8a,.88,clock,PI*1.42)
        light.spot(up(u,.06),1.16,0xe09544,.31,true)
      }
    }else if(special){
      const r=u.kind==='boss'?1.19:.9
      mark.arc(u,r,.041,0xc15132,.86)
      for(let i=0;i<4;i++)mark.arc(u,r+.064,.055,0xe69850,.83,i*PI/2-.115,.23)
    }
    pose(model as T.Group,clock+u.id*.73,u.moving,u.attack,!u.id?battle.loadout.weapon:'',u.flash>0)
    if(!u.id) regalia(model as T.Group,1,0)
    if(u.hp<=0 && puppet.fall<0)puppet.fall=0
  }

  // Input and collisions are simulated first. Sample the solved socket only on
  // release, then keep the projectile in world space through movement and rolls.
  private socket=(e:Effect):Vertex|undefined=>{
    if(e.type==='hit') {
      const kind=this.puppets.get(e.target??0)?.kind
      const height=kind==='ghoul'?.68:kind?size[kind]*1.07:1
      return up(e,height)
    }
    if(e.type!=='slash'&&e.type!=='arrow'&&e.type!=='bolt')return
    const model=this.puppets.get(e.owner??0)?.model
    if(!model||Math.hypot(e.x-model.position.x,e.z-model.position.z)>.78)return
    if(e.type==='arrow'){
      const bow=model.getObjectByName('wp_bow')
      if(bow)return bow.localToWorld(new T.Vector3(0,.038,-.21))
    }
    if(e.type==='bolt'){
      const staff=model.getObjectByName('wp_staff')
      if(staff)return staff.localToWorld(new T.Vector3(0,1.27,0))
    }
    const hand=model.getObjectByName(model.name+'_handR')
    if(hand)return hand.getWorldPosition(new T.Vector3())
  }

  private drawLoot(d:Drop,time:number){
    const {mark,light}=this.fx
    const color=quality[d.quality]??quality[1]
    if(d.type==='seal'){
      // The seal belongs on the floor, so the gate and the route remain visible.
      mark.arc(d,1.24,.065,0xc45b38,.89)
      mark.arc(d,1.06,.031,0xf6b562,.91)
      for(let i=0;i<8;i++){
        const a=i*PI/4
        light.stroke(at(d,a,1.17),at(d,a+3*PI/4,1.17),.035,0xed8b49,.63)
      }
      light.spot(up(d,.065),1.4,0xd64922,.25,true)
      return
    }
    let slot=this.items.get(d.id)
    if(!slot){
      slot={mesh:this.props.create(d.type),lastSeen:this.frame}
      this.scene.add(slot.mesh)
      this.items.set(d.id,slot)
    }
    slot.lastSeen=this.frame
    const mesh=slot.mesh
    const tick=this.reduced?0:time+d.x*.77
    const bob=sin(tick*2.1)
    const altar=d.type==='altar'||d.type==='shrine'
    const stone=d.type==='rune'
    const floating=stone||d.type==='gear'||d.type==='relic'
    const height=floating?(stone?.49:.25)+.073*bob:0
    mesh.position.set(d.x,.02+height,d.z)
    mesh.rotation.y=floating?.66*sin(tick*1.26):-.16
    mesh.rotation.x=floating?-.44:0
    this.shadow(d,floating?.72:1.4)
    if(altar){
      const fire=up(d,1.56)
      light.spot(fire,.75+.05*bob,0xd82212,.69)
      for(let i=0;i<7;i++){
        const a=i*2.4
        const flame=at(d,a,.285,1.42+.094*sin(2*tick+i))
        light.crystal(flame,.12,.36+.16*cos(6*tick+i),i%3?0xea3516:0xfcaa62,.73,a)
      }
      light.arc(d,1.38,.036,0xe35127,.6)
      light.spot(up(d,.043),2.28,0xb11f12,.21,true)
      return
    }
    if(d.type==='chest'){
      light.stroke(at(d,0,-.69,.64),at(d,0,.69,.64),.089,0xffda93,.65)
      light.spot(at(d,1.57,.5,.558),.421,0xffb148,.51)
      return
    }
    const p=up(d,.058)
    light.spot(p,.98,color,.27,true)
    light.spot(up(d,.51),.58,color,.33)
    light.arc(p,.456,.031,color,.82)
    for(const width of [.035,.22]){
      const h=d.quality===3?2.55:1.9
      light.stroke(p,up(p,h),width,color,width<.05?.85:.2,0)
    }
    for(let i=0;i<4;i++){
      const age=(tick*.62+i*.25)%1
      const t=age<0?1+age:age
      light.crystal(at(d,t*3+i*2.4,.27,t*1.49),.022,.087,color,sin(PI*t)*.81,t)
    }
  }

  update(battle:Battlefield,drops:readonly Drop[],focus:Point,time=battle.time,reducedMotion=false){
    if(battle.time<this.previous)this.reset()
    this.reduced=reducedMotion
    this.frame++
    const dt=battle.time-this.previous
    this.previous=battle.time
    this.animate(battle.player,battle,time)
    for(const u of battle.enemies){
      if(u.hp>0&&Math.hypot(u.x-focus.x,u.z-focus.z)<24)this.animate(u,battle,time)
    }
    for(const [id,puppet] of this.puppets){
      if(puppet.fall>=0){
        const model=puppet.model
        puppet.fall+=dt
        const t=clamp(puppet.fall/.79)
        const fall=min(1,t*1.73)
        model.rotation.x=-1.52*fall*fall
        model.position.y=fall*.185-(id?max(0,t-.61)*2:0)
        if(!id||t<1)continue
      }
      if(puppet.lastSeen!==this.frame)this.remove(id,puppet)
    }
    for(const tell of battle.tells)this.fx.warn(tell)
    for(const d of drops)if(Math.hypot(d.x-focus.x,d.z-focus.z)<22)this.drawLoot(d,time)
    for(const [id,slot] of this.items){
      if(slot.lastSeen===this.frame)continue
      slot.mesh.removeFromParent()
      this.items.delete(id)
    }
    this.fx.draw(dt,reducedMotion,this.socket)
  }

  reset(){
    for(const [id,puppet] of this.puppets)this.remove(id,puppet)
    for(const slot of this.items.values())slot.mesh.removeFromParent()
    this.items.clear()
    this.fx.reset()
    this.previous=0
  }

  dispose(){
    this.reset()
    this.props.dispose()
    this.fx.dispose()
  }
}
