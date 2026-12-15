import * as T from 'three'
import {Stage,shade} from './scenery'
import {actor,pose,regalia} from './actors'
import {modifiers,type Body,type World} from './world'
import {colors,s} from './character'
import {people,clamp,type Point} from './map'
import {chapters} from './story'
import {Backdrop} from './backdrop'
const tau=Math.PI*2
const ringGeometry=new T.RingGeometry(.966,1,84),circle=new T.CircleGeometry(1,64)
const beam=new T.CylinderGeometry(.018,.065,1,7)
const themes=[0xd7e2e2,0xf2c9aa,0xaaaaff,0xffdfb2,0xee8196]
const fogs=[0x242c30,0x321711,0x17253d,0x242020,0x230d1a]
export class View {
 renderer:T.WebGLRenderer
 camera:T.PerspectiveCamera|T.OrthographicCamera=new T.PerspectiveCamera(37,1,.3,62)
 cache?:Backdrop
 ray=new T.Raycaster()
 floor=new T.Plane(new T.Vector3(0,1,0),0)
 scene=new T.Scene()
 scenery=new Stage()
 sun=new T.DirectionalLight(0xd2eaff,2.35)
 ambient=new T.HemisphereLight(0xd5e0eb,0x786d67,1.35)
 fill=new T.PointLight(0xffe5cb,7,4.6)
 rigs=new Map<Body,T.Group>()
 labels=new Map<string,{x:number;y:number;w:number}>()
 decorations:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[]
 graphics:CanvasRenderingContext2D
 map:CanvasRenderingContext2D
 focus=new T.Vector3()
 pixel=1;zoom=1;width=0;height=0;quality=-1;level=-1;count=0
 constructor(public target:HTMLCanvasElement,hud:HTMLCanvasElement,minimap:HTMLCanvasElement){
  const probe=document.createElement('canvas').getContext('webgl2')
  const info=probe?.getExtension('WEBGL_debug_renderer_info')
  const software=!!info&&/swiftshader|llvmpipe|software/i.test(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL))
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  const renderer=this.renderer=new T.WebGLRenderer({canvas:target,antialias:!software,powerPreference:'high-performance'})
  if(software){
   this.camera=new T.OrthographicCamera(-10,10,7,-7,.3,62)
   this.cache=new Backdrop()
   T.DefaultLoadingManager.onLoad=()=>this.cache?.invalidate()
   renderer.shadowMap.autoUpdate=false
  }
  this.graphics=hud.getContext('2d')!;this.map=minimap.getContext('2d')!
  this.scene.add(this.scenery.root,this.sun,this.sun.target,this.ambient,this.fill)
  this.sun.castShadow=true
  this.sun.shadow.mapSize.set(1024,1024)
  Object.assign(this.sun.shadow.camera,{left:-15,right:15,bottom:-16,top:16,near:.1,far:54})
  this.sun.shadow.camera.updateProjectionMatrix()
  this.sun.shadow.normalBias=.034;this.sun.shadow.bias=-.00032
  renderer.shadowMap.type=software?T.BasicShadowMap:T.PCFShadowMap
  this.resize()
  window.addEventListener('resize',()=>this.resize())
 }
 resize(){
  this.width=innerWidth;this.height=innerHeight
  this.pixel=Math.min(2,window.devicePixelRatio)
  this.quality=s.quality
  const ratio=Math.min(this.pixel,Math.sqrt((s.quality?2300000:320000)/(this.width*this.height)))
  this.renderer.setPixelRatio(ratio)
  this.renderer.setSize(this.width,this.height,false)
  this.renderer.shadowMap.enabled=!!s.quality
  this.graphics.canvas.width=this.width*this.pixel;this.graphics.canvas.height=this.height*this.pixel
  this.graphics.setTransform(this.pixel,0,0,this.pixel,0,0)
  this.cache?.invalidate()
  if(this.camera instanceof T.PerspectiveCamera)this.camera.aspect=this.width/this.height
  this.camera.updateProjectionMatrix()
 }
 position(x:number,y:number){
  this.ray.setFromCamera(new T.Vector2(x*2/this.width-1,1-y*2/this.height),this.camera)
  return this.ray.ray.intersectPlane(this.floor,new T.Vector3())||new T.Vector3()
 }
 project(p:Point,h=0){
  const q=new T.Vector3(p.x,h,p.z).project(this.camera)
  return {x:(q.x+1)*this.width/2,y:(1-q.y)*this.height/2}
 }
 pick(x:number,y:number,g:World){
  for(const [id,m] of this.labels)if(Math.abs(m.x-x)<m.w&&Math.abs(m.y-y)<20)return id
  if(g.town){
   const door=this.project(people.gate,1.3)
   if(Math.abs(x-door.x)<.085*this.height&&Math.abs(y-door.y)<.092*this.height)return 'gate'
  }
  let best='',closest=Infinity
  for(const u of g.units.values()){
   if(!u.id)continue
   const p=this.project(u,u.boss?1.6:1)
   const d=Math.hypot((p.x-x)*1.3,p.y-y)
   if(d<Math.max(36,this.height*.083*(u.boss?1.7:1))&&d<closest){
    best=g.town?['smith','priest','daughter'][u.id-101]:String(u.id);closest=d
   }
  }
  return best
 }
 private disc(p:Point,size:number,color:string,opacity:number,shape:T.BufferGeometry=ringGeometry){
  let o=this.decorations[this.count++]
  if(!o){
   o=new T.Mesh(shape,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide}))
   this.decorations.push(o);this.scene.add(o)
  }
  o.visible=true;o.geometry=shape
  o.material.color.set(color);o.material.opacity=opacity
  o.rotation.x=shape===beam?0:-Math.PI*.5
  o.position.set(p.x,shape===beam?size/2:.045,p.z)
  if(shape===beam)o.scale.set(1,size,1);else o.scale.setScalar(size)
 }
 private effects(g:World){
  this.count=0
  for(const w of g.warnings){
   this.disc(w,w.r,'#e83513',.32,circle)
   this.disc(w,w.r,'#ff5735',.92)
   this.disc(w,w.r*(1-w.life/w.t),'#ffb18c',.96)
  }
  for(const d of g.drops){
   const color=colors[d.item.q]
   this.disc(d,.33,color,.95)
   this.disc(d,1.6+d.item.q*.48,color,Math.min(.86,d.life),beam)
  }
  if(g.ledger){
   this.disc(g.ledger,.58,'#ffdf7b',.94)
   this.disc(g.ledger,1.8,'#ffc236',.9,beam)
  }
  for(const r of g.rings){
   const t=r.life/.55,sz=r.r*(1-t*t*t)
   this.disc(r,sz,r.color,t)
   this.disc(r,sz,r.color,t*.23,circle)
  }
  for(const u of g.enemies){
   if(g.input.focus===u.id||u.boss||u.elite)this.disc(u,u.boss?1.55:.8,u.elite?'#ffb947':'#ff4327',.93)
   if(u.slow>0)this.disc(u,.75,'#36e8ff',.5,circle)
  }
  this.disc(g.player,.79,'#d6c49d',.6)
  if(g.seal.shield>0)this.disc(g.player,.9,'#b2d9e0',.54)
  if(g.input.walk)this.disc(g.input.walk,.33+.05*Math.sin(g.clock*13),'#ffdb85',.85)
  for(let i=this.count;i<this.decorations.length;i++)this.decorations[i].visible=false
 }
 private units(g:World){
  for(const [u,r] of this.rigs){
   if(g.units.get(u.id)!==u&&!g.corpses.includes(u)){
    this.scene.remove(r);this.rigs.delete(u)
    r.traverse(v=>{if(v instanceof T.SkinnedMesh)v.skeleton.dispose()})
   }
  }
  for(const u of [...g.units.values(),...g.corpses]){
   let m=this.rigs.get(u)
   if(!m){
    m=actor(u.boss&&s.trial>=0?['demon','pontiff','boss','boss','demon','pontiff','demon','pontiff'][s.trial]:u.boss&&s.chapter===3?'pontiff':u.type)
    m.add(shade(1.87,1.4));this.rigs.set(u,m);this.scene.add(m)
   }
   m.userData.tier=u.id===0?Math.max(s.gear[s.weapon].q,s.gear.armor.q):u.boss?(s.trial>=0?(s.trial+2)%4:[0,2,0,2,3][s.chapter]):u.elite?2:0
   m.scale.setScalar(u.boss?1.6:u.elite?1.26:u.id===0?1.12:1)
   const death=u.hp<=0&&u.id>0?1-u.flash/.55:0
   m.rotation.order='YXZ'
   m.rotation.y=Math.PI/2-u.angle;m.rotation.x=death*1.5
   m.position.set(u.x,-death*death*.85,u.z)
   if(!u.id){
    const {evade,dx,dz,nova,aim,traits}=g.motion
    const active=u.attack>=0
    // A dash still uses all eight collision checks immediately. Only ease
    // the visual travel during the protected part of the dodge.
    if(evade>=0){
     const trail=Math.max(0,1-evade*1.9)**2
     m.position.x+=dx*trail;m.position.z+=dz*trail
    }else if(active){
     const turn=aim-u.angle
     m.rotation.y-=Math.atan2(Math.sin(turn),Math.cos(turn))*clamp((1-u.attack)/.32,0,1)
    }
    Object.assign(m.userData,{evade,nova:nova&&active,traits:active?traits:s.mods[s.weapon],reverse:g.cast%2===0})
   }
   pose(m,g.clock+u.id*.52,u.moving,u.attack,u.id?'':s.weapon,u.flash>0&&death===0)
   if(!u.id)regalia(m,s.cosmetic?s.relics.length:0,s.aspect)
  }
 }
 private caption(x:number,y:number,label:string,color:string,size:number){
  const c=this.graphics
  c.font='bold '+size+'px Georgia,"Noto Serif TC","Noto Serif CJK TC",serif'
  c.lineWidth=3.5;c.strokeStyle='#020408ee';c.strokeText(label,x,y);c.fillStyle=color;c.fillText(label,x,y)
 }
 private annotate(g:World){
  const c=this.graphics,t=g.clock
  c.clearRect(0,0,this.width,this.height);c.textAlign='center'
  this.labels.clear()
  if(g.town){
   for(const [id,p] of Object.entries(people)){
    const gate=id==='gate'
    const point=this.project(p,gate?.36:2.31)
    const {y}=point
    const x=clamp(point.x,51,this.width-51)
    const name=id==='daughter'&&s.cleared?'瑪塔修女':id==='smith'&&s.ledger===2?'◆ 布蘭特':p.title
    const txt=gate?chapters[s.chapter].zone:point.x<51?'◀ '+name.split(' · ')[0]:point.x>this.width-51?name+' ▶':name
    const compact=this.width<800||this.height<540
    const size=compact?12:gate?17:14,w=txt.length*size*.53+(gate?22:12)
    c.save()
    const gradient=c.createLinearGradient(x-w-10,0,x+w+10,0)
    for(const [i,col] of [[0,'#0000'],[.19,'#020509df'],[.81,'#020509df'],[1,'#0000']] as const)gradient.addColorStop(i,col)
    c.fillStyle=gradient;c.fillRect(x-w-11,y-size-6,2*w+22,size+14)
    this.caption(x,y+1,txt,gate?'#edd5ac':'#ebdbbd',size)
    if(gate){
     c.strokeStyle='#f5bf6f';c.lineWidth=1
     c.beginPath();c.moveTo(x-w,y+7);c.lineTo(x+w,y+7);c.stroke()
     this.caption(x,y-size-8+Math.sin(t*3)*3,'◆','#ffd26c',17)
    }
    this.labels.set(id,{x,y:y-size/2,w});c.restore()
   }
  }else{
   for(const u of g.enemies){
    if(u.hp<=0||u.boss)continue
    const {x,y}=this.project(u,(u.type==='ghoul'?1.48:2.21)*(u.elite?1.25:1))
    const w=u.elite?75:50
    c.fillStyle='#150605';c.fillRect(x-w/2-2,y-1,w+4,7)
    c.fillStyle=u.elite?'#ffb249':'#cb2312';c.fillRect(x-w/2,y,w*u.hp/u.max,4)
    if(u.elite)this.caption(x,y-6,modifiers[u.trait]+' · 精英','#f5c067',13)
   }
   if(g.ledger){
    const d=this.project(g.ledger,2)
    const x=clamp(d.x,64,this.width-64),y=clamp(d.y,92,this.height-110)
    this.caption(x,y,'◇ 失蹤衛兵的糧冊','#ffdc82',15)
    this.labels.set('ledger',{x,y,w:68})
   }
   if(!g.enemies.length&&s.stage==='hunt'){
    const d=this.project({x:(g.area.x+g.goal.x)/2,z:g.area.z-10})
    const x=clamp(d.x,72,this.width-72),y=clamp(d.y,112,this.height-90)+4*Math.sin(t*3)
    this.caption(x,y,'▲　前往下一區','#ffde9a',16)
    this.labels.set('exit',{x,y,w:70})
   }
  }
  for(const d of g.drops){
   const a=this.project(d,.55)
   c.globalAlpha=Math.min(1,d.life*2)
   this.caption(a.x,a.y,d.item.name,colors[d.item.q],14)
  }
  for(const f of g.texts){
   const a=this.project(f,1.9)
   c.globalAlpha=Math.min(1,f.t*3);this.caption(a.x,a.y-65*(.88-f.t),f.msg,f.color,f.size)
  }
  c.globalAlpha=1
 }
 private mini(g:World){
  const m=this.map
  m.setTransform(1,0,0,1,160,160);m.fillStyle='#0c1216';m.fillRect(-160,-160,320,320)
  m.save()
  m.strokeStyle='#645f4c50';m.lineWidth=1
  for(let i=-320;i<=320;i+=26){
   m.beginPath();m.moveTo(-160,i-160);m.lineTo(160,i+160);m.moveTo(-160,i+160);m.lineTo(160,i-160);m.stroke()
  }
  for(let j=0;j<60;j++){
   m.fillStyle=j%5?'#b4955066':'#ead3a2'
   m.fillRect(-1,-153,2,j%5?6:11);m.rotate(tau/60)
  }
  m.restore()
  const factor=g.town?13:8
  const p=(u:Point)=>({x:(u.x-g.player.x)*factor,y:(u.z-g.player.z)*factor})
  m.strokeStyle='#947953';m.lineWidth=2
  m.fillStyle='#433931'
  for(let i=0;i<g.rooms.length;i++){
   const a=g.rooms[i],q=p(a)
   if(i){
    const b=p(g.rooms[i-1])
    m.beginPath();m.moveTo(b.x,b.y);m.lineTo(q.x,q.y);m.strokeStyle='#463c32';m.lineWidth=33;m.stroke()
   }
   m.strokeStyle='#b89c6a';m.lineWidth=2
   const w=factor*a.width,h=factor*a.length
   m.beginPath()
   m.roundRect(q.x-w,q.y-h,w*2,h*2,12);m.fill();m.stroke()
   m.save();m.translate(q.x,q.y)
   m.strokeStyle='#827157'
   for(const d of [.38,.48]){m.beginPath();m.arc(0,0,w*d,0,tau);m.stroke()}
   for(let j=0;j<8;j++){m.beginPath();m.moveTo(-7,0);m.lineTo(0,h*.88);m.lineTo(7,0);m.stroke();m.rotate(tau/8)}
   m.restore()
   for(const j of [1,-1])for(const k of [1,-1]){m.fillStyle='#73634c';m.fillRect(q.x+w*j-10,q.y+h*k-10,20,20);m.fillStyle='#433931'}
  }
  for(const u of g.units.values()){
   if(!u.id)continue
   const q=p(u)
   m.beginPath();m.fillStyle=g.town?'#ffd67d':u.elite?'#ffb43d':'#ff5037';m.arc(q.x,q.y,u.boss?13:6,0,tau);m.fill()
  }
  const next=p(g.town?people.gate:g.goal)
  m.fillStyle='#c5e2dd';m.fillRect(next.x-7,next.y-7,14,14)
  if(g.ledger){const q=p(g.ledger);m.fillStyle='#ffdd60';m.fillRect(q.x-6,q.y-6,12,12)}
  m.rotate(g.player.angle)
  m.fillStyle='#fff3be';m.strokeStyle='#28140b';m.lineWidth=3
  m.beginPath();m.moveTo(18,0);m.lineTo(-11,-12);m.lineTo(-7,0);m.lineTo(-11,12);m.closePath();m.stroke();m.fill()
 }
 draw(g:World,dt:number){
  if(this.quality!==s.quality)this.resize()
  const p=g.player
  if(this.level!==g.levelID){
   this.level=g.levelID;this.scenery.setup(g.rooms);this.cache?.invalidate()
   this.focus.set(p.x,0,p.z)
   const type=g.town?0:s.chapter
   this.scene.background=new T.Color(fogs[type]);this.scene.fog=new T.Fog(fogs[type],18,36)
   this.sun.color.set(themes[type])
  }
  const aspect=this.width/this.height
  const zoom=clamp(1.05/aspect,1,1.29)*this.zoom*(g.town?1.09:1.1)
  // Keep enemies in front of the player visible, especially on entering a chamber.
  const bias=g.town?0:clamp((g.area.z-p.z)*.56,-3.45,2.2)*Math.min(zoom,1)
  const shift=g.town?0:clamp((g.area.x-p.x)*.38,-1.4,1.4)*Math.min(1,aspect)
  this.focus.lerp(new T.Vector3(p.x+shift,0,p.z+bias),1-Math.exp(-dt*9))
  const {x,z}=this.focus
  if(this.camera instanceof T.OrthographicCamera){
   const height=6.8*zoom
   if(this.camera.top!==height)this.cache?.invalidate()
   this.camera.top=height;this.camera.bottom=-height;this.camera.right=height*aspect;this.camera.left=-height*aspect
   this.camera.updateProjectionMatrix()
  }
  this.camera.position.set(x+g.quake*(Math.random()-.5),14.55*zoom,z+13.42*zoom)
  this.camera.lookAt(x,0,z-.5)
  this.camera.updateMatrixWorld()
  this.sun.position.set(x-7,17,z-7);this.sun.target.position.set(x,0,z)
  this.fill.position.set(p.x+.6,2.9,p.z+1.2)
  this.scenery.update(x,z,g.clock,!!s.quality)
  this.units(g);this.effects(g)
  if(this.cache&&this.camera instanceof T.OrthographicCamera)
   this.cache.draw(this.renderer,this.scene,this.scenery.root,this.scenery.live,this.camera,!!s.quality)
  else this.renderer.render(this.scene,this.camera)
  this.annotate(g);this.mini(g)
 }
}
