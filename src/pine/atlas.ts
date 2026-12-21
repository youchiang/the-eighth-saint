import {rng} from '../map'
import {walkable} from './floor'
import type {Drop,Floor,Point,Room,Unit,Zone} from './contract'

type Ink = CanvasRenderingContext2D
type Plan = {
  floor:Floor; large:boolean; width:number; height:number; ratio:number; scale:number
  left:number; top:number; ox:number; oy:number; radius:number
  paper:HTMLCanvasElement; town:HTMLCanvasElement; frame:HTMLCanvasElement
}

const cache = new WeakMap<HTMLCanvasElement,Plan>()
const tau = Math.PI*2
const serif = '"Noto Serif CJK TC","Songti TC","PMingLiU",serif'
const gold = '#cfb284'
const brass = '#88704d'
const black = '#161514'

function circle(c:Ink,x:number,y:number,r:number,fill:string,line?:string,weight=1){
  c.beginPath()
  c.arc(x,y,r,0,tau)
  if(fill){c.fillStyle=fill;c.fill()}
  if(line){c.lineWidth=weight;c.strokeStyle=line;c.stroke()}
}
function line(c:Ink,color:string,weight:number,...points:number[]){
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.strokeStyle=color
  c.lineWidth=weight
  c.stroke()
}
function star(c:Ink,x:number,y:number,r:number,color:string,short=.5){
  c.save()
  c.translate(x,y)
  c.beginPath()
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const radius=i%2?r*short:r
    c.lineTo(radius*Math.cos(a),radius*Math.sin(a))
  }
  c.closePath()
  c.strokeStyle='#0e1114'
  c.lineWidth=2.4
  c.stroke()
  c.fillStyle=color
  c.fill()
  c.restore()
}

// Keep the rim fixed while the survey slides underneath it.
function compass(c:Ink,x:number,y:number,r:number,large:boolean){
  c.save()
  c.translate(x,y)
  c.scale(r/68,r/68)
  if(large){
    circle(c,0,0,57,'',brass,.9)
    circle(c,0,0,54,'',brass,.6)
    for(let i=0;i<8;i++){
      const h=i%2?48:68
      c.beginPath();c.moveTo(0,-h);c.lineTo(-7,-14);c.lineTo(0,0);c.lineTo(7,-14);c.closePath()
      c.fillStyle='#242729';c.fill();c.strokeStyle=gold;c.lineWidth=.85;c.stroke()
      c.beginPath();c.moveTo(0,-h);c.lineTo(0,0);c.lineTo(7,-14)
      c.fillStyle=i%2?brass:gold;c.fill()
      c.rotate(Math.PI/4)
    }
    circle(c,0,0,7,black,gold,1.2)
    circle(c,0,0,4,brass)
  }else{
    const metal=c.createLinearGradient(-23,-68,23,68)
    ;['#ffdf9d','#907555','#463828','#aa8960','#5b4833'].forEach((color,i)=>metal.addColorStop(i/4,color))
    c.beginPath();c.arc(0,0,68,0,tau)
    c.strokeStyle='#0b0d0e';c.lineWidth=6;c.stroke()
    c.strokeStyle=metal;c.lineWidth=3.3;c.stroke()
    circle(c,0,0,67,'',black,1)
    circle(c,0,0,64,'','#c6a567',.7)
    for(let i=0;i<4;i++){
      c.translate(0,-67)
      star(c,0,0,4.4,gold,.64)
      circle(c,0,0,1.7,'#514436')
      c.translate(0,67)
      c.rotate(Math.PI/2)
    }
  }
  for(let i=0;i<64;i++){
    const end=large?57:63
    line(c,i%4?'#b39a717f':gold,i%4?.6:1.1,0,-end,0,-end+(i%4?2:5))
    c.rotate(tau/64)
  }
  c.font=large?'bold 22px Georgia,serif':'bold 12px Georgia,serif'
  c.textAlign='center';c.textBaseline='middle'
  c.strokeStyle=black;c.lineWidth=3
  c.strokeText('N',0,large?-84:-54)
  c.fillStyle='#f9d99a';c.fillText('N',0,large?-84:-54)
  c.restore()
}

