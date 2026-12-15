import * as T from 'three'
import {rng} from './map'

const V=T.Vector3, tau=2*Math.PI
type Vec = T.Vector3
const autumn = [0x9c682a,0x86532b,0x865c35,0x704833,0x865434,0xa07b44,0xc69547,0x835737]
const slate = [0x5b595d,0x756f69,0x37343a,0x635852,0x76736e,0x4a4849]
const ochre = [0xb59552,0x807846,0x96713e,0x675c45,0x85834b,0x8e6136]
const radial = (a:number,r:number,y=0)=>new V(Math.cos(a)*r,y,Math.sin(a)*r)

// Build the whole room in two static batches. Vertex shading keeps the finest
// branches, leaves and grass legible even without a high-resolution shadow map.
class Batch {
  pos:number[]=[]
  colors:number[]=[]
  v(p:Vec,c:T.Color,g:number) {
    this.pos.push(p.x,p.y,p.z)
    this.colors.push(c.r*g,c.g*g,c.b*g)
  }
  tri(a:Vec,b:Vec,c:Vec,col:T.Color,u=1,v=u,w=v) {
    this.v(a,col,u);this.v(b,col,v);this.v(c,col,w)
  }
  mesh(name:string,shadow:boolean) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.computeVertexNormals()
    const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.96}))
    m.name=name
    m.castShadow=shadow
    m.receiveShadow=true
    return m
  }
}

