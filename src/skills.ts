import * as THREE from 'three'

type Entry = { name: string; desc: string }
export const weapons: Record<string, Entry & {range:number; cooldown:number}> = {
  sword:   { name:'長劍', desc:'橫斬前方寬弧內的所有敵人。', range:2.8, cooldown:.50 },
  bow:     { name:'長弓', desc:'射出高速箭矢，命中第一個目標。', range:12, cooldown:.47 },
  staff:   { name:'法杖', desc:'發射追蹤魔彈，在接觸時爆開。', range:10.5, cooldown:.62 },
  axe:     { name:'戰斧', desc:'弧形重劈，對受傷的敵人追加傷害。', range:3, cooldown:.73 },
  daggers: { name:'雙匕', desc:'雙刃交錯連刺，同一目標可承受兩擊。', range:2.2, cooldown:.32 },
  spear:   { name:'長槍', desc:'突刺一線上的敵人，槍尖傷害更高。', range:4.2, cooldown:.55 },
  hammer:  { name:'戰鎚', desc:'撼地重鎚，在落點釋放範圍衝擊。', range:3.2, cooldown:.85 },
  tome:    { name:'魔典', desc:'在瞄準處展開法陣，短暫延遲後降下裁決。', range:9.5, cooldown:.76 }
}
export const traits: Record<string,Entry> = {
  spin:       { name:'迴轉', desc:'近戰環斬一周，遠程向四周齊射。' },
  crack:      { name:'裂地', desc:'重擊或彈著時向前撕開連續裂縫。' },
  split:      { name:'分裂', desc:'命中時彈射兩枚追擊附近敵人的碎片。' },
  fire:       { name:'火球', desc:'命中引爆火球。若有裂地，火球從裂縫中躍出。' },
  lightning:  { name:'雷電', desc:'命中招來落雷，電弧再跳向附近敵人。' },
  frost:      { name:'冰霜', desc:'冰晶爆開，使附近敵人緩速兩秒。' },
  blood:      { name:'汲血', desc:'汲取部分傷害恢復生命，每擊有吸收上限。' },
  pierce:     { name:'貫穿', desc:'飛彈可多穿過三人。近戰射出穿透劍氣。' },
  return:     { name:'折返', desc:'飛彈回到身邊並再次傷敵。近戰擲出迴刃。' },
  homing:     { name:'追獵', desc:'飛彈轉向尋敵，近戰追加一枚追魂刃。' },
  multi:      { name:'多重', desc:'主攻兩側各追加一道較弱的攻擊。' },
  poison:     { name:'劇毒', desc:'毒素侵蝕命中的敵人，持續三秒。' },
  shadow:     { name:'影襲', desc:'側面浮現殘影，同步使出一次弱化攻擊。' },
  echo:       { name:'迴響', desc:'短暫延遲後，再施放一次弱化主攻。' },
  totem:      { name:'圖騰', desc:'立起守望石，每秒射出靈箭，最多兩座。' },
  trap:       { name:'陷阱', desc:'埋下符文雷，敵人靠近便引爆，最多三枚。' },
  blast:      { name:'爆破', desc:'命中處再爆發一次大範圍衝擊。' },
  critical:   { name:'致命', desc:'暴擊時降下斬首刃，普通命中亦有兩成機會觸發。' },
  bleed:      { name:'流血', desc:'割開傷口，持續失血，移動時傷害加倍。' },
  chain:      { name:'連鎖', desc:'在附近敵人間額外彈射三次，可延長雷鏈。' },
  summon:     { name:'召喚', desc:'喚來追獵敵人的飛刃精靈，最多兩隻。' },
  holy:       { name:'聖裁', desc:'目標遭聖光貫體，並回復少量生命。' },
  dashstrike: { name:'突襲', desc:'額外放出一道向前衝刺的穿透幻刃。' },
  burn:       { name:'燃燒', desc:'命中處留下持續灼傷敵人的火海。' }
}

const forms:Record<string,string[]> = {
  sword:['揮擊','迴旋斬','裂地斬','地裂迴旋斬','碎影斬'],
  bow:['穿雲箭','環形箭雨','裂地箭','震地箭雨','彈射箭'],
  staff:['星芒彈','星環爆裂','斷層術','大地星環','分光彈'],
  axe:['重劈','旋風劈','撼地重劈','撼地旋風','碎刃劈'],
  daggers:['交錯刺','刃舞','地刺','棘輪刃舞','碎牙刺'],
  spear:['穿心刺','橫掃','裂岩槍','震波迴槍','千鋒刺'],
  hammer:['重鎚','風暴鎚','崩山鎚','天崩輪','碎山鎚'],
  tome:['星之裁決','星環祭','斷界印','天裂儀','碎星印']
}
export function skillName(weaponId:string,traitIds:string[]):string {
  const t=new Set(traitIds)
  const form=Number(t.has('spin'))+2*Number(t.has('crack'))
  const base=(forms[weaponId] || forms.sword)[form || (t.has('split')?4:0)]
  const elemental=['fire','lightning','frost','holy','poison','blood','burn','bleed']
  const prefixes:Record<string,string>={fire:'炎獄',lightning:'連雷',frost:'寒霜',blood:'汲血'}
  const prefix=elemental.find(id=>t.has(id)) || traitIds.find(id=>!['spin','split','crack'].includes(id))
  return (prefix?(prefixes[prefix] || traits[prefix]?.name || ''):'')+base
}