// Small town engravings. All coordinates are in the same 32-unit design box.
const landmarks:Record<Zone,string>={
  gate:'M-15 11V-9h2v3h3v-3h2v11Q0-9 8 2V-9h2v3h3v-3h2v20H6V6Q0-4-6 6V11Z M-12-3v4M12-3v4',
  square:'M-10 11L-8 2V-14H-5V11ZM-8-14H11V-11H-8M-5-4L2-11M8-11V0Q4 4 8 6Q12 4 8 0M-16 11H15',
  granary:'M-16-1L-10-11L10-11L16-1ZM-13-1V11H13V-1M-6 11V1H6V11M-6 1L6 11M-6 11L6 1M5-11V-15H9V-11',
  graves:'M-15 12Q0 4 15 12ZM-1 9V-6H-6V-9H-1V-15H2V-9H7V-6H2V9M-9 9L-11-1M-15-2L-8-4M10 10L12-1M8 1L15 2',
  chapel:'M-14 12V1L-5-6V-10L0-17L5-10V-6L14 1V12ZM-5-6V12M5-6V12M-2 12V5Q0 1 2 5V12M0-10V-3M-2-8H2M-10 3V7M10 3V7',
  crypt:'M-15 12V1L0-12L15 1V12ZM-10 12V2L0-6L10 2V12M-6 12V5Q0-4 6 5V12M-12 12H12M-6 8H6M-4 5H4',
  tower:'M-12 11H12L8 6V-6H-8V6ZM-11-6L-6-10L0-19L6-10L11-6ZM-5 4L-3 1Q-3-5 0-5Q3-5 3 1L5 4ZM-1 6H1'
}

function engraving(c:Ink,x:number,y:number,room:Room,scale:number){
  c.save()
  c.translate(x,y)
  c.scale(scale,scale)
  const path=new Path2D(landmarks[room.id])
  c.fillStyle=room.id==='tower'?'#63362a':'#292a27'
  c.fill(path)
  c.strokeStyle='#100f0e';c.lineWidth=3.4;c.stroke(path)
  c.strokeStyle=room.id==='tower'?'#ffbf8e':'#ead5ae';c.lineWidth=1.3;c.stroke(path)
  c.restore()
}

function parchment(c:Ink,w:number,h:number,large:boolean,random:()=>number){
  const shade=c.createRadialGradient(w*.5,h*.46,0,w/2,h/2,Math.hypot(w,h)/2)
  shade.addColorStop(0,large?'#393830':'#242a2aeb')
  shade.addColorStop(1,large?'#101314':'#090e10f5')
  c.fillStyle=shade
  c.fillRect(0,0,w,h)
  for(let i=0;i<w*h*.14;i++){
    const x=random()*w,y=random()*h
    c.fillStyle=random()>.52?'#e7c89316':'#07080834'
    c.fillRect(x,y,.6+random()*1.4,.5+random()*.7)
  }
  if(!large)return
  for(let i=0;i<6;i++){
    const x=w*random()
    line(c,'#d9cdab0f',.8,x,0,x+random()*12-6,h/2,x,h)
  }
  for(let i=1;i<14;i++){
    line(c,'#dac6a00e',.8,w*i/14,0,w*i/14,h)
    line(c,'#dac6a00e',.8,0,w*i/14,w,w*i/14)
  }
}

