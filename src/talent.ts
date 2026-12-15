import {art} from './assets'

const stats = {
  power:'攻擊', hp:'生命', crit:'暴擊率', speed:'攻速', move:'移速',
  regen:'每秒恢復', luck:'尋寶', ward:'減傷', drain:'吸血',
}
type Stat = keyof typeof stats
type Gift = Partial<Record<Stat, number>>
type Entry = [name:string, image:string, bonus:Gift]
type Path = [title:string, tint:string, ...gifts:[Entry,Entry,Entry,Entry,Entry,Entry]]

// Ids in saved characters follow these rows clockwise from the right.
const paths: Path[] = [
  ['裁決', '#ff9e54',
    ['開鋒','sword',{power:5}], ['破甲','crack',{power:6}], ['熔火','fire',{power:4,speed:4}],
    ['劊子手','axe',{power:7}], ['鐘樓之鎚','hammer',{power:5,hp:20}], ['末日審判','blast',{power:10,crit:4}]],
  ['疾風', '#76cffd',
    ['輕盈','speed',{speed:7}], ['趕路人','boots',{move:8}], ['快刃','daggers',{speed:8}],
    ['風暴前夕','lightning',{move:6,power:4}], ['流影','return',{speed:8,crit:2}], ['逐電之翼','dash',{speed:12,move:10}]],
  ['秘藏', '#f2d174',
    ['銀幣','gold',{luck:8}], ['行商','bag',{luck:7,move:4}], ['古物','ring',{luck:9}],
    ['祕文','tome',{luck:8,power:4}], ['聖徒遺物','amulet',{luck:8,regen:2}], ['王室寶庫','chest',{luck:18,hp:30}]],
  ['守望', '#88ddcc',
    ['鐵衛','shield',{ward:4}], ['披甲','armor',{hp:35}], ['守夜','helm',{ward:4}],
    ['主保聖人','holy',{hp:25,regen:2}], ['石像鬼','totem',{ward:4,hp:15}], ['不落聖堂','nova',{ward:7,hp:45}]],
  ['血誓', '#ff6872',
    ['心跳','heart',{hp:28}], ['紅酒','potion',{regen:3}], ['獠牙','bleed',{drain:2}],
    ['再生','burn',{regen:3,hp:20}], ['夜之子','mask',{power:4,drain:1}], ['永生之血','blood',{drain:3,hp:40}]],
  ['狩獵', '#c097ed',
    ['瞄準','bow',{crit:5}], ['鷹眼','homing',{crit:5}], ['穿心','pierce',{crit:3,power:4}],
    ['潛伏','shadow',{crit:4,move:5}], ['狼群','multi',{crit:4,speed:5}], ['致命一擊','critical',{crit:9,power:6}]],
]

const nodes = paths.flatMap((path,i) => {
  const [,tint,a,b,c,d,e,f] = path
  return [a,b,c,d,e,f].map(([name,image,bonus],j) => {
    const r = [72,132,132,194,194,247][j]
    const angle = (i*60 + [0,-15,15,-16,16,0][j])*Math.PI/180
    return {
      id:1+6*i+j, name,image,bonus,tint,
      x:360+1.19*r*Math.cos(angle), y:258+r*Math.sin(angle),
    }
  })
})

// Each branch splits into two routes. The outer paths also connect across
// the six sectors, so refunds must be validated against the whole network.
const routes: [number,number][] = []
const adjacent = Array.from({length:nodes.length+1}, () => [] as number[])
function link(a:number,b:number) {
  adjacent[a].push(b)
  adjacent[b].push(a)
  routes.push([a,b])
}
for(let i=1; i<=nodes.length; i+=6) {
  link(0,i)
  link(i,i+1)
  link(i,i+2)
  link(i+1,i+3)
  link(i+2,i+4)
  link(i+3,i+5)
  link(i+4,i+5)
  link(i+4,(i+5)%nodes.length+4)
}

