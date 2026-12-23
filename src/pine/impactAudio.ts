import type {Effect} from './contract'

type Material='iron'|'bone'|'flesh'|'fracture'|'fall'
const samples=new Map<Material,AudioBuffer>()
let ctx:AudioContext|undefined, master:GainNode|undefined, enabled=false
let hit=-1,accent=-1,kill=-1

// Pre-render very short one-shots once. A pack struck by chain lightning costs
// at most one ordinary contact, one heavy accent and one kill within a beat.
function sample(audio:AudioContext,kind:Material){
  const cached=samples.get(kind)
  if(cached)return cached
  const steel=kind==='iron'||kind==='fracture', bone=kind==='bone'
  const hard=kind==='fracture'||kind==='fall', length=hard?.51:steel?.33:.25
  const rate=audio.sampleRate
  const buffer=audio.createBuffer(1,Math.ceil(length*rate),rate),data=buffer.getChannelData(0)
  let previous=0,low=0
  for(let i=0;i<data.length;i++){
    const t=i/rate, phase=2*Math.PI*t
    const noise=Math.random()*2-1
    low+=.15*(noise-low)
    const grain=(noise-previous)*.38+low
    previous=noise
    // An initial downward pitch sweep gives weight on larger speakers; the
    // irregular upper partials remain distinct through a phone's small driver.
    const fundamental=hard?54:bone?123:86
    const drop=Math.sin(phase*fundamental+29*(1-Math.exp(-62*t)))
    const thud=.5*drop*Math.exp(-(hard?13:26)*t)
    let detail=grain*Math.exp(-t*(steel?66:38))
    if(steel){
      detail+=(Math.sin(1387*phase)+.42*Math.sin(2485*phase)+.36*Math.sin(4197*phase))*.16*Math.exp(-t*19)
    }
    if(bone||hard){
      const delay=bone?.018:.043
      const echo=Math.max(0,t-delay)
      detail+=.26*Math.sin(670*phase)*Math.exp(-t*65)
      if(t>=delay)detail+=.66*(grain+.44*Math.sin(483*phase))*Math.exp(-echo*38)
    }
    data[i]=Math.tanh(thud+detail)*Math.min(1,t/.0013,(length-t)/.012)
  }
  samples.set(kind,buffer)
  return buffer
}

function sync(){
  if(!ctx||!master)return
  const active=enabled&&!document.hidden
  master.gain.setTargetAtTime(active?.56:0,ctx.currentTime,.009)
  if(active&&ctx.state!=='running')void ctx.resume().catch(()=>{})
  if(!active&&ctx.state==='running')void ctx.suspend().catch(()=>{})
}

export function setImpactAudio(on:boolean){
  enabled=on
  if(on&&!ctx){
    try{
      ctx=new AudioContext()
      master=ctx.createGain()
      master.gain.value=0
      master.connect(ctx.destination)
      document.addEventListener('visibilitychange',sync)
    }catch{return}
  }
  sync()
}

export function impactSound(e:Effect){
  if(!ctx||!master||!enabled||document.hidden||!e.target||ctx.state!=='running')return
  const t=ctx.currentTime
  let kind:Material, gain:number, pitch=1
  if(e.type==='death'){
    if(t-kill<.115)return
    kill=t
    kind=e.kind==='skeleton'?'bone':'fall'
    gain=.62
    pitch=.75
  }else if(e.type==='stagger'&&e.broken){
    kind='fracture'
    gain=.94
    pitch=.82
  }else if(e.type==='hit'){
    const strong=e.heavy||e.critical||e.perfect
    if(strong){
      if(t-accent<.09)return
      accent=t
    }else if(t-hit<.074)return
    hit=t
    kind=e.kind==='skeleton'?'bone':e.kind==='warden'||e.kind==='boss'?'iron':'flesh'
    gain=strong?.85:.61
    pitch=(strong?.83:1)*(e.weapon==='bow'?1.15:e.weapon==='staff'?.94:1)
  }else return
  const src=ctx.createBufferSource(),level=ctx.createGain()
  src.buffer=sample(ctx,kind)
  src.playbackRate.value=pitch*(.94+Math.random()*.12)
  level.gain.value=gain
  src.connect(level).connect(master)
  src.start()
}