export function wilderness(seed:number,town:boolean,exterior=true):T.Group {
  const room=new T.Group(), wood=new Batch(), cover=new Batch()
  room.name="blackpine"
  const random=rng(seed^0x34cf83)
  const between=(a:number,b:number)=>a+random()*(b-a)
  const tint=(colors:number[])=>new T.Color(colors[Math.floor(random()*colors.length)])
  const up=new V(0,1,0)

  // A tapered tube follows each crooked bough. Transport its cross section
  // along the path so adjacent knots meet and streaks of bark stay continuous.
  function branch(path:Vec[],radii:number[],sides:number,col:T.Color) {
    let last:Vec[]=[]
    let across=new V(.26,0,.96)
    const bark=Array.from({length:sides},()=>between(.53,1.21))
    for (let j=0;j<path.length;j++){
      const tangent=path[Math.min(path.length-1,j+1)].clone().sub(path[Math.max(0,j-1)]).normalize()
      const right=new V().crossVectors(tangent,across).normalize()
      across=new V().crossVectors(right,tangent)
      const ring:Vec[]=[]
      for(let i=0;i<sides;i++){
        const a=tau*i/sides+j*.12
        const r=radii[j]*between(.8,1.17)
        ring.push(path[j].clone().addScaledVector(right,Math.cos(a)*r).addScaledVector(across,Math.sin(a)*r))
      }
      if(j)for(let i=0;i<sides;i++){
        const k=(i+1)%sides
        const g=bark[i]*(.62+.38*Math.min(1,Math.max(0,path[j].y)))
        wood.tri(last[i],ring[i],last[k],col,g*.84,g,g*.88)
        if(radii[j])wood.tri(last[k],ring[i],ring[k],col,g*.88,g,g)
      }
      last=ring
    }
  }

  function leaf(root:Vec,heading:number,size:number,rise:number,col:T.Color){
    const edge=radial(heading+1.57,size*between(.18,.38))
    const mid=root.clone().add(radial(heading,size*.43,rise*.6+size*.055))
    const tip=root.clone().add(radial(heading,size,rise))
    const near=mid.clone().add(edge), far=mid.clone().sub(edge)
    cover.tri(root,near,tip,col,.6,1.18,.84)
    cover.tri(root,tip,far,col,.53,.87,.72)
  }

  function tree(x:number,z:number,s:number) {
    const bark=tint([0x584035,0x453735,0x4c3c34,0x453834])
    const foot=new V(x,-.05,z)
    const h=between(0,tau)
    const trunk=[foot]
    for(let j=1;j<=8;j++) {
      const t=j/8
      trunk.push(foot.clone().add(radial(h+t*5,(Math.sin(t*7.4+.8)*.42*t+t*.32)*s,5.7*t*s))
        .add(radial(random()*tau,s*.13)))
    }
    branch(trunk,[.65,.36,.32,.29,.22,.17,.11,.067,0].map(r=>r*s),11,bark)
    for(let j=0;j<6;j++){
      const a=h+j*tau/6+between(-.3,.3)
      branch([foot.clone().addScaledVector(up,.52*s),foot.clone().add(radial(a,.54*s,.18*s)),
        foot.clone().add(radial(a+.23,.93*s,.12*s)),foot.clone().add(radial(a,1.45*s))],
        [.21*s,.185*s,.09*s,0],5,bark)
    }
    for(let j=0;j<7;j++) {
      const a=h+2.4*j, elevation=between(.08,.6)
      const origin=trunk[2+Math.floor(j*.8)], len=(1-j*.062)*s*between(2.16,3.15)
      const limb=[origin]
      for(let i=1;i<=5;i++){
        const u=i/5
        limb.push(origin.clone().add(radial(a+between(-.19,.19),len*u*(1-.21*u),
          len*(elevation*u+.44*u*u+between(-.064,.084)))))
      }
      branch(limb,[.058,.041,.036,.021,.012,0].map(r=>r*len),5,bark)
      for(let i=1;i<=4;i++){
        const b=a+(i%2?-1:1)*between(.51,1.21)
        const l=len*between(.32,.51)
        const mid=limb[i].clone().add(radial(b,.39*l,between(-.07,.45)*l))
        const end=mid.clone().add(radial(b+.29,.22*l,between(.23,.61)*l))
        branch([limb[i],mid,end,end.clone().add(radial(b-.52,.28*l,.28*l))],
          [.027*l,.021*l,.011*l,0],3,bark)
        for(const p of [mid,end]){
          const tip=p.clone().add(radial(b+between(.68,1.9),between(.14,.33)*l,between(.12,.38)*l))
          branch([p,tip],[.012*l,0],3,bark)
          if(random()<(town?.24:.1)){
            for(let k=0;k<3;k++)leaf(tip,b+k*2,.13*s,-.09*s,tint(autumn))
          }
        }
      }
    }
  }

  function pine(x:number,z:number,s:number) {
    const foot=new V(x,-.022,z)
    const stem=foot.clone().add(new V(.16*s,5.26*s,.1*s))
    branch([foot,foot.clone().lerp(stem,.18),stem],[.343*s,.206*s,.028*s],7,tint([0x4a392c,0x524135]))
    const colors=[0x24362e,0x263731,0x34443c,0x293e37,0x424d41]
    for(let level=0;level<12;level++){
      const t=level/12
      for(let k=0;k<7;k++){
        const a=level*1.74+tau*k/7+between(-.24,.24)
        const l=s*(1.93-1.55*t)*between(.68,1.08)
        const base=foot.clone().lerp(stem,.21+.8*t+between(-.025,.024))
        const tip=base.clone().add(radial(a,l,l*(t*.46-.32)))
        const mid=base.clone().lerp(tip,.5).addScaledVector(up,-.18*l)
        const tone=tint(colors)
        const root=base.clone().addScaledVector(up,.27*l)
        const g=.6+.46*t
        for(const j of [-1,1]){
          const side=mid.clone().add(radial(a+j*1.61,.29*l,-.22*l))
          wood.tri(root,side,tip,tone,.5*g,.77*g,1.14*g)
          for(let q=0;q<5;q++){
            const u=q/5
            const origin=base.clone().lerp(tip,u)
            const edge=origin.clone().add(radial(a+j*(1.28-u*.76),l*(.48-u*.32),-l*between(.29,.58)*(1-u*.84)))
            const end=origin.clone().lerp(tip,.51)
            wood.tri(origin,edge,end,tone,.53*g,1.32*g,.81*g)
          }
        }
      }
    }
  }
  function stone(x:number,z:number,r:number,large:boolean) {
    const col=tint(slate),h=r*between(.48,1.08), a=between(0,tau), n=large?6:4
    const top=new V(x,h,z), bottom:Vec[]=[], rim:Vec[]=[]
    for(let i=0;i<n;i++){
      const axis=radial(a+i*tau/n,r*between(.71,1.18))
      bottom.push(new V(x,-.012,z).add(axis))
      rim.push(new V(x,h*between(.44,.98),z).addScaledVector(axis,between(.42,.94)))
    }
    for(let i=0;i<n;i++) {
      const j=(i+1)%n
      if(large){
        wood.tri(bottom[i],rim[i],bottom[j],col,.23,.82,.31)
        wood.tri(bottom[j],rim[i],rim[j],col,.31,.82,.9)
        wood.tri(rim[i],top,rim[j],col,1,1.2,1)
      } else cover.tri(bottom[i],top,bottom[j],col,.37,1.25,.37)
    }
  }

  function tussock(x:number,z:number,scale:number) {
    const c=tint(ochre)
    for(let j=0;j<13;j++) {
      const a=random()*tau,l=between(.1,.41)*scale
      const r=between(.04,.23)*scale, edge=radial(a+between(.25,2.84),.022*scale)
      const base=new V(x,-.012,z).add(radial(a,r))
      const bend=base.clone().add(radial(a,r*.25,l*.59))
      const tip=base.clone().add(radial(a,r*1.13,l))
      tip.x+=l*.16
      const b=base.clone().add(edge),mid=bend.clone().addScaledVector(edge,.68)
      cover.tri(base,b,bend,c,.12,.19,.62)
      cover.tri(b,mid,bend,c,.19,.62,.58)
      cover.tri(mid,tip,bend,c,.62,between(.8,1.56),.58)
    }
  }

  function bramble(x:number,z:number,scale:number){
    const col=tint([0x683e26,0x483633,0x815739])
    for(let i=0;i<6;i++){
      const a=i*tau/6+between(-.51,.51), length=scale*between(.53,1.03)
      const p=new V(x,-.01,z)
      const path=[p,p.clone().add(radial(a,length*.21,length*.43)),p.clone().add(radial(a+.29,length*.52,length*.77)),
        p.clone().add(radial(a,length*.89,length*.56))]
      branch(path,[.027*scale,.018*scale,.012*scale,0],3,col)
      for(let k=1;k<=2;k++){
        const offshoot=path[k].clone().add(radial(a-1.1,length*.32,length*.22))
        branch([path[k],offshoot],[.014*scale,0],3,col)
        for(let j=0;j<4;j++) {
          const point=path[k].clone().lerp(j%2?offshoot:path[k+1],random())
          leaf(point,a+j*1.5,.195*scale,between(-.12,.15)*scale,random()>.38?tint(autumn):tint(ochre))
        }
      }
    }
  }

  for(const sign of [-1,1]) {
    const edge=town?9.6:11.68
    if(exterior){
      pine(sign*(edge-.21),between(-6.1,-4.9),between(1.18,1.39))
      if(!town)tree(sign*(edge+between(.48,1.73)),between(-1.4,1.4),between(.94,1.23))
      tree(sign*(edge+between(-.04,.32)),between(5.49,7.15),between(.72,1.03))
      pine(sign*(edge+.55),between(4.07,5.18),between(.9,1.32))
      pine(sign*(edge+2.8),between(-5.8,-3.2),1.56)
      pine(sign*(edge+1.93),between(6.58,8.34),1.48)
    }
    if(town) {
      pine(sign*7.62,-4.28,1.02)
      pine(sign*9.12,7.81,.91)
      for(let k=0;k<7;k++)pine(sign*(k*1.934+.65),-12.59-random()*1.85,between(1.19,1.96))
    }
    for(let i=0;i<16;i++){
      const corner=i<4
      const z=corner?(i%2?-1:1)*between(6.64,7.94):between(-7.35,7.35)
      const x=sign*(corner?between(7.16,8.29):between(9.08,12.31))
      const r=between(.23,.79)
      for(let k=0;k<4;k++)stone(x+between(-.41,.41),z+between(-.48,.48),k?r*between(.22,.62):r,true)
      if(exterior){
        if(i%2===0)bramble(x,z,between(.78,1.24))
        for(let k=0;k<5;k++)tussock(x+between(-.68,.68),z+between(-.72,.72),between(.66,1.61))
      }
    }
    if(exterior)for(let i=0;i<25;i++)tussock(sign*between(8.58,9.7),between(-7.7,7.7),between(.6,1.2))
    // Small windrows catch at the foot of the fence and trail over the paving.
    for(let i=0;i<34;i++){
      const x=sign*(i<16?between(.46,7.4):between(6.31,10.83)), z=between(-7.15,7.15)
      for(let j=0;j<(i<16?9:21);j++) {
        const origin=new V(x+between(-.84,.84),between(.008,.022),z+between(-.92,.92))
        if(exterior)leaf(origin,tau*random(),between(.086,.244),.002,tint(autumn))
        if(j%4===0)stone(origin.x+.08,origin.z,between(.029,.124),false)
      }
    }
  }
  room.add(wood.mesh('branches and rubble',true),cover.mesh('leaves and grass',false))
  return room
}
