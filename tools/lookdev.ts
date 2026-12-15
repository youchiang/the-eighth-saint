import * as T from 'three'
import {actor,loadActors,pose} from '../src/actors'
import {weapons} from '../src/skills'

const el = <E extends HTMLElement = HTMLElement>(selector:string)=>document.querySelector<E>(selector)!
const canvas=el<HTMLCanvasElement>('#stage'), track=el<HTMLInputElement>('#track')
const labels=[...document.querySelectorAll<HTMLElement>('.name')]
const names=['hero','heroine']
const ids=['sword','bow','staff','axe','daggers','spear','hammer','tome']
const camera=new T.OrthographicCamera(-2,2,2,-2,.1,40)
const scene=new T.Scene()
const clay=new T.MeshStandardMaterial({color:0x9c9a92,roughness:.86,side:T.DoubleSide})
const durations:Record<string,number>={idle:5,run:1.1,attack:1.52,spin:1.9,skill:1.83,dash:1.26,hurt:1.13}
const actors:T.Group[]=[]
let renderer:T.WebGLRenderer
let who='both',weapon='sword',action='idle',progress=0
let angle=.34,elevation=9,zoom=1,playing=true,unpainted=false
let dirty=true
function lighting(){
  scene.add(new T.HemisphereLight(0xf3f2f1,0xe5cca7,1.37))
  const light=(color:number,intensity:number,x:number,y:number,z:number)=>{
    const sun=new T.DirectionalLight(color,intensity)
    sun.position.set(x,y,z)
    scene.add(sun)
    return sun
  }
  const key=light(0xffe4c4,2.65,-4,5,4)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-3.1,right:3.1,top:3.1,bottom:-3.1,near:.5,far:16})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias=-.00025
  key.shadow.normalBias=.009
  light(0xc4d9f9,1.14,3,1.8,2)
  light(0xffdab0,2.75,2,3,-3)
}
async function floor(){
  // A feathered edge lets the floor fade into the studio without a horizon seam.
  const image=await new T.TextureLoader().loadAsync('art/floor.webp')
  image.colorSpace=T.SRGBColorSpace
  image.wrapS=image.wrapT=T.RepeatWrapping
  image.repeat.setScalar(2.8)
  const texture=document.createElement('canvas')
  texture.width=texture.height=512
  const ctx=texture.getContext('2d')!
  const fade=ctx.createRadialGradient(256,256,0,256,256,255)
  fade.addColorStop(0,'white');fade.addColorStop(.39,'#dfdfdf');fade.addColorStop(1,'black')
  ctx.fillStyle=fade;ctx.fillRect(0,0,512,512)
  const ground=new T.Mesh(new T.PlaneGeometry(9,9),
    new T.MeshStandardMaterial({map:image,alphaMap:new T.CanvasTexture(texture),transparent:true,
      color:0x8b847a,roughness:.95,opacity:.8}))
  ground.rotation.x=-Math.PI/2
  ground.receiveShadow=true
  scene.add(ground)
}
function frame(){
  const width=canvas.clientWidth,height=canvas.clientHeight
  const moving=action==='run',dual=who==='both',combat=!['idle','dash','run','hurt'].includes(action)
  const ranged=['bow','staff','tome'].includes(weapon)
  const skill=action==='skill'
  const traits=action==='spin'?['spin']:!skill?[]:weapon==='bow'?['split','lightning']:ranged?['multi','frost']:['crack','fire']
  const weighty=weapon==='spear'||weapon==='hammer'||weapon==='axe'||skill&&!ranged
  const spacing=dual?(combat?(action==='spin'?1.41:1.13):.89):0
  const board=spacing*2+(combat?(weapon==='spear'?3.95:3.3):2.24)
  const h=combat?(weighty?3.9:3.25):2.55
  const windowHeight=Math.max(h,board*height/width)/zoom
  const span=windowHeight*width/height
  camera.top=windowHeight/2;camera.bottom=-camera.top
  camera.right=span/2;camera.left=-camera.right
  const radians=elevation*Math.PI/180
  const center=(combat?(weighty?1.48:1.29):.96)+Math.max(0,zoom-1)*.22
  camera.position.set(0,center+9*Math.sin(radians),9*Math.cos(radians))
  camera.lookAt(0,center,0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  for (const [i,a] of actors.entries()){
    a.visible=dual||who===a.name
    labels[i].hidden=!a.visible||zoom>1.1
    if(!a.visible)continue
    a.position.set(i?spacing:-spacing,0,0)
    a.rotation.y=angle
    a.userData.traits=traits
    a.userData.slam=traits.includes('crack')
    a.userData.evade=action==='dash'?progress:-1
    // Sample absolute time for scrubbing, including the frame before a hit.
    a.userData.impactAge=action==='hurt'&&progress>=.15?(progress-.15)*.385:1
    const clock=moving?Math.PI*4/(i?13.24:12.1):action==='idle'?5:.62
    pose(a,progress*clock,moving,combat?progress:-1,weapon,a.userData.impactAge<.072)
    if(unpainted)a.traverse(part=>{if(part instanceof T.Mesh)part.material=clay})
    const point=a.position.clone().project(camera)
    labels[i].style.left=((1+point.x)*width/2)+'px'
    // The cape projects below the feet viewed from above.
    const clearance=(.11+.47*Math.sin(radians))*height/windowHeight
    labels[i].style.top=Math.min(height-34,(1-point.y)*height/2+Math.max(10,clearance))+'px'
  }
  renderer.render(scene,camera)
  dirty=false
}
function select(id:string,value:string){
  for(const b of document.querySelectorAll<HTMLButtonElement>('#'+id+' button'))
    b.setAttribute('aria-pressed',String(b.dataset.id===value))
  dirty=true
}
function toggle(play:boolean){
  playing=play
  el('#play').setAttribute('aria-label',play?'暫停':'播放')
  el('#play path').setAttribute('d',play?'M6 5h4v14H6zM14 5h4v14h-4z':'M6 4v16l14-8z')
}
function seek(value:number){
  progress=value
  track.value=String(Math.round(progress*1000))
  el('#percent').textContent=Math.round(progress*100)+'%'
  dirty=true
}
function setupControls(){
  for(const id of ids){
    const b=document.createElement('button'),img=document.createElement('img')
    img.src=(window as Window & {icons?:Record<string,string>}).icons?.[id]??'art/'+id+'.webp';img.alt='';img.draggable=false
    b.dataset.id=id
    b.append(img,weapons[id].name)
    el('#weapons').append(b)
  }
  function group(id:string,initial:string,change:(v:string)=>void){
    select(id,initial)
    el('#'+id).onclick=e=>{
      const value=(e.target as Element).closest('button')?.dataset.id
      if(!value)return
      select(id,value);change(value)
    }
  }
  group('people',who,v=>who=v)
  group('weapons',weapon,v=>{
    weapon=v
    const ranged=['bow','staff','tome'].includes(v)
    el('[data-id="spin"]').textContent=ranged?'環射':'迴旋'
    el('[data-id="skill"]').textContent=v==='bow'?'分裂雷箭':ranged?'多重冰霜':'裂地'
  })
  group('actions',action,v=>{action=v;if(playing)seek(0)})
  el('#play').onclick=()=>toggle(!playing)
  track.oninput=()=>{toggle(false);seek(Number(track.value)/1000)}
  addEventListener('keydown',e=>{
    if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
      e.preventDefault();if(!e.repeat)toggle(!playing)
    }
  })
  el('#clay').onclick=()=>{
    unpainted=!unpainted;dirty=true
    el('#clay').setAttribute('aria-pressed',String(unpainted))
  }
  function magnify(v:number){
    zoom=T.MathUtils.clamp(v,.6,2.6)
    el('#zoom span').textContent=Math.round(zoom*100)+'%';dirty=true
  }
  el('#reset').onclick=()=>{angle=.34;elevation=9;magnify(1)}
  el('#above').onclick=()=>{angle=Math.PI;elevation=46;magnify(1)}
  el('#in').onclick=()=>magnify(zoom+.15)
  el('#out').onclick=()=>magnify(zoom-.15)
  canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(zoom*Math.exp(-e.deltaY*.001))},{passive:false})
  const pointers=new Map<number,T.Vector2>()
  const distance=()=>{const [a,b]=pointers.values();return Math.max(1,a.distanceTo(b))}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))
  }
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    if(pointers.size>1){
      const old=distance()
      p.set(e.clientX,e.clientY)
      magnify(zoom*distance()/old)
    }else{
      angle+=(e.clientX-p.x)*.012
      elevation=T.MathUtils.clamp(elevation+(e.clientY-p.y)*.2,0,72)
      p.set(e.clientX,e.clientY)
      dirty=true
    }
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId)}
}
async function start(){
  const probe=document.createElement('canvas').getContext('webgl2')
  const info=probe?.getExtension('WEBGL_debug_renderer_info')
  const software=!!info&&/swiftshader|llvmpipe|software/i.test(probe!.getParameter(info.UNMASKED_RENDERER_WEBGL))
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:!software})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=software?T.BasicShadowMap:T.PCFSoftShadowMap
  lighting()
  setupControls()
  const resize=()=>{
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt((software?530000:1800000)/(canvas.clientWidth*canvas.clientHeight))))
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    dirty=true
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  await Promise.all([loadActors(),floor()])
  for(const name of names){const group=actor(name);actors.push(group);scene.add(group)}
  frame()
  el('#loading').hidden=true
  // A queued frame can predate GLB upload on software renderers. Start
  // the clock on the first callback so the timeline never goes negative.
  let last=0
  renderer.setAnimationLoop(now=>{
    const dt=last?T.MathUtils.clamp((now-last)/1000,0,.1):0
    last=now
    if(playing)seek((progress+dt/durations[action])%1)
    if(dirty)frame()
  })
}
start().catch(error=>{
  console.error(error)
  el('#loading').textContent='模型載入失敗。請使用支援 WebGL 2 的瀏覽器，並開啟硬體加速。'
})