type Pos={x:number; z:number}
type Pos3=Pos & {y:number}
interface Enemy extends Pos {hp:number; boss:boolean; slow:number}
interface Game {
  player:Pos
  enemies:Enemy[]
  hit(e:Enemy,damage:number,colorCSS:string):boolean
  heal(amount:number):void
  shake(amount:number):void
  sound(id:string):void
}
const {cos,sin,atan2,hypot,PI,random,min,max,abs}=Math
const tau=PI*2
const clamp=(v:number)=>max(0,min(1,v))
const flat=(p:Pos):Pos=>({x:p.x,z:p.z})
const at=(p:Pos,a:number,d:number,y=.075):Pos3=>({x:p.x+d*cos(a),z:p.z+d*sin(a),y})
const up=(p:Pos,y=1):Pos3=>({x:p.x,z:p.z,y})
const lerp=(a:Pos3,b:Pos3,t:number):Pos3=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})
const distance=(a:Pos,b:Pos)=>hypot(a.x-b.x,a.z-b.z)
const angle=(a:Pos,b:Pos)=>atan2(b.z-a.z,b.x-a.x)
const diff=(a:number,b:number)=>atan2(sin(b-a),cos(b-a))
const rnd=(lo:number,hi:number)=>lo+random()*(hi-lo)
const white=new THREE.Color('#f4e6cd')
const dark=new THREE.Color('#141313')
const dust=new THREE.Color('#a69580')
const grit=new THREE.Color('#675c50')
const iron=new THREE.Color('#989083')
const shaft=new THREE.Color('#805a37')
const soot=new THREE.Color('#362f2a')
const ember=new THREE.Color('#df5726')
// The small damage labels double as stable hit tags. Keep them independent of
// the pigments chosen for trails and sparks so visual tuning never changes DPS.
function palette(hue:string,accent:string,css:string){
  return {hue:new THREE.Color(hue),hot:new THREE.Color(accent),css}
}
type Palette=ReturnType<typeof palette>
const steel=palette('#8e8981','#f3e4cf','#fff6d5'), arcane=palette('#796583','#e0c4d8','#e9c9ff')
const flame=palette('#cf4d1a','#ffd68c','#ffdb72'), frost=palette('#548e9a','#cdedeb','#dbfcff')
const blood=palette('#940e13','#f18465','#ff9985'), venom=palette('#72873d','#c7dc78','#ceff85')
const storm=palette('#526eb1','#d4e7ff','#d8f6ff'), holy=palette('#ce9d55','#ffefc1','#ffffdf')
const shadow=palette('#5f496d','#c3a4cb','#d19bff')
export function hitElement(color:string){
  switch(color){
    case flame.css:return 'fire' as const
    case frost.css:return 'ice' as const
    case storm.css:return 'lightning' as const
    case venom.css:return 'poison' as const
    case arcane.css:case shadow.css:return 'dark' as const
    default:return 'physical' as const
  }
}
function castColor(t:Set<string>,w:string):Palette{
  if(t.has('fire')||t.has('burn'))return flame
  if(t.has('lightning'))return storm
  if(t.has('frost'))return frost
  if(t.has('poison'))return venom
  if(t.has('blood')||t.has('bleed'))return blood
  if(t.has('holy'))return holy
  if(t.has('shadow'))return shadow
  return w==='staff'||w==='tome'?arcane:steel
}

// Dynamic triangle and particle batches. Spawning a spell never allocates
// a GPU resource. Each batch uploads only the part of its buffers in use.
class Batch {
  readonly geometry=new THREE.BufferGeometry()
  readonly pos:THREE.BufferAttribute
  readonly tint:THREE.BufferAttribute
  readonly sizes?:THREE.BufferAttribute
  count=0
  constructor(readonly capacity:number,points=false){
    const attribute=(name:string,n:number)=>{
      const buffer=new THREE.BufferAttribute(new Float32Array(capacity*n),n)
      buffer.setUsage(THREE.StreamDrawUsage)
      this.geometry.setAttribute(name,buffer)
      return buffer
    }
    this.pos=attribute('position',3)
    this.tint=attribute('color',4)
    if(points)this.sizes=attribute('radius',1)
    this.geometry.setDrawRange(0,0)
  }
  vertex(p:Pos3,c:THREE.Color,alpha:number){
    const n=this.count++
    this.pos.setXYZ(n,p.x,p.y,p.z)
    this.tint.setXYZW(n,c.r,c.g,c.b,clamp(alpha))
  }
  tri(a:Pos3,b:Pos3,c:Pos3,col:THREE.Color,alpha:number,ab=alpha,ac=alpha){
    if(this.count+3>this.capacity)return
    this.vertex(a,col,alpha)
    this.vertex(b,col,ab)
    this.vertex(c,col,ac)
  }
  quad(a:Pos3,b:Pos3,c:Pos3,d:Pos3,col:THREE.Color,alpha:number,inner=alpha){
    this.tri(a,b,c,col,alpha,alpha,inner)
    this.tri(c,d,a,col,inner,inner,alpha)
  }
  point(p:Pos3,r:number,col:THREE.Color,alpha:number){
    if(this.count>=this.capacity || alpha<=0 || r<=0)return
    this.sizes!.setX(this.count,r)
    this.vertex(p,col,alpha)
  }
  line(a:Pos3,b:Pos3,w:number,col:THREE.Color,alpha:number,tail=alpha){
    const dx=b.x-a.x,dz=b.z-a.z
    const d=hypot(dx,dz)
    const u=d<.01?w:dz*w/d, v=d<.01?0:-dx*w/d
    this.quad({x:a.x+u,y:a.y,z:a.z+v},{x:a.x-u,y:a.y,z:a.z-v},
      {x:b.x-u,y:b.y,z:b.z-v},{x:b.x+u,y:b.y,z:b.z+v},col,alpha,tail)
  }
  ring(p:Pos,r:number,w:number,col:THREE.Color,alpha:number,y=.08,n=32,rot=0){
    if(r<=0 || alpha<=0)return
    let a=at(p,rot,r,y), b=at(p,rot,max(.01,r-w),y)
    for(let j=1;j<=n;j++){
      const theta=rot+tau*j/n
      const c=at(p,theta,r,y), d=at(p,theta,max(.01,r-w),y)
      this.quad(a,c,d,b,col,alpha)
      a=c;b=d
    }
  }
  // Soft-edged dirt plumes stay in the existing normal-blended batch. Using
  // additive light here would turn clustered impacts into white discs.
  puff(p:Pos3,r:number,col:THREE.Color,alpha:number,rot:number){
    let a=at(p,rot,r,p.y)
    for(let j=1;j<=7;j++){
      const theta=rot+j*tau/7
      const b=at(p,theta,j%2?r:.76*r,p.y+sin(theta)*r*.42)
      this.tri(a,b,p,col,0,0,alpha)
      a=b
    }
  }
  crystal(p:Pos3,r:number,h:number,col:THREE.Color,alpha:number,rot=0){
    const peak=up(p,p.y+h),bottom=up(p,p.y-h*.68)
    let a=at(p,rot,r,p.y)
    for(let j=1;j<=4;j++){
      const b=at(p,rot+j*PI/2,r,p.y)
      const opacity=alpha*(j%2 ? .87:.44)
      this.tri(a,b,peak,col,opacity,opacity,alpha)
      this.tri(b,a,bottom,col,opacity,opacity,alpha*.3)
      a=b
    }
  }
  flush(){
    this.geometry.setDrawRange(0,this.count)
    if(this.count)for(const a of [this.pos,this.tint,this.sizes]){
      if(!a)continue
      a.clearUpdateRanges()
      a.addUpdateRange(0,this.count*a.itemSize)
      a.needsUpdate=true
    }
    this.count=0
  }
}

