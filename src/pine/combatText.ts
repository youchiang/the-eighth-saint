import {affixNames,type Battlefield,type Effect,type Element,type Point,type Unit} from './contract'

const height:Record<Unit['kind'],number>={
  hero:2.35,heroine:2.35,ghoul:1.35,mage:2.52,skeleton:2.23,warden:2.97,boss:3.95,rope:2.68
}
const ink:Record<Element,string>={
  steel:'#fff2db',gold:'#ffdf9b',blood:'#ffb0aa',fire:'#ffa366',
  frost:'#a7f4ff',lightning:'#a9caff',dark:'#ff8372'
}
const {min,max,abs}=Math
type Mark=Point & {
  time:number; height:number; target:number; heal:boolean; amount:number; rank:number
  label?:string; color:string; lane:number; focus:boolean; critical:boolean
}
type Project=(p:Point,y:number)=>{x:number;y:number}
type Box={x:number;y:number;hw:number;hh:number}
type Pen=CanvasRenderingContext2D

function drawText(c:Pen,value:string,x:number,y:number,color:string,size:number){
  c.font='bold '+size+'px Georgia, Pine, serif'
  c.strokeStyle='#170d09'
  c.lineWidth=size>25?4:3
  c.strokeText(value,x,y)
  c.fillStyle=color
  c.fillText(value,x,y)
}

export class CombatText{
  private marks:Mark[]=[]
  private bounds:Box[]=[]
  private sequence=0
  private lastAccent?:Mark
  private trail=new Map<number,{at:number;hp:number}>()

  reset(){
    this.marks.length=0
    this.trail.clear()
    this.lastAccent=undefined
  }

  add(e:Effect,battle:Battlefield){
    const time=battle.time,target=e.target??0,heal=e.type==='heal'
    const label=e.text??(e.type==='stagger'&&e.broken?'破防':undefined)
    if(!e.amount&&!label)return
    const unit=target?battle.enemies.find(u=>u.id===target):battle.player
    if(e.type==='hit'&&unit&&target){
      const previous=this.trail.get(target)
      const hp=max(this.remaining(unit,previous,time),unit.hp+(e.amount??0))
      this.trail.set(target,{at:time,hp:min(unit.max,hp)})
    }
    const rank=label?5:!target&&!heal?4:e.perfect||e.critical?3:e.heavy?2:e.finisher?1:0
    const color=heal?'#98e8b3':label?'#ffe2a5':!target?'#ff8873':rank>=3?'#ffcb63':ink[e.element]
    // Overkill should still show the force of the blow. Lifesteal and the HP
    // trail deliberately continue using the amount actually removed.
    const amount=e.type==='hit'&&target?Math.round(e.raw??e.amount??0):e.amount??0
    let m=!label?this.marks.find(m=>m.target===target&&!m.label&&m.heal===heal&&time-m.time<.12):undefined
    if(m){
      m.amount+=amount
      if(rank>m.rank||rank===m.rank&&e.element!=='steel')m.color=color
      m.rank=max(m.rank,rank)
      m.critical||=!!e.critical
    }else{
      m={x:e.x,z:e.z,height:height[e.kind??unit?.kind??'skeleton'],time,rank,target,heal,
        label,amount,color,focus:false,lane:(this.sequence++%2?1:-1),critical:!!e.critical}
      if(this.marks.length===30)this.marks.shift()
      this.marks.push(m)
    }
    // Keep one emphatic bounce per volley. Secondary targets still show damage.
    if(!label&&target&&rank>0){
      const last=this.lastAccent
      if(!last||time-last.time>=.12||rank>last.rank){
        if(last&&time-last.time<.12)last.focus=false
        m.focus=true
        this.lastAccent=m
      }
    }
  }

  private remaining(u:Unit,previous:{at:number;hp:number}|undefined,time:number){
    if(!previous)return u.hp
    const fade=min(1,max(0,(time-previous.at-.08)/.37))
    return u.hp+max(0,previous.hp-u.hp)*(1-fade)
  }

