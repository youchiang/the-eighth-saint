import * as T from 'three'
import {art} from '../assets'
import {rng} from '../map'
import type {Floor,Point,Room} from './contract'

// Distance inside the union of the collision primitives. Keep the road and
// room fields separate: a wagon track should continue across the town square.
export function groundPlan(floor:Floor) {
  const spans=floor.roads.flatMap(road=>road.path.slice(1).map((end,i)=>{
    const start=road.path[i]
    const dx=end.x-start.x,dz=end.z-start.z
    return {...start,dx,dz,inv:1/(dx*dx+dz*dz||1),radius:road.width/2}
  }))
  function road(x:number,z:number) {
    let margin=-Infinity
    for(const p of spans){
      const a=x-p.x,b=z-p.z
      const t=Math.min(1,Math.max(0,(a*p.dx+b*p.dz)*p.inv))
      const d=p.radius-Math.sqrt((a-t*p.dx)**2+(b-t*p.dz)**2)
      if(d>margin)margin=d
    }
    return margin
  }
  function margin(x:number,z:number,depth=road(x,z)){
    for(const r of floor.rooms)depth=Math.max(depth,Math.min(r.w/2-Math.abs(x-r.x),r.h/2-Math.abs(z-r.z)))
    return depth
  }
  return {road,margin}
}

// Bake shape, cart track, contact shade and torch spill into one field.
// All stamps are in world metres, so a seed change also moves every shadow.
export class Field {
  readonly mesh:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>
  private readonly data:Uint8Array
  private readonly texture:T.DataTexture
  private readonly noise:T.DataTexture
  private readonly x0:number
  private readonly z0:number
  private readonly cols:number
  private readonly rows:number
  private readonly density=6
  constructor(floor:Floor,plan:ReturnType<typeof groundPlan>,low:boolean) {
    const pad=34
    const x0=this.x0=Math.floor(Math.min(...floor.rooms.map(r=>r.x-r.w/2)))-pad
    const z0=this.z0=Math.floor(Math.min(...floor.rooms.map(r=>r.z-r.h/2)))-pad
    const w=Math.ceil(Math.max(...floor.rooms.map(r=>r.x+r.w/2)))+pad-x0
    const h=Math.ceil(Math.max(...floor.rooms.map(r=>r.z+r.h/2)))+pad-z0
    const nx=this.cols=w*this.density,nz=this.rows=h*this.density
    const data=this.data=new Uint8Array(nx*nz*4)
    let n=0
    for(let j=0;j<nz;j++){
      const z=z0+(j+.5)/this.density
      for(let i=0;i<nx;i++){
        const x=x0+(i+.5)/this.density
        const track=plan.road(x,z),depth=plan.margin(x,z,track)
        data[n++]=T.MathUtils.clamp(128+depth*28,0,255)
        data[n++]=T.MathUtils.clamp(108+track*45,0,255)
        data[n++]=255
        data[n++]=0
      }
    }
    this.texture=new T.DataTexture(data,nx,nz)
    this.texture.minFilter=this.texture.magFilter=T.LinearFilter
    this.texture.needsUpdate=true
    this.noise=granularNoise()
    const stones=new T.TextureLoader().load(art('floor'))
    stones.colorSpace=T.SRGBColorSpace
    stones.wrapS=stones.wrapT=T.RepeatWrapping
    stones.anisotropy=low?1:4
    stones.repeat.set(w/5.7,h/5.7)
    const material=new T.MeshStandardMaterial({map:stones,roughness:.86,
      bumpMap:low?null:stones,bumpScale:.09})
    material.onBeforeCompile=shader=>{
      shader.uniforms.field={value:this.texture}
      shader.uniforms.grit={value:this.noise}
      shader.fragmentShader='uniform sampler2D field, grit;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 uvPath=vec2(vMapUv.x*5.7/${w.toFixed(1)},1.0-vMapUv.y*5.7/${h.toFixed(1)});
        vec4 terrain=texture2D(field,uvPath);
        vec3 grains=texture2D(grit,vMapUv*.63).rgb;
        vec3 crust=texture2D(grit,vMapUv*.192+.15).rgb;
        float erosion=(grains.x-.49)*.25+(crust.x-.5)*.44;
        float paving=smoothstep(.405,.726,terrain.r+erosion);
        float wheel=abs(abs((terrain.g-.91)*5.65+.5*erosion)-.81);
        float track=(1.-smoothstep(.026,.132,wheel))*.57;
        float street=smoothstep(.26,.82,terrain.g+.147*erosion);
        float clay=smoothstep(.13,.40,erosion+grains.g*.07+(1.-paving)*.36+street*.15);
        float frost=smoothstep(.405,.59,(1.-terrain.r)*.83+erosion+grains.g*.17+crust.g*.07-street*.11);
        float wet=smoothstep(.12,.2,-erosion+.04*grains.g+.076*street);
        float flakes=.56+grains.y*.19+grains.z*.16+crust.x*.28;
        vec3 snow=vec3(.48,.59,.63)*flakes;
        vec3 earth=vec3(.085,.067,.055)*(.34+grains.y);
        vec3 base=diffuseColor.rgb*vec3(.82,.93,1.07)*(.77+crust.x*.44);
        base=mix(base,earth,clay*.89);
        base*=1.-track*street;
        base=mix(base,vec3(.076,.123,.152)*(.71+grains.y*.42),wet*.53);
        base=mix(base,snow,frost*.90);
        float glade=smoothstep(.01,.51,terrain.r);
        float ambient=terrain.b*(.13+.87*glade);
        diffuseColor.rgb=base*ambient;
        totalEmissiveRadiance+=terrain.a*vec3(.85,.216,.039)*(base*1.5+.022)*ambient;
        totalEmissiveRadiance+=vec3(.014,.03,.043)*wet*(1.-frost)*ambient;
        `)
        .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.76,.26,wet*(1.-frost));
        `)
    }
    this.mesh=new T.Mesh(new T.PlaneGeometry(w,h),material)
    this.mesh.rotation.x=-Math.PI/2
    this.mesh.position.set(x0+w/2,0,z0+h/2)
    this.mesh.receiveShadow=true
  }
  stamp(x:number,z:number,rx:number,rz:number,strength:number,light=false){
    const a=(x-this.x0)*this.density,b=(z-this.z0)*this.density
    rx*=this.density
    rz*=this.density
    for(let j=Math.max(0,Math.floor(b-rz));j<Math.min(this.rows,b+rz);j++){
      const dz=(j+.5-b)/rz
      for(let i=Math.max(0,Math.floor(a-rx));i<Math.min(this.cols,a+rx);i++){
        const r2=((i+.5-a)/rx)**2+dz*dz
        if(r2>=1)continue
        const p=4*(j*this.cols+i),opacity=(1-r2)**3*strength
        if(light)this.data[p+3]=Math.min(255,this.data[p+3]+opacity*255)
        else this.data[p+2]*=1-opacity
      }
    }
  }
  dispose(){
    this.mesh.geometry.dispose()
    this.mesh.material.map?.dispose()
    this.mesh.material.dispose()
    this.noise.dispose()
    this.texture.dispose()
  }
}