class Painter {
  light=new Batch(54000)
  solid=new Batch(18000)
  glow=new Batch(3200,true)
  group=new THREE.Group()
  private materials:THREE.Material[]=[]
  constructor(scene:THREE.Scene){
    this.group.name='第八聖徒 · 技能特效'
    const mesh=(batch:Batch,blending:THREE.Blending,order:number)=>{
      const mat=new THREE.MeshBasicMaterial({
        vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false,
        toneMapped:false,blending,fog:false
      })
      mat.forceSinglePass=true
      const obj=new THREE.Mesh(batch.geometry,mat)
      obj.frustumCulled=false;obj.renderOrder=order
      this.materials.push(mat)
      this.group.add(obj)
    }
    mesh(this.solid,THREE.NormalBlending,3)
    mesh(this.light,THREE.AdditiveBlending,4)
    const particles=new THREE.ShaderMaterial({
      vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
      blending:THREE.AdditiveBlending,uniforms:{screenHeight:{value:1080}},
      vertexShader:`
        attribute float radius;
        uniform float screenHeight;
        varying vec4 haze;
        void main(){
          haze=color;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          gl_PointSize=clamp(radius*projectionMatrix[1][1]*screenHeight/gl_Position.w,1.0,240.0);
        }`,
      fragmentShader:`
        varying vec4 haze;
        void main(){
          vec2 uv=gl_PointCoord*2.0-1.0;
          float d=length(uv);
          float intensity=pow(max(0.0,1.0-d),3.25);
          gl_FragColor=vec4(haze.rgb,haze.a*intensity);
          #include <colorspace_fragment>
        }`
    })
    const cloud=new THREE.Points(this.glow.geometry,particles)
    const viewport=new THREE.Vector4()
    cloud.onBeforeRender=renderer=>{
      renderer.getCurrentViewport(viewport)
      particles.uniforms.screenHeight.value=viewport.w
    }
    cloud.frustumCulled=false;cloud.renderOrder=5
    this.materials.push(particles)
    this.group.add(cloud)
    scene.add(this.group)
  }
  flush(){
    this.light.flush();this.solid.flush();this.glow.flush()
    this.group.visible=!!(this.light.geometry.drawRange.count || this.solid.geometry.drawRange.count || this.glow.geometry.drawRange.count)
  }
  dispose(){
    this.group.removeFromParent()
    this.group.clear()
    for(const m of this.materials)m.dispose()
    for(const v of [this.light,this.glow,this.solid])v.geometry.dispose()
  }
}

interface Cast {
  w:string
  traits:Set<string>
  col:Palette
  power:number
  healed:number
  budget:number
  bursts:number
  rifts:number
  sounds:Set<string>
  marks:Set<Enemy>
  crits:Set<Enemy>
  scorched:Map<Enemy,number>
}
type ShotKind='arrow'|'orb'|'shard'|'ember'|'blade'|'soul'|'lance'
interface Shot extends Pos3 {
  a:number; age:number; distance:number; range:number; target?:Enemy
  speed:number; kind:ShotKind; damage:number; cast:Cast; col:Palette
  visited:Set<Enemy>; pierces:number; returning:boolean; main:boolean
}
interface Device extends Pos {
  kind:'trap'|'summon'|'totem'
  age:number; life:number; next:number; cast:Cast
}
interface Spark extends Pos3 {vx:number;vy:number;vz:number;col:Palette;age:number;life:number;size:number}
type Effect={age:number;life:number;paint:(t:number)=>void}
type Task={wait:number;run:(g:Game)=>void}
const speeds:Record<ShotKind,number>={arrow:22,orb:14,shard:18,ember:9,blade:17,soul:16,lance:28}

function nearest(g:Game,p:Pos,reach:number,skip?:Set<Enemy>,aim?:number,cone=PI){
  let target:Enemy|undefined
  for(const e of g.enemies){
    if(e.hp<=0 || skip?.has(e))continue
    const d=distance(p,e)
    if(d>=reach || (aim!==undefined && abs(diff(aim,angle(p,e)))>cone))continue
    reach=d;target=e
  }
  return target
}

