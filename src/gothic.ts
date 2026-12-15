import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Surface = 'ashlar' | 'detail' | 'metal' | 'glass'
type Xy = [number, number]
type Xyz = [number, number, number]
const stone = 0x616570, pale = 0x928f89, shade = 0x373a42
const iron = 0x363239, brass = 0x967d59, bronze = 0x765942
const sides = [-1, 1], pi = Math.PI
const mats = new Map<Surface, T.Material>()
const cache = new Map<string, T.Group>()

let patina:T.DataTexture | undefined
function weathering() {
  if (patina) return patina
  // Periodic noise keeps the stone and metal edges continuous across UV
  // repeats. A single tile replaces a separate texture per ornament.
  const size=256
  const pixels=new Uint8Array(size*size*4)
  const noise=new Float32Array(size*size)
  let state=624
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  for(let step=64;step>=1;step/=2){
    const n=size/step
    const grid=Float32Array.from({length:n*n},random)
    const at=(x:number,y:number)=>grid[(x%n)+n*(y%n)]
    for(let j=0;j<size;j++) for(let i=0;i<size;i++){
      const x=Math.floor(i/step),y=Math.floor(j/step)
      const dx=i/step-x,dy=j/step-y
      const lo=at(x,y)*(1-dx)+at(x+1,y)*dx
      const hi=at(x,y+1)*(1-dx)+at(x+1,y+1)*dx
      noise[i+j*size]+=(lo*(1-dy)+hi*dy-.5)*(.17+step/480)
    }
  }
  noise.forEach((f,i)=>{
    const v=Math.min(1,Math.max(.27,.835+f+(random()-.5)*.21))
    pixels[i*4]=255*v
    pixels[i*4+1]=255*v
    pixels[i*4+2]=Math.min(255,255*v*(.93+.12*v))
    pixels[i*4+3]=255
  })
  patina=new T.DataTexture(pixels,size,size)
  patina.wrapS=patina.wrapT=T.RepeatWrapping
  patina.repeat.set(1.47,1.47)
  patina.magFilter=T.LinearFilter
  patina.minFilter=T.LinearMipmapLinearFilter
  patina.generateMipmaps=true
  patina.needsUpdate=true
  return patina
}

function material(surface: Surface) {
  let mat = mats.get(surface)
  if (mat) return mat
  const vertexColors = true
  if (surface === 'ashlar') {
    const map = new T.TextureLoader().load('art/masonry.webp')
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.anisotropy = 4
    mat = new T.MeshStandardMaterial({ vertexColors, map, roughness: .92, color: new T.Color(1.35, 1.38, 1.45) })
  } else if (surface === 'glass') {
    mat = new T.MeshBasicMaterial({ vertexColors })
  } else {
    const gilded = surface === 'metal'
    mat = new T.MeshStandardMaterial({
      vertexColors, map:weathering(), color:new T.Color(1.16,1.16,1.16),
      roughness: gilded ? .43 : .93, metalness: gilded ? .42 : .015
    })
  }
  mats.set(surface, mat)
  return mat
}

