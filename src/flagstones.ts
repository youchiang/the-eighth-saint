import * as T from 'three'
import {rng} from './map'
import {art} from './assets'

// Damp earth and water occupy different parts of each paving stone. A second,
// slower frequency breaks up repeated rows without a second large texture.
function surfaceMask(){
  const n=256, noise=new Float32Array(n*n), random=rng(4312)
  for(let width=64;width>=1;width/=2){
    const cols=n/width
    const p=Float32Array.from({length:cols*cols},random)
    const get=(x:number,y:number)=>p[(y%cols)*cols+x%cols]
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=i/width|0,y=j/width|0
      const u=i/width-x,v=j/width-y
      const a=get(x,y)*(1-u)+get(x+1,y)*u
      const b=get(x,y+1)*(1-u)+get(x+1,y+1)*u
      noise[j*n+i]+=(a+(b-a)*v-.5)*(.091+.028*Math.sqrt(width))
    }
  }
  const data=new Uint8Array(n*n*4)
  for(let i=0;i<noise.length;i++){
    data.set([255*T.MathUtils.clamp(.5+noise[i],0,1),255*random(),0,255],i*4)
  }
  const tex=new T.DataTexture(data,n,n)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

export const weather={value:0}
export function road(){
  const stone=new T.TextureLoader().load(art('floor'))
  stone.colorSpace=T.SRGBColorSpace
  stone.wrapS=stone.wrapT=T.RepeatWrapping
  stone.anisotropy=4
  stone.repeat.set(16,28)
  const mask=surfaceMask()
  const mat=new T.MeshStandardMaterial({map:stone,color:0xaaa7a0,bumpMap:stone,bumpScale:.093,roughness:.74})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.weatherMap={value:mask}
    shader.uniforms.outdoor=weather
    shader.fragmentShader='uniform sampler2D weatherMap; uniform float outdoor;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 dirt=texture2D(weatherMap, vMapUv*.347).rg;
        vec2 puddles=texture2D(weatherMap, vMapUv*vec2(.69,1.315)).rg;
        float depth=dirt.r*.71+puddles.r*.29;
        float streak=smoothstep(.601,.641,depth+dirt.g*.029);
        diffuseColor.rgb*=.55+min(.65,puddles.r*.97);
        if(outdoor>0.){
          vec3 loam=vec3(.044,.032,.021)*(dirt.g+.19);
          float mud=smoothstep(.476,.636,depth);
          if(outdoor>1.){
            vec2 street=vec2((vMapUv.x-8.)*5.5,(14.-vMapUv.y)*5.42857-45.);
            float rut=abs(abs(street.x-.52*sin(street.y*.39)+.27)-.975);
            float track=(1.-smoothstep(.035,.152,rut))*(puddles.g*.61+.19);
            float banks=smoothstep(4.11,7.02,abs(street.x)+dirt.r*2.7);
            mud=max(mud,banks*.85*min(puddles.r*1.52,1.));
            diffuseColor.rgb*=1.-track;
            loam*=1.-track;
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,loam,mud*.93);
          diffuseColor.rgb+=vec3(.022,.033,.045)*streak*(.44+.65*puddles.g);
        }
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(.96-depth*.44-streak*.47,.18,.87);
      `)
  }
  return mat
}

// Screen-facing rain streaks use short line segments. Wrapping the falling
// particles locally avoids allocating buffers or uploading positions each frame.
export function rainfall(){
  const rr=rng(1025), points:number[]=[],colors:number[]=[]
  for(let i=0;i<1024;i++){
    const x=(rr()-.5)*34,y=rr()*10,z=(rr()-.5)*30,h=.18+rr()*.52
    points.push(x,y,z,x,y,z)
    colors.push(.05,.07,.09,.42,.55,h)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexColors:true,uniforms:{time:{value:0}},
    vertexShader:`uniform float time; varying vec3 tint;
      void main(){
        vec3 p=position; tint=vec3(color.rg,color.g*1.23);
        float age=mod(time*8.2+position.x*5.+position.z*2.,10.);
        p.x+=age*.035;
        p.y-=age;
        if(p.y<-.7)p.y+=10.; if(color.r>.1)p.y+=color.b;
        p.x-=p.y*.146;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 tint;void main(){gl_FragColor=vec4(tint,.198);}`
  })
  const drops=new T.LineSegments(geo,mat)
  drops.frustumCulled=false
  return drops
}

