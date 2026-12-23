export type Point = {x:number;z:number}
export type Zone = 'gate'|'square'|'granary'|'graves'|'chapel'|'crypt'|'tower'
export type Room = Point & {id:Zone;w:number;h:number;name:string}
export type Road = {from:Zone;to:Zone;path:Point[];width:number}
export type Floor = {seed:number;rooms:Room[];roads:Road[]}
export type Weapon = 'sword'|'bow'|'staff'
export type Legend='aftershock'|'reaper'
export type Affix='vampire'|'frost'|'mirror'|'frenzy'|'shield'
export const affixNames:Record<Affix,string>={
  vampire:'汲血',frost:'冰爆',mirror:'鏡像',frenzy:'狂暴',shield:'護盾'
}
export type Rune = 'spin'|'crack'|'fire'|'split'|'lightning'|'frost'|'blood'|'echo'
export type Monster = 'skeleton'|'ghoul'|'mage'|'warden'|'boss'|'rope'
export type Unit = Point & {
  id:number; kind:Monster|'hero'|'heroine'; hp:number;max:number
  angle:number;moving:boolean;attack:number;flash:number;roll:number
  poise?:number;poiseMax?:number;broken?:number;affix?:Affix;clone?:boolean;summoner?:boolean
}
export type Element = 'steel'|'fire'|'lightning'|'frost'|'blood'|'gold'|'dark'
export type Tell = Point & {
  kind:'arc'|'line'|'circle';angle:number;radius:number;width:number
  progress:number; owner:number
}
export type Effect = Point & {
  type:'slash'|'arrow'|'bolt'|'burst'|'arc'|'crack'|'hit'|'death'|'roll'|'perfect'|'heal'|'bell'|'stagger'|'charge'|'impact'
  element:Element; end?:Point;radius?:number; angle?:number; amount?:number
  target?:number; duration?:number; text?:string; width?:number; owner?:number; shotId?:number
  heavy?:boolean;critical?:boolean;finisher?:boolean;perfect?:boolean;broken?:boolean
  weapon?:Weapon;kind?:Unit['kind'];pushAngle?:number;raw?:number;clone?:boolean
}
export type Drop = Point & {id:string;type:'chest'|'altar'|'relic'|'rune'|'gear'|'seal'|'shrine';name:string;quality:number}
export type Loadout = {
  weapon:Weapon;runes:Rune[];power:number;maxHp:number
  crit?:number;critDamage?:number;haste?:number;elemental?:number
  runeBonus?:Partial<Record<Rune,number>>;legend?:Legend
}
export type Input = {
  move:Point; aim:Point|null; attack:boolean; skill:boolean; roll:boolean; potion:boolean
}
export type Battlefield = {
  player:Unit; enemies:Unit[]; tells:Tell[]; time:number; loadout:Loadout
  skillCd:number; rollCd:number; primaryCd:number; potions:number; perfect:number
  phase:number; bellTime:number
}
