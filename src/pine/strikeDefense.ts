import type {Point,Unit} from './contract'
import type {Strike} from './strikePlayer'
import {angle} from './strikeSpace'

// Guard affects the health layer only. Even a blocked strike puts pressure
// on the defender, rewarding consecutive hits instead of occasional kiting.
export function armor(u:Unit,attacker:Point,staggered:boolean,secondary:boolean){
  if(staggered)return u.kind==='boss'?1.22:1.35
  if(u.affix==='shield'&&Math.cos(u.angle-angle(u,attacker))>.2)return .43
  // Extra explosions hit plate until the player earns a vulnerability window.
  if(u.kind==='boss')return secondary?.22:.48
  if(u.kind==='warden')return .78
  return 1
}

export function poiseCost(s:Strike|undefined,disrupt:boolean){
  const direct=disrupt?35:s?.weapon==='sword'?13:s?.weapon==='staff'?14:10
  return direct*(s?.perfect?2:1)*(s?.critical?1.35:1)*(s?.echo?.5:1)
}

// Floating numbers display the strike's full value, while healing and damage
// counters must only use health actually removed from the target.
export function execute(u:Unit,phase:number,s:Strike|undefined,power:number){
  const damage=Math.max(1,Math.round(power))
  if(s?.legend!=='reaper'||u.kind==='rope')return damage
  if(u.kind==='boss')return phase===3?Math.max(1,Math.round(power*1.2)):damage
  return u.hp-damage<=u.max*.18?Math.max(u.hp,damage):damage
}
