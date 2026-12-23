import type {Monster, Tell, Weapon} from './contract'

export const fps=60
export const skillDuration:Record<Weapon,number>={sword:5,bow:5.5,staff:6}
export const primaryDuration:Record<Weapon,number>={sword:.46,bow:.42,staff:.58}
export const rollDuration=1.25
export const potionDuration=2
export const bellDuration=5
export const perfectDuration=2.5
export const rollTicks=17
export const perfectTicks=10

export const foes:Record<Monster,{hp:number;speed:number;reach:number}>={
  skeleton:{hp:175,speed:2.14,reach:1.95},
  ghoul:{hp:90,speed:3.6,reach:1.6},
  mage:{hp:145,speed:2.2,reach:8.1},
  warden:{hp:950,speed:2.73,reach:3.2},
  boss:{hp:6500,speed:3.1,reach:3.7},
  rope:{hp:92,speed:0,reach:0}
}

export type Move={
  kind:Tell['kind'];radius:number;width:number
  wind:number;track:number;active:number;recover:number;damage:number
}

// Timing is authored in ticks. The first damaging frame is wind, the final
// one is wind + active - 1. A separate backhand has its own contact budget.
export const moves={
  cut:     {kind:'arc',    radius:2.42,width:2.5,wind:43,track:9, active:6, recover:78,damage:12},
  claw:    {kind:'arc',    radius:2.03,width:2.6,wind:33,track:6, active:5, recover:62,damage:10},
  sigil:   {kind:'circle', radius:1.85,width:0,  wind:65,track:10,active:6, recover:100,damage:17},
  frost:   {kind:'circle', radius:2.7, width:0,  wind:78,track:18,active:6, recover:82,damage:29},
  crush:   {kind:'arc',    radius:3.85,width:3.6,wind:55,track:16,active:7, recover:77,damage:25},
  rush:    {kind:'line',   radius:8.1, width:2.3,wind:56,track:16,active:21,recover:78,damage:25},
  charge:  {kind:'line',   radius:12,  width:3.1,wind:64,track:22,active:25,recover:86,damage:34},
  sweep:   {kind:'arc',    radius:4.35,width:3.9,wind:52,track:13,active:7, recover:82,damage:32},
  double:  {kind:'arc',    radius:4.35,width:3.9,wind:44,track:12,active:7, recover:9, damage:27},
  return:  {kind:'arc',    radius:4.75,width:4.3,wind:38,track:6, active:8, recover:87,damage:26},
  edict:   {kind:'circle', radius:3.3, width:0,  wind:87,track:23,active:8, recover:72,damage:42},
  bell:    {kind:'circle', radius:8.8, width:0,  wind:bellDuration*fps,track:0,active:9,recover:79,damage:100}
} satisfies Record<string,Move>

export type MoveId=keyof typeof moves