function canRefund(owned:Set<number>,id:number) {
  const seen = new Set([0])
  for(const from of seen) {
    for(const to of adjacent[from]) {
      if(to!==id && owned.has(to)) seen.add(to)
    }
  }
  return seen.size===owned.size-1
}

export function allocate(owned:number[],id:number,points:number):boolean {
  if(!Number.isInteger(id) || id<1 || id>nodes.length) return false
  const all = new Set([0,...owned])
  if(all.has(id)) {
    if(!canRefund(all,id)) return false
    owned.splice(owned.indexOf(id),1)
  } else {
    if(!(points>=1) || !adjacent[id].some(n=>all.has(n))) return false
    owned.push(id)
  }
  return true
}

export function benefits(owned:number[]):Record<string,number> {
  const total:Record<string,number> = {power:0,hp:0,crit:0,speed:0,move:0,regen:0,luck:0,ward:0,drain:0}
  for(const id of owned) {
    const gift = nodes[id-1]?.bonus
    if(gift) for(const [stat,value] of Object.entries(gift)) total[stat] += value
  }
  return total
}

function describe(gift:Gift) {
  return (Object.keys(gift) as Stat[]).filter(k=>gift[k])
    .map(k=>`<span>${stats[k]} <strong>+${gift[k]}${k==='power'||k==='hp'||k==='regen'?'':'%'}</strong></span>`).join(' ')
}

const center = {x:360,y:258}
function compass(owned:Set<number>) {
  const ornaments = paths.map(([,tint],i)=>`
    <g transform="rotate(${i*60})">
      <path d="M0 0 Q98 -123 247 0 Q98 123 0 0Z" stroke="${tint}" fill="${tint}" stroke-opacity=".26" fill-opacity=".042"/>
      <path d="M0 0 Q118 -173 247 0 Q118 173 0 0ZM60 0H282M184 -42L214 0L184 42L154 0Z"/>
      <path transform="rotate(30)" d="M166 0H250 M216 0L231 4L246 0L231 -4Z M204 0L211 2L218 0L211 -2Z" fill="#aa8750"/>
    </g>`).join('')
  const links = routes.map(([a,b])=>{
    const p = nodes[a-1]||center, q = nodes[b-1]
    const lit = owned.has(a) && owned.has(b), reachable = owned.has(a) || owned.has(b)
    const line = `M${p.x} ${p.y} L${q.x} ${q.y}`
    return `<path d="${line}" stroke="#090806" stroke-width="6"/><path d="${line}" stroke="${lit?'#ffe29a':reachable?'#b4935f':'#5b5349'}" stroke-width="${lit?3:2}"/>`
  }).join('')
  return `<svg viewBox="0 0 720 516" preserveAspectRatio="none" aria-hidden="true">
    <g transform="translate(360 258) scale(1.19 1)" stroke="#a88754" stroke-opacity=".39" fill="none">
      <circle r="245"/><circle r="250" stroke-dasharray="1 3" stroke-width="5"/>
      <circle r="255"/><circle r="194" stroke-dasharray="2 5"/><circle r="132" opacity=".42"/>
      ${ornaments}
    </g>
    ${links}
    <g transform="translate(360 258)" stroke="#d5b576" fill="#20160d">
      <path d="M0 -56L12 -26L43 -27L29 0L43 27L12 26L0 56L-12 26L-43 27L-29 0L-43 -27L-12 -26Z"/>
      <circle r="37"/><circle r="40" stroke-dasharray="1 3"/>
    </g></svg>`
}