// Make each prop a small number of static batches so elaborate tracery costs no
// extra draw calls. The builder owns its temporary geometry, never its clones.
class Mason {
  private batches = new Map<Surface, T.BufferGeometry[]>()
  transform = new T.Matrix4()
  private seed = 219
  random() {
    this.seed = (Math.imul(this.seed,1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  add(geo: T.BufferGeometry, color: number, key: Surface = 'detail') {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.applyMatrix4(this.transform)
    g.computeVertexNormals()
    const { position: pos, normal: n } = g.attributes
    const rgb = new T.Color(color)
    const cols = new Float32Array(pos.count * 3)
    const uv = new Float32Array(pos.count * 2)
    const gain = .926 + .135*this.random()
    for(let i=0;i<pos.count;i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      // Use the same world scale on lintels and shafts. Project onto the
      // dominant face instead of stretching a UV tile over a whole facade.
      uv[i*2] = (Math.abs(n.getX(i)) > .72 ? z : x) / 4
      uv[i*2+1] = (Math.abs(n.getY(i)) > .72 ? z : y) / 4
      const ao = key === 'glass' ? 1 : gain * (.75 + .25*Math.min(1,y*2.4)) * (.93 + this.random()*.11)
      cols.set([rgb.r*ao,rgb.g*ao,rgb.b*ao],i*3)
    }
    g.setAttribute('color', new T.BufferAttribute(cols,3))
    g.setAttribute('uv', new T.BufferAttribute(uv,2))
    if(!this.batches.has(key)) this.batches.set(key,[])
    this.batches.get(key)!.push(g)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m?:Surface,rotation=0) {
    this.add(new T.BoxGeometry(w,h,d).rotateY(rotation).translate(x,y,z),c,m)
  }
  cyl(x:number,y:number,z:number,base:number,tip:number,h:number,c:number,m?:Surface,sides=8) {
    this.add(new T.CylinderGeometry(tip,base,h,sides).rotateY(pi/sides).translate(x,y,z),c,m)
  }
  rod(a:Xyz,b:Xyz,r:number,c:number,m?:Surface,end=r,sides=6) {
    const v = new T.Vector3(...a), u = new T.Vector3(...b)
    const mid = v.clone().lerp(u,.5), delta = u.sub(v)
    const g = new T.CylinderGeometry(end,r,delta.length(),sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()))
    this.add(g.translate(mid.x,mid.y,mid.z),c,m)
  }
  // Convex XY profiles, extruded towards the viewer.
  slab(points:Xy[],z:number,d:number,c:number,m?:Surface) {
    let area = 0
    const n = points.length
    for(let i=0;i<n;i++) {
      const [x,y] = points[i], [u,v] = points[(i+1)%n]
      area += x*v-y*u
    }
    if(area < 0)points.reverse()
    const f:number[] = []
    for(let i=0;i<n;i++) {
      const a=points[i], b=points[(i+1)%n]
      if(i>0&&i<n-1) f.push(...points[0],z,...a,z,...b,z,...points[0],z-d,...b,z-d,...a,z-d)
      f.push(...a,z,...a,z-d,...b,z-d,...b,z-d,...b,z,...a,z)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(f,3))
    this.add(geo,c,m)
  }
  ring(x:number,y:number,z:number,r:number,t:number,c:number,m?:Surface,segments=16) {
    this.add(new T.TorusGeometry(r,t,5,segments).translate(x,y,z),c,m)
  }
  diamond(x:number,y:number,z:number,r:number,h:number,c:number,m?:Surface) {
    this.add(new T.OctahedronGeometry(1).scale(r,h,r).translate(x,y,z),c,m)
  }
  finish(id:string) {
    const obj = new T.Group()
    obj.name='abbey-'+id
    this.batches.forEach((pieces,k)=>{
      const g=mergeGeometries(pieces,false)
      const mesh = new T.Mesh(g,material(k))
      mesh.name=id+'-'+k
      mesh.castShadow=k!=='glass'
      mesh.receiveShadow=k!=='glass'
      obj.add(mesh)
    })
    return obj
  }
}

function cross(b:Mason,x:number,y:number,z:number,h:number,c:number,m?:Surface) {
  const w = h*.09, d = w*.92
  b.box(x,y,z,w,h,d,c,m)
  b.box(x,y+h*.17,z,h*.64,w,d,c,m)
  b.diamond(x,y+h*.17,z,w*1.06,w*1.06,c,m)
  for(const s of sides) b.diamond(x+s*h*.3,y+h*.17,z,w*.9,w,c,m)
  b.diamond(x,y+h*.48,z,w*.85,w,c,m)
}

function lancet(x:number,y:number,w:number,h:number,t:number,s:number):Xy {
  return [x+s*w*(1-t*t), y+h*t]
}

function arch(b:Mason,x:number,y:number,w:number,h:number,z:number,band:number,depth:number,c:number,steps=8,space=.0,m?:Surface) {
  for(const s of sides) for(let i=0;i<steps;i++) {
    const a = (i+space)/steps, f=(i+1-space)/steps
    b.slab([
      lancet(x,y,w,h,a,s),lancet(x,y,w,h,f,s),
      lancet(x,y,w+band,h+band*1.32,f,s),lancet(x,y,w+band,h+band*1.32,a,s)
    ], z,depth,c,m)
  }
}

function recess(b:Mason,x:number,y:number,z:number,width:number,h:number,c:number,m?:Surface) {
  const w=width/2, radius=width*.78, spring=y+h-radius
  b.box(x,(y+spring)/2,z-.025,width,spring-y+.003,.05,c,m)
  const pts:Xy[]=[]
  for(let j=-6;j<=6;j++) pts.push(lancet(x,spring,w,radius,(6-Math.abs(j))/6,Math.sign(j)))
  b.slab(pts,z,.05,c,m)
}

function pillar(b:Mason,x:number,y:number,z:number,r:number,h:number) {
  const k=h/4
  const layer=(height:number,a:number,bottom:number,top:number,color:number)=>{
    b.cyl(x,y+height*k,z,bottom*r,top*r,a*k,color)
  }
  layer(.12,.24,1.03,1,shade)
  layer(.32,.17,.99,.8,stone)
  layer(.47,.13,.83,.82,pale)
  layer(.605,.14,.72,.61,stone)
  layer(1.52,1.7,.62,.58,shade)
  for(let i=0;i<8;i++){
    const t=pi*i/4 + pi/8
    const a=x+r*.57*Math.sin(t),d=z+r*.57*Math.cos(t)
    b.cyl(a,y+1.5*k,d,.13*r,.1*r,1.76*k,stone)
  }
  layer(2.35,.12,.69,.74,pale)
  layer(2.49,.18,.71,.9,shade)
  layer(2.62,.12,.92,.91,stone)
  layer(2.73,.12,.73,.64,pale)
  layer(3.25,.98,.6,.035,shade)
  for(const s of sides) for(const j of sides){
    const a=x+r*.5*s,d=z+r*.5*j
    b.cyl(a,y+2.92*k,d,r*.2,.01,.63*k,stone,undefined,5)
  }
  layer(3.74,.075,.15,.15,bronze)
  b.diamond(x,y+3.88*k,z,.14*r,k*.16,pale)
}

function statue(b:Mason,x=0,y=0,z=0,k=1) {
  const prev=b.transform
  b.transform = new T.Matrix4().makeScale(k,k,k).setPosition(x,y,z)
  b.cyl(0,.15,0,.81,.78,.3,shade)
  b.cyl(0,.38,0,.68,.56,.2,stone)
  b.cyl(0,.58,0,.54,.6,.25,shade)
  b.cyl(0,.79,0,.72,.66,.2,pale)
  b.cyl(0,.98,0,.61,.54,.2,stone)
  // Recessed face in the cowl, hands clasped around a processional cross.
  b.cyl(0,1.69,0,.53,.29,1.34,stone,undefined,12)
  b.cyl(0,2.48,0,.27,.39,.41,stone)
  for(let j=0;j<14;j++) {
    const t=j*pi/7,r=.43+.025*Math.cos(t*3)
    b.rod([r*Math.sin(t),1.03,r*Math.cos(t)],[.23*Math.sin(t+.36),2.36,.23*Math.cos(t+.36)],.12,j%2?stone:0x77797b,undefined,.045)
  }
  for(const s of sides){
    // Tapered quills follow the sweep of each wing.
    for(let i=0;i<7;i++){
      const t=i/6
      const base:Xyz=[s*(.25+t*.05),2.42-.42*t,-.13]
      const tip:Xyz=[s*(.89+.22*Math.sin(t*3)),3.97-1.46*t,-.44-.13*Math.sin(t*2)]
      const joint:Xyz=[s*(.61+.21*t),3.4-t*1.14,-.32]
      b.rod(base,joint,.13,stone,undefined,.09)
      b.rod(joint,tip,.09,pale,undefined,.007)
      b.rod(base,[joint[0],joint[1],joint[2]+.12],.08,0x868686,undefined,.015)
    }
    b.rod([s*.29,2.67,0],[s*.4,2.18,.22],.16,pale,undefined,.21)
    b.rod([s*.4,2.18,.22],[s*.05,2.31,.41],.16,stone,undefined,.088)
    b.rod([0,2.51,.34],[s*.34,2.7,.07],.076,pale,undefined,.096)
    b.rod([s*.24,2.98,.06],[s*.19,2.6,.24],.085,stone,undefined,.06)
  }
  b.cyl(0,2.89,0,.36,.255,.46,stone)
  b.cyl(0,3.17,-.01,.27,.065,.2,pale)
  b.diamond(0,2.91,.242,.179,.228,shade)
  b.diamond(0,2.85,.30,.123,.163,0x6f6b62)
  b.ring(0,3.04,-.2,.43,.031,bronze,'metal')
  cross(b,0,1.97,.49,.92,brass,'metal')
  b.transform=prev
}

function banner(b:Mason,x:number,top:number,z:number,w:number,h:number) {
  b.rod([x-w*.7,top,z],[x+w*.7,top,z],.042,brass,'metal')
  const folds=10, vertex=(i:number):Xyz=>[x+w*(i/folds-.5),top-h+w*.38*Math.abs(i/folds-.5)+b.random()*.07,z+.045*Math.sin(i*1.75)]
  let a=vertex(0)
  for(let i=1;i<=folds;i++){
    const f=vertex(i)
    const pos=[...a,...f,f[0],top,f[2],...a,f[0],top,f[2],a[0],top,a[2]]
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    b.add(g,i%3===0?0x471f23:0x613032)
    b.rod(a,f,.017,brass,'metal')
    if(i%3===1)b.ring(f[0],top,z,.062,.014,brass,'metal',8)
    a=f
  }
  for(const s of sides) {
    b.box(x+s*w*.46,top-h*.46,z+.06,.025,h*.91,.02,brass,'metal')
    b.diamond(x+s*w*.7,top,z,.072,.09,brass,'metal')
  }
  cross(b,x,top-h*.39,z+.082,w*.85,brass,'metal')
  b.ring(x,top-h*.39+w*.14,z+.08,w*.19,.012,brass,'metal')
  b.diamond(x,top-h*.71,z+.08,.06,.15,brass,'metal')
}

function gate(b:Mason) {
  const foot=2.45, mid=1.8, crown=2.35
  const edge=2.59, high=crown+(edge-mid)*1.32
  for(const s of sides){
    b.box(s*3.42,3.13,-.19,1.72,6.26,1.39,0xc8c0b5,'ashlar')
    for(let i=0;i<12;i++) {
      const a=lancet(0,foot,edge,high,i/12,s),f=lancet(0,foot,edge,high,(i+1)/12,s)
      b.slab([a,f,[f[0],6.26],[a[0],6.26]],.50,1.39,0xc0bbb7,'ashlar')
    }
    b.box(s*2.23,foot/2,-.27,.81,foot,1.18,0xd2ccc1,'ashlar')
    for(let j=0;j<3;j++) {
      const x=s*(mid+.135+j*.24)
      b.cyl(x,1.23,.44+.166*j,.13,.12,2.35,j===0?pale:stone)
      for(const y of [.25,2.24])b.cyl(x,y,.44+.166*j,.17,.16,.16,pale)
    }
    for(const y of [.14,.33,foot-.075]){
      b.box(s*2.25,y,.39,.87,.155,1.16,stone)
      b.box(s*2.25,y+.075,.39,.92,.048,1.18,pale)
    }

    b.box(s*3.44,.28,.19,1.79,.56,1.57,0xd3c6b3,'ashlar')
    b.box(s*3.44,.63,.22,1.88,.15,1.61,stone)
    pillar(b,s*2.78,0,.54,.415,7.83)
    pillar(b,s*4.12,0,.45,.394,6.84)
    b.box(s*3.44,1.00,.76,1,.62,.63,shade)
    b.box(s*3.44,1.35,.78,1.05,.15,.67,pale)
    recess(b,s*3.44,1.4,.522,.93,2.52,0x17151b)
    arch(b,s*3.44,3.20,.47,.73,.695,.08,.17,pale)
    statue(b,s*3.44,1.39,.83,.48)
    b.box(s*3.43,3.95,.62,1.04,.14,.51,shade)
    b.box(s*3.43,4.03,.62,1.12,.09,.64,stone)
    banner(b,s*3.43,6.11,.793,.89,2.03)
    b.box(s*3.45,6.27,0,1.66,.16,1.38,stone)
    for(let j=0;j<3;j++) {
      const x=s*(3.095+j*.34)
      b.box(x,6.49,-.06,.25,.39,.85,shade)
      b.cyl(x,6.91-j*.12,-.06,.17,.01,.64-j*.12,stone,undefined,4)
    }
  }
  arch(b,0,foot,mid,crown,.31,.8,1.21,shade,12)
  arch(b,0,foot,mid,crown,.52,.12,.235,pale,12)
  arch(b,0,foot,1.92,2.51,.55,.23,.27,stone,12,.03)
  arch(b,0,foot,2.08,2.72,.64,.095,.26,pale,12)
  arch(b,0,foot,2.18,2.85,.68,.178,.36,shade,12)
  arch(b,0,foot,2.22,2.91,.72,.083,.18,bronze,12,.04,'metal')
  arch(b,0,foot,2.36,3.09,.756,.21,.42,stone,12,.024)
  arch(b,0,foot,2.55,3.34,.825,.085,.26,pale,12)
  b.slab([[-2.77,6.24],[0,7.25],[2.77,6.24]],.49,1.38,0xcac8c4,'ashlar')
  for(const s of sides) {
    b.slab([[2.76*s,5.9],[2.76*s,6.24],[0,7.25],[0,6.93]],.684,1.71,shade)
    b.rod([2.76*s,6.26,.691],[0,7.27,.691],.086,pale)
    b.rod([2.76*s,5.96,.66],[0,6.97,.66],.037,bronze,'metal')
    for(let j=0;j<5;j++) {
      const x=(.65+.38*j)*s,h=6.66-.375*Math.abs(x)
      b.diamond(x,h,.65,.083,.24,pale)
    }
    for(let j=1;j<9;j++){
      const t=j/9,[x,y]=lancet(0,foot,2.69,3.52,t,s)
      b.diamond(x,y,.67,.088,.13,stone)
    }
  }
  b.diamond(0,5.54,.83,.318,.584,pale)
  b.diamond(0,5.56,.934,.204,.356,bronze,'metal')
  b.add(new T.CylinderGeometry(.46,.46,.1,12).rotateX(pi/2).translate(0,6.38,.606),shade)
  b.ring(0,6.387,.705,.393,.068,pale)
  for(let i=0;i<6;i++){
    const a=i*pi/3
    b.ring(Math.sin(a)*.211,6.387+Math.cos(a)*.211,.72,.127,.026,brass,'metal',9)
  }
  cross(b,0,7.53,.332,.962,pale)
}

function window(b:Mason,x:number,y:number,z:number,w:number,h:number) {
  recess(b,x,y,z+.021,w,h,0x160e13)
  const mark=y+h-w*.78
  arch(b,x,mark,w*.5,w*.78,z+.175,.095,.185,pale)
  arch(b,x,mark,w*.56,w*.861,z+.08,.07,.12,shade)
  b.box(x,y,z+.083,w+.31,.123,.32,stone)
  for(const s of sides) {
    const u=x+s*w*.46
    b.cyl(u,(mark+y)/2,z+.09,.089,.077,mark-y,stone)
    const v=x+s*w*.203
    recess(b,v,y+.125,z+.042,w*.308,h-w*.871,0xf59839,'glass')
    for(let j=0;j<5;j++) {
      const a=y+.22+j*(h-w*.871)*.16
      b.diamond(v,a,z+.062,w*.105,w*.102,j%2?0x933419:0xffd486,'glass')
      b.box(v,a+.08,z+.084,w*.31,.032,.031,iron)
    }
  }
  b.cyl(x,(mark+y)/2,z+.095,.049,.045,mark-y+.1,shade)
  for(let i=0;i<4;i++){
    const a=i*pi/2
    b.ring(x+Math.sin(a)*w*.091,mark+w*.174+Math.cos(a)*w*.091,z+.045,w*.06,.02,0xffb657,'glass',8)
  }
  b.ring(x,mark+w*.174,z+.062,w*.205,.04,stone)
}

function wall(b:Mason) {
  b.box(0,2.18,-.08,5,4.36,.78,0xdfd6d0,'ashlar')
  b.box(0,.18,.015,5,.36,.98,shade)
  b.box(0,.42,.053,5,.134,1.06,stone)
  b.box(0,.55,.06,5,.1,.998,pale)
  b.box(0,4.28,0,5,.19,1.125,stone)
  b.box(0,4.44,.018,5,.12,1.259,pale)
  b.box(0,4.69,-.068,5,.444,.84,0xb3b4b0,'ashlar')
  b.box(0,4.94,-.068,5,.117,.98,shade)
  for(let i=-6;i<=6;i++) b.box(i*.397,4.049,.355,.18,.296,.314,shade)
  window(b,0,1.046,.321,1.73,2.86)
  for(const s of sides){
    window(b,s*1.64,.94,.32,.864,2.13)
    b.box(s*2.322,2.221,.335,.328,3.474,.492,0xaaa095,'ashlar')
    for(const h of [.883,2.13,3.79])b.box(s*2.322,h,.384,.353,.134,.551,stone)
    b.diamond(s*1.647,3.564,.427,.156,.268,pale)
  }
}

function brazier(b:Mason) {
  b.cyl(0,.107,0,.457,.386,.214,shade)
  b.cyl(0,.245,0,.342,.279,.091,bronze,'metal')
  b.cyl(0,.54,0,.234,.148,.565,iron,'metal')
  b.cyl(0,.53,0,.225,.221,.117,bronze,'metal')
  b.cyl(0,.793,0,.23,.344,.106,brass,'metal')
  b.cyl(0,.97,0,.284,.514,.352,iron,'metal',12)
  b.cyl(0,1.148,0,.535,.532,.105,bronze,'metal',12)
  b.cyl(0,1.219,0,.568,.557,.058,brass,'metal',12)
  b.cyl(0,1.254,0,.497,.489,.031,0xff5b1c,'glass',12)
  for(let i=0;i<8;i++) {
    const a=i*pi/4,x=Math.sin(a),z=Math.cos(a)
    b.rod([x*.21,.684,z*.21],[x*.544,1.273,z*.544],.045,bronze,'metal',.029)
    b.diamond(x*.545,1.29,z*.545,.047,.104,brass,'metal')
  }
}

function ironwork(b:Mason) {
  b.box(0,.13,0,4,.26,.38,0xb4a89c,'ashlar')
  b.box(0,.302,0,4,.09,.439,stone)
  for(const y of [.544,1.238,1.438])b.box(0,y,0,4,.062,.082,iron,'metal')
  for(let i=-7;i<=7;i++) {
    const x=i*.265
    b.cyl(x,1,0,.035,.031,1.31,iron,'metal',4)
    b.diamond(x,1.71,0,.08,.184,bronze,'metal')
    if(i!==7){
      b.diamond(x+.133,1.331,0,.077,.089,iron,'metal')
      if(i%2===0&&i<6)b.ring(x+.265,.963,0,.207,.023,iron,'metal',10)
    }
  }
}

function grave(b:Mason) {
  b.box(0,.119,0,1.063,.238,.76,shade)
  b.box(0,.282,0,.94,.122,.674,pale)
  b.slab([[-.363,.345],[-.263,.718],[.263,.718],[.363,.345]],.241,.482,stone)
  b.box(0,.489,.245,.434,.223,.066,shade)
  for(const y of [.48,.54])b.box(0,y,.284,.32,.015,.017,bronze)
  b.box(0,.702,0,.651,.093,.486,pale)
  cross(b,0,1.15,0,1.055,stone)
  b.ring(0,1.316,0,.279,.052,stone)
  cross(b,0,1.204,.06,.82,pale)
}

function coffin(b:Mason) {
  b.box(0,.094,0,1.174,.188,2.352,shade)
  b.box(0,.426,0,1.003,.486,2.164,0xcac3b6,'ashlar')
  b.box(0,.706,0,1.146,.11,2.259,pale)
  b.box(0,.824,0,1.043,.13,2.132,stone)
  for(const s of sides){
    for(const y of [-.879,0,.879])b.box(s*.5,.422,y,.18,.45,.19,stone)
    b.box(s*.431,.899,0,.036,.031,1.899,bronze,'metal')
    b.box(0,.899,s*.931,.86,.031,.035,bronze,'metal')
  }
  b.box(0,.921,0,.125,.073,1.576,pale)
  b.box(0,.921,-.354,.646,.073,.122,pale)
  b.diamond(0,.956,-.354,.135,.064,brass,'metal')
}

const makers:Record<string,(b:Mason)=>void> = {
  register, chapel, home: b=>house(b,false), lodge:b=>house(b,true), portal: blackpine, cart, stocks, barrier, lantern, cask: b=>barrel(b,0,0),
  shelf,bell,throne,spike,anvil,gate,wall,brazier,grave,coffin,statue,iron:ironwork,
  column:b=>pillar(b,0,0,0,.65,4)
}

export function prop(id:string):T.Group {
  if(!cache.has(id)) {
    if(!Object.hasOwn(makers,id))throw Error('Unknown abbey prop '+id)
    const b=new Mason()
    makers[id](b)
    cache.set(id,b.finish(id))
  }
  return cache.get(id)!.clone()
}

const timber=0x503422, oak=0x724832, ivory=0xd7cbb4, wine=0x712028
function candle(b:Mason,x:number,y:number,z:number,h:number) {
  b.cyl(x,y+h*.5,z,.047,.048,h,ivory)
  b.diamond(x,y+h+.056,z,.034,.09,0xffb24c,'glass')
  b.diamond(x,y+h+.035,z+.019,.023,.052,0xffefbc,'glass')
}

function shelf(b:Mason) {
  b.box(0,1.867,-.381,3.87,3.707,.105,0x261719)
  for(let j=-1;j<=1;j++) {
    const x=j*1.86
    b.box(x,1.871,-.02,.158,3.734,.826,timber)
    b.box(x,1.893,.353,.121,3.694,.164,oak)
    for(const y of [.285,1.897,3.465]) b.box(x,y,0,.202,.106,.88,bronze,'metal')
  }
  const covers=[0x73342a,0x4f281c,0x315045,0x544231,0x82592d,0x291e25,0x324355]
  for(let row=0;row<5;row++) {
    const y=.14+row*.697
    b.box(0,y,-.025,3.838,.09,.832,timber)
    b.box(0,y+.047,.38,3.726,.021,.034,oak)
    for(const s of sides) {
      const start=s*.928-.77
      let x=start
      while(x<start+1.399) {
        const w=.086+b.random()*.111,h=.327+b.random()*.221
        if(b.random()>.18) {
          const z=b.random()*.073-.03,hinge=x+w*.5
          const color=covers[Math.floor(b.random()*covers.length)]
          b.box(hinge,y+.059+h*.5,z,w,h,.483,color)
          b.box(hinge,y+.062+h,z,w*.73,.015,.437,0xb7996b)
          b.box(hinge,y+h*.77,z+.245,w*.82,.032,.015,bronze,'metal')
          if(b.random()>.53)b.box(hinge,y+.141,z+.247,w*.83,.018,.023,brass,'metal')
        }
        x+=w+.013
      }
    }
  }
  b.box(0,3.65,0,3.872,.143,.952,timber)
  b.box(0,3.747,0,3.965,.083,.991,oak)
  b.box(0,3.805,0,3.983,.048,.996,bronze,'metal')
  b.box(0,3.891,0,3.892,.136,.936,timber)
  b.box(0,3.962,0,3.97,.059,.95,oak)
  for(let j=0;j<8;j++){
    b.box(.87+(.09*b.random()),.918+j*.049,.194,.571,.046,.378,covers[j%covers.length],undefined,.65*b.random())
  }
  b.box(-.913,1.74,.419,.737,.091,.08,timber,undefined,.0)
  b.add(new T.BoxGeometry(.111,1.836,.117).rotateZ(-.777).translate(-.927,1.184,.431),oak)
  candle(b,-1.461,2.299,.321,.271)
  candle(b,-1.351,2.299,.328,.184)
}

function bell(b:Mason) {
  // Sweep the rim with a missing, jagged wedge. Interior surfaces run back
  // into the lip so the fissure reads properly from all camera directions.
  const band = (profile:Xy[],color:number,layer:Surface='metal') => {
    const n=32
    const g=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),n)
    const v=g.attributes.position
    for(let j=0;j<=n;j++) for(let i=0;i<profile.length;i++) {
      const [r,y]=profile[i],t=j/n
      const split=Math.max(0,1-y/1.97)
      const gap=.009+.095*split
      const a=t*(pi*2-gap*2)+gap+(Math.sin(10*y)*.09+Math.sin(17*y)*.05)*split
      v.setXYZ(j*profile.length+i,r*Math.sin(a),y,r*Math.cos(a))
    }
    b.add(g,color,layer)
  }
  const path:Xy[]=[
    [1.72,.025],[1.76,.113],[1.73,.198],[1.54,.383],[1.422,.59],[1.269,.81],
    [1.136,1.109],[1.093,1.29],[1.035,1.602],[1.005,1.799],[.939,2.048],
    [.914,2.27],[.875,2.433],[.718,2.589],[.485,2.67],[.004,2.674]
  ]
  band([[1.612,.018],...path],0x826039)
  band(path.map(([r,y]):Xy=>[Math.max(.004,r-.111),y-.013]).reverse(),0x241a13)
  for (const [r,y] of [path[1],path[3],path[4],path[6],path[9],path[10],path[12]]) {
    band([[r-.024,y-.056],[r+.068,y-.021],[r+.074,y+.023],[r-.067,y+.067]],brass)
  }
  for(let i=1;i<24;i++) {
    const a=pi*i/12
    b.diamond(1.006*Math.sin(a),1.929,1.006*Math.cos(a),.077,.122,bronze,'metal')
  }
  b.cyl(0,2.686,0,.503,.499,.138,brass,'metal')
  b.cyl(0,2.859,0,.347,.321,.298,bronze,'metal')
  b.ring(0,3.14,0,.347,.111,brass,'metal')
  for(const s of sides)b.ring(s*.447,2.911,0,.223,.089,bronze,'metal')
}

