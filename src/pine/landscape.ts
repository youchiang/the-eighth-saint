import * as T from 'three'
import {rng} from '../map'
import {prop} from '../gothic'
import type {Floor,Point,Room} from './contract'
import {Field,choirFloor,groundPlan} from './terrainSurface'
import {Weather,type Lamp} from './terrainWeather'
import {wildAssets} from './terrainWild'

type Placement={x:number;z:number;matrix:T.Matrix4}
type ModelSet={items:Placement[];meshes:T.InstancedMesh[]}
const tau=Math.PI*2

function winterMaterial(original:T.Material,focus:{value:T.Vector2}){
  const mat=original.clone()
  const standard=mat instanceof T.MeshStandardMaterial
  // Pull down only the foreground arch where it projects onto an actor.
  // Frost is anchored to the building, including under camera movement.
  mat.onBeforeCompile=shader=>{
    shader.uniforms.eye=focus
    shader.vertexShader='varying vec3 site; varying float slope;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        site=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        slope=normal.y;`)
    shader.fragmentShader='uniform vec2 eye; varying vec3 site; varying float slope;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        vec2 d=site.xz-eye;
        if(site.y>1.25&&d.y>0.&&abs(d.x)<1.85){
          float radius=length(vec2(d.x/1.85,(d.y-.90*(site.y-1.))/2.33));
          float fade=.88*(1.-smoothstep(.49,1.,radius));
          vec2 p=mod(floor(gl_FragCoord.xy),4.);
          if(fract((p.x*5.+p.y*3.)/16.)<fade)discard;
        }`)
    if(standard)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float cold=sin(2.6*site.x+sin(site.z*3.4))+cos(2.3*site.z)+sin(site.x*7.1+site.z*5.1)*.28;
      float frost=smoothstep(.6,.91,slope)*smoothstep(.1,1.63,site.y)*clamp(.26+cold*.16,0.,.53);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.49,.54),frost);
      diffuseColor.rgb*=.64+.36*smoothstep(.0,.85,site.y);`)
  }
  // Preserve separate shader programs for glass, iron and the ashlar map.
  mat.customProgramCacheKey=()=>standard?'winter-stone':'winter-glass'
  return mat
}