  private bars(c:Pen,f:Battlefield,project:Project,w:number,h:number,scale:number){
    for(const [id,t] of this.trail)if(f.time-t.at>.45)this.trail.delete(id)
    for(const u of f.enemies){
      const rope=u.kind==='rope',boss=u.kind==='boss',elite=u.kind==='warden'
      const head=project(u,height[u.kind])
      const width=Math.round(min(60,max(33,scale*1.05))*(boss?1.75:elite||rope?1.5:1))
      const bar=elite||rope||boss?5:3
      const x=Math.round(head.x-width/2),y=Math.round(head.y)
      if(!rope&&(x+width<0||x>w||y>h||y<0))continue
      const guard=!!u.poiseMax&&!boss,broken=(u.broken??0)>0
      c.fillStyle=rope?'#c08c45':elite||boss?'#ac865a':'#7b6760'
      c.fillRect(x-2,y-2,width+4,bar+4+(guard?4:0))
      c.fillStyle='#190d0d'
      c.fillRect(x-1,y-1,width+2,bar+2+(guard?4:0))
      c.fillStyle='#deb97b'
      c.fillRect(x,y,Math.ceil(width*this.remaining(u,this.trail.get(u.id),f.time)/u.max),bar)
      c.fillStyle=u.flash>0?'#ffddaf':rope?'#ffcf59':boss&&f.bellTime?'#a7c1d8':u.clone?'#795e9b':'#ba3229'
      c.fillRect(x,y,Math.ceil(width*u.hp/u.max),bar)
      if(guard){
        c.fillStyle=broken?'#ff8057':'#ffdf91'
        c.fillRect(x,y+bar+2,broken?width:Math.ceil(width*(u.poise??0)/u.poiseMax!),2)
      }
      this.bounds.push({x:head.x,y:y+bar/2,hw:width/2+2,hh:guard?7:4})
      let name=u.summoner?'召魂師':u.clone?'幻影':u.affix?affixNames[u.affix]:''
      if(broken&&!boss)name='破防 '+u.broken!.toFixed(1)
      if(!rope&&!name)continue
      const cx=min(w-50,max(50,head.x)),cy=rope?min(h*.78,max(h*.19,y-17)):y-11
      if(rope){
        const direction=head.x<0?'← ':head.x>w?' →':head.y<0?' ↑':head.y>h?' ↓':''
        name='斬斷鐘繩'+direction
      }
      drawText(c,name,cx,cy,broken?'#ffa578':u.summoner?'#e1c4ff':'#ffdf91',rope?15:13)
      this.bounds.push({x:cx,y:cy-5,hw:name.length*7,hh:9})
    }
  }

  draw(c:Pen,f:Battlefield,project:Project,w:number,h:number,scale:number,reduced:boolean){
    this.bounds.length=0
    this.bars(c,f,project,w,h,scale)
    const unit=min(1.24,max(.89,h/860))
    const boss=f.enemies.some(e=>e.kind==='boss')
    this.marks=this.marks.filter(m=>f.time-m.time<(m.rank>1?1.06:.87))
    // Place the newest, most important text first, keeping it out of enemy bars
    // and the boss HUD. The hit point stays in world space as the camera pans.
    this.marks.sort((a,b)=>b.rank-a.rank||b.time-a.time)
    for(const m of this.marks){
      const t=f.time-m.time, duration=m.rank>1?1.06:.87
      const age=t/duration,p=project(m,m.height)
      if(p.x<0||p.x>w||p.y<0||p.y>h)continue
      const base=m.label?19:m.focus?m.rank>=3?32:27:!m.target?23:m.heal?16:21
      const bounce=reduced?0:Math.sin(Math.PI*min(1,t/.18))*(m.focus?.34:.14)
      const size=Math.round(base*unit*(1+bounce))
      const value=m.label??((m.heal?'+':m.target?'':'−')+m.amount+(m.critical?'!':''))
      const hw=(m.label?.53:.31)*size*value.length+4
      const drift=(reduced?0:Math.sin(age*2.3)*14)+8
      const x=min(w-hw,max(hw,p.x+(m.label?0:m.heal?24:m.lane*drift)))
      const top=(boss?105:3)+size
      const rise=reduced?8:Math.sqrt(age)*min(72,h*.10)
      let y=min(h-7,max(top,p.y-12-rise))
      for(let row=0;row<6;row++){
        const hit=this.bounds.find(b=>abs(x-b.x)<hw+b.hw&&abs(y-size*.4-b.y)<size*.5+b.hh)
        if(!hit)break
        const next=hit.y-hit.hh-size*.12-3
        y=next<top?top+row*(size+4):next
      }
      c.globalAlpha=min(1,(1-age)*3.35)
      drawText(c,value,Math.round(x),Math.round(y),m.color,size)
      this.bounds.push({x,y:y-size*.4,hw,hh:size*.5})
    }
    c.globalAlpha=1
  }
}
