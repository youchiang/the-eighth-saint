import * as T from 'three'
import type { Point } from './contract'

export type Vertex = Point & { y: number }
export const tau = 2 * Math.PI
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const at = (p: Point, angle: number, radius: number, y = .06): Vertex =>
  ({ x: p.x + Math.cos(angle) * radius, y, z: p.z + Math.sin(angle) * radius })
export const up = (p: Point, y: number): Vertex => ({ x: p.x, y, z: p.z })
export function between(a: Vertex, b: Vertex, t: number): Vertex {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
}

// Two streams keep the number of draw calls fixed across loot, tells, sparks and magic.
// Position and RGBA share an upload range, including the hard edges of the warning lanes.
export class Ink {
  private readonly buffer: T.InterleavedBuffer
  private readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  private readonly palette = new Map<number, T.Color>()
  private count = 0

  constructor(scene: T.Scene, additive: boolean, capacity: number) {
    const geometry = new T.BufferGeometry()
    this.buffer = new T.InterleavedBuffer(new Float32Array(capacity * 7), 7)
    this.buffer.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('position', new T.InterleavedBufferAttribute(this.buffer, 3, 0))
    geometry.setAttribute('color', new T.InterleavedBufferAttribute(this.buffer, 4, 3))
    geometry.setDrawRange(0, 0)
    const material = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false,
      toneMapped: false, fog: false, blending: additive ? T.AdditiveBlending : T.NormalBlending
    })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = additive ? 'Blackpine light' : 'Blackpine marks'
    this.mesh.renderOrder = additive ? 9 : 8
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }

  private vertex(v: Vertex, rgb: T.Color, opacity: number) {
    const data = this.buffer.array
    const i = this.count++ * 7
    data[i] = v.x
    data[i + 1] = v.y
    data[i + 2] = v.z
    data[i + 3] = rgb.r
    data[i + 4] = rgb.g
    data[i + 5] = rgb.b
    data[i + 6] = clamp(opacity)
  }

  triangle(a: Vertex, b: Vertex, c: Vertex, color: number, alpha: number, beta = alpha, gamma = alpha) {
    if (this.count + 3 > this.buffer.count || Math.max(alpha, beta, gamma) <= 0) return
    let rgb = this.palette.get(color)
    if (!rgb) this.palette.set(color, rgb = new T.Color(color))
    this.vertex(a, rgb, alpha)
    this.vertex(b, rgb, beta)
    this.vertex(c, rgb, gamma)
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number, alpha: number, end = alpha) {
    this.triangle(a, b, c, color, alpha, alpha, end)
    this.triangle(c, d, a, color, end, end, alpha)
  }

  // Project the ribbon's cross-section perpendicular to the stroke in the
  // trial's orthographic camera. Mostly vertical lightning still has a width.
  stroke(a: Vertex, b: Vertex, width: number, color: number, alpha: number, tail = alpha) {
    const dx = b.x - a.x
    const dy = (b.y - a.y) * .6691 - (b.z - a.z) * .7431
    const length = Math.hypot(dx, dy)
    if (length < .0001) return
    const h = .5 * width / length
    const side = (v: Vertex, k: number): Vertex =>
      ({ x: v.x + dy*k, y: v.y - dx*k*.6691, z: v.z + dx*k*.7431 })
    this.quad(side(a, h), side(a, -h), side(b, -h), side(b, h), color, alpha, tail)
  }

  arc(p: Point, radius: number, width: number, color: number, alpha: number,
      start = 0, span = tau, y = .055, innerAlpha = alpha) {
    if (radius <= 0 || width <= 0 || alpha <= 0) return
    const inner = Math.max(0, radius - width)
    const count = Math.max(3, Math.ceil(Math.abs(span) * Math.min(18, 4 + radius * 1.8)))
    let a = at(p, start, radius, y)
    let b = at(p, start, inner, y)
    for (let j = 1; j <= count; j++) {
      const angle = start + span * j / count
      const c = at(p, angle, radius, y)
      const d = at(p, angle, inner, y)
      if (inner > 0) this.quad(a, c, d, b, color, alpha, innerAlpha)
      else this.triangle(a, c, d, color, alpha, alpha, innerAlpha)
      a = c
      b = d
    }
  }

  // Either a footprint on the receiver or a soft light facing the camera.
  spot(center: Vertex, radius: number, color: number, alpha: number, flat = false) {
    const point = (a: number): Vertex => {
      const d = radius * Math.sin(a)
      return {x: center.x + radius*Math.cos(a), y: center.y + (flat ? 0 : .6691*d),
        z: center.z + (flat ? .84*d : -.7431*d)}
    }
    let last = point(0)
    for (let i = 1; i <= 12; i++) {
      const next = point(i*tau / 12)
      this.triangle(last, next, center, color, 0, 0, alpha)
      last = next
    }
  }

  crystal(p: Vertex, radius: number, height: number, color: number, alpha: number, angle: number) {
    const tip = at(p, angle, radius * .6, p.y + height)
    const bottom = up(p, p.y - height * .65)
    let a = at(p, angle, radius, p.y)
    for (let j = 1; j <= 5; j++) {
      const b = at(p, angle + tau*j/5, radius, p.y)
      const factor = j % 2 ? .92 : .46
      this.triangle(a, b, tip, color, alpha*factor, alpha*factor, alpha)
      this.triangle(b, a, bottom, color, alpha*factor, alpha*factor, alpha*.13)
      a = b
    }
  }

  flush() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.setDrawRange(0, this.count)
    if (this.count > 0) {
      this.buffer.clearUpdateRanges()
      this.buffer.addUpdateRange(0, this.count * this.buffer.stride)
      this.buffer.needsUpdate = true
    }
    this.count = 0
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