function throne(b:Mason) {
  b.box(0,.098,0,3.066,.196,2.618,pale)
  b.box(0,.277,-.046,2.866,.166,2.338,ivory)
  b.box(0,.443,-.13,2.619,.183,2.107,pale)
  b.box(0,.794,-.141,1.781,.575,1.626,ivory)
  b.box(0,1.09,-.142,1.713,.142,1.482,wine)
  b.box(0,.306,.763,.948,.087,.93,wine)
  b.box(0,.486,.623,.948,.096,.669,wine)
  b.box(0,.797,.684,.949,.611,.033,wine)
  b.slab([[-1,1],[-1,3.345],[0,4.539],[1,3.345],[1,1]],-.65,.39,ivory)
  recess(b,0,1.147,-.58,1.54,2.86,wine)
  arch(b,0,2.806,.77,1.198,-.48,.094,.194,brass,8,.016,'metal')
  b.ring(0,3.029,-.337,.568,.054,brass,'metal')
  for(let i=0;i<16;i++) {
    const a=pi*i/8
    b.diamond(.516*Math.sin(a),3.029+.516*Math.cos(a),-.346,.052,.091,brass,'metal')
  }
  cross(b,0,2.81,-.291,1.312,brass,'metal')
  cross(b,0,4.667,-.77,.744,brass,'metal')
  for(const s of sides) {
    b.box(s*.946,2.24,-.755,.25,3.489,.51,ivory)
    b.cyl(s*.946,4.28,-.76,.218,.002,.813,brass,'metal')
    b.box(s*.873,1.122,-.168,.234,1.113,1.522,pale)
    b.box(s*.873,1.553,-.112,.324,.153,1.671,ivory)
    b.box(s*.873,1.471,-.112,.319,.043,1.671,brass,'metal')
    b.cyl(s*.876,1.021,.637,.206,.169,1.004,ivory)
    b.diamond(s*.876,1.722,.577,.17,.277,brass,'metal')
    for(let j=0;j<6;j++){
      candle(b,s*1.162,.534,-.58+j*.27,.197+.372*b.random())
    }
    for(const y of [.36,.52,1.29,1.7,3.436,3.937])b.box(s*.936,y,-.764,.352,.098,.633,brass,'metal')
  }
}

