import * as T from 'three'
import {rng} from '../map'

const {cos,sin,PI}=Math
const point=(a:number,r:number,y:number)=>new T.Vector3(r*cos(a),y,r*sin(a))
type Vec=T.Vector3

// Standalone prototypes are instanced across the whole village. Every
// needle, twig, slate chip and dried stem uses one shared colour material.
class Cover {
  private coords:number[]=[]
  private colors:number[]=[]
  private random:()=>number
  constructor(seed:number){this.random=rng(seed)}
  private tri(a:Vec,b:Vec,c:Vec,tone:T.Color,base=.7,mid=1,tip=1.07){
    for(const p of [a,b,c])this.coords.push(p.x,p.y,p.z)
    for(const k of [base,mid,tip])this.colors.push(tone.r*k,tone.g*k,tone.b*k)
  }
  private limb(start:Vec,end:Vec,r:number,tip:number,tone:T.Color,n=4){
    const tangent=end.clone().sub(start).normalize()
    const side=tangent.clone().cross(new T.Vector3(.51,.31,.17)).normalize()
    const up=tangent.clone().cross(side)
    const ring=(origin:Vec,rad:number,i:number)=>origin.clone()
      .addScaledVector(side,rad*cos(2*PI*i/n)).addScaledVector(up,rad*sin(2*PI*i/n))
    for(let i=0;i<n;i++){
      const a=ring(start,r,i),b=ring(end,tip,i),c=ring(start,r,i+1),d=ring(end,tip,i+1)
      this.tri(a,c,b,tone,.72,.76,1)
      if(tip)this.tri(c,d,b,tone,.76,1.1,1)
    }
  }
  fir(){
    const rand=this.random
    const wood=new T.Color(0x382d2b)
    this.limb(new T.Vector3(),new T.Vector3(0,6.4,0),.31,.012,wood,7)
    const needles=[0x24322f,0x243639,0x1d2c2e,0x314341,0x2c383a]
    const snow=new T.Color(0x819097)
    for(let i=0;i<12;i++){
      const t=i/12
      for(let j=0;j<7;j++){
        const a=i*1.7+j*2*PI/7+rand()*.34
        const length=(1.93-t*1.61)*(.74+.39*rand())
        const origin=new T.Vector3(0,1.17+t*5.65+.41*rand(),0)
        const tip=origin.clone().add(point(a,length,length*(t*.53-.38)))
        const hue=new T.Color(needles[Math.floor(rand()*needles.length)])
        const g=.48+.61*t
        for(const sign of [-1,1]){
          const dusted=rand()<.75-t*.22
          for(let k=0;k<5;k++){
            const distance=k/5
            const base=origin.clone().lerp(tip,distance)
            const end=base.clone().lerp(tip,.64)
            const spine=base.clone().add(point(a+sign*(1.5-distance*.59),length*(.47-distance*.31),-length*(.43+.23*rand())*(1-.83*distance)))
            this.tri(base,spine,end,hue,.46*g,.84*g,1.17*g)
            if(dusted&&k<4){
              const snowTip=base.clone().lerp(spine,.63+.22*rand())
              end.y+=.017
              snowTip.y+=.026
              base.y+=.018
              this.tri(base,snowTip,end,snow,.24*g,.62*g,.85*g)
            }
          }
        }
      }
    }
    return this.geometry()
  }
  ash(){
    const rand=this.random,tone=new T.Color(0x544641)
    const knots=[new T.Vector3(0,-.03,0)]
    for(let i=1;i<=8;i++){
      const start=knots[i-1]
      const next=start.clone().add(point(i*1.42+rand(),.22+i*.03,.68))
      this.limb(start,next,(9-i)*.045,(8-i)*.045,tone,6)
      knots.push(next)
    }
    for(let i=0;i<7;i++){
      const angle=i*2.4
      this.limb(knots[1],point(angle,1.33,0),.195,0,tone)
      let base=knots[2+Math.floor(i*.72)]
      for(let j=0;j<4;j++){
        const next=base.clone().add(point(angle+rand()*.73,.42+rand()*.4,.08+rand()*.78))
        this.limb(base,next,.034*(4-j),.03*(3-j),tone)
        for(const sign of [-1,1]){
          const a=angle+sign*(.53+rand())
          const branch=next.clone().add(point(a,.34+rand()*.37,rand()*.69))
          this.limb(next,branch,.046,.02,tone,3)
          this.limb(branch,branch.clone().add(point(a+rand()*.56,.41,.2+rand()*.47)),.021,0,tone,3)
          this.limb(branch,branch.clone().add(point(a-1.47,.28,.12+rand()*.26)),.014,0,tone,3)
        }
        base=next
      }
    }
    return this.geometry()
  }
  stones(){
    const rand=this.random
    for(let j=0;j<6;j++){
      const base=point(j*2.16,j===0?0:.49+.35*rand(),-.04)
      const r=j===0?.77:rand()*.43+.12,h=r*(.52+rand()*.81)
      const top=base.clone().add(point(2.4,r*.19,h))
      const color=new T.Color(j%2?0x55545a:0x636265)
      const crown=new T.Color(j%3?0x88959c:0xa6b1bc)
      const rim:Vec[]=[],foot:Vec[]=[]
      for(let k=0;k<6;k++){
        const axis=point(k*PI/3+rand()*.41,r*(.76+rand()*.49),0)
        foot.push(base.clone().add(axis))
        rim.push(base.clone().addScaledVector(axis,.54+rand()*.28).setY(h*(.42+rand()*.53)))
      }
      for(let k=0;k<6;k++){
        const t=(k+1)%6
        this.tri(foot[k],rim[k],foot[t],color,.21,.83,.24)
        this.tri(foot[t],rim[k],rim[t],color,.24,.83,.67)
        this.tri(rim[k],top,rim[t],crown,.48,1,.79)
      }
    }
    return this.geometry()
  }
  tuft(){
    const rand=this.random
    const tones=[0x776449,0x8b7b5f,0x928265,0x69634d]
    for(let k=0;k<35;k++){
      const a=rand()*PI*2
      const base=point(a,.35*rand(),-.015)
      const edge=point(rand()*PI,.012+.034*rand(),0)
      const tip=base.clone().add(point(a,.34*rand(),.14+.44*rand()))
      tip.x+=.16
      const mid=base.clone().lerp(tip,.58);mid.y+=.075
      const c=new T.Color(tones[k%4])
      this.tri(base,base.clone().add(edge),mid,c,.07,.12,.75)
      this.tri(base.clone().add(edge),mid.clone().addScaledVector(edge,.68),mid,c,.12,.79,.75)
      this.tri(mid,mid.clone().addScaledVector(edge,.68),tip,c,.75,.79,1.5)
    }
    return this.geometry()
  }
  litter(){
    const rand=this.random
    const tones=[0x61513e,0x754524,0x856534,0x3b3734,0x403124,0x807361,0x252a2d]
    for(let i=0;i<45;i++){
      const a=rand()*PI*2
      const p=point(i*2.4,rand()*1.6,.009+rand()*.012)
      const r=.04+.125*rand()
      const edge=point(a+1.54,r*.39,0)
      const mid=p.clone().add(point(a,r*.61,r*.052))
      const tip=p.clone().add(point(a,r,rand()*.027))
      const c=new T.Color(tones[i%tones.length])
      this.tri(p,mid.clone().add(edge),tip,c)
      this.tri(p,tip,mid.clone().sub(edge),c)
      if(i%4===0){
        const v=p.clone().add(point(a,.3,.018))
        this.limb(v,v.clone().add(point(a-1.2,rand()*.65,.03)),.023,.012,c,3)
      }
    }
    return this.geometry()
  }
  private geometry(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.coords,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.computeVertexNormals()
    return geo
  }
}
export function wildAssets(){
  return {fir:new Cover(497).fir(),ash:new Cover(691).ash(),stones:new Cover(59).stones(),
    tuft:new Cover(871).tuft(),litter:new Cover(84).litter()}
}