export class Landscape {
  private readonly field:Field
  private readonly assets=wildAssets()
  private readonly plants=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide})
  private readonly models:ModelSet[]=[]
  readonly root=new T.Group()
  readonly live=new T.Group()
  private readonly weather:Weather
  private readonly choir:ReturnType<typeof choirFloor>
  private readonly surfaces=new Map<T.Material,T.Material>()
  private previous={x:Infinity,z:Infinity}
  constructor(scene:T.Scene,floor:Floor,private low:boolean){
    const rand=rng(floor.seed^0x7c13b4),range=(a:number,b:number)=>a+(b-a)*rand()
    const plan=groundPlan(floor)
    const field=this.field=new Field(floor,plan,low)
    const lamps:Lamp[]=[]
    const groups=new Map<string,Placement[]>()
    const occupied:{x:number;z:number;r:number}[]=[]
    const put=(id:string,x:number,z:number,yaw=0,size=1,h=size,depth=size,y=0)=>{
      const matrix=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(size,h,depth)).setPosition(x,y,z)
      if(!groups.has(id))groups.set(id,[])
      groups.get(id)!.push({x,z,matrix})
    }
    const item=(id:string,x:number,z:number,yaw=0,s=1,r=.63)=>{
      put(id,x,z,yaw,s)
      occupied.push({x,z,r:r*s})
      const radius=r*s
      field.stamp(x,z,radius*1.7+.54,radius*1.55+.42,.8)
      field.stamp(x+radius*.66,z+radius*.42,radius*1.73,radius*1.24,.54)
    }
    const lamp=(x:number,y:number,z:number,power:number,fire=false)=>{
      lamps.push({x,y,z,power,fire})
      field.stamp(x,z,power*2.47,power*2.57,.49*power,true)
    }
    const blaze=(x:number,z:number,s=1)=>{
      item('brazier',x,z,0,s)
      lamp(x,1.53*s,z,2.3*s,true)
    }
    const post=(x:number,z:number,yaw:number)=>{
      item('lantern',x,z,yaw)
      lamp(x+.73*Math.sin(yaw),2.24,z+.73*Math.cos(yaw),1.64)
    }
    const available=(x:number,z:number,r:number)=>plan.margin(x,z)<-r &&
      !occupied.some(q=>(q.x-x)**2+(q.z-z)**2<(r+q.r)**2)
    const safeHeight=(x:number,z:number,w:number,h:number)=>{
      // The player walks behind the southern side of a room. Test a whole
      // strip towards camera north, so silhouettes never seal a narrow pass.
      for(let d=0;d<h*.91;d+=.68){
        if(plan.margin(x,z-d)>-w)return false
      }
      return true
    }
    const building=(x:number,z:number,yaw:number,type:string)=>{
      const dx=Math.sin(yaw),dz=Math.cos(yaw)
      const house=type==='lodge'||type==='home'
      const center={x:x-dx*(house?2:.44),z:z-dz*(house?2:.44)}
      if(plan.margin(center.x,center.z)>-(house?2.4:.91))return
      put(type,x,z,yaw)
      occupied.push({...center,r:house?3.55:2.54})
      field.stamp(center.x,center.z,5.2,5.5,.88)
      field.stamp(x,z,3.3,3.3,.58)
      if(house)for(const sign of [-1,1]){
        if(type==='lodge'&&sign===1)continue
        lamp(x+sign*1.61*dz+.41*dx,1.78,z-sign*1.61*dx+.41*dz,1.31)
      }
      if(type==='chapel')lamp(x+.98*dz+.56*dx,1.71,z-.98*dx+.56*dz,1.7)
      if(type==='wall')lamp(x+.61*dx,2,z+.61*dz,1.37)
    }
    const tower=floor.rooms.find(r=>r.id==='tower')!
    this.choir=choirFloor(tower,rand)
    this.root.add(field.mesh,this.choir)
    const splitGate=(r:Room)=>{
      const north=r.z-r.h/2
      const path=floor.roads.find(e=>e.from===r.id)!
      const a=path.path[0],b=path.path[1]
      const mid=a.x+(b.x-a.x)*(north-a.z)/(b.z-a.z)
      const width=(path.width/2+.48)/1.65
      put('portal',mid,north-.2,0,width,.96,.91)
      for(const side of [-1,1]){
        const x=mid+side*2.12*width
        occupied.push({x,z:north-.2,r:1.73})
        field.stamp(x,north,2.12,1.92,.91)
        lamp(mid+side*1.563*width,1.96,north+.87,1.94)
      }
    }
    for(const room of floor.rooms){
      const {id,x,z}=room
      const north=z-room.h/2,south=z+room.h/2
      const sacred=id==='tower'||id==='chapel'||id==='crypt'
      if(id==='gate')splitGate(room)
      if(id==='tower'||id==='crypt'){
        item(id==='tower'?'bell':'statue',x,north-1.87,0,1.23,1.65)
        for(let i=-2;i<=2;i++)building(x+i*5,north-3.42,0,'wall')
      }
      for(const sign of [-1,1]){
        const edge=x+sign*room.w/2
        const inward=-sign*Math.PI/2
        const out=(d:number)=>edge+sign*d
        if(id==='gate'){
          item('column',out(.86),north-.12,0,1.12)
          building(out(.96),north+3.6,inward+sign*.17,sign===1?'home':'lodge')
          if(sign===1){
            item('cart',out(1.41),z+2.76,-.19,.91,1.33)
            post(out(.45),z+1.79,inward)
            item('stocks',out(2.24),z+.87,.1,.83,1.13)
          }else{
            item('stocks',out(1.31),z+1,.38,.94,1.3)
            blaze(out(.64),z+2.92)
            item('cask',out(1.66),z+3.29)
          }
        }
        if(id==='square'||id==='granary'){
          const wing=sign<0?'lodge':'home'
          if(!plan.road(edge,z)||plan.road(edge,z)<-2.81){
            building(out(1.1),z,inward+.065*sign,wing)
          }
          const bx=x+sign*(id==='square'?3.13:3.42)
          if(plan.road(bx,north)<-3.1&&safeHeight(bx,north-2,2.9,9))
            building(bx,north-1,sign*.08,id==='square'?wing:'lodge')
          if(available(out(.65),z+3.62,.55))post(out(.65),z+3.62,inward)
          for(let i=0;i<4;i++){
            const px=out(1.52+rand()*.76),pz=z+range(2,6.84)
            if(available(px,pz,1.18))item(i?'stocks':'cart',px,pz,range(-.38,.38),.82,1.41)
          }
        }
        if(id==='graves'){
          for(let k=0;k<5;k++){
            const px=x+sign*(1.07+k*1.79)
            const pz=north-range(1.21,2.03)
            if(available(px,pz,.73))item('grave',px,pz,range(-.22,.22),range(.76,1.36))
          }
          for(let j=0;j<18;j++){
            const px=out(range(1.04,4.55)),pz=z+range(-8,8)
            if(available(px,pz,.86))item(j%4?'grave':'coffin',px,pz,range(-.26,.46),range(.75,1.18))
          }
          if(available(x+sign*2.42,north-.84,.48))blaze(x+sign*2.42,north-.84,.85)
        }
        if(id==='chapel'){
          const wing=x+sign*6.57
          building(wing,north-1.16,-sign*.114,'chapel')
          item('statue',out(1.36),z,-sign*.81,1.08)
          if(plan.road(wing,north)<-.87)blaze(wing,north-.67)
        }
        if(id==='tower'||id==='crypt'){
          for(const dz of [-6.9,-2.27,2.27,6.9]){
            const pz=z+dz
            if(available(out(1.4),pz,.93)&&safeHeight(out(1.4),pz,.89,4))
              item('column',out(1.4),pz,0,1.24)
          }
          const wing=x+sign*4.54
          item('statue',wing,north-1.24,-sign*.57,1.24)
          blaze(x+sign*3.16,north-.79)
          for(const dz of [-4.5,4.5]){
            if(available(out(.74),z+dz,.62))blaze(out(.74),z+dz,.83)
          }
          if(id==='tower'){
            for(let j=0;j<4;j++)building(out(2.41),z-7.5+5*j,inward,'wall')
            item('bell',out(2.13),z,-sign*.43,.77,1.45)
          }
        }
        // Long sections of the northern and side walls frame the exits.
        // Do not continue a fence across a diagonal approach.
        for(let i=0;i<4;i++){
          const pz=north+(i+.5)*room.h/4
          if(available(out(.34),pz,.18)&&[pz-2,pz,pz+2].every(v=>plan.road(out(.34),v)<-.27)){
            put(sacred||id==='graves'?'iron':'barrier',out(.34),pz,inward,room.h/16,.81,.76)
            field.stamp(out(.34),pz,1.22,3.57,.44)
          }
        }
        for(const pz of [north-.48,south+.56]){
          for(const px of [x+sign*room.w*.123,x+sign*room.w*.366]){
            if(available(px,pz,.24)&&[px-2.5,px,px+2.5].every(q=>plan.road(q,pz)<-.08)){
              put(sacred||id==='graves'?'iron':'barrier',px,pz,0,room.w/16,pz>z?.52:.79,.85)
              field.stamp(px,pz,3.36,1.23,.53)
            }
          }
        }
        for(let j=0;j<14;j++)put('litter',x+sign*range(0,room.w/2),z+range(-.46,.46)*room.h,rand()*tau,range(.43,1.03))
      }
    }
    for(const route of floor.roads){
      const [a,b,c]=route.path,theta=Math.atan2(c.z-a.z,c.x-a.x)
      for(const side of [-1,1]){
        const offset=route.width/2+.85
        const x=b.x-Math.sin(theta)*side*offset,z=b.z+Math.cos(theta)*side*offset
        if(available(x,z,.38)&&safeHeight(x,z,.36,2.5))post(x,z,-theta+(side===1?Math.PI:0))
      }
    }

    const xmin=Math.floor(Math.min(...floor.rooms.map(r=>r.x-r.w/2)))-18
    const xmax=Math.ceil(Math.max(...floor.rooms.map(r=>r.x+r.w/2)))+18
    const zmin=Math.floor(Math.min(...floor.rooms.map(r=>r.z-r.h/2)))-18
    const zmax=Math.ceil(Math.max(...floor.rooms.map(r=>r.z+r.h/2)))+20
    // Form a rough, continuous bank around the exact collision contour.
    // Tall trees are set back according to the incline of the game camera.
    for(let z=zmin;z<zmax;z+=2.32)for(let x=xmin;x<xmax;x+=2.47){
      const px=x+range(-.98,.98),pz=z+range(-1,1)
      const edge=-plan.margin(px,pz)
      if(edge<1.69||edge>22||!available(px,pz,1.36))continue
      const scale=range(.66,1.42)
      const tall=safeHeight(px,pz,1.44*scale,6.85*scale)
      if(tall&&rand()<.83){
        put(rand()>.185?'fir':'ash',px,pz,tau*rand(),scale)
        field.stamp(px,pz,3.53*scale,3.53*scale,.87)
        field.stamp(px+1.32*scale,pz+1.04*scale,3.47*scale,2.77*scale,.62)
      }else if(edge<14){
        put('stones',px,pz,tau*rand(),scale*1.54,Math.min(1.51,edge*.24))
        field.stamp(px,pz,2.82,2.81,.77)
      }
    }
    for(let z=zmin;z<zmax;z+=.88)for(let x=xmin;x<xmax;x+=.88){
      const px=x+range(-.37,.37),pz=z+range(-.37,.37)
      const edge=-plan.margin(px,pz)
      if(edge<.12||edge>3.76)continue
      if(edge>.42&&rand()<.69){
        const density=rand()
        const s=Math.min(edge*.78,.37+density*.82)
        put('stones',px,pz,tau*rand(),s,s*(.51+density*.54))
        field.stamp(px+.1,pz+.13,s*1.64,s*1.51,.61)
      }
      if(rand()<.56){
        put('tuft',px,pz,rand()*tau,range(.51,1.5))
        field.stamp(px,pz,.88,.88,.56)
      }
      if(edge<1.63&&rand()<.56)put('litter',px,pz,tau*rand(),range(.55,1.34))
    }
    this.weather=new Weather(scene,lamps,low)
    this.live.add(this.weather.particles)
    this.root.add(this.live)
    this.prepare(groups)
    scene.add(this.root)
  }
  private prepare(groups:Map<string,Placement[]>){
    for(const [id,items] of groups){
      const meshes:T.InstancedMesh[]=[]
      const add=(geometry:T.BufferGeometry,material:T.Material,shadow:boolean)=>{
        const mesh=new T.InstancedMesh(geometry,material,items.length)
        mesh.castShadow=shadow&&!this.low
        mesh.receiveShadow=!this.low
        mesh.frustumCulled=false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.visible=false
        meshes.push(mesh)
        // The arch fades where it crosses the hero. It must remain dynamic
        // even on devices which cache the terrain colour and depth.
        const parent=id==='portal'?this.live:this.root
        parent.add(mesh)
      }
      if(Object.hasOwn(this.assets,id)){
        add(this.assets[id as keyof typeof this.assets],this.plants,id==='fir'||id==='ash'||id==='stones')
      }else{
        for(const child of prop(id).children){
          if(!(child instanceof T.Mesh))continue
          const original=child.material as T.Material
          if(!this.surfaces.has(original))this.surfaces.set(original,winterMaterial(original,this.weather.focus))
          add(child.geometry,this.surfaces.get(original)!,child.castShadow)
        }
      }
      this.models.push({items,meshes})
    }
  }
  update(p:Point,time:number,hero:Point=p){
    this.weather.update(hero,time)
    if(Math.abs(p.x-this.previous.x)<1&&Math.abs(p.z-this.previous.z)<1)return
    this.previous={x:p.x,z:p.z}
    for(const {items,meshes} of this.models){
      let n=0
      for(const item of items){
        if(Math.abs(p.x-item.x)>23||item.z-p.z< -20||item.z-p.z>26)continue
        for(const mesh of meshes)mesh.setMatrixAt(n,item.matrix)
        n++
      }
      for(const mesh of meshes){
        mesh.visible=n>0
        mesh.count=n
        if(n)mesh.instanceMatrix.needsUpdate=true
      }
    }
  }
  dispose(){
    this.root.removeFromParent()
    for(const {meshes} of this.models)for(const mesh of meshes)mesh.dispose()
    for(const material of this.surfaces.values())material.dispose()
    for(const asset of Object.values(this.assets))asset.dispose()
    this.plants.dispose()
    this.weather.dispose()
    this.field.dispose()
    this.choir.geometry.dispose()
    this.choir.material.map?.dispose()
    this.choir.material.dispose()
  }
}
