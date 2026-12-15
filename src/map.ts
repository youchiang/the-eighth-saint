export type Point={x:number;z:number}
export type Room=Point&{width:number;length:number;style:number}
export const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n))
export const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
export const angle=(a:Point,b:Point)=>Math.atan2(b.z-a.z,b.x-a.x)
export const offset=(p:Point,a:number,r:number)=>({x:p.x+r*Math.cos(a),z:p.z+r*Math.sin(a)})
export const rng=(seed:number)=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
export const hub:Room={x:0,z:0,width:8.3,length:5.8,style:0}
export const people:Record<string,Point & {title:string}>={
 smith:{x:-4.9,z:1.25,title:'軍需官布蘭特'},daughter:{x:4.3,z:-1.15,title:'盲眼修女'},priest:{x:-4.1,z:-3.35,title:'隨軍神父'},gate:{x:0,z:-5.12,title:'黑松村'}
}
export function generate(seed:number,depth:number){
 const rand=rng(seed)
 let x=0
 return Array.from({length:depth?6:5},(_,i)=>{
  if(i)x+=(rand()<.5?1:-1)*(3+Math.floor(rand()*6))
  return {x,z:-i*20,width:8.2+rand()*2,length:7.4,style:i?1+Math.floor(rand()*3):1}
 })
}
export function bounds(rooms:Room[],z:number){
 const r=rooms[clamp(Math.round(-z/20),0,rooms.length-1)]
 const dz=Math.abs(z-r.z)
 if(rooms.length===1||dz<=6.3)return {x:r.x,w:r.width}
 const other=rooms[rooms.indexOf(r)+(z<r.z?1:-1)]||r
 const mix=clamp((dz-6.3)/7.4,0,1)
 return {x:r.x+(other.x-r.x)*mix,w:Math.max(2.7,r.width-(dz-6.3)*3.45)}
}
export function confine(rooms:Room[],p:Point){
 p.z=clamp(p.z,rooms.at(-1)!.z-rooms.at(-1)!.length,rooms[0].length)
 const {x,w}=bounds(rooms,p.z)
 p.x=clamp(p.x,x-w,x+w)
}
// Follow the centre of narrow passages when a straight line would cross a wall.
export function steer(rooms:Room[],p:Point,to:Point){
 if(rooms.length===1)return angle(p,to)
 const dz=Math.sign(to.z-p.z)
 for(let d=1;d<Math.abs(p.z-to.z);d+=.6){
  const z=p.z+d*dz,b=bounds(rooms,z),x=p.x+(to.x-p.x)*(z-p.z)/(to.z-p.z)
  if(Math.abs(x-b.x)>b.w-.15)return angle(p,{x:b.x,z})
 }
 return angle(p,to)
}