export class Combat {
  private painter:Painter
  private effects:Effect[]=[]
  private tasks:Task[]=[]
  private shots:Shot[]=[]
  private devices:Device[]=[]
  private sparks:Spark[]=[]
  private reverse=false
  private disposed=false
  constructor(scene:THREE.Scene){this.painter=new Painter(scene)}
  private fx(life:number,paint:(t:number)=>void){
    if(this.effects.length<340)this.effects.push({age:0,life,paint})
  }
  private delay(wait:number,run:(g:Game)=>void){
    if(this.tasks.length<420)this.tasks.push({wait,run})
  }
  private audio(g:Game,c:Cast,id:string){
    if(!c.sounds.has(id)){c.sounds.add(id);g.sound(id)}
  }
  private scatter(p:Pos3,col:Palette,n=10,force=1){
    for(let i=0;i<n && this.sparks.length<680;i++){
      const a=random()*tau, speed=rnd(1,4.5)*force
      this.sparks.push({...p,vx:cos(a)*speed,vz:sin(a)*speed,vy:rnd(.2,4.6)*force,
        col,age:0,life:rnd(.17,.53),size:rnd(.01,.032)})
    }
  }
  private impact(p:Pos3,col:Palette,scale=1){
    this.scatter(p,col,6,scale)
    const theta=p.x*4.43+p.z*3.21
    this.fx(.16,t=>{
      const {glow,light}=this.painter,fade=1-t
      glow.point(p,scale*.98*fade,col.hue,.78)
      glow.point(p,.34*fade,col.hot,.95)
      const length=scale*.42*fade
      const edge=at(p,theta,length,p.y+.27*fade)
      light.line(at(p,theta,-length*.41,p.y-.08),edge,.026*fade,col.hot,.92,.17)
    })
  }
  private disturb(p:Pos,r:number,rock=false){
    const phase=p.x*2.33-p.z*1.17
    const {solid}=this.painter
    this.fx(.58,t=>{
      const fade=1-t
      const radius=r*(.08+.83*(1-fade**4))
      for(let j=0;j<7;j++){
        const a=phase+j*2.4
        const q=at(p,a,radius*(j%2?.82:1),.12+.42*t)
        solid.puff(q,r*(.21+.41*t),dust,.32*fade,a)
        if(!rock||t>.77||j>4)continue
        // Ballistic stone chips with an uneven top catching the rim light.
        const u=t/.77,rotation=a+t*8
        const chip=at(p,a,r*(.17+u*.82),.09+u*(1-u)*(1.17+j*.38))
        const base=at(chip,rotation,-.105,chip.y-.035)
        const tip=at(chip,rotation,.082,chip.y+.079)
        const edge=at(chip,rotation-1.46,.086,chip.y)
        solid.tri(base,edge,tip,grit,.95)
        solid.tri(base,at(chip,rotation+1.57,.063,chip.y),tip,iron,.84)
        solid.tri(base,up(chip,chip.y-.13),edge,dark,.87)
      }
    })
  }
  private pulse(p:Pos,r:number,col:Palette,y=.10,ice=false){
    const center=up(p,y)
    this.scatter(center,col,ice?13:9)
    if(!ice)this.disturb(center,r,col===steel||r>2)
    this.fx(ice ? .53:.37,t=>{
      const {light,glow,solid}=this.painter
      const fade=1-t,radius=r*(1-fade**3)
      // A broken wave reads as an impact and leaves red enemy tells legible.
      let near=at(center,0,radius,y)
      for(let j=1;j<=24;j++){
        const next=at(center,j*tau/24,radius*(1+.052*sin(j*4.1)),y+.035*sin(j*2.1))
        if(j%4){
          light.line(near,next,.057*fade,col.hue,.41*fade,.18*fade)
          light.line(near,next,.019*fade,col.hot,.74*fade,.29*fade)
        }
        near=next
      }
      glow.point(center,r*1.2,col.hue,.55*fade)
      if(col===flame)for(let j=0;j<6;j++){
        const a=2.4*j
        const foot=at(center,a,radius*.64,.12)
        const tip=at(foot,a,.16+t*.21,.08+(.46+.34*sin(j*8))*sin(t*PI))
        light.tri(at(foot,a+1.55,.12),at(foot,a-1.55,.13),tip,flame.hue,.74*fade,.56*fade,.03)
        light.line(foot,tip,.046,flame.hot,fade*.71,0)
      }
      if(ice)for(let i=0;i<10;i++){
        const a=i*tau/10,h=.58+.39*sin(i*13.23)
        const p=at(center,a,radius*.83,.13)
        const apex=at(p,a,.44,.15+sin(t*PI)*h)
        const left=at(p,a+1.57,.17),right=at(p,a-1.57,.17)
        solid.tri(left,right,apex,frost.hue,.4,.68,fade)
        light.line(left,apex,.025,frost.hot,.85*fade)
      }
    })
  }
  private seal(p:Pos,r:number,color:Palette,rotation:number,alpha:number,y=.09){
    const {light,solid}=this.painter
    solid.ring(p,r+.021,.083,dark,.62*alpha,y,24)
    light.ring(p,r,.033,color.hot,alpha*.67,y+.002,24)
    // Eight weathered marks recall the church door without a luminous grid.
    for(let j=0;j<8;j++){
      const a=rotation*.15+j*PI/4
      const tip=at(p,a,r*(j%2?.73:.58),y),a1=at(p,a+.057,r*.9,y),a2=at(p,a-.057,r*.9,y)
      light.tri(tip,a1,a2,color.hot,alpha*.18,alpha*.76,alpha*.76)
    }
  }
  private slash(p:Pos,a:number,arc:number,r:number,col:Palette,slam:boolean,reverse:boolean,heavy=false){
    const center=flat(p)
    this.fx(arc>=tau ? .39:.28,t=>{
      const {light,glow,solid}=this.painter
      const head=min(1,t*1.48+.06),tail=max(0,(t-.39)/.61)
      const fade=clamp((1-t)*1.87)
      const n=arc>PI?32:18
      const sample=(u:number)=>{
        const frac=tail+(head-tail)*u
        const theta=a+(reverse?-1:1)*(frac-.5)*arc
        const h=slam?.18+1.9*max(0,1-frac*1.8):.95+sin(frac*PI-1.5)*(reverse ? .38:-.38)
        const pinch=sin(PI*u)**.71
        const width=(heavy ? .31:.22)*r*pinch
        return {edge:at(center,theta,r,h),inner:at(center,theta,r-width,h*.86),outer:at(center,theta,r+.065,h+.021),pinch}
      }
      let last=sample(0)
      for(let i=1;i<=n;i++){
        const v=sample(i/n)
        const taper=(v.pinch+last.pinch)*.5
        solid.quad(last.edge,v.edge,v.inner,last.inner,col.hue,.45*taper*fade,0)
        light.line(last.edge,v.edge,.053*taper,col.hue,.31*fade)
        light.line(last.edge,v.edge,.021*taper,col.hot,.83*fade)
        if(i>n*.44&&i<n*.81)light.line(last.outer,v.outer,.009,col.hot,.45*fade)
        if(i%5===0)glow.point(v.edge,.5,col.hue,.27*fade)
        last=v
      }
      glow.point(last.edge,.51,col.hot,fade*.8)
    })
  }
  private path(a:Pos3,b:Pos3,rough:number,steps:number){
    const spine=[a]
    for(let i=1;i<steps;i++){
      const p=lerp(a,b,i/steps)
      p.x+=rnd(-rough,rough);p.z+=rnd(-rough,rough)
      if(a.y>.25||b.y>.25)p.y+=rnd(-rough,rough)
      spine.push(p)
    }
    spine.push(b)
    return spine
  }
  private bolt(a:Pos3,b:Pos3,col:Palette){
    const path=this.path(a,b,.25,11)
    const forks=[3,6,8].map(i=>this.path(path[i],at(path[i],random()*tau,rnd(.42,1.1),path[i].y-.46),.11,5))
    this.fx(.23,t=>{
      const {light,glow}=this.painter
      const fade=(1-t)*(.8+.2*cos(t*24))
      for(const line of [path,...forks]){
        const w=line===path ? .024:.011
        for(let j=1;j<line.length;j++){
          const u=line[j-1],v=line[j]
          if(line===path)light.line(u,v,w*3.6,col.hue,.36*fade)
          light.line(u,v,w,col.hot,line===path?fade:fade*.66*(1-j*.14))
          if(line===path&&j%2)glow.point(v,.53,col.hue,fade*.49)
        }
      }
    })
  }
  private pillar(p:Pos,col:Palette,r:number){
    const base=up(p,.09),top=up(p,5.6)
    this.fx(.43,t=>{
      const {light,glow}=this.painter
      const fade=1-t
      this.seal(base,r*(.92+t*.14),col,t,fade)
      for(let i=0;i<2;i++){
        const a=i*PI/2
        const w=(.34+.11*i)*fade
        light.quad(at(base,a,w,base.y),at(base,a,-w,base.y),at(top,a,-w*.58,top.y),at(top,a,w*.58,top.y),col.hue,fade*.41,.01)
      }
      light.line(base,top,.044*fade,col.hot,fade*.83,0)
      glow.point(up(base,.74),1.19*fade,col.hue,.83)
    })
  }

