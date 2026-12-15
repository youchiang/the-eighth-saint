import {build} from 'esbuild'
import fs from 'node:fs'
import {join, extname, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(dirname(fileURLToPath(import.meta.url)))
const out='build/web'
const read=f=>fs.readFileSync(f,'utf8')
const script=(await build({entryPoints:['src/main.ts'],platform:'browser',format:'iife',minify:true,target:'es2022',bundle:true,write:false,legalComments:'inline'})).outputFiles[0].text
const files={}
for(const rel of fs.readdirSync('public',{recursive:true})){
 const path=join('public',rel)
 if(fs.statSync(path).isDirectory()||/^(hero.*|mage|ghoul|demon|skeleton|boss|map[0-9])\.webp$/.test(rel.split(/[\\/]/).pop()))continue
 const dest=join(out,rel)
 fs.mkdirSync(dirname(dest),{recursive:true})
 fs.copyFileSync(path,dest)
 files[rel.replaceAll('\\','/')]=fs.readFileSync(path).toString('base64')
}
const css=read('src/style.css')+'\n'+read('src/theme.css')
const licenses=['three','fflate'].map(pkg=>read('node_modules/'+pkg+'/LICENSE')).join('\n\n')
const base=read('index.html').replace('</head>',()=>`<!--\n${licenses}\n-->\n</head>`)
fs.writeFileSync(out+'/app.js',script)
fs.writeFileSync(out+'/style.css',css)
fs.writeFileSync(out+'/index.html',base)
if(process.argv.includes('--web'))process.exit(0)
// Locally generated Blob URLs let GLTFLoader, textures and the UI share each asset in the offline edition.
const preface=`window.assets=Object.fromEntries(Object.entries(${JSON.stringify(files)}).map(([name,value])=>{
 const data=Uint8Array.from(atob(value),v=>v.charCodeAt(0))
 const type={webp:'image/webp',glb:'model/gltf-binary',svg:'image/svg+xml',png:'image/png'}[name.split('.').pop()]||'application/octet-stream'
 return [name,URL.createObjectURL(new Blob([data],{type}))]
}));`
const inline=src=>src.replace(/(art\/[\w-]+\.webp|(?:trim|wing)\.svg)/g,file=>'data:'+(file.endsWith('svg')?'image/svg+xml':'image/webp')+';base64,'+files[file])
let single=inline(base).replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+inline(css)+'</style>').replace('<script src="app.js"></script>',()=>'<script>'+preface+script.replace(/<\/script/gi,'<\\/script')+'</script>')
fs.writeFileSync('../The-Eighth-Saint.html',single)
console.log('Self contained HTML bundled with',Object.keys(files).length,'assets.')