function village(c:Ink,p:Plan,random:()=>number){
  const {floor,scale,large,left,top}=p
  const X=(x:number)=>(x-left)*scale
  const Y=(z:number)=>(z-top)*scale
  const w=c.canvas.width/p.ratio,h=c.canvas.height/p.ratio
  // Scatter engraved pines outside the playable mask only.
  for(let i=0;i<(large?1600:720);i++){
    const x=random()*w,y=random()*h
    if(walkable(floor,{x:x/scale+left,z:y/scale+top},-1.45))continue
    const s=scale*(.8+random()*1.9)
    const base=large?'#a28b6473':'#b7a47953'
    line(c,'#0d1515b8',s*.35,x+.3,y-s*.8,x+.3,y+s*.75)
    for(let k=0;k<3;k++){
      const branch=s*(.25+.08*k),z=y+s*(.28*k-.85)
      line(c,base,.75,x-branch,z+s*.4,x,z,x+branch,z+s*.4)
    }
  }
  const ground=(padding:number,color:string)=>{
    c.fillStyle=c.strokeStyle=color
    for(const road of floor.roads){
      c.lineWidth=road.width*scale+padding*2
      c.beginPath()
      for(const a of road.path)c.lineTo(X(a.x),Y(a.z))
      c.stroke()
    }
    for(const room of floor.rooms){
      const width=room.w*scale+padding*2,height=room.h*scale+padding*2
      const x=X(room.x)-width/2,y=Y(room.z)-height/2
      c.beginPath();c.roundRect(x,y,width,height,1.3*scale);c.fill()
    }
  }
  ground(3.3,'#100f0b8a')
  ground(1.7,large?'#ad9063':'#8c7b5e')
  ground(.7,'#241e18')
  ground(0,large?'#5b5547':'#56534a')
  for(const road of floor.roads){
    c.setLineDash([1.4,large?4:2.5])
    c.strokeStyle='#e7ca8ccc'
    c.lineWidth=large?1.4:.9
    c.beginPath()
    for(const a of road.path)c.lineTo(X(a.x),Y(a.z))
    c.stroke()
    c.setLineDash([])
  }
  for(const room of floor.rooms){
    const x=X(room.x),y=Y(room.z),rw=room.w*scale,rh=room.h*scale
    for(let i=0;i<rw*rh*.1;i++){
      c.fillStyle=random()>.65?'#decba833':'#251f1936'
      c.fillRect(x+(random()-.5)*(rw-4),y+(random()-.5)*(rh-4),1,1)
    }
    for(const dx of [-1,1])for(const dy of [-1,1]){
      c.save()
      c.translate(x+dx*rw*.45,y+dy*rh*.44);c.scale(-dx,-dy)
      line(c,'#cbba9073',.8,0,rh*.29,0,0,rw*.23,0)
      for(let j=0;j<3;j++)line(c,'#251f19b3',.9,j*scale,0,(j+1)*scale,-scale)
      c.restore()
    }
    if(large)engraving(c,x,y-1.8*scale,room,Math.min(1.3,.27*scale))
    else if(room.id==='tower')engraving(c,x,y,room,.47)
  }
}

function prepare(floor:Floor,width:number,height:number,large:boolean,ratio:number):Plan{
  function layer(w:number,h:number){
    const canvas=document.createElement('canvas')
    canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(h*ratio)
    const c=canvas.getContext('2d')!
    c.scale(ratio,ratio);c.lineJoin=c.lineCap='round'
    return c
  }
  const {rooms}=floor
  const left=Math.min(...rooms.map(r=>r.x-r.w/2))-4
  const top=Math.min(...rooms.map(r=>r.z-r.h/2))-5
  const spanX=Math.max(...rooms.map(r=>r.x+r.w/2))-left+4
  const spanZ=Math.max(...rooms.map(r=>r.z+r.h/2))-top+5
  const radius=Math.min(width,height)*.47
  const scale=large?Math.min((width-18)/spanX,(height-10)/spanZ):radius/34
  const ox=(width-spanX*scale)*.5,oy=(height-spanZ*scale)*.5
  const paper=layer(width,height),frame=layer(width,height)
  const town=layer(spanX*scale,spanZ*scale)
  const p={width,height,large,floor,ratio,radius,scale,left,top,ox,oy,
    paper:paper.canvas,frame:frame.canvas,town:town.canvas}
  const random=rng(floor.seed^0x562ff24)
  parchment(paper,width,height,large,random)
  village(town,p,random)
  if(large){
    const r=Math.min(42,width*.078,height*.094)
    const east=rooms.find(r=>r.id==='crypt')!.x>0
    compass(frame,east?width-1.6*r:r*1.6,r*1.85,r,true)
    frame.strokeStyle='#b9a27560'
    frame.strokeRect(4.5,4.5,width-9,height-9)
    for(const x of [5,width-5])for(const y of [5,height-5])star(frame,x,y,4,brass)
  }else{
    compass(frame,width/2,height/2,radius,false)
  }
  return p
}

function label(c:Ink,room:Room,x:number,y:number,scale:number,done:boolean){
  const font=Math.max(11,Math.min(15,scale*3.5))
  c.font='bold '+font+'px '+serif
  c.textAlign='center';c.textBaseline='middle'
  const posY=y+4*scale
  c.fillStyle=done?'#abd4c6':'#f3dfbe'
  c.lineWidth=3.2
  c.strokeStyle='#1a1b1a'
  c.strokeText(room.name,x,posY)
  c.fillText(room.name,x,posY)
}

