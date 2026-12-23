import type {Drop,Point,Room,Zone,Input,Effect,Rune,Weapon} from './contract'
import {Fight} from './fight'
import {generateFloor,inside,walkable,exits} from './floor'
import {dist} from '../map'
import {gear,gearQuality,learnRune,runeQuality,offer,outfit,saveRecord,type RecordData} from './rewards'

import {Encounter} from './encounters'

export const tales:Record<Zone,string>={
  gate:'鐘響第七次，雪地裡的死者站了起來，排隊領糧。',
  square:'衛兵的血腳印分成兩路，通往舊糧倉與墓園。',
  granary:'糧冊上，尼爾刮掉了瑪塔修女的名字。她是全村唯一逃出來的人。',
  graves:'棺木裡空空如也。墓碑背面刻著死者的領糧號碼。',
  crypt:'墓穴內有七座石棺。第八座還沒封口，棺蓋上刻著整座村子的名字。',
  chapel:'王印移交令寫著「撥黑松村一百四十人，交赤杉修道院，供試造第八聖徒」。',
  tower:'你從三名衛兵的遺體上取下兵牌。尼爾那一枚，背後刻著父親布蘭特的名字。'
}
export const routeHint:Record<Zone,string>={
  gate:'村口',square:'追查鐘聲',granary:'糧冊與補給',graves:'血祭與秘道',
  crypt:'傳奇護符',chapel:'通往鐘樓',tower:'守鐘騎士'
}
export type GameEvent = 'entry'|'wave'|'tip'|'combo'|'clear'|'dead'|'victory'|'take'|'full'|'storage'
export class Run {
  floor
  fight:Fight
  room:Room
  active:Room|null=null
  drops:Drop[]=[]
  encounter?:Encounter
  get runKills(){return this.encounter?.kills??0}
  get stageDrops(){
    const ward=this.encounter?.ward
    return ward?[...this.drops,ward]:this.drops
  }
  onChange:(event:GameEvent,detail?:string)=>void=()=>{}
  onEffect:(event:Effect)=>void=()=>{}
  constructor(public data:RecordData){
    this.floor=generateFloor(data.seed)
    this.room=this.zone(data.checkpoint)
    this.fight=this.freshFight()
    this.restoreLoot()
  }
  zone(id:Zone){return this.floor.rooms.find(r=>r.id===id)!}
  private freshFight(){
    const {room,data}=this
    const p={x:room.x,z:room.z+(room.id==='gate'?1:2)}
    return new Fight(p,data.female,outfit(data),(p,m)=>this.active?inside(this.active,p,m):walkable(this.floor,p,m),data.seed)
  }
  retry(){
    this.active=null
    this.room=this.zone(this.data.checkpoint)
    this.encounter=undefined
    this.fight=this.freshFight()
  }
  private commit(){
    if(!saveRecord(this.data))this.onChange('storage')
  }
  private refresh(){
    this.fight.equip(outfit(this.data))
    this.commit()
  }
  switchWeapon(weapon:Weapon){
    this.data.weapon=weapon
    // A different weapon changes the rune choices, including the rarity on the ground.
    this.restoreLoot()
    this.refresh()
  }
  equipGear(id:string){
    if(!this.data.bag.some(g=>g.id===id))return
    this.data.equipped=id
    this.refresh()
  }
  toggleRune(r:Rune){
    const d=this.data
    if(!d.owned.includes(r))return
    if(d.socketed.includes(r))d.socketed=d.socketed.filter(id=>id!==r)
    else if(d.socketed.length<3)d.socketed.push(r)
    else {this.onChange('full');return}
    this.refresh()
  }
  private addDrop(r:Room,type:Drop['type'],name:string,quality:number,dx=0,dz=0){
    const id=r.id+'-'+type
    if(!this.data.claimed.includes(id))
      this.drops.push({x:r.x+dx,z:r.z+dz,id,type,name,quality})
  }
  private restoreLoot(){
    this.drops=[]
    for(const r of this.floor.rooms){
      if(!this.data.cleared.includes(r.id)||r.id==='gate'||r.id==='tower')continue
      const options=offer(this.data,r.id)
      if(r.id!=='crypt'&&options.length){
        const best=Math.max(...options.map(id=>runeQuality(this.data,r.id,id)))
        this.addDrop(r,'rune','未鑲嵌的符文',best,-1.7)
      }
      if(r.id==='granary')this.addDrop(r,'chest','尼爾的補給箱',gearQuality(this.data,r.id),1.8)
      if(r.id==='graves')this.addDrop(r,'altar','血誓祭壇',3,1.8)
      if(r.id==='crypt'||r.id==='chapel'||r.id==='square'){
        const quality=gearQuality(this.data,r.id)
        this.addDrop(r,'gear',gear(this.data,r.id,quality).name,quality,r.id==='crypt'?0:1.8)
      }
    }
  }
  inReach(drop:Drop){return !this.active && dist(this.fight.player,drop)<2.9}
  nearest(){
    return this.drops.filter(d=>this.inReach(d)).sort((a,b)=>dist(this.fight.player,a)-dist(this.fight.player,b))[0]
  }
  take(id:string,rune?:Rune){
    const d=this.data, drop=this.drops.find(o=>o.id===id)
    if(!drop||!this.inReach(drop)||d.claimed.includes(id))return
    const room=id.split('-')[0] as Zone
    if(drop.type==='rune'){
      if(!rune||!learnRune(d,room,rune))return
    }else if(drop.type==='altar'){
      d.curse=true
    }else{
      const item=gear(d,room,drop.quality)
      d.bag.push(item)
      d.equipped=item.id
      if(drop.type==='chest'){
        this.fight.potions=Math.min(5,this.fight.potions+2)
      }
    }
    d.claimed.push(id)
    this.refresh()
    // A supply cache changes the equipped trinket and therefore the heal cap.
    if(drop.type==='chest')this.fight.player.hp=this.fight.player.max
    this.restoreLoot()
    this.onChange('take',rune||drop.name)
  }
  private enter(room:Room){
    this.room=room
    if(!this.data.cleared.includes(room.id)){
      this.active=room
      this.encounter=new Encounter(room,this.fight,this.data.seed,this.data.cycle)
    }else if(room.id!==this.data.checkpoint){
      this.data.checkpoint=room.id
      this.commit()
    }
    this.onChange('entry',room.id)
  }
  private finish(){
    const d=this.data,r=this.active!,f=this.fight
    d.cleared.push(r.id)
    d.kills+=this.runKills
    d.checkpoint=r.id
    const room=this.encounter!
    d.streaks[r.id]=room.peak
    if(room.accepted)(d.bonus??=[]).push(r.id)
    if(room.protected)f.potions=Math.min(5,f.potions+room.protected)
    this.encounter=undefined
    this.active=null
    if(r.id==='tower'){
      const reward=gear(d,'tower',3)
      d.bag.push(reward)
      d.equipped=reward.id
      this.refresh()
      this.onChange('victory')
    }else{
      f.potions=Math.min(5,f.potions+1)
      f.player.hp=Math.min(f.player.max,f.player.hp+f.player.max*.4)
      this.restoreLoot()
      this.commit()
      this.onChange('clear',r.id)
    }
  }
  get routes(){
    return this.active?[]:exits(this.floor,this.room.id)
  }
  step(input:Input){
    const f=this.fight,p=f.player,dt=1/60
    if(p.hp<=0||this.data.cleared.includes('tower'))return
    const room=this.encounter
    if(room&&!room.decided)room.choose(false)
    f.step(dt,input)
    for(const event of f.events.splice(0)){
      if(room&&event.type==='death'&&event.target!==0&&!event.clone&&event.kind!=='rope'){
        room.killed(event,event.kind)
        if([5,10,15].includes(room.streak))this.onChange('combo',String(room.streak))
      }
      this.onEffect(event)
    }
    if(p.hp<=0){
      this.data.deaths++
      this.commit()
      this.onChange('dead')
      return
    }
    if(!this.active){
      const next=this.floor.rooms.find(r=>r!==this.room&&inside(r,p,1))
      if(next)this.enter(next)
    }else if(room){
      const tip=room.tick()
      if(tip)this.onChange('tip',tip)
      if(f.enemies.length)return
      if(room.wave+1===room.total){
        room.next()
        this.finish()
      }else if(!room.wait){
        room.wait=1.45
        this.onChange('wave')
      }else if((room.wait-=dt)<=0){
        if((room.wave+1)%2===0)f.potions=Math.min(5,f.potions+1)
        f.heal(Math.round(p.max*.12))
        room.next()
      }
    }
  }
}
