import * as T from 'three'
import {prop} from './gothic'
import {road,rainfall,weather} from './flagstones'
import {ledgerTable} from './blackpine'
import {wilderness} from './wild'
import {rng,type Room} from './map'
import {s} from './character'

const plane=new T.PlaneGeometry(1,1)
export const ground=(material:T.Material,width:number,height=width)=>{
 const m=new T.Mesh(plane,material)
 m.rotation.x=-Math.PI/2;m.scale.set(width,height,1)
 return m
}
const slate=road()
export const haze=(()=>{
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [stop,opacity] of [[0,1],[.24,.72],[.55,.24],[1,0]])g.addColorStop(stop,'rgba(255,255,255,'+opacity+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
 return new T.CanvasTexture(c)
})()
const shadowMat=new T.MeshBasicMaterial({color:0x010205,map:haze,transparent:true,opacity:.9,depthWrite:false})
export const shade=(w:number,h:number,x=0,z=0)=>{
 const decal=ground(shadowMat,w,h);decal.position.set(x,.022,z);return decal
}
const sparkle=new T.SpriteMaterial({map:haze,color:0xf1a060,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.36})
const soul=sparkle.clone();soul.color.set(0xe1d1b6)
const lampPool=new T.MeshBasicMaterial({
 map:haze,color:0xef984f,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.16
})
const cinderTex=new T.ShaderMaterial({
 uniforms:{time:{value:0}},
 transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
 vertexShader:`varying vec2 v;void main(){v=uv;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
 p.xy+=position.xy*vec2(.92,.94);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`uniform float time;varying vec2 v;
 float hash(vec2 p){return fract(sin(dot(p,vec2(41.8,27.5)))*13826.5);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 void main(){
 vec2 q=v*vec2(4.,3.)-vec2(0.,time*3.4);
 float n=noise(q)*.72+noise(q*2.6)*.28;
 float x=v.x-.5+(n-.5)*(.15+.44*v.y);
 float k=1.-length(vec2(3.05*x,1.16*v.y))+(n-.5)*.8;
 float a=smoothstep(.05,.27,k)*smoothstep(0.,.1,v.y)*(1.-smoothstep(.72,1.,v.y));
 gl_FragColor=vec4(1.0,.24+k*.94,.04+pow(max(0.,k),3.)*.77,a);
 }`
})
const emberGeometry=new T.BufferGeometry()
const motes:number[]=[],tints:number[]=[]
const rand=rng(94)
for(let i=0;i<112;i++){
 motes.push((rand()-.5)*29,rand()*8,(rand()-.5)*27)
 tints.push(...(i%3?[1,.42,.08]:[.28,.71,1]))
}
emberGeometry.setAttribute('position',new T.Float32BufferAttribute(motes,3))
emberGeometry.setAttribute('color',new T.Float32BufferAttribute(tints,3))
const dustMat=new T.PointsMaterial({size:.062,map:haze,vertexColors:true,transparent:true,opacity:.84,depthWrite:false,blending:T.AdditiveBlending})
const wax=new T.MeshStandardMaterial({color:0xffd981,emissive:0x472810})
const waxGeo=new T.CylinderGeometry(.056,.062,1,7)
const wick=new T.MeshBasicMaterial({color:0xffdb86})
const wickGeo=new T.OctahedronGeometry(.047)
const statueTypes=['statue','shelf','bell','throne','spike']
type GroupInfo={group:T.Group;wild:T.Group}
const wildCache=new Map<string,T.Group>()
export class Stage {
 root=new T.Group()
 live=new T.Group()
 areas:GroupInfo[]=[]
 cinders=new T.Points(emberGeometry,dustMat)
 lamps=[new T.PointLight(0xffa759,15,6,2),new T.PointLight(0xffa759,15,6,2)]
 spirit=new T.PointLight(0x92ccdb,9,5,2)
 flames:T.Vector3[]=[]
 rain=rainfall()
 constructor(){
  this.cinders.frustumCulled=false
  this.root.add(this.live,...this.lamps,this.spirit)
 }
 setup(rooms:Room[]){
  this.root.clear();this.live.clear();this.live.add(this.cinders)
  this.root.add(this.live,...this.lamps,this.spirit)
  this.flames=[];this.areas=[];this.live.add(this.rain)
  const floor=ground(slate,88,152);floor.position.set(0,-.015,-45);floor.receiveShadow=true;this.root.add(floor)
  const town=rooms.length===1
  this.spirit.position.set(0,2,town?-5.6:-10)
  this.spirit.intensity=town?10:0
  const sanctuary=s.trial===7
  const outdoor=town||s.trial<0&&s.chapter===0
  weather.value=town?2:outdoor?1:0
  this.cinders.visible=!outdoor
  this.rain.visible=outdoor
  const random=rng(s.seed+72)
  for(const [i,r] of rooms.entries()){
   const group=new T.Group()
   this.root.add(group);group.position.set(r.x,0,r.z)
   const put=(name:string,x:number,z:number,yaw=0,scale=1)=>{
    const item=prop(name);item.rotation.y=yaw;item.position.set(x,0,z);item.scale.setScalar(scale)
    group.add(item,shade(3.1*scale,2.1*scale,x,z));return item
   }
   const light=(x:number,y:number,z:number,size:number,mat=sparkle)=>{
    const sp=new T.Sprite(mat);sp.position.set(x,y,z);sp.scale.setScalar(size);group.add(sp)
   }
   const brazier=(x:number,z:number)=>{
    put('brazier',x,z)
    const fire=new T.Mesh(plane,cinderTex)
    fire.position.set(x,1.575,z);fire.position.x+=r.x;fire.position.z+=r.z;this.live.add(fire);light(x,1.41,z,2.9)
    this.flames.push(new T.Vector3(r.x+x,1.92,r.z+z))
   }
   const candles=(x:number,z:number)=>{
    for(let j=0;j<6;j++){
     const a=random()*6.28,d=random()*.6,h=.16+random()*.37
     const m=new T.Mesh(waxGeo,wax);m.position.set(x+Math.sin(a)*d,h/2,z+Math.cos(a)*d)
     m.scale.y=h;const tip=new T.Mesh(wickGeo,wick);tip.position.set(m.position.x,h+.09,m.position.z);tip.scale.y=2.3
     group.add(m,tip)
    }
    light(x,.48,z,1.84)
   }

   const lantern=(x:number,z:number,yaw=0)=>{
    put('lantern',x,z,yaw)
    const a=x+.73*Math.sin(yaw),b=z+.73*Math.cos(yaw)
    light(a,2.24,b,2.35)
    this.flames.push(new T.Vector3(r.x+a,2.02,r.z+b))
   }
   const key=town?'hub':(outdoor?'forest':'crypt')+String(i%3)
   let wild=wildCache.get(key)
   if(!wild){wild=wilderness(1712+i*52,town,outdoor);wildCache.set(key,wild)}
   wild=wild.clone();group.add(wild)
   this.areas.push({group,wild})
   const last=i===rooms.length-1
   if(town){
    put('portal',0,-6.61)
    light(0,1.23,-7.19,4.21,soul)
    for(const d of [-1,1]){
     light(d*1.56,2.04,-5.44,2.89)
     put(d<0?'lodge':'home',d*5.45,-6.19,-d*.12)
     put(d>0?'lodge':'home',d*8.76,-.44,-d*1.45)
     for(let k=0;k<3;k++)put('barrier',d*(4.67+4*k),-6.94)
     put('barrier',d*5.27,7.45,.014*d)
     put('barrier',d*8.42,4.87,-d*1.53)
     put('barrier',d*7.85,7.58,.035*d)
     put('barrier',d*4.12,-10.05,.31*d)
     group.add(shade(6.2,2.71,d*5.36,-5.81))
     group.add(shade(2.8,6.35,d*8.36,-.26))
    }
    put('cart',-5.48,5.63,2.26)
    put('cask',-7.27,4.827,-1.103)
    put('anvil',-6.12,1.8,.62,.96)
    put('stocks',-7.62,.03,.41)
    put('cask',-6.72,-4.97)
    put('stocks',5.84,-4.99,.39)
    put('cask',7.19,-.98,.49)
    put('grave',6.72,1.29,-.79)
    put('grave',5.82,1.86,-.29,.76)
    candles(5.45,2.09)
    put('stocks',4.74,6.13,.44)
    put('cask',6.44,5.43)
    lantern(-6.79,2.28,1.11)
    lantern(6.73,-2.98,-1.01)
    for(const d of [-1,1]){
     // Lantern reflections and contact shadows frame the entry without a bright portal.
     const pool=ground(lampPool,3.55,4.5)
     pool.position.set(d*1.63,.013,-5.14)
     group.add(pool)
    }
   }else{
    const sign=Math.sign(rooms[i+1]?.x-r.x)||0
    for(const d of [-1,1]){
     const X=r.width+.47
     for(let j=0;j<4;j++)put(outdoor&&i<2?'barrier':'iron',d*X,-6+4*j,Math.PI*.5)
     put(outdoor&&i<2?'barrier':'iron',d*8+2.1*sign,-8.15)
     const flank=d*5.97+1.73*sign
     if(sanctuary){
      put('column',d*X,2.89)
      put('column',d*X,-4.17)
      if(!last)put('statue',d*(X+.25),-1.21,-d*.84)
      if(last){
       for(const a of [-6.15,-4.31,-2.48,-.74]){
        put('coffin',d*-a,-6.22,d*.086)
        candles(d*-a,-4.95)
       }
      }
      brazier(flank,-7.87)
     }else if(outdoor){
      if(i<=1){
       put(i===0?'home':'lodge',d*(X+.74),-2.51,-d*1.56)
       put('stocks',d*(X-.33),.92,.47*d)
       put('cart',d*(X+.08),3.81,d<0?.57:-.48)
       put('cask',d*(X-.86),-3.34,.86)
      }else if(i===2){
       put('chapel',d*(X+.2),-2.4,-d*1.56)
       put('statue',d*X,.83,-d*.54,.92)
       candles(d*(X-.7),.45)
      }else if(last){
       put('column',d*X,-2.03)
       put('bell',d*(X+.67),.32,-d*.82)
       put('wall',d*4.69,-8.38)
       put('wall',d*X,-8.21)
       put('column',d*X,3.61)
       put('coffin',d*X,-5.52,d*.12)
      }else{
       for(let k=0;k<6;k++){
        put(k%3?'grave':'coffin',d*(X+.36+random()*.75),k*2.44-5.93,random()*.84-.55)
       }
       put('statue',d*X,1.34,-d*1.05)
       candles(d*(X-.89),.75)
      }
      if(last)brazier(flank,-7.43)
      else lantern(flank,-7.58,-.81*d)
     }else{
      put(statueTypes[s.chapter],d*(r.width-.61),-6.92,-d*.67,.97)
      put('column',d*X,3.16)
      put(s.chapter===1?'shelf':'grave',d*(X+.37),-2,-d*1.45)
      for(let j=0;j<3;j++)put(j===r.style-1?'coffin':'grave',d*(X+.91+random()*1.6),1.7*j,random()*2)
      brazier(flank,-7.45)
      candles(d*(X-.97),3.52);candles(d*6,6.75)
      if(last)put('wall',d*5,-8.9)
     }
    }
    if(i===1&&outdoor&&!s.depth&&s.ledger<2){
     const spot=ledgerTable(r)
     put('register',spot.x-r.x,spot.z-r.z,.12)
     put('stocks',spot.x-r.x-1.01,spot.z-r.z-1.18,.06,.76)
     light(spot.x-r.x-.71,1.21,spot.z-r.z,1.44)
    }
    if(last)put(sanctuary?'gate':outdoor?'bell':s.chapter===4?'gate':statueTypes[s.chapter],0,-8.82,0,1.35)
   }
  }
 }
 update(x:number,z:number,t:number,high:boolean){
  for(const {group,wild} of this.areas){
   group.visible=Math.abs(group.position.z-z)<22
   wild.visible=high||this.areas.length===1
  }
  this.flames.sort((a,b)=>(a.x-x)**2+(a.z-z)**2-((b.x-x)**2+(b.z-z)**2))
  this.lamps.forEach((l,i)=>{
   l.position.copy(this.flames[i]);l.intensity=(this.areas.length===1?18:26)+Math.sin(t*7+i)*1.03+Math.sin(t*13+i)*.93
  })
  if(this.rain.visible){
   this.rain.position.set(x,0,z)
   this.rain.geometry.setDrawRange(0,high?2048:664)
   this.rain.material.uniforms.time.value=t
  }
  if(this.cinders.visible){
   this.cinders.position.set(x,0,z)
   const pos=emberGeometry.getAttribute('position')
   for(let i=0;i<pos.count;i++)pos.setXYZ(i,motes[i*3]+.5*Math.sin(.7*t+i),((motes[i*3+1]+t*(.4+i%5*.125))%8),motes[i*3+2])
   pos.needsUpdate=true
  }
  cinderTex.uniforms.time.value=t
 }
}