  attack(g:Game,a:number,weaponId:string,traitIds:string[],power:number,windup=0){
    if(this.disposed || !weapons[weaponId])return
    // Keep the committed origin/aim when moving or swapping during a swing.
    // Legendary procs and echoes already have their own timers.
    const p=flat(g.player)
    if(windup>0&&this.tasks.length<420){
      this.delay(windup,world=>this.release(world,p,a,weaponId,traitIds,power))
    }else this.release(g,p,a,weaponId,traitIds,power)
  }
  private release(g:Game,p:Pos,a:number,weaponId:string,traitIds:string[],power:number){
    const t=new Set(traitIds)
    const c:Cast={w:weaponId,traits:t,power,col:castColor(t,weaponId),healed:0,budget:34,bursts:0,
      rifts:0,sounds:new Set(),marks:new Set(),crits:new Set(),scorched:new Map()}
    this.reverse=!this.reverse
    const ranged=weaponId==='bow'||weaponId==='staff'||weaponId==='tome'
    this.audio(g,c,weaponId==='bow'?'arrow':ranged?'magic':t.has('crack')?'crack':'swing')
    this.strike(g,c,p,a,1,true,c.col)
    if(t.has('multi')){
      for(const sign of [-1,1]){
        this.strike(g,c,p,a+sign*(ranged ? .32:.86),.37,false,c.col)
      }
    }
    if(t.has('shadow')){
      const pos=at(p,a+PI/2,1.28)
      this.fx(.38,u=>this.seal(pos,.68,shadow,u*2,1-u))
      this.strike(g,c,pos,a-.28,.42,false,shadow)
    }
    if(t.has('echo'))this.delay(.34,world=>this.strike(world,c,p,a,.52,false,c.col))
    if(t.has('dashstrike')){
      this.launch(c,p,a,'lance',power*.52,6,undefined,false,shadow)
      this.slash(p,a,1.4,1.5,shadow,false,this.reverse)
    }
    if(!ranged && (t.has('pierce')||t.has('return')||t.has('homing'))){
      const target=t.has('homing')?nearest(g,p,8):undefined
      this.launch(c,p,a,'blade',power*.52,6.5,target)
    }
    if(t.has('totem'))this.place('totem',c,at(p,a-PI/2,1.45))
    if(t.has('summon'))this.place('summon',c,at(p,a+PI/2,1.25))
    if(t.has('trap')){
      const target=nearest(g,p,weapons[c.w].range+.5,undefined,a,.66)
      this.place('trap',c,target?flat(target):at(p,a,2.1))
    }
  }

  private strike(g:Game,c:Cast,p:Pos,a:number,scale:number,main:boolean,col:Palette){
    const t=c.traits,w=c.w,range=weapons[w].range,damage=c.power*scale
    const spin=t.has('spin')&&main
    const crack=t.has('crack')&&main
    if(w==='bow'||w==='staff'){
      const kind=w==='bow'?'arrow':'orb',n=spin?(w==='bow'?8:6):1
      for(let i=0;i<n;i++){
        const d=a+i*tau/n
        const target=w==='staff'||t.has('homing') ? nearest(g,p,range+.5,undefined,d,i ? .48:1) : undefined
        const amount=damage*(w==='bow'?1.06:1.27)*(i ? .59:1)
        this.launch(c,p,d,kind,amount,range,target,main,col)
      }
      this.scatter(up(p,1.15),col,5,.62)
      return
    }
    if(w==='tome'){
      const n=spin?5:1
      for(let i=0;i<n;i++){
        const d=a+i*tau/n
        const target=nearest(g,p,range+.56,undefined,d,.54)
        const q=target?flat(target):at(p,d,i?3.1:5.5)
        const radius=i?1.55:2
        this.fx(.28,u=>this.seal(q,radius,col,u*1.3,.45+u*.54))
        this.delay(.28,world=>{
          this.pillar(q,col,radius)
          this.pulse(q,radius,col)
          this.area(world,c,q,radius,damage*(i ? .62:1.64),col,true)
          if(main)this.react(world,c,target||q,d,i===0,false)
          if(crack&&!i)this.fissure(c,q,d,4)
        })
      }
      if(t.has('pierce')||t.has('return')||t.has('homing')){
        this.launch(c,p,a,'soul',damage*.5,range,nearest(g,p,range),false,col)
      }
      return
    }

    const heavy=w==='axe'||w==='hammer'
    const radius=range+(spin ? .26:0)
    const arc=spin?tau:w==='axe'?2.02:w==='sword'?2.78:w==='daggers'?1.92:1.52
    const q=at(p,a,w==='hammer'?1.92:1.47)
    if(w==='spear'&&!spin){
      const tip=at(p,a,radius,crack ? .15:1.04)
      this.fx(.26,u=>{
        const progress=min(1,u*4+.22)
        const end=lerp(up(p),tip,progress)
        this.painter.light.line(up(p),end,.11,col.hue,0,.8*(1-u))
        this.painter.light.line(up(p),end,.035,col.hot,.12,1-u)
        this.painter.glow.point(end,.9,col.hue,1-u)
      })
    }else{
      this.slash(p,a,arc,radius,col,crack||w==='hammer',this.reverse,heavy)
    }
    if(heavy||crack){
      this.pulse(q,w==='hammer'?1.65:1.14,col)
      if(main)g.shake(w==='hammer' ? .32:.15)
    }
    if(crack){
      this.fissure(c,p,a,5)
      if(spin)for(const sign of [-1,1])this.fissure(c,p,a+sign*tau/3,3)
    }

    const targets=g.enemies.filter(e=>{
      if(e.hp<=0)return false
      const d=distance(p,e),theta=diff(a,angle(p,e))
      if(!spin&&w==='hammer')return distance(q,e)<1.73||d<.85
      if(d>radius+.14)return false
      if(!spin&&w==='spear')return d<.77||(cos(theta)>0&&abs(sin(theta)*d)<.81)
      return d<.73||abs(theta)<=arc/2
    })
    targets.sort((u,v)=>distance(u,q)-distance(v,q))
    const multiplier=w==='axe'?1.59:w==='hammer'?1.92:w==='daggers' ? .44:w==='spear'?1.15:1.12
    for(const e of targets){
      const extra=w==='spear'&&distance(e,p)>2.75?1.31:
        w==='axe'&&e.hp<3*c.power?1.17:1
      this.damage(g,c,e,damage*multiplier*extra,col,true)
    }
    if(w==='daggers'){
      this.delay(.103,world=>{
        this.slash(p,a,arc,radius*.9,col,false,!this.reverse)
        for(const e of targets){
          if(distance(e,p)<=radius+.8)this.damage(world,c,e,damage*.39,col)
        }
      })
    }
    if(main&&targets.length)this.react(g,c,targets[0],a,true,false)
  }