const styles = `
#talents{color:#dfceb2;text-align:center;line-height:1.5;font-size:14px;letter-spacing:.04em;container-type:inline-size}
#talents strong{color:#f9db94;font-weight:600}
#talents .t-header,#talents .t-gains,#talents .t-info{display:flex;align-items:center;justify-content:center;gap:4px 18px;flex-wrap:wrap}
#talents .t-header{justify-content:space-between;margin:0 auto 5px;max-width:710px;font-size:13px}
#talents .t-header strong{font-size:16px}
#talents .t-wheel{margin:0 auto 70px;position:relative;width:100%;max-width:710px;aspect-ratio:720/516;background:radial-gradient(ellipse closest-side,#39281961,#0d111657 55%,#20212540 91%,transparent)}
#talents .t-wheel svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#talents .t-core,#talents .t-orb,#talents .t-act,#talents .t-title{position:absolute;top:var(--y);left:var(--x);transform:translate(-50%,-50%);margin:0;box-sizing:border-box}
#talents .t-core{width:9%;height:auto;aspect-ratio:1;object-fit:cover;top:50%;left:50%;border:2px ridge #f6da90;border-radius:50%;box-shadow:0 0 22px #db921966}
#talents .t-title{font-size:clamp(12px,2.1cqw,15px);font-weight:700;letter-spacing:.26em;color:var(--accent);padding-left:.26em;text-shadow:0 1px 5px #000;white-space:nowrap}
#talents .t-cell{--size:5.7%;display:contents}
#talents .t-cell.t-crown{--size:7.8%}
#talents .t-orb,#talents .t-act{width:var(--size);aspect-ratio:1;border-radius:50%;display:block;padding:0}
#talents .t-orb{background:#0d0e11;border:2px ridge #756754;outline:1px solid #201a11;box-shadow:0 1px 6px #000}
#talents .t-orb img{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit;filter:grayscale(.55) brightness(.63)}
#talents .t-crown .t-orb:before{content:'';position:absolute;inset:6%;transform:rotate(45deg);border:1px solid var(--accent);opacity:.76;box-shadow:0 0 12px #000}
#talents .t-ready .t-orb{border-color:#ffdfa6;outline-color:#805f37;box-shadow:0 0 9px #f4b34475}
#talents .t-ready img{filter:brightness(.96)}
#talents .t-owned .t-orb{border-color:#fff0bf;outline:2px solid var(--accent);box-shadow:0 0 16px var(--accent)}
#talents .t-owned img{filter:saturate(1.2)}
#talents .t-owned .t-orb:after{content:'';position:absolute;width:19%;height:19%;bottom:-11%;left:39%;transform:rotate(45deg);background:#fff2a1;border:1px solid #89542a;box-shadow:0 0 6px #ffcc5d}
#talents .t-act,#talents .t-act:hover{height:auto;min-height:0;min-width:0;border:none;background:none;box-shadow:none;color:transparent;font-size:0;cursor:pointer;z-index:1;filter:none}
#talents .t-act:disabled{cursor:help;pointer-events:auto}
#talents .t-radio,#talents .t-touch{display:none}
#talents .t-info{position:absolute;top:calc(100% + 5px);left:0;right:0;height:58px;background:linear-gradient(90deg,transparent,#251d15,transparent);border-block:1px solid #9a744336;font-size:14px}
#talents .t-info:first-child{color:#beaf98}
#talents .t-gains{font-size:13px;min-height:20px;color:#bfaf98}
#talents .t-cell .t-info{display:none}
#talents .t-info span,#talents .t-gains span{white-space:nowrap}
#talents .t-info b{font-size:16px;color:var(--accent)}
#talents .t-info small{font-size:13px;color:#c5b69e}
@media (hover:hover) and (pointer:fine) and (min-width:601px){
  #talents .t-wheel:has(.t-act:is(:hover,:focus-visible))>.t-info{display:none}
  #talents .t-cell:has(.t-act:is(:hover,:focus-visible)) .t-info{display:flex}
  #talents .t-cell:has(.t-act:is(:hover,:focus-visible)) .t-orb{outline:2px solid white}
  #talents .t-cell:has(.t-act:is(:hover,:focus-visible)) img{filter:none}
}
@media (hover:none),(pointer:coarse),(max-width:600px){
  #talents .t-header{justify-content:center;gap:3px 12px}
  #talents .t-touch{display:inline}
  #talents .t-mouse{display:none}
  #talents .t-wheel{margin-bottom:84px;aspect-ratio:1.08}
  #talents .t-cell{--size:8.5%}
  #talents .t-cell.t-crown{--size:10%}
  #talents .t-core{width:10.5%}
  #talents .t-orb{cursor:pointer}
  #talents .t-radio{display:block;position:absolute;left:var(--x);top:var(--y);width:1px;height:1px;opacity:0}
  #talents .t-act{display:none}
  #talents .t-info{height:72px;font-size:13px;gap:2px 9px}
  #talents .t-cell .t-info{padding-right:84px}
  #talents .t-info small{width:100%}
  #talents .t-wheel:has(.t-radio:checked)>.t-info{display:none}
  #talents .t-radio:checked~.t-info{display:flex}
  #talents .t-radio:checked+.t-orb,#talents .t-radio:focus-visible+.t-orb{outline:2px solid #ffefaf;outline-offset:2px}
  #talents .t-radio:checked+.t-orb img{filter:none}
  #talents .t-radio:checked~.t-act{display:block;top:calc(100% + 42px);left:calc(100% - 42px);font-size:14px;color:#ffe5a9;background:#342317;border:1px solid #b7864e;border-radius:2px;width:78px;height:40px;aspect-ratio:auto}
  #talents .t-radio:checked~.t-act:disabled{opacity:.6;filter:grayscale(.9)}
}
`

