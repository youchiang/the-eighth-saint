import type {Run} from './run'
import {routeHint} from './run'
import {names} from './floor'
import {art} from './pages'
import {arms,runes,primaryName,chainBonus} from './rewards'
import {streakSeconds} from './encounters'
import {skillDuration,rollDuration,potionDuration} from './strikeMoves'
import type {View} from './view'
import {drawAtlas} from './atlas'

export const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!
function label(node:HTMLElement,text:string){
  if(node.textContent!==text)node.textContent=text
}
const touch=matchMedia('(pointer: coarse)')
const actionKeys=[
  ['attack','J','主攻'],['skill','Q','武器技'],['roll','空白','翻滾'],['potion','R','治療']
]
const actions=el('#skills')
const life=el('#life'), hp=el('#life strong'), hpMax=el('#life small'), hurt=el('#hurt')
const sockets=el('#sockets'), where=el('#where'), task=el('#task'), hints=el('#hints')
const radar=el<HTMLCanvasElement>('#radar'), boss=el('#boss'), healthbar=el('#boss i'), phase=el('#boss span')
const paths=el('#paths'), notice=el('#notice')
const chain=el('#streak'),chainCount=el('#streak strong'),chainGrade=el('#streak em'),chainTime=el('#streak i')
const guard=el('#guard i'),bossHp=el('#boss small'),tactic=el('#tactic')
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))