  // Only real weapon contacts may apply marks. Indirect damage and timers
  // cannot spawn new attacks or recursively apply other damage-over-time marks.
  private damage(g:Game,c:Cast,e:Enemy,n:number,col:Palette,primary=false){
    if(e.hp<=0||!g.enemies.includes(e))return
    const t=c.traits
    const p=up(e,e.boss?1.3:.97)
    if(t.has('frost')&&primary)e.slow=max(e.slow||0,2)
    const real=min(n,e.hp)
    const crit=g.hit(e,max(1,Math.round(n)),col.css)
    if(primary||n>=c.power*.31)this.impact(p,col,primary?1:.65)
    else this.scatter(p,col,3,.46)
    if(t.has('blood')&&c.healed<c.power*.27){
      const drain=min(real*.102,c.power*.27-c.healed)
      const hp=Math.round(c.healed+drain)-Math.round(c.healed)
      c.healed+=drain
      if(hp>0){
        g.heal(hp)
        this.fx(.42,u=>{
          const tip=lerp(p,up(g.player),u)
          tip.y+=sin(u*PI)*1.22
          this.painter.glow.point(tip,.55,blood.hue,1)
          this.painter.light.crystal(tip,.061,.12,blood.hot,.95)
        })
      }
    }
    if(!primary||e.hp<=0)return
    if(t.has('critical')&&!c.crits.has(e)&&(crit||random()<.2)){
      c.crits.add(e)
      this.slash(e,random()*tau,2.85,1,holy,true,true)
      this.damage(g,c,e,c.power*.78,holy)
    }
    if(!c.marks.has(e)&&c.marks.size<12){
      c.marks.add(e)
      if(t.has('poison')||t.has('bleed')){
        let last=flat(e)
        for(let i=1;i<=6;i++)this.delay(i*.5,world=>{
          if(e.hp<=0||!world.enemies.includes(e))return
          const moved=distance(last,e)>.12
          last=flat(e)
          if(t.has('poison')){
            this.damage(world,c,e,c.power*.11,venom)
            this.scatter(up(e,.43),venom,4,.57)
          }
          if(t.has('bleed'))this.damage(world,c,e,c.power*(moved ? .18:.09),blood)
        })
      }
    }
  }

  private area(g:Game,c:Cast,p:Pos,r:number,n:number,col:Palette,primary=false,except?:Enemy){
    for(const e of [...g.enemies]){
      if(e!==except && e.hp>0 && distance(p,e)<r+(e.boss ? .3:0))this.damage(g,c,e,n,col,primary)
    }
  }
  private react(g:Game,c:Cast,source:Pos|Enemy,a:number,full:boolean,rebound:boolean){
    if(c.budget<=0||c.bursts>=7)return
    c.bursts++
    c.budget--
    const target='hp' in source?source:undefined
    const skip=new Set<Enemy>(target?[target]:[])
    const pos=flat(source),t=c.traits,power=c.power*(full?1:.54)
    if(t.has('split')&&!rebound&&c.budget>1){
      const spent=new Set(skip)
      for(const sign of [-1,1]){
        const next=nearest(g,pos,6.4,spent)
        if(next)spent.add(next)
        const b=next?angle(pos,next):a+sign*.62
        const shot=this.launch(c,pos,b,'shard',power*.67,6.5,next)
        if(shot&&target)shot.visited.add(target)
        c.budget--
      }
    }
    if(t.has('fire')&&!t.has('crack')){
      this.audio(g,c,'fire')
      this.pulse(pos,1.74,flame,.26)
      this.area(g,c,pos,1.74,power*.45,flame)
    }
    if(t.has('frost')){
      this.pulse(pos,1.84,frost,.1,true)
      for(const e of g.enemies)if(e.hp>0&&distance(pos,e)<1.84)e.slow=max(e.slow||0,2)
    }
    if(t.has('lightning')||t.has('chain')){
      const electric=t.has('lightning'),col=electric?storm:c.col
      const n=(electric?(rebound?1:2):0)+(t.has('chain')?3:0)
      if(electric){
        this.audio(g,c,'zap')
        this.bolt(at(pos,.21,.62,5.82),up(pos),col)
        if(target)this.damage(g,c,target,power*.26,col)
      }
      let last=pos
      for(let j=0;j<n&&c.budget>0;j++){
        const next=nearest(g,last,5.1,skip)
        if(!next)break
        skip.add(next)
        const from=up(last)
        this.delay(j*.058,world=>{
          this.bolt(from,up(next),col)
          this.damage(world,c,next,power*(.59-j*.065),col)
        })
        last=flat(next)
        c.budget--
      }
    }
    if(t.has('blast')){
      this.delay(.18,world=>{
        this.audio(world,c,'crack')
        this.pulse(pos,2.58,c.col)
        this.area(world,c,pos,2.58,power*.54,c.col)
        world.shake(.17)
      })
    }
    if(t.has('holy')){
      this.pillar(pos,holy,1.22)
      this.area(g,c,pos,1.3,power*.31,holy)
      if(full)g.heal(max(1,Math.round(c.power*.055)))
    }
    if(t.has('burn')&&c.bursts<=2){
      this.fx(2.36,u=>{
        const {light,glow,solid}=this.painter
        const fade=clamp((1-u)*4)
        solid.puff(up(pos,.07),2.35,soot,.88*fade,.1)
        glow.point(up(pos,.17),2.13,flame.hue,.33*fade)
        for(let i=0;i<13;i++){
          const v=(u*3.8+i*.348)%1
          const q=at(pos,i*2.46,.4+i*.103,.08)
          const h=.45+.21*sin(u*25+i)+.16*sin(i*7.6+u*39)
          const tip=at(q,.39,.16*sin(v*4),h)
          light.tri(at(q,0,.16),at(q,PI,.19),tip,ember,.81*fade,.63*fade,0)
          light.line(q,tip,.056,flame.hot,.68*fade,0)
          glow.point(up(q,.17),.64,flame.hue,fade*(.54+.27*h))
          glow.point(at(q,.22,v*.32,h+v*.7),.096*(1-v),flame.hot,fade)
        }
      })
      for(let i=1;i<=5;i++)this.delay(.44*i,world=>this.area(world,c,pos,1.86,power*.155,flame))
    }
  }

