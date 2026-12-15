/** Capture actual runtime skins, cloth, attachments and pose transitions. */
import * as T from 'three'
import {actor,loadActors,pose} from '../src/actors'
import {weapons} from '../src/skills'

const titles = {
  Turnaround:['人物造型','I'],
  Action:['戰技分解','II'],
  Armory:['八種武裝','III'],
  Motion:['俯視輪廓','IV'],
  Frames:['戰技演示','V']
} as const
type Sheet = keyof typeof titles
type Config = {slam?:number[];draw?:number[];quick?:boolean}
type Sample = {
  female:boolean; weapon:string; phase:number; yaw:number; elevation:number
  label:string; slam?:boolean; time?:number; moving?:boolean; clay?:boolean
}
function samples(sheet:Sheet,{slam=[-1,.26,.48,.825],draw=[-1,.16,.34,.566]}:Config,frame:number):Sample[] {
  let shots: Sample[]=[]
  for(const female of [false,true]){
    if(sheet==='Turnaround'){
      for(const [i,label] of ['正面','側面','背面','俯視　46°'].entries())
        shots.push({female,label,weapon:'sword',phase:-1,yaw:[0,90,180,157][i],elevation:i===3?46:3})
    }else if(sheet==='Action'){
      const labels=female?['待機','舉弓','滿弦','放箭']:['持劍','蓄力','裂地','收勢']
      for(const [i,label] of labels.entries())
        shots.push({female,label,phase:(female?draw:slam)[i],slam:!female,weapon:female?'bow':'sword',
                    yaw:female?62:58,elevation:11})
    }else if(sheet==='Frames'){
      // A slow pass for evaluating wrist alignment, then the overhead view.
      const t=Math.max(0,Math.min(1,((frame%60)-6)/48))
      shots.push({female,phase:t,slam:!female,weapon:female?'bow':'sword',
        label:female?'艾蕾娜　·　連雷彈射箭':'洛恩　·　裂地斬',time:.8+frame/90,
        yaw:frame<60?64:145,elevation:frame<60?11:46})
    }
  }
  if(sheet==='Armory'){
    const ids=['sword','daggers','axe','bow','hammer','spear','staff','tome']
    shots=ids.map((weapon,i)=>({weapon,label:weapons[weapon].name,female:i%2===1,
        phase:[.421,.34,.265,.34,.32,.46,.45,.27][i], yaw:[-25,32,97,69,62,28,64,56][i],elevation:16}))
  }
  if(sheet==='Motion'){
    for(const clay of [false,true]) for(const moving of [false,true]) for(const female of [false,true]){
      shots.push({female,clay,moving,time:moving?.326:.8,weapon:'sword',phase:-1,elevation:46,
        yaw:moving?140:180,label:(moving?'奔跑':'待機')+(clay?'灰模':'')})
    }
  }
  return shots
}