export function talents(owned:number[],points:number):string {
  const all = new Set([0,...owned])
  const vertices = nodes.map(n=>{
    const lit = all.has(n.id)
    const near = adjacent[n.id].some(id=>all.has(id))
    const allowed = lit ? canRefund(all,n.id) : near && points>0
    const action = lit ? '退還' : '點亮'
    const status = lit
      ? allowed ? '退還 1 點' : '請先退還相依的天賦'
      : !near ? '先點亮相連的天賦' : points>0 ? '消耗 1 點' : '天賦點不足'
    const effects = describe(n.bonus)
    const label = `${n.name}，${effects.replace(/<[^>]+>/g,'')}，${status}`
    const crown = n.id%6===0
    const side = Math.abs(n.y-258)<1
    const titleX = side ? n.x : n.x+Math.sign(n.x-360)*84
    const titleY = side ? n.y-58 : n.y
    return `<div class="t-cell${crown?' t-crown':''}${lit?' t-owned':near?' t-ready':''}" style="--accent:${n.tint};--x:${n.x/7.2}%;--y:${n.y/5.16}%">
      ${crown?`<div class="t-title" style="--x:${titleX/7.2}%;--y:${titleY/5.16}%">${paths[n.id/6-1][0]}</div>`:''}
      <input class="t-radio" type="radio" id="t-${n.id}" aria-label="${label}" name="t-node">
      <label class="t-orb" for="t-${n.id}"><img src="${art(n.image)}" alt="" draggable="false"></label>
      <button class="t-act" type="button" data-do="node:${n.id}" aria-label="${label}" aria-pressed="${lit}" ${allowed?'':'disabled'}>${action}</button>
      <div class="t-info"><b>${n.name}</b>${effects}<small>${status}</small></div>
    </div>`
  }).join('')
  return `<div id="talents"><style>${styles}</style>
    <div class="t-header"><strong>天賦點　${points}</strong><span class="t-mouse">沿金線點亮天賦，再次點擊即可退還</span><span class="t-touch">點選天賦查看效果，再確認點亮或退還</span></div>
    <div class="t-wheel">
      ${compass(all)}
      <img class="t-core" alt="守誓之心" src="${art('portrait')}">
      <div class="t-info">由中心向外發展，退還後須保持所有天賦相連。</div>
      ${vertices}
    </div>
    <div class="t-gains">${describe(benefits(owned))||'每次升級獲得 1 點，首次通關每章獲得 2 點。'}</div>
  </div>`
}
