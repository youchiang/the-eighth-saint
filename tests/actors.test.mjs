// Sample the shipped Blender skin, joints and props rather than a mock rig.
import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {Vector3} from 'three'

const {outputFiles:[bundle]}=await build({
  entryPoints:['src/actors.ts'],bundle:true,platform:'node',format:'esm',write:false,
  footer:{js:'//# sourceURL=actor-test-bundle.mjs'}
})
const {actor,loadActors,pose,regalia}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const savedWindow=globalThis.window
const file=new Blob([await readFile('public/models/actors.glb')],{type:'model/gltf-binary'})
const uri=URL.createObjectURL(file)
try{
  globalThis.window={assets:{'models/actors.glb':uri}}
  await loadActors()
}finally{
  URL.revokeObjectURL(uri)
  if(savedWindow===undefined)delete globalThis.window
  else globalThis.window=savedWindow
}
const actors=['hero','heroine'].map(actor)
const world=(obj,x=0,y=0,z=0)=>new Vector3(x,y,z).applyMatrix4(obj.matrixWorld)
const bone=(figure,name)=>figure.getObjectByName(figure.name+'_'+name)
const sample=(a,w,t,traits=[],run=false,evade=-1,hurt=false)=>{
  Object.assign(a.userData,{traits,evade})
  pose(a,.81+Math.max(0,t)*.45,run,t,w,hurt)
  a.updateMatrixWorld(true)
  return a.getObjectByName('wp_'+w)
}
after(()=>{for(const a of actors)bone(a,'skin').skeleton.dispose()})

test('Both GLB rigs keep their bind lengths, contacts and finite poses across weapon cycles',()=>{
 for(const a of actors){
  for(const w of ['sword','daggers','bow','spear','axe','hammer','staff','tome']){
   const stance=w==='bow'?['split','lightning']:w==='staff'||w==='tome'?['multi']:['crack','fire']
   for(const mods of [[],stance,['spin'],['crack','spin']]){
    for(let i=0;i<=40;i++){
     const t=i/40
     const prop=sample(a,w,t,mods)
     assert.ok(prop,w)
     for(const part of bone(a,'skin').skeleton.bones){
       assert.ok(part.matrixWorld.elements.every(Number.isFinite),part.name)
       assert.ok(Math.abs(part.quaternion.length()-1)<.00001,part.name)
     }
     const main=w==='bow'||w==='tome'?'handL':'handR'
     assert.ok(world(prop).distanceTo(world(bone(a,main)))<.0001)
     if(w==='daggers')assert.equal(bone(a,'handL').children.filter(c=>c.name==='wp_daggers').length,1)
     const crack=mods.includes('crack')
     const spacing=w==='spear'?(crack?.37:.425):w==='hammer'||w==='axe'?.256:0
     if(spacing||w==='sword'&&crack){
      const distance=world(prop,0,spacing,spacing?0:-.159).distanceTo(world(bone(a,'handL')))
      assert.ok(distance<.004,a.name+' '+w+' at '+t+', contact error '+distance)
     }
    }
   }
  }
 }
})
test('A fully drawn bow connects string, arrow and drawing hand before release',()=>{
 for(const a of actors){
  for(const mods of [[],['split','lightning'],['multi']]){
   const bow=sample(a,'bow',.34,mods)
   const [top,bottom,shaft]=bow.children
   assert.ok(shaft.visible)
   const anchor=world(top,0,-.5)
   assert.ok(anchor.distanceTo(world(bottom,0,-.5))<1e-5)
   assert.ok(anchor.distanceTo(world(shaft,0,-.5))<1e-5)
   const error=anchor.distanceTo(world(bone(a,'handR')))
   assert.ok(error<.012,a.name+' nock distance '+error)
   sample(a,'bow',.56,mods)
   assert.equal(shaft.visible,false)
  }
 }
})
test('Idle, running, dash, flinch and relic stance differ and recover without changing the world transform',()=>{
 for(const a of actors){
  const chest=bone(a,'chest'),foot=bone(a,'footR')
  const idle=sample(a,'sword',-1)
  const base=world(foot),carry=world(idle,0,0,1)
  sample(a,'sword',-1,[],true)
  assert.ok(base.distanceTo(world(foot))>.08)
  sample(a,'sword',-1,[],false,.5)
  assert.ok(world(chest).y<.87)
  sample(a,'sword',-1,[],false,-1,true)
  assert.ok(chest.rotation.x<-.1)
  regalia(a,7,4)
  pose(a,1.5,false,-1,'sword',false)
  a.updateMatrixWorld(true)
  assert.ok(carry.distanceTo(world(idle,0,0,1))>.12)
  assert.ok(a.position.length()===0&&a.scale.x===1)
  regalia(a,0,0)
 }
})