const gl=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
gl.shadowMap.enabled=true
gl.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,25)
scene.add(new T.HemisphereLight(0xf5f6ff,0xd8b892,1.43))
function light(color:number,value:number,x:number,y:number,z:number){
  const lamp=new T.DirectionalLight(color,value)
  lamp.position.set(x,y,z)
  lamp.target.position.set(0,1,0)
  scene.add(lamp,lamp.target)
  return lamp
}
const key=light(0xffead2,2.45,-3,5.5,4.5)
light(0xdbe5ff,1.08,3,2,2)
light(0xffdeb2,2.22,2.5,4.2,-3.25)
key.castShadow=true
key.shadow.mapSize.set(1024,1024)
Object.assign(key.shadow.camera,{top:2,bottom:-2,left:-2,right:2,near:.3,far:12})
key.shadow.camera.updateProjectionMatrix()
key.shadow.normalBias=.0065
key.shadow.bias=-.00024
const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShadowMaterial({color:0x120f0d,opacity:.4}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
// Soften the ends of cast shadows before each individual image boundary.
const viewport=new T.Vector2()
floor.material.onBeforeCompile=shader=>{
  shader.uniforms.viewport={value:viewport}
  shader.vertexShader='varying vec2 offset;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\noffset = position.xy;')
  shader.fragmentShader='uniform vec2 viewport; varying vec2 offset;\n'+shader.fragmentShader.replace(
    '#include <tonemapping_fragment>',`
      vec2 wall=min(gl_FragCoord.xy, viewport-gl_FragCoord.xy);
      gl_FragColor.a *= smoothstep(0., 65., min(wall.x, wall.y))
        * (1.-smoothstep(.41, 1.55, length(offset)));
      #include <tonemapping_fragment>
    `)
}
scene.add(floor)
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
const rad=Math.PI/180, gold='#c6ac7e', lightInk='#ede2ca'
const unit=new T.Vector3(), transform=new T.Matrix4()
const modelCache=new Map<string,T.Group>()
const clay=new T.MeshStandardMaterial({color:0xaaa8a3,roughness:.87,side:T.DoubleSide})
function prepare(shot:Sample) {
  const type=shot.female?'heroine':'hero'
  let figure=modelCache.get(type)
  if(!figure) { figure=actor(type); modelCache.set(type,figure) }
  figure.userData.slam=!!shot.slam
  figure.userData.traits=shot.weapon==='bow'?['lightning','split']:shot.slam?['crack','fire']:[]
  figure.rotation.y=rad*shot.yaw
  pose(figure,shot.time??(.8+Math.max(0,shot.phase)*.56),!!shot.moving,shot.phase,shot.weapon,false)
  if(shot.clay) figure.traverse(part=>{if(part instanceof T.Mesh)part.material=clay})
  figure.updateMatrixWorld(true)
  camera.position.set(0,Math.sin(shot.elevation*rad)*10,Math.cos(shot.elevation*rad)*10)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld(true)
  return figure
}
// Compute the projected silhouette including attachments. A rest-pose box misses
// the blade above a raised hand and blade tips are easy to clip in profile.
function bounds(figure:T.Group) {
  const extent=new T.Box3()
  let floorY=Infinity
  figure.traverseVisible(obj=>{
    if(!(obj instanceof T.Mesh)) return
    const skin=obj instanceof T.SkinnedMesh
    if(skin) obj.skeleton.update()
    transform.multiplyMatrices(camera.matrixWorldInverse,obj.matrixWorld)
    for(let i=0;i<obj.geometry.attributes.position.count;i++){
      obj.getVertexPosition(i,unit)
      if(skin) floorY=Math.min(floorY,unit.y)
      extent.expandByPoint(unit.applyMatrix4(transform))
    }
  })
  if(!Number.isFinite(floorY)||!Number.isFinite(extent.min.x)) throw Error('Invalid posed mesh bounds')
  return {extent,floorY}
}
function print(str:string,x:number,y:number,size:number,color=lightInk,align:CanvasTextAlign='center',spacing=4,serif=true){
  ctx.textBaseline='middle'
  ctx.textAlign=align
  ctx.fillStyle=color
  ctx.font=(serif?'bold ':'')+size+'px '+(serif?'"Noto Serif CJK TC", serif':'"Noto Sans CJK TC", sans-serif')
  ctx.letterSpacing=spacing+'px'
  ctx.fillText(str,x,y)
}
function rule(x:number,y:number,w:number){
  ctx.fillStyle='rgba(220,194,142,.46)'
  ctx.fillRect(x,y,w,1.5)
}
function diamond(x:number,y:number){
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.PI/4)
  ctx.fillStyle=gold
  ctx.fillRect(-4,-4,8,8)
  ctx.restore()
}
function gradient(y:number,height:number,width:number){
  const wash=ctx.createLinearGradient(0,y,0,y+height)
  wash.addColorStop(0,'#27282a')
  wash.addColorStop(.35,'#504d4a')
  wash.addColorStop(.72,'#615c56')
  wash.addColorStop(.87,'#4d4a46')
  wash.addColorStop(1,'#27282a')
  ctx.fillStyle=wash
  ctx.fillRect(0,y,width,height)
}
function oval(x:number,y:number,w:number,h:number,color:string){
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(w,h)
  const mist=ctx.createRadialGradient(0,0,0,0,0,1)
  mist.addColorStop(0,color)
  mist.addColorStop(1,'transparent')
  ctx.fillStyle=mist
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}
function background(sheet:Sheet,w:number,h:number,rowH:number,head:number){
  const [title,number]=titles[sheet]
  ctx.fillStyle='#191b1d'
  ctx.fillRect(0,0,w,h)
  const video=sheet==='Frames'
  const inset=video?48:72
  print('第八聖徒',inset,head*.48,video?36:47,lightInk,'left',9)
  print(title,w*.5,head*.48,video?31:42,gold,'center',12)
  print('STUDY   '+number,w-inset,head*.5,video?20:25,gold,'right',6)
  for(let i=0;i<(video?1:2);i++){
    const y=head+i*rowH
    gradient(y,rowH,w)
    rule(inset,y,w-inset*2)
    diamond(inset,y);diamond(w-inset,y)
  }
  rule(inset,h-18,w-inset*2)
}
function proof(sheet:Sheet,cfg:Config,frame:number){
  if(!titles[sheet]) throw Error('Unknown sheet '+sheet)
  const video=sheet==='Frames', count=video?2:4
  const w=video?1920:2688, h=video?1080:1888, pixel=video&&cfg.quick?2/3:1
  canvas.width=w*pixel
  canvas.height=h*pixel
  ctx.scale(pixel,pixel)
  const head=video?104:130,rowH=(h-head)/(video?1:2)
  const tw=Math.floor(w/count), th=rowH-116
  background(sheet,w,h,rowH,head)
  gl.setSize(Math.round(tw*pixel),Math.round(th*pixel),false)
  viewport.set(gl.domElement.width,gl.domElement.height)
  const shots=samples(sheet,cfg,frame)
  const projections=shots.map(shot=>bounds(prepare(shot)))
  const scales=projections.map(({extent})=>{
    const size=extent.getSize(new T.Vector3())
    return Math.min((th-46)/2.1,(th-38)/size.y,(tw-76)/size.x)
  })
  for(const [i,shot] of shots.entries()){
    const row=Math.floor(i/count),x=tw*(i%count),y=head+row*rowH+18
    const figure=prepare(shot)
    scene.add(figure)
    const {extent:box,floorY}=projections[i]
    const mid=box.getCenter(new T.Vector3())
    // A consistent scale and baseline let the eye compare silhouettes across angles.
    const scale=video?Math.min(tw/4.35,th/3.73):sheet==='Turnaround'||sheet==='Motion'?Math.min(...scales):
      sheet==='Action'?Math.min(...scales.slice(row*4,row*4+4)):scales[i]
    const halfW=tw/(2*scale), halfH=th/(2*scale)
    const cx=video?.24:T.MathUtils.clamp(mid.x*.72,box.max.x-halfW+22/scale,box.min.x+halfW-22/scale)
    const cy=video?1.335:shot.elevation>40?mid.y:Math.min(mid.y+Math.max(0,halfH-.96),box.min.y+halfH-22/scale)
    Object.assign(camera,{left:cx-halfW,right:cx+halfW,top:cy+halfH,bottom:cy-halfH})
    camera.updateProjectionMatrix()
    floor.position.y=floorY-.005
    const bodyX=x+tw/2-cx*scale
    const feetY=y+th/2+(cy-floorY*Math.cos(shot.elevation*rad))*scale
    const shadowH=scale*(.025+.37*Math.sin(shot.elevation*rad))
    oval(x+tw/2,y+th*.45,tw*.63,th*.64,'rgba(255,230,201,.23)')
    oval(bodyX,feetY,scale*.67,shadowH,'rgba(10,9,8,.63)')
    gl.render(scene,camera)
    ctx.drawImage(gl.domElement,x,y,tw,th)
    scene.remove(figure)
    const labelY=y+th+35
    const name=shot.female?'艾蕾娜':'洛恩'
    if(video) print(shot.label,x+tw/2,labelY,33)
    else{
      print(name,x+tw/2-30,labelY,26,gold,'right',4)
      diamond(x+tw/2,labelY+1)
      print(shot.label,x+tw/2+30,labelY,31,lightInk,'left',5)
    }
  }
  return canvas.toDataURL('image/jpeg',video?.92:.96)
}
Object.assign(window,{ready:loadActors(),proof})