export class Hud{
  private cards:HTMLElement[]=[]
  private pickups:{node:HTMLElement;x:number;z:number}[]=[]
  private noteUntil=0
  private nextMap=0
  constructor(private run:Run,private view:View){
    this.refresh()
    this.toast('')
  }
  toast(text:string,seconds=4){
    label(notice,text)
    this.noteUntil=this.run.fight.time+seconds
    notice.hidden=!text
  }
  refresh(){
    const {data:d,room,active,drops}=this.run
    const w=d.weapon, weapon=arms[w], icons=[w,{sword:'crack',bow:'multi',staff:'frost'}[w],'dash','potion']
    const namesOfSkills=[primaryName(w,this.run.fight.loadout.runes),weapon.skill,'翻滾','治療']
    actions.innerHTML=actionKeys.map(([key,hot],i)=>
      '<button data-action="'+key+'" title="'+namesOfSkills[i]+'　'+hot+'" aria-label="'+namesOfSkills[i]+'">'+
      art(icons[i])+'<i></i><b></b><kbd>'+hot+'</kbd><span>'+namesOfSkills[i]+'</span></button>').join('')
    this.cards=Array.from(actions.children) as HTMLElement[]
    sockets.innerHTML=Array.from({length:3},(_,i)=>{
      const r=d.socketed[i]
      return '<i>'+(r?art(r):'')+'</i>'
    }).join('')
    sockets.title='行囊 B　'+d.socketed.map(r=>runes[r][0]).join(' · ')
    label(where,room.name)
    const routes=this.run.routes.map(({to})=>{
      const dest=this.run.zone(to), visited=d.cleared.includes(to)
      const arrow=Math.atan2(dest.z-room.z,dest.x-room.x)
      return '<button class="road '+(visited?'visited':'')+'" data-go="walk-'+to+'"><i style="transform:rotate('+arrow+'rad)">➤</i><span>'+
        names[to]+'<small>'+(visited?'返回':routeHint[to])+'</small></button>'
    })
    paths.innerHTML='<div id="roads" class="'+room.id+'">'+routes.join('')+'</div>'
    this.pickups=[]
    if(!active){
      for(const d of drops.filter(o=>o.id.startsWith(room.id+'-'))){
        const node=document.createElement('button')
        node.className='drop q'+d.quality
        node.dataset.go='drop-'+d.id
        node.textContent='◇ '+d.name
        paths.append(node)
        this.pickups.push({node,x:d.x,z:d.z})
      }
    }
    this.nextMap=0
  }
  draw(walking:boolean){
    const {run}=this,f=run.fight,p=f.player,w=run.data.weapon
    const low=p.hp<p.max*.3
    life.classList.toggle('low',low)
    life.style.setProperty('--empty',Math.round((1-p.hp/p.max)*100)+'%')
    label(hp,String(Math.ceil(p.hp)))
    label(hpMax,'／ '+p.max)
    hurt.style.opacity=String(Math.min(.85,p.flash*5+(low?.22:0)))
    const cd=[f.primaryCd,f.skillCd,f.rollCd,f.potionCd]
    const max=[f.primaryDuration,skillDuration[w],rollDuration,potionDuration]
    this.cards.forEach((node,i)=>{
      node.style.setProperty('--cd',Math.min(100,100*cd[i]/max[i])+'%')
      label(node.children[2] as HTMLElement,i===3?String(f.potions):i&&cd[i]>0?cd[i].toFixed(1):'')
      node.classList.toggle('ready',i<2&&f.perfect>0)
    })
    const knight=f.enemies.find(u=>u.kind==='boss')
    boss.hidden=!knight
    el('#quest').hidden=!!knight&&innerWidth<810
    if(knight){
      healthbar.style.width=knight.hp/knight.max*100+'%'
      label(bossHp,Math.ceil(knight.hp/knight.max*100)+'%')
      guard.style.width=100*(knight.poise??0)/(knight.poiseMax||1)+'%'
      boss.classList.toggle('ringing',f.bellTime>0)
      boss.classList.toggle('vulnerable',!!knight.broken)
      label(phase,f.bellTime>0?'靠近擊斷鐘繩或離開紅圈　'+f.bellTime.toFixed(1)+' 秒':
        knight.broken?'破綻　'+knight.broken.toFixed(1)+' 秒　趁隙追擊':
        f.phase===3?'雙重橫掃　留意回身斬':f.phase===2?'避開地面咒印':'削盡金色韌性條可破防')
    }
    const room=run.encounter
    label(task,room?(knight?'阻止第八聲鐘響':'第 '+(room.wave+1)+' / '+room.total+' 波　'+room.current.title):
      walking?'沿路前進中':this.pickups.length?'點選戰利品拾取':run.room.id==='gate'?'跟隨血跡前往廣場':'選擇下一條路')
    let tip=''
    if(room&&room.room.id==='chapel'){
      tip=room.ward?(room.guarding?'守燈中 · 持續回復':'入圈守燈')+'　'+Math.ceil(room.wardLife)+'%':'燈火已熄'
    }else if(room?.reviveIn)tip='復生倒數　'+room.reviveIn.toFixed(1)+' 秒'
    else if(f.enemies.some(u=>u.summoner))tip='先擊殺召魂師'
    else if(f.enemies.some(u=>u.affix==='shield'))tip='繞到持盾者背後'
    else if(room&&room.room.id!=='tower'&&room.accepted)tip='挑戰中 · '+room.challenge?.title
    label(tactic,tip)
    const peak=room?.peak??run.data.streaks[run.room.id]??0
    const count=room?.streak??peak
    chain.hidden=count<2||walking||!!knight||!!room?.wait&&count<3
    if(!chain.hidden){
      if(chainCount.textContent!==String(count)){
        label(chainCount,String(count))
        if(room&&!this.view.reduced)chainCount.animate([{transform:'scale(1.32)',color:'#fff'},{transform:'scale(1)'}],{duration:200})
      }
      const boost=chainBonus(peak)
      chain.classList.toggle('gold',!!boost)
      chain.classList.toggle('settled',!room)
      label(chainGrade,boost?'品質判定 +'+boost:room?'滿 5 提升品質':'本區最高')
      chainTime.style.transform='scaleX('+(room?room.timeLeft/streakSeconds:0)+')'
    }
    const available=run.nearest()
    label(hints,touch.matches?'':run.active?'WASD　移動　　 J　連擊　　 Q　武器技　　 空白　閃避':
      (available?'F　'+available.name:'點地面或 WASD 移動')+'　　 B　行囊　　 M　地圖　　 Esc　暫停')
    notice.hidden=!notice.textContent||f.time>this.noteUntil
    el('#roads').hidden=walking
    let previous:{x:number;y:number;edge:number}|undefined
    for(const {node,x,z} of this.pickups){
      node.hidden=walking
      if(walking)continue
      const pos=this.view.project({x,z},1.25)
      const edge=node.offsetWidth/2+5
      const sx=clamp(pos.x,edge,innerWidth-edge)
      const minY=innerHeight<560?90:innerWidth<=1000?210:140
      const maxY=innerHeight-(innerHeight<560?132:touch.matches?215:155)
      let sy=clamp(pos.y,minY,maxY)
      // At the edge of the camera, two projected labels can clamp to the
      // same point. Stack them vertically so both drops stay selectable.
      if(previous&&Math.abs(sx-previous.x)<previous.edge+edge){
        sy=previous.y+(previous.y+44>maxY?-44:44)
      }
      node.style.transform='translate('+Math.round(sx)+'px,'+Math.round(sy)+'px) translate(-50%,-50%)'
      previous={x:sx,y:sy,edge}
    }
    if(f.time>=this.nextMap){
      drawAtlas(radar,run.floor,p,run.data.cleared,run.drops,f.enemies,false)
      this.nextMap=f.time+.08
    }
  }
}
