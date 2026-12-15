import { Bone, ConeGeometry, CylinderGeometry, OctahedronGeometry, Euler, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from 'three'

/** The animation works in model space (+Z forward). Hero dimensions come from
 * the GLB bind positions so changing a limb never changes a gameplay distance. */
export type HeroRig = {
  type:string, bones:Record<string,Bone>, base:number, weapon:string,
  right?:Mesh, left?:Mesh, count:number, flinch:number
}
export type Motion = {
  traits?:readonly string[], slam?:boolean, evade?:number, impactAge?:number, nova?:boolean, reverse?:boolean
}
const {sin,cos,max,min,sqrt,PI}=Math
const smooth=(x:number)=>{x=min(1,max(0,x));return x*x*(3-2*x)}
const yAxis=new Vector3(0,1,0)
const angles=new Euler(), twist=new Quaternion(), facing=new Quaternion()
const upper=new Vector3(), lower=new Vector3(), along=new Vector3(), pole=new Vector3()
const rest=new Vector3(), inv=new Quaternion(), joint=new Quaternion()

// Solve in the parent's frame using the two actual bind lengths. A projected
// elbow/knee pole fixes the otherwise unconstrained rotation around the target.
function solve(a:Bone,b:Bone,end:Bone,goal:Vector3,plane:Vector3,orient:Quaternion) {
  const u=b.position.length(), l=end.position.length()
  along.subVectors(goal,a.position)
  const d=min(u+l-.001,max(Math.abs(u-l)+.002,along.length()))
  along.normalize()
  const h=(d*d+u*u-l*l)/(2*d)
  plane.addScaledVector(along,-plane.dot(along)).normalize()
  upper.copy(along).multiplyScalar(h).addScaledVector(plane,sqrt(max(0,u*u-h*h)))
  lower.copy(along).multiplyScalar(d).sub(upper)
  a.quaternion.setFromUnitVectors(rest.copy(b.position).normalize(),upper.normalize())
  inv.copy(a.quaternion).invert()
  b.quaternion.setFromUnitVectors(rest.copy(end.position).normalize(),lower.applyQuaternion(inv).normalize())
  end.quaternion.copy(b.quaternion).invert().multiply(inv).multiply(orient)
}

const cord=new CylinderGeometry(1,1,1,5,1,true)
const thread=new MeshStandardMaterial({color:0xb6a47d})
const wood=new MeshStandardMaterial({color:0x9a7656})
const charge=new MeshBasicMaterial({color:0xb8defc})
const point=new ConeGeometry(1,1,4)
const vanes=new OctahedronGeometry(1)
const steel=new MeshStandardMaterial({color:0xa1a6a3,metalness:.31,roughness:.45})
const feather=new MeshStandardMaterial({color:0xcdc2a4})
const dir=new Vector3(), nock=new Vector3(), tip=new Vector3()
function rod(m:Mesh, a:Vector3,b:Vector3,r:number){
  m.position.lerpVectors(a,b,.5)
  dir.subVectors(b,a)
  m.scale.set(r,dir.length(),r)
  m.quaternion.setFromUnitVectors(yAxis,dir.normalize())
}
function bowstring(bow:Mesh,draw:number,show:boolean,lightning:boolean){
  if(!bow.children.length){
    for(const name of ['upperString','lowerString','nockedArrow']){
      const line=new Mesh(cord,thread)
      line.name=name
      bow.add(line)
    }
    // Local +Y of the shaft runs from the drawing hand towards the tip.
    const arrow=bow.children[2], head=new Mesh(point,steel)
    head.scale.set(3,.1,1.9)
    head.position.y=.54
    arrow.add(head)
    for(let i=0;i<2;i++){
      const fin=new Mesh(vanes,feather)
      fin.position.y=-.378
      fin.rotation.y=i*PI/2
      fin.scale.set(2.1,.092,.32)
      arrow.add(fin)
    }
  }
  const [a,b,arrow]=bow.children as Mesh[]
  a.material=b.material=thread
  nock.set(0,.038,-.209-draw)
  rod(a,nock,tip.set(0,.798,-.209),.004)
  rod(b,nock,tip.set(0,-.798,-.209),.004)
  arrow.visible=show
  if(show){
    arrow.material=lightning?charge:wood
    const [head,first,second]=arrow.children as Mesh[]
    head.material=lightning?charge:steel
    first.material=second.material=feather
    rod(arrow,nock,tip.set(0,.038,nock.z+.937),.009)
  }
}

const aimR=new Vector3(),aimL=new Vector3(),gripR=new Quaternion(),gripL=new Quaternion()
const chest=new Quaternion(),unwind=new Quaternion(),back=new Quaternion()
const offset=new Vector3(),footGoal=new Vector3(),contact=new Vector3(),limiter=new Vector3()
function direction(q:Quaternion,pitch:number,yaw:number,bank=0,roll=0) {
  q.setFromEuler(angles.set(pitch,yaw,bank,'YXZ'))
  if(roll)q.multiply(twist.setFromAxisAngle(yAxis,roll))
}

// Translate a rigid two-hand grip, never its sockets. Projecting each endpoint
// into both reach volumes avoids separating the fingers on the shorter rig.
function hold(r:HeroRig,spacing:number) {
  const b=r.bones
  aimL.copy(aimR).addScaledVector(offset.copy(yAxis).applyQuaternion(gripR),spacing)
  gripL.copy(gripR).multiply(twist.setFromAxisAngle(yAxis,PI))
  for(let i=0;i<8;i++){
    let gap=0
    for(const left of [true,false]){
      const a=left?b.armL:b.armR, e=left?b.elbowL:b.elbowR,h=left?b.handL:b.handR
      limiter.copy(a.position).applyQuaternion(chest).sub(left?aimL:aimR)
      const length=limiter.length(), excess=length-(e.position.length()+h.position.length()-.003)
      if(excess<=0)continue
      gap+=excess
      limiter.multiplyScalar(excess/length)
      aimL.add(limiter);aimR.add(limiter)
    }
    if(gap<.0001)break
  }
}

const none:string[]=[]
export function heroPose(r:HeroRig,m:Motion,time:number,run:boolean,attack:number) {
  const b=r.bones,w=r.weapon, female=r.type==='heroine'
  const mods=m.traits??none, bow=w==='bow', book=w==='tome', staff=w==='staff'
  const ranged=bow||staff||book, dual=w==='daggers', haft=w==='axe'||w==='hammer', spear=w==='spear'
  const t=max(0,attack)
  const nova=!!m.nova&&attack>=0
  const spin=!nova&&mods.includes('spin')&&!ranged
  const split=mods.includes('split'), fan=mods.includes('multi')||mods.includes('spin')
  const slam=!nova&&!ranged&&(m.slam||mods.includes('crack'))
  const plunge=slam||w==='hammer'&&!spin&&!nova
  const heavy=plunge||haft
  const fire=plunge&&mods.includes('fire')
  const action=smooth(t/.26), contactTime=dual&&!slam?.34:.48
  const hit=smooth((t-.26)/(contactTime-.26))
  const recovery=smooth((t-(fire?.66:heavy?.56:.50))/(fire?.34:heavy?.44:.50))
  const pull=action*(1-hit), push=hit*(1-recovery), active=pull+push
  const turn=spin?2*PI*smooth((t-.115)/.765):0
  const phase=time*(female?13.24:12.1)
  const step=run?sin(phase):0, lift=run?cos(phase):0
  const breath=sin(time*(female?2.21:1.95))
  const hurt=max(0,1-max(0,m.impactAge??(time-r.flinch))*4.5)**2
  const dodge=m.evade??-1
  const evade=dodge<0?0:sin(PI*min(1,dodge))**.8
  const restWeight=run?0:(1-active)*(1-evade)
  const watch=r.count===7?(.62+.38*sin(time*1.4))*restWeight:0
  const hip=female?.092*restWeight:0
  const reverse=!!m.reverse&&!spin&&!plunge&&!ranged&&!dual&&!spear&&!haft
  const side=reverse?-1:1
  let yaw=-.12+.117*step-.087*watch+hip
  if(bow)yaw=-.26-.88*active
  else if(book||staff)yaw=(book?-.25:.11)-.32*pull+.46*push
  else if(spear&&!plunge)yaw=-.56-.41*pull+.27*push
  else if(dual&&!plunge)yaw+=sin(t*PI*3.25-1.7)*active*.55
  else if(heavy)yaw+=-.36*pull+.23*push
  else yaw+=side*(-.76*pull+.89*push)
  yaw+=.31*evade-.12*hurt
  const forward=(run?(female?.21:.164):.035)+.015*breath-.18*pull+
    (plunge?.56:bow?.01:spear?.30:.16)*push+.57*evade-.32*hurt
  const tilt=(female?.035:-.018)*restWeight+.046*step-.08*pull+.065*push+.18*hurt-.175*evade
  const dip=(run?.058+.041*step*step:.014-.005*breath)+
    .035*pull+push*(plunge?.144:bow?.012:.07)+.233*evade+.056*hurt+(dual?.055:0)
  b.root.position.set(-hip*.55+.038*step+.116*evade,r.base-dip,.068*push-.053*pull)
  const hipsYaw=.3*yaw-.135*step
  b.root.rotation.set(0,turn+hipsYaw,hip*.71,'YXZ')
  b.chest.rotation.set(forward,yaw-hipsYaw,tilt-hip*1.39,'YXZ')
  b.head.rotation.set(-forward*.63+.096*watch-.115*hurt+.064*evade,
    -yaw*.84+sin(time*1.09)*.036,-tilt*.65+.02*breath,'YXZ')
  // Exclude the full-body pivot from the IK frame, so feet and grip travel
  // around the character with a spinning attack, independent of camera yaw.
  facing.setFromEuler(angles.set(0,hipsYaw,hip*.71,'YXZ'))
  back.copy(facing).invert()
  chest.copy(facing).multiply(b.chest.quaternion)
  unwind.copy(chest).invert()
  for(const s of [-1,1]){
    const left=s>0
    const up=left?b.legL:b.legR, calf=left?b.shinL:b.shinR, foot=left?b.footL:b.footR
    const liftFoot=run?max(0,s*lift):0
    const stride=run?.37*step*s:s*(.093+(plunge?.17:.076)*active+evade*.224)
    const width=(female?.144:.192)+(dual?.057:0)+.075*active+.066*evade+(run?-.05:0)
    const toe=.49*liftFoot+.27*evade*(left?0:1)
    footGoal.set(width*s,.133*(female?.958:1)+.207*liftFoot*liftFoot+toe*.14,stride)
      .sub(b.root.position).applyQuaternion(back)
    pole.set(s*.27,0,1).applyQuaternion(back)
    direction(joint,toe,s*(run?.068:.18+.116*active))
    solve(up,calf,foot,footGoal,pole,joint.premultiply(back))
  }

  // Hand paths are keyed relative to the spine pivot. Interpolate angles
  // explicitly to retain intentional wide arcs through vertical and overhead.
  const blend=(idle:number,ready:number,strike:number)=>idle+(ready-idle)*pull+(strike-idle)*push
  const swing=-step*(1-active)
  const reach=female?.93:1
  const low=-.095+.021*breath+.153*watch+.071*evade
  const carry=female?.351:.418
  aimR.set(-carry,low+.05*swing,.211-.18*swing)
  aimL.set(carry+.075*pull,low+.13*active+.09*watch-.072*swing,.156+.24*swing-.17*push+.18*watch)
  direction(gripL,.27+active*.66,.14,-.12)
  const windBack=sin(t*PI)*active
  let link=0
  if(bow&&r.right){
    const rise=smooth(t/.2)*(1-smooth((t-.59)/.41))
    const loading=smooth((t-.13)/.19)
    const release=smooth((t-.406)/.06)
    const draw=loading*(.478+(split?.094:0))*reach
    // Left hand carries the bow. The string, arrow and other hand share
    // a nock point, in bow space, until the instant of release.
    aimL.set(carry-(carry-.046)*rise,low+.107+(.535-low)*rise,.271+.574*rise+.055*watch)
    if(fan)aimL.y+=.06*rise
    direction(gripL,.09*(1-rise),.4*(1-rise),(-.51-.07*swing)*(1-rise)-.071*rise)
    bowstring(r.right,draw*(1-release),t>.14&&t<.45,mods.includes('lightning'))
    // After release the cord snaps forward while the fingers keep travelling back.
    nock.z=-.209-draw
    contact.copy(nock).applyQuaternion(gripL).add(aimL)
    const loose=smooth((t-.4)/.17)*(1-smooth((t-.57)/.37))
    aimR.lerp(contact,smooth(t/.16)*(1-smooth((t-.414)/.214)))
      .lerp(tip.set(-.44,.507,-.19),loose)
    direction(gripR,.71*rise,-.62,-.25*rise)
  }else if(staff||book){
    const extend=fan?.55:.18
    if(staff){
      aimR.set(blend(-carry,-.42,-extend),blend(.065+.07*breath+.1*watch,.42,.25),blend(.22,.26,.53))
      direction(gripR,blend(.16,-.49,1.23),-.17,blend(.165,.22,.14))
      aimL.set(blend(carry,.21,extend),blend(low,.37,.48),blend(.18,.46,.613))
    }else{
      aimL.set(blend(.244,.04,extend*.68),blend(.185+.041*breath,.32,.39),blend(.485,.491,.53))
      direction(gripL,-.226+.211*push,-.32,.077)
      aimR.set(blend(-carry,-.134,-extend),blend(low+.11,.685,.453),blend(.22,.422,.628))
    }
    // Channel the cast through the free hand. Spread both arms for fan casts.
    direction(staff?gripL:gripR,.38+push,staff?.28:-.28,.25*pull)
  }else if(dual){
    const second=smooth((t-.36)/.286)*(1-smooth((t-.68)/.32))
    const first=push*(1-second)
    aimR.set(-carry-.17*pull+.51*first,low+.27+.24*pull+.14*first,.32-.38*pull+.397*first-.32*second-.12*swing)
    aimL.set(carry+.128*first-.525*second,low+.25+.15*first+.166*second,.29-.285*first+.469*second+.115*swing)
    direction(gripR,1.29+.23*first-.65*pull,-.394+first*.83,.03,1.43)
    direction(gripL,1.38+.209*second,.42-.913*second,.05,-1.39)
    if(plunge){
      for(const s of [-1,1]){
        const aim=s>0?aimL:aimR
        aim.set(s*blend(carry,.32,.195),blend(.14,.827,-.284),blend(.291,.216,.613))
        direction(s>0?gripL:gripR,blend(1.23,-.39,2.44),.183*s,0,s*1.41)
      }
    }
  }else if(spear&&!plunge){
    aimR.set(blend(-.34,-.446,-.205),blend(.062,.114,.169),blend(-.079,-.286,.246))
    direction(gripR,blend(1.114,1.456,1.639),blend(.466,.309,.16+(spin?.61:0)))
    link=.425
  }else if(haft||plunge){
    const sword=w==='sword'
    const overhead=plunge||spear
    const raised=overhead?-.96:-.35
    aimR.set(blend(sword?-.109:-.32,overhead?-.09:-.43,overhead?-.045:.078),
      blend(sword?.07:.051,overhead?1.085:.637,overhead?.024:.191),
      blend(sword?.455:.321,.265,overhead?.684:.579))
    const pitch=blend(sword?2.31:.48,raised,overhead?(sword?2.416:spear?2.097:2.272):1.71)
    direction(gripR,pitch,blend(sword?-.26:.368,overhead?.095:-1.02,overhead?.077:1.21),0,sword?1.536:0)
    link=sword?-.159:spear?.37:.256
  }else{
    const lateral=reverse?.245:-.605
    aimR.set(blend(-carry,lateral,reverse?-.57:.212),
      blend(low+.056-.086*swing,.56,.249),blend(.196-.18*swing,.284,.529))
    direction(gripR,blend(2.063-.16*swing-.33*watch,1.014,1.835),
      blend(-.55,-1.602*side,1.155*side),0,.195*side)
    aimL.x+=.116*push
    aimL.z-=.112*push
  }
  if(nova){
    aimR.x-=.14*active;aimL.x+=.14*active
    aimL.y+=.47*active;aimR.y+=.42*active
  }
  aimR.multiplyScalar(reach);aimL.multiplyScalar(reach)
  if(bow) {
    // The prop has a fixed size even on the shorter skeleton.
    aimR.addScaledVector(offset.copy(nock).applyQuaternion(gripL),
      (1-reach)*smooth(t/.16)*(1-smooth((t-.414)/.214)))
  }
  aimR.y+=hurt*(bow?.22:.16)+(bow?.12:.15)*evade
  aimL.y+=hurt*.22+.12*evade
  if(link)hold(r,link)
  for(const s of [-1,1]){
    const left=s>0, arm=left?b.armL:b.armR,elbow=left?b.elbowL:b.elbowR,hand=left?b.handL:b.handR
    const goal=left?aimL:aimR,grip=left?gripL:gripR
    pole.set(s*(.55+.22*active),-.65,-.76)
    if(bow&&!left)pole.set(-1,-.52+.59*active,-.58)
    if(plunge)pole.z+=.54*pull
    solve(arm,elbow,hand,goal.applyQuaternion(unwind),pole.applyQuaternion(unwind),grip.premultiply(unwind))
  }
  // Secondary motion trails the torso. Resist positive chest pitch so a
  // planted impact cannot sweep the back hem through the legs.
  const billow=(run?.22:.025)+.34*evade+.19*windBack+.28*(spin?active:0)
  b.cloth0.rotation.set(.076+billow-forward*.5+.025*breath,-yaw*.29,step*.037)
  b.cloth1.rotation.set(billow*.59+.066*sin(time*4.2),-.16*yaw,.05*sin(time*3.1))
  b.cloth2.rotation.set(billow*.48+.096*sin(time*4.2-.52),-.14*yaw,.08*sin(time*3.1-.61))
  b.cloth3.rotation.set(.137*sin(time*4.2-1.1),-.102*yaw,.065*cos(time*3.6))
  if(b.plait)b.plait.rotation.set(.058+billow+.096*lift,.62*yaw,
    .055*sin(time*3.4)+.141*step-.179*push-.18*evade)
}
