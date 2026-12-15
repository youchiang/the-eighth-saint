import {DefaultLoadingManager} from 'three'
declare global {interface Window {assets?:Record<string,string>}}
export const url=(s:string)=>window.assets?.[s.replace(/^\.\//,'')]||s
export const art=(name:string)=>url('art/'+name+'.webp')
DefaultLoadingManager.setURLModifier(url)