// A tileable fBm mask with separately addressable gravel and snow crust.
function granularNoise(){
  const rand=rng(8164),size=512
  const pixels=new Uint8Array(size*size*4),field=new Float32Array(size*size)
  for(let stride=128;stride>=1;stride/=2){
    const count=size/stride
    const samples=Float32Array.from({length:count*count},rand)
    const sample=(x:number,y:number)=>samples[(y%count)*count+x%count]
    const gain=.045+.041*Math.sqrt(stride)
    for(let j=0;j<size;j++){
      const y=Math.floor(j/stride),v=(j/stride-y)
      for(let i=0;i<size;i++){
        const x=Math.floor(i/stride),u=i/stride-x
        const lo=sample(x,y)*(1-u)+sample(x+1,y)*u
        const hi=sample(x,y+1)*(1-u)+sample(x+1,y+1)*u
        field[j*size+i]+=((1-v)*lo+v*hi-.5)*gain
      }
    }
  }
  for(let i=0;i<field.length;i++){
    pixels[4*i]=T.MathUtils.clamp((.51+field[i])*255,0,255)
    pixels[4*i+1]=rand()*255
    pixels[4*i+2]=rand()*255
    pixels[4*i+3]=255
  }
  const tex=new T.DataTexture(pixels,size,size)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

// Broken brass inlay around the bell pit. Seven filled tracery circles and an
// empty eighth pick up the manuscript motif without adding a gameplay target.
export function choirFloor(room:Room,random:()=>number) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=768
  const c=canvas.getContext('2d')!
  c.translate(384,384)
  function circle(radius:number,width:number,color:string){
    c.beginPath()
    c.arc(0,0,radius,0,2*Math.PI)
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  const gilt='#b49965',cut='#10171c'
  for(const r of [99,109,273,283,325,339]){
    circle(r,7,cut)
    circle(r,2,gilt)
  }
  for(let i=0;i<128;i++){
    c.rotate(Math.PI/64)
    c.fillStyle=i%4?cut:gilt
    c.fillRect(-1,327,2,i%4?6:11)
  }
  for(let i=0;i<8;i++){
    c.rotate(Math.PI/4)
    c.save()
    c.translate(0,-304)
    circle(16,6,cut)
    circle(16,2,gilt)
    if(i<7)circle(7,6,gilt)
    c.restore()
    c.beginPath()
    c.moveTo(0,28)
    c.lineTo(-34,141)
    c.lineTo(0,266)
    c.lineTo(34,141)
    c.closePath()
    c.lineWidth=7;c.strokeStyle=cut;c.stroke()
    c.lineWidth=1.8;c.strokeStyle=gilt;c.stroke()
  }
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<6500;i++){
    c.globalAlpha=random()*.9
    c.fillRect(random()*750-375,random()*750-375,random()*13,random()*5)
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  const size=Math.min(room.w,room.h)*.91
  const disc=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshStandardMaterial({
    map:texture,roughness:.55,metalness:.24,transparent:true,depthWrite:false,opacity:.64
  }))
  disc.rotation.x=-Math.PI/2
  disc.position.set(room.x,.007,room.z)
  disc.receiveShadow=true
  return disc
}
