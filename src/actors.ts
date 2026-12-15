import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { url } from './assets'
import { heroPose } from './heroMotion'

/**
 * Authored in tools/actors.py. Surface styles are driven by the
 * per-vertex palette and UV.x, allowing one draw per body and one per weapon.
 * Each instance has its own skeleton but shares geometry and shaders.
 */
type Rig = {
  type: string
  bones: Record<string, T.Bone>
  body: T.SkinnedMesh
  weapon: string
  right?: T.Mesh
  left?: T.Mesh
  base: number
  tier: number
  flash: boolean
  count: number
  aspect: number
  flinch: number
}
const rigs = new WeakMap<T.Group, Rig>()
const materials = new Map<number, T.MeshStandardMaterial>()
let library: T.Group
let pending: Promise<void> | undefined

export function loadActors(): Promise<void> {
  return pending ??= (async () => {
    const response = await fetch(url('models/actors.glb'))
    if (!response.ok) throw new Error('無法載入角色模型 (' + response.status + ')')
    const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')
    library = gltf.scene
  })()
}

const gilt = [0xa0825d, 0x839da7, 0xc6a770, 0xb49996]
// These colours dye the cloth, not the whole model. A legendary can still
// show its own rarity independently of the chosen saint.
const livery = [0xa34235,0x8babae,0xb48842,0x6c6479,0xc08045,0x577665,0x393846]
function finish(tier: number, flash: boolean, count = 0, aspect = 0) {
  const stage = count >= 7 ? 4 : count >= 5 ? 3 : count >= 3 ? 2 : count ? 1 : 0
  const id = tier + (flash ? 4 : 0) + 8 * (stage ? stage + aspect * 4 : 0)
  let mat = materials.get(id)
  if (mat) return mat
  mat = new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: .8,
    emissive: flash ? 0xffc198 : 0x000000, emissiveIntensity: flash ? .51 : 0,
  })
  mat.onBeforeCompile = shader => {
    shader.uniforms.accent = { value: new T.Color(gilt[tier]) }
    shader.uniforms.level = { value: tier }
    shader.uniforms.dye = { value: new T.Color(livery[aspect]) }
    shader.uniforms.seal = { value: stage }
    const varying = 'varying float surface; varying vec3 rest;\n'
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nsurface = uv.x * 8.; rest = position;')
    shader.fragmentShader = varying + 'uniform vec3 accent; uniform vec3 dye; uniform float level; uniform float seal;\n' +
      shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        // Mottling uses rest positions; scratches stay on the animated armour.
        vec3 p = rest * vec3(18.,22.,18.);
        float patches = sin(p.x + 1.4 * sin(p.y)) * sin(p.y + .9 * p.z);
        vec3 grit = fract(rest * vec3(43.12, 29.93, 37.182));
        grit += dot(grit, grit.yzx + 33.33);
        float grain = fract((grit.x + grit.y) * grit.z) - .5;
        diffuseColor.rgb *= 1. + .15 * patches + .21 * grain;
        if (surface > 1. && surface < 3.) {
          metalnessFactor = .27;
          roughnessFactor = .48 + .081 * patches + .11 * grain;
          if (surface > 2. && level > .5) {
            diffuseColor.rgb = mix(diffuseColor.rgb, accent * (.16 + diffuseColor.r * .73),.72);
          }
        }
        if (surface > 3. && surface < 4.) {
          if (level > 2.5) diffuseColor.rgb = mix(diffuseColor.rgb,accent,.6);
          totalEmissiveRadiance += diffuseColor.rgb * 1.03;
        }
        if (surface > 5. && surface < 6. && seal > .5) {
          float fold = dot(diffuseColor.rgb, vec3(.36,.6,.04));
          diffuseColor.rgb = dye * (.12 + fold * 5.1);
        }
        if (surface > 6. && surface < 7. && seal > 1.5) {
          diffuseColor.rgb = mix(vec3(.86,.66,.43), dye, .42);
          totalEmissiveRadiance += diffuseColor.rgb * (seal > 3.5 ? .82 : .45);
        }
        if (surface > 7. && seal > 2.5) {
          diffuseColor.rgb = mix(vec3(.36,.29,.21), dye, .59);
          totalEmissiveRadiance += diffuseColor.rgb * .29;
        }
        if (seal > 3.5 && surface > 1. && surface < 3.) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.53,.51,.44)+dye*.35,.36);
        }
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        if(surface > 1. && surface < 3.) {
          float rim = 1. - abs(normal.z);
          float spec = max(0., dot(normal, vec3(-.28,.504,.817)));
          vec3 metalTint = surface < 2. ? vec3(.76,.82,.92) : accent;
          totalEmissiveRadiance += metalTint * (.089 * rim * rim + .25 * pow(spec,29.));
        }
      `)
  }
  materials.set(id, mat)
  return mat
}

function skin(r: Rig) {
  const mat = finish(r.tier,r.flash,r.count,r.aspect)
  r.body.material = mat
  if (r.right) r.right.material = mat
  if (r.left) r.left.material = mat
}

/** Set after pose so newly collected relics show on the same frame. */
export function regalia(group: T.Group, count: number, aspect: number): void {
  const rig = rigs.get(group)
  if (!rig || (rig.count === count && rig.aspect === aspect)) return
  rig.count = Math.max(0, Math.min(7, count | 0))
  rig.aspect = Math.max(0, Math.min(6, aspect | 0))
  skin(rig)
}

export function actor(type: string): T.Group {
  if (!library) throw new Error('請先載入模型')
  if (!library.getObjectByName(type)) type = 'npc'
  const root = new T.Group()
  root.name = type
  const model = clone(library.getObjectByName(type)!)
  if (type === 'daughter') model.scale.set(.77, .894, .875)
  if (type === 'smith') model.scale.set(1.083, .948, 1.044)
  const body = model.getObjectByName(type + '_skin') as T.SkinnedMesh
  const bones: Record<string, T.Bone> = {}
  for (const bone of body.skeleton.bones) bones[bone.name.slice(type.length + 1)] = bone
  body.castShadow = body.receiveShadow = true
  body.material = finish(0, false)
  // Static conservative bounds avoid CPU skinning for frustum checks.
  body.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), type === 'demon' ? 3 : 2.5)
  root.add(model)
  rigs.set(root, { type, bones, body, weapon: '', base: bones.root.position.y, tier: 0, flash: false, count: 0, aspect: 0, flinch: -1 })
  pose(root, 0, false, -1, type === 'hero' || type === 'heroine' ? 'sword' : '', false)
  return root
}

function equip(r: Rig, weapon: string) {
  if (r.weapon === weapon) return
  r.right?.removeFromParent()
  r.left?.removeFromParent()
  r.weapon = weapon
  r.right = r.left = undefined
  const part = library.getObjectByName('wp_' + weapon)
  if (!part) return
  r.right = part.clone() as T.Mesh
  r.right.castShadow = true
  // Grips are vertical in the palm. The historic sword model extends on
  // +Z, while the shafts and longbow already follow local +Y.
  if (weapon === 'sword' || weapon === 'daggers') r.right.rotation.x = -Math.PI / 2
  const supporting = weapon === 'bow' || weapon === 'tome'
  ;(supporting ? r.bones.handL : r.bones.handR).add(r.right)
  if (weapon === 'daggers') {
    r.left = r.right.clone()
    r.bones.handL.add(r.left)
  }
}

const { sin, cos, max, min } = Math
const smooth = (t: number) => {
  t = min(1, max(0, t))
  return t * t * (3 - 2 * t)
}
const target = new T.Euler(0, 0, 0, 'YXZ')
const orientation = new T.Quaternion()
function grip(arm: T.Bone, elbow: T.Bone, hand: T.Bone, pitch: number, yaw: number, roll: number) {
  // Keep the blade aligned to the intended sweep, independent of elbow flexion.
  orientation.setFromEuler(target.set(pitch, yaw, roll, 'YXZ'))
  hand.quaternion.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(orientation)
}

/** The host owns world transform. Attack is normalized to 0..1, idle is -1. */
export function pose(group: T.Group, time: number, moving: boolean, attack: number,
                     weapon: string, flash: boolean): void {
  const rig = rigs.get(group)
  if (!rig) return
  const { type, bones: b } = rig
  const hero = type === 'hero' || type === 'heroine'
  if (hero) equip(rig, weapon)
  rig.tier = min(3, max(0, group.userData.tier | 0))
  if (flash && !rig.flash) rig.flinch = time
  rig.flash = flash
  skin(rig)
  if (hero) return heroPose(rig,group.userData,time,moving,attack)

  const recoil = max(0, 1 - (time - rig.flinch) * 4.9)
  const beast = type === 'ghoul'
  const great = type === 'boss' || type === 'demon' || type === 'pontiff'
  const casting = type === 'mage' || type === 'pontiff'
  const town = type === 'npc' || type === 'daughter' || type === 'smith'
  const t = max(0, attack)
  const wind = smooth(t / .216) * (1 - smooth((t - .233) / .228))
  const strike = smooth((t - .225) / .228) * (1 - smooth((t - .56) / .44))
  const arc = smooth(t / .29) * (1 - smooth((t - .56) / .44))
  const phase = time * (great ? 7.9 : beast ? 14.3 : 11.8)
  const stride = moving ? sin(phase) : 0
  const lift = moving ? cos(phase) : 0
  const breathe = sin(time * (town ? 1.98 : 2.73))
  const stagger = recoil * .195
  const dip = moving ? .019 - .064 * stride * stride : .006 * breathe
  b.root.position.y = rig.base + dip - wind * .027 - strike * .054 - .033 * recoil
  if (beast) {
    b.root.position.y += moving ? .058 * cos(phase * 2) : 0
    b.root.rotation.x = -.33 * wind + .19 * strike - .141 * recoil
    b.chest.rotation.set(.063 * breathe - .18 * wind + .19 * strike, .064 * stride, .037 * lift)
    b.head.rotation.set(-.037 * breathe + .29 * strike, -.056 * stride, .093 * wind)
    b.armL.rotation.x = -.56 * stride - .71 * wind
    b.armR.rotation.x = .56 * stride - .8 * wind
    b.elbowL.rotation.x = max(0, lift) * .61
    b.elbowR.rotation.x = max(0, -lift) * .61
    b.legL.rotation.x = .51 * stride + .33 * arc
    b.legR.rotation.x = -.51 * stride + .33 * arc
    b.shinL.rotation.x = max(0, -lift) * .59
    b.shinR.rotation.x = max(0, lift) * .59
    return
  }

  // Enemies and townsfolk keep their own, simpler baked-in accessories.
  const yaw = casting ? .239 + .04 * stride - wind * .051 + strike * .082
    : (town ? 0 : -.19) + .116 * stride - wind * .57 + strike * .875
  const forward = (moving ? .126 : town ? 0 : .051) - .115 * wind + strike * .196
  b.root.rotation.set(0, -(moving ? .134 * stride : 0) + yaw * .2, 0)
  b.chest.rotation.set(forward + breathe * .021 - stagger, yaw * .8, stride * .04 - .049 * wind + .084 * recoil, 'YXZ')
  b.head.rotation.set(-forward * .56 - breathe * .016 - .21 * recoil, -yaw * .82 + sin(time * 1.103) * .047, .026 * breathe)
  for (const s of [-1, 1]) {
    const left = s > 0
    const leg = left ? b.legL : b.legR
    const shin = left ? b.shinL : b.shinR
    const foot = left ? b.footL : b.footR
    const bend = moving ? .104 + max(0, lift * s) * .74 : .038
    const step = -.55 * stride * s - bend * .64 + (moving ? .108 * s : 0)
    leg.rotation.set(step - .108 * arc, 0, s * (.013 + .056 * arc))
    shin.rotation.x = bend + .22 * arc
    foot.rotation.set(-step - bend + .22 * max(0, s * lift) - .112 * arc, .151 * s, -s * .036 * arc)
  }

  let swing = moving ? .32 * stride * (1 - arc) : .023 * breathe
  let reach = -.13 - .83 * arc - .29 * wind
  let sweep = -.47 * wind + .72 * strike
  let elbow = -.17 - .25 * wind + .21 * strike
  let pitch = .22 - 1.12 * wind - .28 * strike
  let bladeYaw = -.69 - .254 * wind + 1.637 * strike
  let roll = -.27
  let offhand = .17 + .37 * wind - .24 * strike
  let offYaw = .09
  let flex = -.24 - .36 * wind

  if (type === 'smith') {
    pitch = .36 - .82 * wind + 1.45 * strike
    bladeYaw = -1.06 * (1 - strike)
    roll = .134
    reach = -.11 - .54 * wind - .742 * strike
    sweep = -.28 * wind + .357 * strike
    elbow = -.26 * wind + .38 * strike
  } else if (casting || town) {
    swing *= .31
    reach = -.119 - .884 * wind - .603 * strike
    sweep = -.19 * wind + .2 * strike
    pitch = .033 - .23 * wind + .951 * strike
    bladeYaw = -.16
    roll = .103
    elbow = -.016
    offhand = -.056 - .319 * wind - 1.073 * strike
    flex = -.108 - .33 * wind
  }
  reach -= .18 * recoil
  b.armR.rotation.set(reach - swing, sweep, -.052 - .178 * wind, 'YXZ')
  b.elbowR.rotation.set(elbow, 0, .032)
  b.armL.rotation.set(offhand + swing, offYaw, .056 + arc * .201, 'YXZ')
  b.elbowL.rotation.set(flex, 0, -.109)
  grip(b.armR, b.elbowR, b.handR, pitch - swing * .47, bladeYaw, roll)
  grip(b.armL, b.elbowL, b.handL, .114 - .172 * strike + swing * .47, .135 - .262 * strike, -.21)

  if (b.cloth0) {
    b.cloth0.rotation.set(.076 + (moving ? .167 : .009) + .044 * breathe, -.12 * yaw, .02 * stride)
    b.cloth1.rotation.set(.043 + (moving ? .19 : 0) + .071 * sin(time * 4.1), -.17 * yaw, .056 * sin(time * 3.87))
    b.cloth2.rotation.set((moving ? .19 : 0) + .131 * sin(time * 5.9), -.13 * yaw, .052 * cos(time * 3.1))
    b.cloth3.rotation.set(.17 * sin(time * 4.89), -.071 * yaw, .053 * cos(time * 4.101))
  }
  if (b.wingL) {
    const flap = .24 * sin(3.03 * time) - .31 * wind + .27 * strike
    b.wingL.rotation.set(.057 * breathe, flap, .167 * arc)
    b.wingR.rotation.set(.057 * breathe, -flap, -.167 * arc)
  }
}
