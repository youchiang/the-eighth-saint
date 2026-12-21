import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

const {outputFiles:[bundle]}=await build({
  entryPoints:['src/pine/floor.ts'],bundle:true,platform:'node',format:'esm',write:false
})
const {generateFloor,walkable,exits}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))

const seeds=[0,1,41,0x7fffffff,0xffffffff,
  ...Array.from({length:160},(_,i)=>Math.imul(i+1,0x9e3779b1)>>>0)]

test('Blackpine reproduces every seed and preserves both branches of the town loop',()=>{
  const sides=new Set()
  for(const seed of seeds){
    const floor=generateFloor(seed)
    const label='seed '+seed
    assert.deepEqual(floor,generateFloor(seed),label)
    const rooms=new Map(floor.rooms.map(r=>[r.id,r]))
    assert.equal(rooms.size,7,label)
    assert.equal(floor.rooms.length,7,label)
    sides.add(Math.sign(rooms.get('graves').x))
    for(const [i,a] of floor.rooms.entries()){
      for(const b of floor.rooms.slice(i+1)){
        assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2||Math.abs(a.z-b.z)>=(a.h+b.h)/2,
          label+' rooms overlap: '+a.id+' and '+b.id)
      }
    }
    const routes={
      gate:['square'],square:['gate','granary','graves'],granary:['chapel','square'],
      graves:['chapel','crypt','square'],crypt:['graves'],chapel:['granary','graves','tower'],
      tower:['chapel']
    }
    for(const [zone,destinations] of Object.entries(routes)){
      const paths=exits(floor,zone)
      assert.deepEqual(paths.map(route=>route.to).sort(),destinations,label+' '+zone)
      for(const {to,path} of paths){
        const back=exits(floor,to).find(e=>e.to===zone).path
        assert.deepEqual(path,back.slice().reverse(),label+' '+zone+' to '+to)
        const {x,z}=rooms.get(zone)
        assert.deepEqual(path[0],{x,z},label+' entrance '+zone)
      }
    }
  }
  assert.equal(sides.size,2)
})

// A graph may be connected while a bend or a doorway is too tight to cross.
// Walk the real collision surface once as points and once with body clearance.
function checkFloor(floor,margin){
  const {rooms,seed}=floor
  const left=Math.floor(Math.min(...rooms.map(r=>r.x-r.w/2)))-4
  const top=Math.floor(Math.min(...rooms.map(r=>r.z-r.h/2)))-4
  const width=Math.ceil(Math.max(...rooms.map(r=>r.x+r.w/2)))-left+5
  const height=Math.ceil(Math.max(...rooms.map(r=>r.z+r.h/2)))-top+5
  const mask=new Uint8Array(width*height)
  const index=(x,z)=>(Math.round(z)-top)*width+(Math.round(x)-left)
  let open=0
  for(let z=top;z<top+height;z++)for(let x=left;x<left+width;x++){
    if(walkable(floor,{x,z},margin)){mask[index(x,z)]=1;open++}
  }
  const start=rooms.find(r=>r.id==='gate')
  const queue=new Int32Array(mask.length)
  let end=0
  const visit=i=>{
    if(mask[i]===1){mask[i]=2;queue[end++]=i}
  }
  visit(index(start.x,start.z))
  for(let i=0;i<end;i++){
    const at=queue[i]
    visit(at-1);visit(at+1);visit(at-width);visit(at+width)
  }
  const label='seed '+seed+' clearance '+margin
  if(open!==end){
    const at=mask.indexOf(1)
    assert.fail(label+' isolated tile at '+(at%width+left)+','+(Math.floor(at/width)+top))
  }
  for(const r of rooms)assert.equal(mask[index(r.x,r.z)],2,label+' '+r.id)
  for(const road of floor.roads){
    for(let i=1;i<road.path.length;i++){
      const a=road.path[i-1],b=road.path[i]
      const steps=Math.ceil(4*Math.hypot(b.x-a.x,b.z-a.z))
      for(let t=0;t<=steps;t++){
        const x=a.x+(b.x-a.x)*t/steps,z=a.z+(b.z-a.z)*t/steps
        if(!walkable(floor,{x,z},margin)||mask[index(x,z)]!==2)
          assert.fail(label+' disconnected road '+road.from+' to '+road.to+' at '+x+','+z)
      }
    }
  }
}

test('Blackpine flood covers all open cells, doorways and route samples over 165 seeds',()=>{
  for(const seed of seeds){
    const floor=generateFloor(seed)
    checkFloor(floor,0)
    checkFloor(floor,.6)
  }
})
