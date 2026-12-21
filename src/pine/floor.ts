import {rng,dist} from '../map'
import type {Floor,Point,Room,Road,Zone} from './contract'

export const names:Record<Zone,string>={
  gate:'黑松村口',square:'絞架廣場',granary:'舊糧倉',graves:'荒塚墓園',
  chapel:'教堂前庭',crypt:'無名者墓穴',tower:'沉鐘地窖'
}

export function generateFloor(seed:number):Floor{
  const layout=rng(seed^0x93a1f58c), paths=rng(seed^0x4b4956)
  const jitter=()=>Math.round((layout()-.5)*3)
  const rooms:Room[]=[], roads:Road[]=[]
  function room(id:Zone,x:number,z:number,w=18+layout()*2,h=16+layout()*2){
    const node={id,name:names[id],x,z,w,h}
    rooms.push(node)
    return node
  }
  const side=layout()<.5?1:-1
  const gate=room('gate',0,22,15,13), square=room('square',jitter(),0)
  const granary=room('granary',-23*side+jitter(),-16+jitter())
  const graves=room('graves',23*side+jitter(),-16+jitter())
  const crypt=room('crypt',46*side+jitter(),-16+jitter())
  const chapel=room('chapel',jitter(),-32+jitter())
  const tower=room('tower',0,-58,23,21)
  function connect(a:Room,b:Room){
    const length=dist(a,b), bend=(paths()-.5)*4
    const mid={x:(a.x+b.x)/2+(b.z-a.z)*bend/length,z:(a.z+b.z)/2-(b.x-a.x)*bend/length}
    roads.push({from:a.id,to:b.id,path:[{x:a.x,z:a.z},mid,{x:b.x,z:b.z}],width:5+paths()})
  }
  connect(gate,square)
  for(const room of [granary,graves]){
    connect(square,room)
    connect(room,chapel)
  }
  connect(graves,crypt)
  connect(chapel,tower)
  return {seed,rooms,roads}
}

export function inside(r:Room,p:Point,margin=0){
  return Math.abs(p.x-r.x)<=r.w/2-margin && Math.abs(p.z-r.z)<=r.h/2-margin
}

export function walkable(floor:Floor,p:Point,margin=0){
  for(const room of floor.rooms)if(inside(room,p,margin))return true
  for(const road of floor.roads){
    const width=road.width/2-margin
    if(width<0)continue
    for(let i=1;i<road.path.length;i++){
      const a=road.path[i-1], b=road.path[i], dx=b.x-a.x,dz=b.z-a.z
      const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)))
      if((p.x-a.x-t*dx)**2+(p.z-a.z-t*dz)**2<=width*width)return true
    }
  }
  return false
}

// Show and follow the same bends that were used to carve the roads.
export function exits(floor:Floor,from:Zone){
  return floor.roads.filter(r=>r.from===from||r.to===from).map(r=>{
    const nodes=r.from===from?r.path:r.path.slice().reverse()
    return {to:r.from===from?r.to:r.from,path:nodes}
  })
}