  private fissure(c:Cast,p:Pos,a:number,n:number){
    if(c.rifts>=3)return
    c.rifts++
    const hit=new Set<Enemy>()
    const fire=c.traits.has('fire'),col=fire?flame:c.col
    let prev=up(p,.084)
    for(let i=1;i<=n;i++){
      const q=at(p,a+rnd(-.115,.115)/i,i*1.46,.084)
      const spine=this.path(prev,q,.24,6)
      const branches=[2,4].map((j,k)=>this.path(spine[j],at(spine[j],a+(k?1:-1)*1.36,.63),.1,3))
      prev=q
      this.delay(.069*i,g=>{
        this.audio(g,c,'crack')
        this.scatter(q,col,9,.8)
        this.disturb(q,.67)
        this.fx(.82,u=>{
          const {light,solid,glow}=this.painter
          const fade=clamp((1-u)*1.72)
          for(const path of [spine,...branches]){
            const w=path===spine ? .135:.055
            for(let j=1;j<path.length;j++){
              const v=path[j-1],next=path[j]
              solid.line(v,next,w*1.35,dark,fade)
              light.line(v,next,w*.56,col.hue,(fire?.89:.48)*fade)
              light.line(v,next,w*.17,col.hot,(fire?.78:.42)*fade)
            }
          }
          glow.point(q,.94*fade,col.hue,fire?.71:.46)
          if(u<.48)for(let j=0;j<3;j++){
            const progress=u/.48
            const rock=at(q,j*2.38,.29+u,.14+progress*(1-progress)*(2.86-j*.52))
            solid.crystal(rock,.119,.13+j*.038,j===1?grit:soot,.97,u*8)
          }
        })
        for(const e of [...g.enemies]){
          if(e.hp>0&&!hit.has(e)&&distance(e,q)<1.32){
            const direct=c.marks.has(e)
            hit.add(e)
            this.damage(g,c,e,c.power*(direct ? .48:1.04),col,true)
            if(!c.bursts)this.react(g,c,e,a,true,false)
          }
        }
        if(fire){
          this.audio(g,c,'fire')
          const target=nearest(g,q,5.1)
          this.launch(c,q,target?angle(q,target):a+rnd(-1.3,1.3),'ember',c.power*.32,5.3,target,false,flame)
        }
      })
    }
  }