function spike(b:Mason) {
  for(let j=0;j<9;j++) {
    const a=pi*j/4
    const reach=j===0?.037:.51+.15*b.random()
    const x=Math.cos(a)*reach,z=Math.sin(a)*reach
    const r=j===0?.49:.132+.188*b.random()
    const h=j===0?3.963:.636+2.11*b.random()
    const u:Xyz=[x,.017,z],v:Xyz=[x*1.43,h*.72,z*1.43]
    const tip:Xyz=[x*1.679,h,z*1.679]
    b.rod(u,v,r,r>.36?0x251320:0x341820,'metal',r*.616,5)
    b.rod(v,tip,r*.621,0x771c2a,'metal',.003,5)
    const shoulder:Xyz=[v[0]+r*.5,v[1],v[2]+r*.291]
    b.rod([x+r*.74,.158,z+r*.429],shoulder,.028,0xec2816,'glass',.012,4)
    b.rod(shoulder,tip,.021,0xff6342,'glass',.002,4)
    const shard:Xyz=[x*.96,.05,z*.91]
    b.rod(shard,[x*1.716,.306,z*1.652],.243,0x3e222e,undefined,.017,5)
  }
}

function anvil(b:Mason) {
  for(const s of sides)for(const j of sides) {
    b.box(s*.825,.35,j*.347,.126,.701,.162,timber)
    b.box(s*.825,.108,j*.347,.146,.113,.175,iron,'metal')
    b.box(s*.825,.619,j*.347,.145,.147,.181,iron,'metal')
  }
  b.box(0,.593,0,1.703,.174,.786,timber)
  for(let i=-2;i<=2;i++)b.box(0,.71,i*.193,1.988,.09,.184,i%2?timber:oak)
  b.box(-.27,.808,0,.601,.104,.429,iron,'metal')
  b.box(-.27,.929,0,.317,.211,.373,shade,'metal')
  b.box(-.27,1.078,0,.672,.179,.396,0x555761,'metal')
  b.box(-.27,1.189,0,.681,.051,.401,0x808588,'metal')
  b.rod([-.585,1.116,0],[-.954,1.154,0],.097,stone,'metal',.014)
  b.rod([.487,.822,.297],[.654,.823,-.29],.038,0xa16a39,undefined,.045)
  b.box(.628,.851,-.197,.338,.164,.157,stone,'metal',-.316)
  for(let i=0;i<3;i++) b.box(.214,.811+i*.097,.14,.222,.084,.117,i===2?brass:iron,'metal')
}

