// Build the inspection viewer separately so it never loads the game or its save system.
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read = f=>readFileSync(f, 'utf8')
const js = (await build({
  entryPoints:['tools/lookdev.ts'],platform:'browser',format:'iife',target:'es2022',
  bundle:true,minify:true,write:false,legalComments:'inline'
})).outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const crest=read('index.html').match(/<svg id="crest"[\s\S]*?<\/svg>/)[0]
const shell=read('tools/lookdev.html')
 .replace('<!-- logo -->',crest)
 .replace('</head>',()=>`<!--\n${read('node_modules/three/LICENSE')}\n--></head>`)
 .replace('<!-- script -->',()=>'<script>'+js+'</script>')
mkdirSync('build/web',{recursive:true})
writeFileSync('build/web/models.html',shell.replace('<!-- asset -->',''))
const asset=readFileSync('public/models/actors.glb').toString('base64')
const icons=Object.fromEntries(['sword','bow','staff','axe','daggers','spear','hammer','tome'].map(name=>[name,'data:image/webp;base64,'+readFileSync('public/art/'+name+'.webp').toString('base64')]))
const inline=shell
 .replace(/art\/[a-z0-9]+\.webp/g,path=>'data:image/webp;base64,'+readFileSync('public/'+path).toString('base64'))
 .replace('<!-- asset -->',()=>`<script>window.icons=${JSON.stringify(icons)};window.assets={'models/actors.glb':URL.createObjectURL(new Blob([Uint8Array.from(atob('${asset}'),c=>c.charCodeAt(0))],{type:'model/gltf-binary'}))}</script>`)
writeFileSync('../Eighth-Saint-Models.html',inline)
console.log('Character viewer built for Web and offline use.')