  private launch(c:Cast,p:Pos,a:number,kind:ShotKind,damage:number,range:number,target?:Enemy,main=false,col=c.col){
    if(this.shots.length>=132)return
    const s:Shot={
      ...up(p,kind==='ember' ? .11:1.06),a,kind,damage,range,target,main,col,cast:c,
      age:0,distance:0,returning:false,speed:speeds[kind],visited:new Set(),
      pierces:kind==='lance'?16:kind!=='ember'&&c.traits.has('pierce')?3:0
    }
    this.shots.push(s)
    return s
  }
  private contact(g:Game,s:Shot,e?:Enemy){
    const c=s.cast,t=c.traits
    if(s.kind==='ember'){
      this.pulse(s,1.22,flame,.25)
      for(const other of [...g.enemies]){
        if(other.hp<=0||distance(s,other)>1.38)continue
        const count=c.scorched.get(other)||0
        c.scorched.set(other,count+1)
        this.damage(g,c,other,s.damage*(count<2?1:.22),flame)
      }
      return
    }
    if(e){
      s.visited.add(e)
      this.damage(g,c,e,s.damage,s.col,s.main||s.kind==='shard')
    }
    if(s.kind==='orb'){
      this.pulse(s,1.77,s.col,.38)
      this.area(g,c,s,1.86,s.damage*.56,s.col,false,e)
    }
    if(s.main&&!s.returning&&t.has('crack')&&c.rifts<(t.has('spin')?3:1)){
      this.fissure(c,s,s.a,t.has('spin')?3:4)
    }
    if(e&&(s.main||s.kind==='shard')&&!s.returning){
      this.react(g,c,e,s.a,s.main&&c.bursts===0,s.kind==='shard')
    }
  }
  private advance(g:Game,s:Shot,dt:number){
    const t=s.cast.traits
    s.age+=dt
    if(s.kind==='ember'&&s.age<.18){
      s.y=.12+1.68*sin(s.age/.18*PI/2)
      return true
    }
    if(s.kind==='arrow'&&s.main)s.y=1.06+.66*max(0,1-s.distance/6)
    if(s.returning){
      if(distance(s,g.player)<.51)return false
      s.a=angle(s,g.player)
    }else{
      if(s.target&&(s.target.hp<=0||!g.enemies.includes(s.target)||s.visited.has(s.target)))s.target=undefined
      if(!s.target&&t.has('homing'))s.target=nearest(g,s,s.range-s.distance+.5,s.visited)
      if(s.target){
        const limit=(t.has('homing')?20:11)*dt
        s.a+=max(-limit,min(limit,diff(s.a,angle(s,s.target))))
      }
    }
    const step=min(s.range-s.distance,s.speed*dt)
    const end=at(s,s.a,step,s.y)
    s.distance+=step
    if(s.kind==='ember')s.y=1.8-1.64*(s.distance/s.range)**2
    // Swept collision in ascending contact order. A projectile may hit a
    // monster once per pass, including a second pass after it turns around.
    const hits:{e:Enemy;f:number}[]=[]
    const start=up(s,s.y)
    for(const e of g.enemies){
      if(e.hp<=0||s.visited.has(e))continue
      const f=clamp(((e.x-s.x)*(end.x-s.x)+(e.z-s.z)*(end.z-s.z))/(step*step||1))
      if(distance(lerp(start,end,f),e)<(e.boss ? .8:.49))hits.push({e,f})
    }
    hits.sort((a,b)=>a.f-b.f)
    let stopped=false
    for(const {e,f} of hits){
      if(e.hp<=0)continue
      const pos=lerp(start,end,f)
      s.x=pos.x;s.z=pos.z
      this.contact(g,s,e)
      if(s.pierces--<=0){stopped=true;break}
    }
    if(!stopped){
      s.x=end.x;s.z=end.z
      if(s.distance<s.range-.0001)return true
      if(!s.visited.size)this.contact(g,s)
    }
    if(!s.returning && t.has('return') && (s.main||s.kind==='blade'||s.kind==='soul')){
      s.returning=true;s.damage*=.67;s.distance=0;s.range=distance(s,g.player)+3
      s.pierces=9;s.visited.clear()
      return true
    }
    return false
  }
  private paintShot(s:Shot){
    const {light,glow,solid}=this.painter
    const {a,col,kind,y}=s
    const tail=at(s,a,-min(1.76,s.distance+.14),y)
    glow.point(s,.72,col.hue,.67)
    glow.point(s,.31,col.hot,.84)
    light.line(s,tail,.062,col.hue,.65,0)
    light.line(s,tail,.018,col.hot,.81,.04)
    if(kind==='arrow'||kind==='shard'||kind==='lance'){
      const tip=at(s,a,.28,y)
      const left=at(s,a+PI/2,.118,y),right=at(s,a-PI/2,.118,y)
      if(kind==='arrow'){
        const back=at(s,a,-.88,y)
        solid.line(s,back,.033,shaft,1)
        solid.tri(tip,left,s,iron,1)
        solid.tri(tip,s,right,white,1)
        for(const side of [-1,1])solid.tri(back,at(back,a,.21,y),at(back,a+side*2.51,.19,y),white,.81)
      }else light.tri(tip,left,right,col.hot,.85)
      if(kind==='lance'){
        light.line(s,tail,.33,shadow.hue,.68,0)
        light.line(up(s,1.62),up(s,.17),.13,shadow.hot,.22)
      }
    }else if(kind==='blade'){
      const theta=s.age*20
      for(let i=0;i<3;i++){
        const d=theta+i*tau/3
        light.tri(s,at(s,d,.48,y),at(s,d+.81,.27,y),col.hue,1,.51,.24)
        light.line(s,at(s,d,.48,y),.037,col.hot,1)
      }
    }else{
      light.crystal(s,.16,.21,col.hot,.9,s.age*5)
      if(kind==='orb'){
        light.ring(s,.32,.028,col.hot,.8,y,12)
        for(const sign of [-1,1])glow.point(at(s,sign*PI/2+s.age*11,.32,y+sign*.13),.28,col.hot,1)
      }
      if(kind==='ember'){
        const end=s.age<.18?up(s,y-.47):at(s,a,-.61,y+.05)
        light.line(s,end,.092,flame.hot,.87,0)
        glow.point(up(s,.1),.88,flame.hue,.69)
        for(let i=0;i<3;i++){
          const v=(s.age*6+i*.371)%1
          const fleck=lerp(s,end,v)
          glow.point(at(fleck,s.age*27+i,.17*v,fleck.y+.17*v),.12*(1-v),flame.hot,.91)
        }
      }
    }
  }
  private place(kind:Device['kind'],c:Cast,p:Pos){
    const same=this.devices.filter(d=>d.kind===kind)
    const cap=kind==='trap'?3:2
    if(same.length>=cap){
      if(kind!=='trap')return
      this.devices.splice(this.devices.indexOf(same[0]),1)
    }
    this.devices.push({...flat(p),kind,age:0,life:kind==='summon'?5.1:4.5,next:kind==='trap' ? .36:.19,cast:c})
  }
  private device(g:Game,d:Device,dt:number){
    const {light,solid,glow}=this.painter
    const c=d.cast
    d.age+=dt;d.next-=dt
    if(d.age>d.life)return false
    const alpha=clamp((d.life-d.age)*2)
    if(d.kind==='trap'){
      this.seal(d,1.21,c.col,d.age,alpha)
      glow.point(up(d,.12),1,c.col.hue,.6+.29*sin(d.age*12))
      if(d.next<=0&&nearest(g,d,1.45)){
        this.pulse(d,2.18,c.col,.12,true)
        this.area(g,c,d,2.18,c.power*.84,c.col,true)
        this.audio(g,c,'crack')
        return false
      }
    }else if(d.kind==='totem'){
      this.seal(d,.73,c.col,d.age*.62,alpha)
      const top=up(d,1.33+.069*sin(d.age*4))
      solid.crystal(up(d,.25),.44,.53,grit,alpha,.66)
      solid.crystal(up(d,.66),.25,.61,iron,alpha,.44)
      solid.crystal(top,.21,.36,dark,alpha,d.age)
      light.crystal(top,.18,.32,c.col.hue,alpha*.8,d.age)
      light.line(up(d,.38),top,.021,c.col.hot,.13*alpha,.89*alpha)
      glow.point(top,.67,c.col.hue,.78*alpha)
      const target=nearest(g,d,8)
      if(target&&d.next<=0){
        this.launch(c,d,angle(d,target),'soul',c.power*.46,8.5,target)
        d.next=.98
      }
    }else{
      const target=nearest(g,d,9)
      const to=target||at(g.player,d.age*2,1.66)
      const a=angle(d,to),step=min(distance(d,to),dt*6.6)
      d.x+=cos(a)*step;d.z+=sin(a)*step
      const h=1.31+.28*cos(d.age*6)
      const p=up(d,h)
      const tip=at(p,a,.47,h-.24)
      light.tri(tip,at(p,a-1.94,.23,h+.11),at(p,a+1.94,.23,h+.11),arcane.hot,alpha)
      light.line(p,at(p,a,-.89,h+.35),.094,arcane.hue,alpha,0)
      glow.point(p,.71,arcane.hue,alpha)
      if(target&&distance(target,d)<.91&&d.next<=0){
        this.slash(p,a,2.4,1.03,arcane,false,true)
        this.damage(g,c,target,c.power*.51,arcane)
        d.next=.84
      }
    }
    return true
  }

  update(g:Game,dt:number){
    if(this.disposed)return
    const queued=this.tasks
    this.tasks=[]
    for(const task of queued){
      task.wait-=dt
      if(task.wait<=0)task.run(g)
      else this.tasks.push(task)
    }
    this.devices=this.devices.filter(d=>this.device(g,d,dt))
    const traveling=this.shots
    this.shots=[]
    for(const s of traveling){
      if(this.advance(g,s,dt)){
        this.shots.push(s)
        this.paintShot(s)
      }
    }
    this.effects=this.effects.filter(f=>{
      f.age+=dt
      if(f.age>=f.life)return false
      f.paint(f.age/f.life)
      return true
    })
    const {light,glow}=this.painter
    this.sparks=this.sparks.filter(s=>{
      s.age+=dt
      if(s.age>=s.life||s.y<0)return false
      const fade=1-s.age/s.life
      const tail={x:s.x-s.vx*.041,y:s.y-s.vy*.041,z:s.z-s.vz*.041}
      s.x+=s.vx*dt;s.z+=s.vz*dt;s.y+=s.vy*dt;s.vy-=12*dt
      light.line(s,tail,s.size,s.col.hot,fade,.06*fade)
      glow.point(s,s.size*8,s.col.hue,fade)
      return true
    })
    this.painter.flush()
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.painter.dispose()
    this.effects=[];this.tasks=[];this.shots=[];this.sparks=[];this.devices=[]
  }
}