// The same carcass supports two facades. Recessed doors, uneven shingles,
// diagonal braces and lime markings stay readable at the field camera distance.
const beam=0x46352d, beam2=0x382e2b, cladding=0x796049, darkOak=0x584233
const tile=[0x565759,0x545656,0x4d5154,0x646361,0x43494a,0x595955,0x4a4542]
function chalk(b:Mason,x:number,y:number,z:number,k=1){
  const stroke=(a:number,c:number,d:number,e:number)=>{
    b.rod([x+a*k,y+c*k,z],[x+d*k,y+e*k,z],.025*k,0xeee1c3,undefined,.038*k,4)
  }
  stroke(-.44,.22,-.293,-.24)
  stroke(-.29,-.24,-.14,.2)
  for(let i=0;i<3;i++)stroke(-.013+.15*i,.21,-.028+.15*i,-.24+b.random()*.08)
}
function house(b:Mason,large:boolean){
  const w=2.49,h=large?4.58:3.35,top=h+2.46
  b.box(0,h*.5,-2.12,4.98,h,4.24,0xbcb6a8,'ashlar')
  b.box(0,.47,-2.04,5.13,.95,4.26,0x9c9b93,'ashlar')
  b.slab([[-w,h],[0,top],[w,h]],.02,4.28,0x716254)
  for(const side of sides){
    for(let i=0;i<9;i++){
      const t=i*.255
      b.box(side*(t+.14),h+.98-t*.45,.048,.237,2.06-.91*t,.1,i%2?0x715844:0x685340)
    }
    b.box(side*w,h*.5,-2.11,.17,h,4.01,0x897764)
    for(let j=0;j<6;j++)b.box(side*(w+.01),h*.5,-4.13+j*.8,.16,h,.14,beam)
    for(const y of [.46,.93,h-.18,h])
      b.box(side*(w+.015),y,-2,.23,.16,4.44,beam2)
  }
  for(const y of [.91,h-.23,h])
    b.box(0,y,.146,5.18,.17,.24,beam2)
  for(const x of [-w,-.78,.78,w]){
    b.box(x,h*.5,.18,.22,h,.23,beam2)
    b.box(x,.30,.18,.28,.6,.29,stone)
    b.box(x,.65,.18,.32,.12,.33,shade)
  }
  b.box(0,1.19,.219,1.53,2.4,.16,0x171515)
  for(let i=-3;i<=3;i++)
    b.box(i*.175,1.13,.319,.166,2.19,.12,i%2?cladding:darkOak)
  b.box(0,2.44,.255,1.76,.21,.26,beam)
  for(const y of [.36,1.9]){
    b.box(0,y,.404,1.27,.089,.036,iron,'metal')
    for(const x of [-.53,0,.53])b.diamond(x,y,.434,.027,.035,brass)
  }
  b.box(0,.078,.545,1.88,.16,.7,stone)
  b.ring(.4,.94,.441,.086,.023,bronze,'metal',9)
  chalk(b,0,1.26,.405,1.4)
  for(const j of sides){
    const x=j*1.61
    b.box(x,1.77,.162,1.11,1.31,.12,beam)
    for(const p of sides){
      const u=x+p*.218
      b.box(u,1.77,.227,.36,1.018,.05,large&&j===1?0x292a29:p===1?0xd3985c:0xe0aa69,'glass')
      for(let i=0;i<3;i++)b.box(u,1.36+i*.27,.264,.367,.04,.035,beam)
      b.box(u+.032,1.77,.272,.041,1.08,.033,beam)
      b.box(x+p*.66,1.77,.241,.32,1.15,.103,p===j?beam:cladding,undefined,p*.29)
      for(const h of [1.41,2.15]) b.box(x+p*.66,h,.301,.35,.08,.095,beam2,undefined,p*.29)
    }
    b.box(x,1.119,.204,1.26,.138,.49,darkOak)
    b.rod([j*2.42,h-.21,.19],[j*1.51,2.52,.19],.105,beam,undefined,.118,4)
    b.rod([j*.76,h-.28,.19],[j*1.29,2.58,.19],.12,beam,undefined,.09,4)
    if(large){
      b.box(x,3.27,.213,.67,.84,.086,beam2)
      b.rod([x-.28,2.89,.26],[x+.24,3.72,.26],.08,cladding)
    }
  }
  b.box(0,(top+h)*.5,.21,.16,top-h,.26,beam)
  b.box(0,h+.9,.178,3.14,.14,.19,beam)
  // Long staggered rows of slate, modelled with distinct lips to catch raking light.
  for(const j of sides){
    b.rod([0,top+.16,.36],[j*2.85,h-.28,.36],.15,beam,undefined,.17,5)
    for(let i=0;i<14;i++){
      const x=.208*i,y=top-x*.959+.17
      for(let k=0;k<11;k++){
        const z=.234-(i%2)*.143-.485*k
        b.add(new T.BoxGeometry(.417,.095,.481).rotateZ(-j*.649)
          .translate(j*x,y+b.random()*.042,z+b.random()*.038),tile[Math.floor(b.random()*tile.length)])
      }
    }
    for(const z of [-4.49,.56]){
      b.rod([0,top+.06,z],[j*2.94,h-.32,z],.119,cladding,undefined,.124,5)
    }
  }
  b.rod([0,top+.26,.64],[0,top+.26,-4.69],.17,beam)
  if(large){
    b.box(-1.2,top-.07,-2.42,.74,3.25,.69,0xb69d83,'ashlar')
    b.box(-1.2,top+1.5,-2.42,.85,.19,.78,shade)
  }
}
function lamp(b:Mason,x:number,y:number,z:number,k=1){
  const p=b.transform
  b.transform=new T.Matrix4().makeScale(k,k,k).setPosition(x,y,z)
  b.cyl(0,0,0,.163,.213,.462,0xffca79,'glass',4)
  b.cyl(0,.008,0,.107,.145,.413,0xffebb1,'glass',4)
  b.cyl(0,-.253,0,.173,.213,.081,bronze,'metal',4)
  b.cyl(0,.306,0,.294,.07,.18,iron,'metal',4)
  b.ring(0,.42,0,.065,.019,bronze,'metal',8)
  for(const a of sides)for(const c of sides)
    b.rod([a*.124,-.226,c*.124],[a*.161,.227,c*.161],.018,iron,'metal')
  b.transform=p
}
function lantern(b:Mason){
  b.box(0,1.54,0,.17,3.08,.19,beam)
  b.box(0,2.83,.36,.15,.16,1.02,cladding)
  b.box(0,.22,0,.26,.44,.27,shade)
  b.rod([0,2.31,0],[0,2.86,.54],.078,darkOak)
  for(const y of [.46,.56,2.21,2.71,2.96])b.box(0,y,0,.19,.073,.22,iron,'metal')
  lamp(b,0,2.24,.73,1.1)
}
function blackpine(b:Mason){
  // Two open gates and a narrow bell cote mark the route into the parish.
  for(const j of sides){
    const x=j*2.12
    b.box(x,1.59,0,.9,3.18,1.09,0xbfb9ac,'ashlar')
    for(const y of [.16,.39,2.65,3.21])b.box(x,y,0,1.047,.17,1.25,y>2?stone:shade)
    b.box(x,3.51,0,.81,.53,1,0xbfb9ac,'ashlar')
    b.box(x,3.79,0,.957,.094,1.18,stone)
    b.rod([x,2.596,.542],[j*1.563,2.628,1.17],.059,iron,'metal')
    b.rod([x,2.157,.54],[j*1.713,2.626,1.036],.043,iron)
    lamp(b,j*1.563,2.036,1.17,1.28)
    const p=b.transform
    b.transform=new T.Matrix4().makeRotationY(-j*1.014).setPosition(j*1.65,0,.449)
    for(let i=0;i<8;i++){
      const h=2.46+b.random()*.17
      b.box(j*(.11+i*.21),h*.5,0,.198,h,.127,i%2?beam:darkOak)
    }
    b.rod([j*.07,.39,.07],[j*1.57,2.21,.07],.111,cladding,undefined,.082,5)
    for(const y of [.3,1.83,2.36]){
      b.box(j*.815,y,.092,1.81,.139,.085,beam2)
      for(const u of [.14,.75,1.51])b.diamond(u*j,y,.161,.038,.042,bronze)
    }
    b.transform=p
    b.rod([j*2.46,3.64,.348],[j*.78,2.99,.38],.15,beam2,undefined,.13,5)
  }
  b.box(0,3.84,0,5.46,.34,.7,beam2)
  b.box(0,4.067,0,5.64,.15,.896,darkOak)
  b.box(0,3.62,.39,1.68,.52,.13,beam)
  chalk(b,0,3.6,.47,1.05)
  for(const j of sides){
    b.box(j*.85,4.87,0,.165,1.6,.192,beam)
    b.rod([j*1.24,5.49,0],[0,6.43,0],.182,darkOak)
  }
  b.box(0,5.58,0,2.15,.18,.269,beam2)
  b.cyl(0,4.94,0,.401,.266,.78,bronze,'metal',12)
  b.cyl(0,4.53,0,.539,.386,.169,brass,'metal',12)
  b.cyl(0,5.381,0,.277,.078,.213,bronze,'metal',12)
  b.diamond(0,4.36,0,.101,.218,bronze)
}
function barrel(b:Mason,x:number,z:number) {
  b.cyl(x,.296,z,.37,.438,.592,darkOak,undefined,12)
  b.cyl(x,.864,z,.438,.37,.543,cladding,undefined,12)
  for(const y of [.09,.284,.841,1.07])b.cyl(x,y,z,y<.1||y>1?.398:.421,y<.1||y>1?.398:.421,.067,iron,'metal',12)
  for(let j=-1;j<2;j++)b.box(x+j*.195,1.134,z,.178,.026,j?.52:.72,darkOak)
}
function stocks(b:Mason){
  barrel(b,-.612,.021);barrel(b,.016,-.658)
  for(const i of [0,1,2]){
    const x=.47*i,z=i===1?.98:.26
    b.add(new T.DodecahedronGeometry(.441,0).scale(1,1.28,.94).translate(x,.412,z),i%2?0xab9978:0x928064)
    b.cyl(x,.938,z,.059,.156,.196,0x98805c)
    b.cyl(x,.886,z,.104,.104,.064,0x4c4033)
  }
}
function cart(b:Mason){
  for(let i=-3;i<4;i++)b.box(i*.216,.749,0,.211,.118,2.42,i%2?beam:cladding)
  b.rod([-1.16,.652,0],[1.16,.652,0],.086,beam2)
  for(const j of sides){
    b.rod([j*.58,.658,-1.21],[j*.38,.083,2.815],.073,beam)
    for(let i=0;i<3;i++)b.box(j*.726,.874+i*.185,0,.076,.16,2.49,i%2?cladding:darkOak)
    b.box(0,1.039,-1.187,1.418,.467,.106,darkOak)
    for(const f of sides)b.box(j*.791,1.018,f*1.102,.089,.93,.11,beam)
    b.add(new T.TorusGeometry(.628,.067,5,19).rotateY(Math.PI/2).translate(.984*j,.663,0),cladding)
    b.add(new T.TorusGeometry(.688,.032,4,19).rotateY(Math.PI/2).translate(.984*j,.663,0),iron,'metal')
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6
      b.rod([.971*j,.663,0],[j*.987,.663+.629*Math.cos(a),.629*Math.sin(a)],.038,cladding,undefined,.028,4)
    }
    b.rod([j*.835,.663,0],[j*1.141,.663,0],.152,darkOak)
  }
  for(let i=0;i<3;i++)b.add(new T.DodecahedronGeometry(.444,0).scale(.91,.801,1.06).translate(i===1?.29:-.245,1.088,i*.589-.657),i===1?0x86725d:0xa79877)
}
function barrier(b:Mason){
  for(let j=0;j<3;j++){
    const x=(j-1)*1.968
    b.rod([x,0,0],[x+b.random()*.13,1.33+.35*b.random(),0],.118,beam,undefined,.108,5)
  }
  for(const y of [.49,1.02]){
    const t=b.random()*.18
    b.rod([-2.12,y+t,.108],[2.078,y-t*.69,.117],.121,darkOak,undefined,.096,4)
  }
}


