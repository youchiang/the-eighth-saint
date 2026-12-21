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
for(const name of ['oswin.png','blackpine.css','pine.woff2','OFL-pine.txt'])
  copyFileSync('src/pine/'+name,root+name)
console.log('Blackpine chapter ready at blackpine.html')
