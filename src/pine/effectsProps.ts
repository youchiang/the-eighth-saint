import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import type {Drop} from './contract'

export type Relic = Drop['type']|'rope'
const bronze = 0xa2733d, brass = 0xd6af6c, iron = 0x44414a, oak = 0x6c3d27
const ash = 0x888281, granite = 0x44444b, velvet = 0x801d1e

// Small reliquaries are made of many solid pieces but share a single mesh per design.
class Carving {
  private pieces: T.BufferGeometry[] = []

  add(part: T.BufferGeometry, hex: number, x = 0, y = 0, z = 0) {
    const geo = part.index ? part.toNonIndexed() : part
    geo.translate(x,y,z)
    geo.deleteAttribute('uv')
    const color = new T.Color(hex)
    const count = geo.attributes.position.count
    const rgb = new Float32Array(3*count)
    for (let i = 0; i < count; i++) color.toArray(rgb, i*3)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    this.pieces.push(geo)
  }

  box(color:number, x:number, y:number, z:number, w:number, h:number, depth:number) {
    this.add(new T.BoxGeometry(w,h,depth), color, x,y,z)
  }

  lathe(color:number, profile:[number,number][]) {
    this.add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),16),color)
  }

  finish(){
    return mergeGeometries(this.pieces)
  }
}

function chest(b:Carving){
  b.box(iron, 0,.36,0, 1.48,.56,.84)
  const lid = (x:number,w:number,r:number,c:number) => {
    // Quartered lid, with separate iron ribs and a gilded rim.
    const dome = new T.CylinderGeometry(r,r,w,12,1,false,-Math.PI/2,Math.PI)
    dome.rotateZ(Math.PI/2).rotateX(-Math.PI/2)
    b.add(dome, c, x,.623,0)
  }
  lid(0,1.49,.42,oak)
  for (let i=0;i<8;i++){
    const x=(i-3.5)*.177
    b.box(i%2?0x79462c:oak, x,.367,.427, .168,.452,.034)
  }
  for(const side of [-1,1]){
    b.box(bronze,0,.135,side*.448,1.56,.084,.067)
    b.box(brass,0,.615,side*.448,1.56,.061,.067)
    for(const d of [.68,.39]){
      const x=d*side
      lid(x,.09,.457,bronze)
      lid(x,.025,.47,brass)
      b.box(bronze,x,.36,.448,.096,.588,.065)
      for(const y of [.25,.51]) b.add(new T.OctahedronGeometry(.037), brass,x,y,.48)
    }
    b.box(iron,side*.74,.057,0,.135,.114,.89)
    b.add(new T.TorusGeometry(.12,.024,4,10).rotateY(Math.PI/2), brass,side*.77,.39,0)
  }
  b.add(new T.BoxGeometry(.242,.242,.07).rotateZ(Math.PI/4),brass,0,.56,.492)
  b.add(new T.BoxGeometry(.181,.181,.03).rotateZ(Math.PI/4),velvet,0,.56,.542)
  b.add(new T.OctahedronGeometry(.088).scale(.64,1,.55),brass,0,.56,.57)
  lid(0,.177,.455,bronze)
}

function altar(b: Carving) {
  for (let j=0;j<3;j++){
    const size=1.52-j*.21
    b.add(new T.BoxGeometry(size,.16,size).rotateY(.14*j), j===1?ash:granite,0,.08+j*.16)
  }
  b.lathe(granite,[[.51,.466],[.38,.56],[.32,.83],[.46,1.02],[.54,1.06]])
  b.lathe(bronze,[[.54,.48],[.43,.58],[.36,.68]])
  b.lathe(iron,[[.36,.94],[.51,1.01],[.67,1.31],[.59,1.33],[.43,1.09]])
  b.lathe(brass,[[.58,1.15],[.66,1.28],[.72,1.31],[.72,1.35],[.575,1.35]])
  b.add(new T.CylinderGeometry(.58,.45,.085,16),velvet,0,1.27)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    const x=Math.sin(a),z=Math.cos(a)
    const h=i%2?.62:.36
    b.add(new T.ConeGeometry(.081,h,6).rotateX(.34).rotateY(a),bronze,.625*x,1.21+h*.5,.625*z)
    b.add(new T.OctahedronGeometry(.1).scale(.86,1.6,.86), brass,.376*x,.76,.376*z)
  }
}

function rope(b:Carving) {
  // Leave a long, clear cut zone between the knot and the bronze bell lip.
  b.lathe(bronze,[[.455,1.78],[.46,1.84],[.36,1.93],[.286,2.23],[.255,2.27],[.124,2.31],[.001,2.31]])
  b.lathe(brass,[[.46,1.79],[.48,1.83],[.442,1.86]])
  b.lathe(brass,[[.31,2.17],[.32,2.23],[.275,2.24]])
  b.add(new T.TorusGeometry(.119,.034,5,12), bronze,0,2.42)
  b.add(new T.CylinderGeometry(.046,.046,.75,8),iron,0,2.81)
  b.add(new T.CylinderGeometry(.075,.082,1.38,8),0xebbf81,0,1.17)
  for(let i=0;i<14;i++) {
    b.add(new T.TorusGeometry(.079,.018,4,8).rotateX(1.13),i%2?oak:bronze,0,.61+i*.081)
  }
  b.add(new T.TorusGeometry(.208,.058,6,16).scale(.73,1,1),brass,0,.312)
  b.add(new T.CylinderGeometry(.12,.116,.18,8),velvet,0,.584)
  for(const side of [-1,1]){
    b.add(new T.BoxGeometry(.126,.58,.04).rotateZ(.42*side),velvet,side*.142,.43,.064)
  }
}

function pendant(b:Carving) {
  b.add(new T.TorusGeometry(.219,.049,6,18),brass,0,.25)
  b.add(new T.TorusGeometry(.145,.017,5,18),bronze,0,.25)
  b.box(bronze,0,.202,0,.053,.71,.04)
  b.box(brass,0,.268,0,.53,.057,.056)
  b.add(new T.OctahedronGeometry(.105).scale(.86,1.22,.72),velvet,0,.25,.042)
  b.add(new T.TorusGeometry(.068,.021,4,10),brass,0,.606)
}

export class RelicShapes {
  private geometry = new Map<Relic,T.BufferGeometry>()
  private material = new T.MeshStandardMaterial({
    vertexColors:true, metalness:.2, roughness:.51, side:T.DoubleSide,
  })

  create(type:Relic) {
    let geometry = this.geometry.get(type)
    if (!geometry) {
      const b = new Carving()
      if(type==='chest')chest(b)
      else if(type==='altar'||type==='shrine')altar(b)
      else if(type==='rope')rope(b)
      else if(type==='gear')pendant(b)
      else {
        b.add(new T.TorusGeometry(.228,.035,5,4),brass)
        b.add(new T.OctahedronGeometry(.121).scale(.84,1.38,.75),0xb6cad7)
      }
      this.geometry.set(type, geometry=b.finish())
    }
    const model = new T.Mesh(geometry,this.material)
    model.name = 'Blackpine ' + type
    model.receiveShadow = true
    model.castShadow = type==='altar'||type==='chest'
    return model
  }

  dispose(){
    for (const g of this.geometry.values()) g.dispose()
    this.geometry.clear()
    this.material.dispose()
  }
}
