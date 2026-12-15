// Offline proof sheets.  node tools/studio.mjs [Turnaround Action Armory Motion]
// SLAM=-1,.26,.48,.825 DRAW=-1,.16,.34,.566 node tools/studio.mjs Action
// node tools/studio.mjs Frames   # numbered JPEGs, 30 fps, in OUTPUT / saint-frames
// QUICK=1 node tools/studio.mjs Frames   # 720p, 15 fps, in OUTPUT / saint-frames-720p
import { chromium } from 'playwright'
import { build } from 'esbuild'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const project = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const output = resolve(process.env.OUTPUT || resolve(project, '..'))
const requested = process.argv.slice(2)
const quick = process.env.QUICK==='1'
const frameDir = resolve(output, quick?'saint-frames-720p':'saint-frames')
function timings(s) {
  if (!s) return undefined
  const times = s.split(',').map(Number)
  if (times.length !== 4 || times.some(t => !Number.isFinite(t) || t < -1 || t > 1))
    throw Error('Expected four comma-separated pose times between -1 and 1')
  return times
}
const config = {slam:timings(process.env.SLAM), draw:timings(process.env.DRAW),quick}
const { outputFiles } = await build({
  entryPoints:[resolve(project,'tools/studio.ts')], bundle:true, write:false,
  platform:'browser', format:'iife', target:'es2022'
})
const browser = await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror',e=>errors.push(e))
  page.on('console',m=>{ if(m.type()==='error') errors.push(m.text()) })
  // The real GLB is intercepted locally so no server or network is required.
  await page.route('**/*',route=>{
    switch(new URL(route.request().url()).pathname){
      case '/': return route.fulfill({ contentType:'text/html', body:'<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>第八聖徒</title></html>' })
      case '/models/actors.glb': return route.fulfill({ contentType:'model/gltf-binary', path:resolve(project,'public/models/actors.glb') })
      default: return route.abort()
    }
  })
  await page.goto('http://studio.local/')
  await page.addScriptTag({content:outputFiles[0].text})
  await page.evaluate(()=>window.ready)
  await mkdir(output,{recursive:true})
  const save = async (name,file,frame=0)=>{
    const data = await page.evaluate(([name,cfg,i])=>window.proof(name,cfg,i),[name,config,frame])
    if(errors.length) throw Error(errors.join('\n'))
    await writeFile(file,Buffer.from(data.split(',')[1],'base64'))
  }
  for(const sheet of requested.length?requested:['Turnaround','Action','Armory','Motion']){
    if(sheet==='Frames'){
      await mkdir(frameDir,{recursive:true})
      const step=quick?2:1
      for(let i=0;i<120;i+=step) await save(sheet,resolve(frameDir,String(i/step).padStart(3,'0')+'.jpg'),i)
      console.log(frameDir)
    }else{
      const file=resolve(output,'Eighth-Saint-'+sheet+'.jpg')
      await save(sheet,file)
      console.log(file)
    }
  }
}finally{
  await browser.close()
}