// Road arrows follow the first bend out of each safe room. Their direction
// reverses naturally if the player clears the opposite side of the loop first.
function markers(c:Ink,p:Plan,cleared:readonly Zone[]){
  const {floor,scale,large}=p
  for(const road of floor.roads){
    const a=cleared.includes(road.from)||road.from==='gate'
    const b=cleared.includes(road.to)
    if(a===b)continue
    const start=a?road.path[0]:road.path.at(-1)!,bend=road.path[1]
    c.save()
    c.translate(bend.x*scale,bend.z*scale)
    c.rotate(Math.atan2(bend.z-start.z,bend.x-start.x))
    const h=large?4:Math.min(3.5,scale*1.85)
    for(const weight of [3.5,1.75])
      line(c,weight>2?black:'#ffce81',weight,-h*.6,-h,h*.5,0,-h*.6,h)
    c.restore()
  }
  for(const room of floor.rooms){
    const done=cleared.includes(room.id)||room.id==='gate'
    const x=room.x*scale,y=room.z*scale
    if(large)label(c,room,x,y,scale,done)
    if(!large&&done){
      const dx=x-room.w*scale*.32,dy=y-room.h*scale*.32
      line(c,black,3,dx-2,dy,dx-.3,dy+1.7,dx+3,dy-2.4)
      line(c,'#9ecaba',1.6,dx-2,dy,dx-.3,dy+1.7,dx+3,dy-2.4)
    }else if(!large&&room.id!=='tower'){
      star(c,x,y,3.7,gold,.62)
    }
  }
}

export function drawAtlas(canvas:HTMLCanvasElement,floor:Floor,player:Point,cleared:readonly Zone[],
                          drops:readonly Drop[],enemies:readonly Unit[],large:boolean){
  const width=canvas.clientWidth,height=canvas.clientHeight
  if(width<20||height<20)return
  const ratio=Math.min(2,window.devicePixelRatio||1)
  let p=cache.get(canvas)
  if(!p||p.floor!==floor||p.width!==width||p.height!==height||p.large!==large||p.ratio!==ratio){
    p=prepare(floor,width,height,large,ratio)
    canvas.width=p.paper.width;canvas.height=p.paper.height
    cache.set(canvas,p)
  }
  const c=canvas.getContext('2d')!
  const {scale,ox,oy,left,top,radius}=p
  const x=large?ox-left*scale:width*.5-player.x*scale
  const y=large?oy-top*scale:height*.5-player.z*scale
  c.clearRect(0,0,canvas.width,canvas.height)
  c.save()
  c.scale(ratio,ratio)
  c.lineJoin=c.lineCap='round'
  if(!large){
    c.beginPath();c.arc(width/2,height/2,radius,0,tau);c.clip()
  }
  c.drawImage(p.paper,0,0,p.paper.width/ratio,p.paper.height/ratio)
  c.drawImage(p.town,x+left*scale,y+top*scale,p.town.width/ratio,p.town.height/ratio)
  c.translate(x,y)
  markers(c,p,cleared)
  for(const item of drops){
    const color=['#e6cf99','#7ec6f5','#d49aff','#ffbd4b'][item.quality]||gold
    star(c,item.x*scale,item.z*scale,large?6:4.4,color,.69)
  }
  for(const enemy of enemies)if(enemy.hp>0){
    const major=enemy.kind==='boss'||enemy.kind==='warden'
    const r=(large?2.9:2.2)*(major?1.6:1)
    const x=enemy.x*scale,y=enemy.z*scale
    if(enemy.kind==='rope')star(c,x,y,5.5,'#ffde93')
    else circle(c,x,y,r,'#f46a51',major?'#ffdf99':'#440c09',1.1)
  }
  const px=player.x*scale,py=player.z*scale
  const size=large?9:Math.min(7,radius/9)
  circle(c,px,py,size*.96,'#102628e0','#91e4ed',1)
  star(c,px,py,size,'#aef6ff',.41)
  circle(c,px,py,size*.27,'#fff')
  c.restore()
  c.drawImage(p.frame,0,0)
}
