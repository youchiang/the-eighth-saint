import * as T from 'three'
import {rng} from '../map'
import type {Point} from './contract'

export type Lamp={x:number;y:number;z:number;power:number;fire:boolean}

function firelight(lamps:Lamp[],time:{value:number}){
  const geo=new T.BufferGeometry()
  const positions:number[]=[],quads:number[]=[],settings:number[]=[]
  for(const l of lamps){
    for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]]){
      positions.push(l.x,l.y,l.z)
      quads.push(dx,dy)
      settings.push(l.power,Number(l.fire))
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('corner',new T.Float32BufferAttribute(quads,2))
  geo.setAttribute('lamp',new T.Float32BufferAttribute(settings,2))
  const mat=new T.ShaderMaterial({
    uniforms:{time},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 corner, lamp;
      varying vec2 p;
      varying float fire,offset;
      void main(){
        fire=lamp.y;offset=position.x*4.3+position.z*8.1;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        mv.xy+=corner*lamp.x;
        mv.z+=.15;
        p=corner;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying float fire,offset;
      varying vec2 p;
      uniform float time;
      float tongue(vec2 q,float t){
        q.x+=q.y*(.27*sin(t+q.y*11.)+.22*cos(q.y*19.-t));
        q.y+=.07*sin(4.*t+q.x*4.);
        float r=length(vec2(q.x*(1.1+q.y),q.y*.51));
        return 1.-smoothstep(.05,.32,r);
      }
      void main(){
        float d=length(p);
        float t=time*6.5+offset;
        float amp=.87+.076*cos(t*1.54)+.045*sin(t*2.72);
        float glow=pow(max(0.,1.-d),3.)*.51*amp;
        vec3 rgb=mix(vec3(1.,.36,.087),vec3(1.,.72,.31),exp(-d*8.))*glow;
        if(fire>.5){
          vec2 q=p*2.5;
          float heat=tongue(q,t)+.49*tongue(q*1.51+vec2(.31,.11),t*1.41);
          heat+=.63*tongue(q*vec2(1.73,1.36)-vec2(.24,.14),t*1.23);
          rgb+=vec3(1.3,.41,.05)*heat+vec3(.44,.46,.57)*pow(heat*.71,3.);
          for(int i=0;i<5;i++){
            float id=float(i);
            float h=fract(t*.13+id*.2173);
            vec2 wake=vec2(.063*sin(4.*id+2.*h)+h*h*.19,.18+.57*h);
            rgb+=vec3(.99,.41,.11)*(1.-h)*(1.-smoothstep(.002,.011,length(p-wake)));
          }
        }
        gl_FragColor=vec4(rgb,1.);
      }`
  })
  return new T.Mesh(geo,mat)
}

function snow(low:boolean,time:{value:number},focus:{value:T.Vector2}){
  const rand=rng(236)
  const geo=new T.BufferGeometry()
  const coords=Float32Array.from({length:(low?420:1150)*3},rand)
  geo.setAttribute('position',new T.BufferAttribute(coords,3))
  const mat=new T.ShaderMaterial({
    uniforms:{time,focus},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      uniform vec2 focus;
      varying float brightness;
      void main(){
        float age=mod(time*(.85+position.z*.62)+position.y*12.,12.);
        vec2 drift=vec2(time*.37+sin(time*.7+15.*position.z)*.43,
                        time*.16+sin(time*.45+19.*position.x)*.34);
        vec2 world=mod(position.xz*42.+drift-focus,42.)+focus-21.;
        vec3 p=vec3(world.x,12.-age,world.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.0+position.x*1.65+smoothstep(8.,12.,p.y)*1.9;
        brightness=(.18+.47*position.x)*smoothstep(.0,1.,p.y)*smoothstep(0.,1.5,age);
      }`,
    fragmentShader:`
      varying float brightness;
      void main(){
        float d=length((gl_PointCoord-.5)*vec2(1.17,.88));
        gl_FragColor=vec4(.89,.94,1.,brightness*(1.-smoothstep(.01,.55,d)));
      }`
  })
  const flakes=new T.Points(geo,mat)
  flakes.frustumCulled=false
  return flakes
}

export class Weather {
  readonly particles=new T.Group()
  private readonly ambient=new T.HemisphereLight(0xdaeeff,0x656171,1.48)
  private readonly moon=new T.DirectionalLight(0xccdefd,2.1)
  private readonly live:T.PointLight[]=[]
  private readonly light:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly flakes:T.Points<T.BufferGeometry,T.ShaderMaterial>
  private readonly time={value:0}
  readonly focus={value:new T.Vector2()}
  constructor(scene:T.Scene,private lamps:Lamp[],low:boolean){
    const sun=this.moon
    sun.castShadow=!low
    sun.shadow.mapSize.set(1536,1536)
    sun.shadow.normalBias=.026
    sun.shadow.bias=-.00024
    Object.assign(sun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:.2,far:72})
    sun.shadow.camera.updateProjectionMatrix()
    // Keep illumination in both passes when the software renderer caches terrain.
    scene.add(sun,sun.target,this.ambient)
    this.light=firelight(lamps,this.time)
    this.flakes=snow(low,this.time,this.focus)
    this.particles.add(this.light,this.flakes)
    for(let i=0;i<(low?1:3);i++){
      const l=new T.PointLight(0xff924c,0,6.7,2)
      this.live.push(l)
      scene.add(l)
    }
  }
  update(p:Point,time:number){
    this.focus.value.set(p.x,p.z)
    this.time.value=time
    // Snap the moon to a small grid so the shadow texels do not shimmer
    // across the whole floor at each intervening simulation step.
    const x=Math.round(p.x*2)/2,z=Math.round(p.z*2)/2
    this.moon.position.set(x-16,23,z-11)
    this.moon.target.position.set(x,0,z)
    const priority=(a:Lamp)=>((a.x-p.x)**2+(a.z-p.z)**2)/a.power
    this.lamps.sort((a,b)=>priority(a)-priority(b))
    for(const [i,l] of this.live.entries()){
      const src=this.lamps[i]
      if(!src)continue
      l.position.set(src.x,src.y+.17,src.z+.09)
      l.intensity=src.power*(9.8+Math.cos(time*8+i)*.7+Math.sin(time*17)*.41)
    }
  }
  dispose(){
    for(const object of [this.particles,this.moon,this.moon.target,this.ambient,...this.live])
      object.removeFromParent()
    this.moon.shadow.dispose()
    for(const obj of [this.light,this.flakes]){
      obj.geometry.dispose()
      obj.material.dispose()
    }
  }
}
