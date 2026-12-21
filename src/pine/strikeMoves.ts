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
  skeleton:{hp:105,speed:2.14,reach:1.95},
  ghoul:{hp:78,speed:3.6,reach:1.6},
  mage:{hp:111,speed:2.2,reach:8.1},
  warden:{hp:490,speed:2.73,reach:3.2},
  boss:{hp:2900,speed:3.1,reach:3.7},
  rope:{hp:92,speed:0,reach:0}
}

export type Move={
  kind:Tell['kind'];radius:number;width:number
  wind:number;track:number;active:number;recover:number;damage:number
}

// Timing is authored in ticks. The first damaging frame is wind, the final
// one is wind + active - 1. A separate backhand has its own contact budget.
export const moves={
  cut:     {kind:'arc',    radius:2.42,width:2.5,wind:41,track:9, active:6, recover:64,damage:16},
  claw:    {kind:'arc',    radius:2.03,width:2.6,wind:30,track:6, active:5, recover:53,damage:13},
  sigil:   {kind:'circle', radius:1.85,width:0,  wind:62,track:10,active:6, recover:92,damage:23},
  crush:   {kind:'arc',    radius:3.85,width:3.6,wind:55,track:16,active:7, recover:67,damage:34},
  rush:    {kind:'line',   radius:8.1, width:2.3,wind:56,track:16,active:21,recover:68,damage:34},
  charge:  {kind:'line',   radius:12,  width:3.1,wind:64,track:22,active:25,recover:76,damage:65},
  sweep:   {kind:'arc',    radius:4.35,width:3.9,wind:52,track:13,active:7, recover:67,damage:56},
  double:  {kind:'arc',    radius:4.35,width:3.9,wind:44,track:12,active:7, recover:9, damage:51},
  return:  {kind:'arc',    radius:4.75,width:4.3,wind:37,track:6, active:8, recover:77,damage:48},
  bell:    {kind:'circle', radius:8.8, width:0,  wind:bellDuration*fps,track:0,active:9,recover:79,damage:125}
} satisfies Record<string,Move>

export type MoveId=keyof typeof moves
