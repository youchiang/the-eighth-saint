// Measure the regular simulation, including travel, using only permitted player
// inputs. The pilot spends no time in menus. No HP edits, teleports or forced RNG.
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
const {outputFiles:[bundle]}=await build({
  stdin:{resolveDir:fileURLToPath(new URL('../src/pine/',import.meta.url)),contents:`
    export {Run} from './run'
    export {createRecord,offer,weapons} from './rewards'
    export {distance,inShape} from './strikeSpace'
  `},bundle:true,platform:'node',format:'esm',write:false,
  footer:{js:'//# sourceURL=pine-balance.mjs'}
})
const {Run,createRecord,offer,weapons,distance,inShape}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const idle={move:{x:0,z:0},aim:null,attack:false,skill:false,roll:false,potion:false}
const toward=(p,q)=>({x:(q.x-p.x)/distance(p,q),z:(q.z-p.z)/distance(p,q)})
const walk=(run,q)=>{
  const p=run.fight.player
  for(let i=0;i<720&&!run.active&&distance(p,q)>.19;i++)run.step({...idle,move:toward(p,q)})
  if(!run.active&&distance(p,q)>.19)throw new Error('Blocked from '+run.room.id)
}
const rounds=Number(process.argv.slice(2).find(arg=>!arg.startsWith('--'))??10)
if(!Number.isInteger(rounds)||rounds<1)throw new Error('Expected a positive integer for runs per weapon.')
const risks=process.argv.includes('--risk')
const average=process.argv.includes('--casual')
const auto=process.argv.includes('--auto')
const single=process.argv.includes('--short')
const route=single?['square','granary','chapel','tower']:['square','granary','square','graves','crypt','graves','chapel','tower']
const median=times=>{
  if(!times.length)return '-'
  const mid=Math.floor(times.length/2)
  times.sort((a,b)=>a-b)
  return Math.round((times[mid]+times[Math.floor((times.length-1)/2)])/2)
}

function attempt(run,zone,weapon){
  const f=run.fight,p=f.player,start=f.time
  const range={bow:7.5,staff:4.5,sword:2.1}[weapon]
  run.encounter.choose(risks)
  const rank=u=>u.kind==='rope'?-100:distance(p,u)-(u.summoner?5:0)
  for(let tick=0;tick<18000&&p.hp>0&&run.active;tick++){
    const aim=f.enemies.slice().sort((a,b)=>rank(a)-rank(b))[0]
    if(!aim){run.step(idle);continue}
    const d=distance(p,aim)
    const roll=!f.rollCd&&(!average||tick%13===0)&&f.tells.some(t=>t.progress>=(average?.72:.87)&&inShape(t,p))
    run.step({move:d>range?toward(p,aim):idle.move,aim:auto?null:aim,attack:true,skill:!f.skillCd&&d<range+2&&(!average||tick%75===0),
      roll,potion:p.hp<p.max*.52&&!f.potionCd})
  }
  if(run.active&&p.hp>0)throw new Error('Timeout '+zone+' '+weapon+' seed '+run.data.seed)
  return {time:f.time-start,alive:p.hp>0}
}

console.log('Median seconds. n = '+rounds+' / weapon. '+(risks?'Challenges enabled. ':'')+(auto?'Auto-aim. ':'')+(average?'Delayed inputs.':'Fast inputs.'))
for(const weapon of weapons){
  const times=Object.fromEntries([...new Set([...route,'total','peak','kills'])].map(k=>[k,[]]))
  const failed={}
  for(let seed=1;seed<=rounds;seed++){
    const run=new Run(createRecord(seed,!!(seed%2),weapon))
    for(const id of route){
      const path=run.routes.find(r=>r.to===id).path
      for(const at of path)walk(run,at)
      if(!run.active)continue
      const {time,alive}=attempt(run,id,weapon)
      if(!alive){failed[id]=(failed[id]||0)+1;break}
      times[id].push(time)
      if(id==='tower'){
        times.total.push(run.fight.time)
        times.kills.push(run.data.kills)
        times.peak.push(Math.max(...Object.values(run.data.streaks)))
        break
      }
      walk(run,run.room)
      for(const drop of run.drops.filter(d=>d.id.startsWith(id+'-'))){
        const choices=offer(run.data,id)
        const first={sword:['crack','fire','spin'],bow:['split','lightning','echo'],staff:['fire','crack','frost']}[weapon].find(r=>choices.includes(r))
        run.take(drop.id,first||choices[0])
      }
    }
  }
  console.log(weapon,Object.entries(times).map(([k,v])=>k+'='+median(v)).join(' '),'won',times.total.length,'deaths',failed)
}
