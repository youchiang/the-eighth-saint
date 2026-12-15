import {s, type Loot} from './character'
import type {Room} from './map'
import type {Scene} from './story'

export const crypts=['黑松村道','舊糧倉','教堂前庭','荒塚墓園','鐘樓地窖']
export const ledgerTable=(room:Room)=>({x:room.x-room.width+1.92,z:room.z-5.18})

// The register can be discovered before the player has spoken to the quartermaster.
export const ledgerLines:Scene=[
 ['旁白','糧倉西北角，幾張鼠咬過的帳頁裹著一本藍皮糧冊。封面寫著「請交軍需官布蘭特」。'],
 ['旁白','最後一頁的「瑪塔修女」被人用小刀刮去，紙薄得能透光。旁邊有兩行歪歪扭扭的字。'],
 ['衛兵尼爾','爹，他們照著冊子抓人。我只來得及刮掉一個。'],
 ['衛兵尼爾','她看不見路。我把她藏在村口的溝裡了。'],
]
export const homeLines:Scene=[
 ['旁白','布蘭特用拇指摸了摸那兩行小字。他把糧冊翻回第一頁，有一小段時間沒說話。'],
 ['軍需官布蘭特','他第一次寫自己的名字，拿炭條把家裡的牆畫得一塌糊塗。我罰他刷了三遍。'],
 ['傭兵','他擦掉的那個名字，正在你身後喝湯。'],
 ['軍需官布蘭特','這枚戒指，本來是等他升了隊長要送的。替我戴著吧。上頭還沒來得及刻字。'],
]
export function takeRing(){
 if(s.ledger!==2||s.bag.length>=72)return false
 const ring:Loot={slot:'ring',q:3,rank:0,name:'無名之證',base:15,mod:{regen:3,crit:4,hp:24}}
 s.bag.unshift(ring);s.ledger=3
 return true
}
export const aftermath:Record<string,Scene>={
 priest:[
  ['隨軍神父','從前每回有人跟我說家裡沒糧，我就替他寫張單子，送到修道院。'],
  ['傭兵','把你還記得的地址寫給我。也許有幾家還來得及。'],
 ],
 daughter:[
  ['瑪塔修女','我叫瑪塔。這個名字總算又能說出口了。'],
  ['瑪塔修女','那晚有人把我背到溝裡，又拿自己的外套裹住我。他的牙齒一直打顫，還要我別出聲。'],
 ],
 smith:[
  ['軍需官布蘭特','瑪塔昨兒把尼爾那件外套洗好了。現在晾在我帳篷外面。'],
  ['軍需官布蘭特','風一吹，袖子就朝我招手。我想再晾兩天。'],
 ],
}
