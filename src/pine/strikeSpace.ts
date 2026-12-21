import type {Point, Tell, Unit} from './contract'

export type Passage = (point:Point, margin:number) => boolean
export const distance = (a:Point,b:Point) => Math.hypot(b.x-a.x,b.z-a.z)
export const angle = (a:Point,b:Point) => Math.atan2(b.z-a.z,b.x-a.x)
export const point = ({x,z}:Point) => ({x,z})
export const ahead = (p:Point,a:number,length:number):Point => ({
  x:p.x+Math.cos(a)*length, z:p.z+Math.sin(a)*length
})
export const bodySize = (u:Unit) => u.kind==='boss' ? .91 : u.kind==='warden' ? .65 : .42

// Test each part of the ray, even when both endpoints lie on walkable floor.
export function reach(clear:Passage, from:Point, direction:number, length:number, margin:number){
  const count=Math.ceil(length/.2)
  for(let i=1;i<=count;i++){
    if(!clear(ahead(from,direction,length*i/count),margin))return length*(i-1)/count
  }
  return length
}

export function sight(clear:Passage,a:Point,b:Point){
  const d=distance(a,b)
  return reach(clear,a,angle(a,b),d,0)>=d-1e-6
}

export function move(clear:Passage,u:Unit,direction:number,length:number){
  const next=ahead(u,direction,length), margin=bodySize(u)
  if(clear(next,margin)){
    u.x=next.x
    u.z=next.z
  }else if(clear({x:next.x,z:u.z},margin)){
    u.x=next.x
  }else if(clear({x:u.x,z:next.z},margin)){
    u.z=next.z
  }
}

// Distance to the swept centreline for a single simulation tick.
export function segmentDistance(target:Point,start:Point,end:Point){
  const x=end.x-start.x,z=end.z-start.z
  const t=((target.x-start.x)*x+(target.z-start.z)*z)/(x*x+z*z || 1)
  const u=Math.max(0,Math.min(1,t))
  return Math.hypot(target.x-start.x-x*u,target.z-start.z-z*u)
}

export function inShape(t:Tell,target:Point){
  const d=distance(t,target)
  if(t.kind==='circle')return d<=t.radius
  const delta=angle(t,target)-t.angle
  if(t.kind==='arc')return d<=t.radius && (d<.1 || Math.cos(delta)>=Math.cos(t.width/2))
  const forward=d*Math.cos(delta)
  return forward>=0 && forward<=t.radius && Math.abs(d*Math.sin(delta))<=t.width/2
}