function register(b:Mason){
  for(const j of sides)for(const k of sides)b.box(j*.898,.422,k*.381,.111,.83,.147,beam)
  b.box(0,.625,0,1.921,.23,.871,darkOak)
  for(let j=-2;j<=2;j++)b.box(0,.789,.215*j,2.23,.103,.211,j%2?cladding:darkOak)
  b.box(.054,.852,.021,1.074,.066,.823,wine,undefined,.05)
  for(const j of sides){
    b.box(.054+j*.241,.915,.008,.467,.066,.719,ivory,undefined,.05)
    for(let l=0;l<7;l++)b.box(.054+j*.24,.954,.073*l-.219,.206+b.random()*.18,.012,.013,beam)
  }
  candle(b,-.809,.854,-.151,.359)
  b.cyl(.876,.946,-.109,.122,.073,.222,iron,'metal')
}
function chapel(b:Mason){
  b.box(0,2.312,-.455,5.52,4.664,.928,0xc5bfb4,'ashlar')
  b.slab([[-2.76,4.615],[0,7.18],[2.76,4.615]],.023,.935,0xbab1a5,'ashlar')
  b.box(0,.213,.071,5.625,.424,.309,shade)
  for(const j of sides){
    window(b,1.898*j,.91,.083,.837,2.939)
    b.box(j*2.624,2.278,.151,.321,4.61,.419,0xb6b1a5,'ashlar')
    b.rod([j*2.991,4.381,.101],[0,7.243,.101],.195,stone,undefined,.226,5)
    b.box(j*.887,.973,.189,.178,1.951,.467,stone)
  }
  recess(b,0,.032,.109,1.6,3.12,0x302724)
  arch(b,0,1.945,.81,1.21,.394,.17,.463,pale,9,.023)
  for(let i=-4;i<=4;i++)b.box(i*.165,1.041,.119,.154,1.959,.072,i%2?beam:darkOak)
  b.ring(0,2.29,.151,.339,.052,bronze,'metal',13)
  b.ring(0,4.547,.178,.673,.096,pale)
  cross(b,0,4.269,.164,1.61,stone)
  chalk(b,0,1.131,.175,1.26)
  lamp(b,.976,1.714,.56)
}

