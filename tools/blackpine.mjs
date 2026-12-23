import {build} from 'esbuild'
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
// Publish this entry alongside the original game, sharing its immutable models and art.
const root='build/web/'
mkdirSync(root,{recursive:true})
const result=await build({entryPoints:['src/pine/main.ts'],bundle:true,write:false,
  platform:'browser',format:'iife',minify:true,target:'es2022',legalComments:'inline'})
const read=file=>readFileSync(file,'utf8')
writeFileSync(root+'blackpine.js',result.outputFiles[0].contents)
const html=read('src/pine/index.html').replace('</head>',()=>`<!--\n${read('node_modules/three/LICENSE')}\n${read('node_modules/fflate/LICENSE')}\n-->\n</head>`)
writeFileSync(root+'blackpine.html',html)
writeFileSync(root+'blackpine.css',['blackpine.css','items.css'].map(file=>read('src/pine/'+file)).join('\n'))
for(const name of ['oswin.png','pine.woff2','OFL-pine.txt'])
  copyFileSync('src/pine/'+name,root+name)
console.log('Blackpine chapter ready at blackpine.html')

if(process.argv.includes('--offline')){
  // Keep the self-contained build outside the Pages artifact. Models and textures
  // use the same asset resolver as the campaign so no local HTTP server is needed.
  const base64=file=>readFileSync(root+file).toString('base64')
  const types={svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2'}
  const inline=text=>text.replace(/art\/[a-z0-9]+\.webp|trim\.svg|oswin\.png|pine\.woff2/g,
    file=>'data:'+types[file.split('.').pop()]+';base64,'+base64(file))
  const icons='sword bow staff spin split lightning crack fire frost blood echo potion dash multi amulet ring relic7 floor masonry chest'
    .split(' ').map(name=>'art/'+name+'.webp')
  const bytes=Object.fromEntries([...icons,'models/actors.glb'].map(file=>[file,base64(file)]))
  const bootstrap=`window.assets=Object.fromEntries(Object.entries(${JSON.stringify(bytes)}).map(([file,data])=>{
    const raw=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))
    const type=file.endsWith('.glb')?'model/gltf-binary':'image/webp'
    return [file,URL.createObjectURL(new Blob([raw],{type}))]
  }));`
  const css=inline(read(root+'blackpine.css'))
  const js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
  const offline=inline(html)
    .replace('<link rel="stylesheet" href="blackpine.css">',()=>'<!--\n'+read(root+'OFL-pine.txt')+'\n--><style>'+css+'</style>')
    .replace('<script src="blackpine.js"></script>',()=>'<script>'+bootstrap+js+'</script>')
  writeFileSync('../Blackpine.html',offline)
  console.log('Standalone trial ready at ../Blackpine.html')
}
