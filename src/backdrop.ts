import * as T from 'three'
// An orthographic camera translates every static vertex by the same screen-space
// offset. Reuse its colour AND depth on software WebGL, keeping real occlusion
// for moving 3D characters and particle effects. GPU devices render the full scene.
export class Backdrop {
 private camera=new T.OrthographicCamera()
 private quadScene=new T.Scene()
 private blitCamera=new T.OrthographicCamera(-1,1,1,-1,.1,10)
 private target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),colorSpace:T.SRGBColorSpace})
 private initialized=false
 private reference=new T.Vector3()
 private ratio=new T.Vector2()
 private blit=new T.ShaderMaterial({
  uniforms:{colorBuffer:{value:this.target.texture},depthBuffer:{value:this.target.depthTexture},offset:{value:new T.Vector3()},ratio:{value:this.ratio}},
  vertexShader:`varying vec2 v; uniform vec3 offset; uniform vec2 ratio;
   void main(){v=.5+(uv-.5-offset.xy)/ratio;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 v; uniform sampler2D colorBuffer,depthBuffer; uniform vec3 offset;
   void main(){gl_FragDepth=clamp(texture2D(depthBuffer,v).r+offset.z,0.,1.);
    gl_FragColor=texture2D(colorBuffer,v);
    #include <colorspace_fragment>
   }`
 })
 constructor(){
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),this.blit)
  quad.frustumCulled=false;this.quadScene.add(quad)
 }
 invalidate(){this.initialized=false}
 draw(renderer:T.WebGLRenderer,scene:T.Scene,scenery:T.Group,live:T.Group,cam:T.OrthographicCamera,quality:boolean){
  const w=cam.right*2,h=cam.top*2
  const delta=new T.Vector3().project(cam).sub(this.reference).multiplyScalar(.5)
  if(!this.initialized||Math.abs(delta.x)>(this.ratio.x-1)*.5||Math.abs(delta.y)>(this.ratio.y-1)*.5){
   this.initialized=true
   this.reference.set(0,0,0).project(cam)
   delta.set(0,0,0)
   this.ratio.set(1+Math.min(1.3,11/w),1+Math.min(1.3,13/h))
   this.camera.copy(cam)
   this.camera.right=this.ratio.x*w*.5;this.camera.left=-this.camera.right
   this.camera.top=this.ratio.y*h*.5;this.camera.bottom=-this.camera.top
   this.camera.updateProjectionMatrix()
   const density=quality?Math.min(49,renderer.domElement.height/h):20
   this.target.setSize(Math.ceil(w*density*this.ratio.x),Math.ceil(h*density*this.ratio.y))
   const hide=scene.children.filter(m=>m.visible&&m!==scenery&&!(m instanceof T.Light))
   for(const m of hide)m.visible=false
   live.visible=false
   renderer.shadowMap.needsUpdate=true
   renderer.setRenderTarget(this.target)
   renderer.render(scene,this.camera)
   renderer.setRenderTarget(null)
   for(const m of hide)m.visible=true
   live.visible=true
  }
  this.blit.uniforms.offset.value.copy(delta)
  renderer.render(this.quadScene,this.blitCamera)
  const bg=scene.background
  scene.background=null;renderer.autoClear=false
  const groups=scenery.children.filter(m=>m!==live&&!(m instanceof T.Light)&&m.visible)
  for(const group of groups)group.visible=false
  renderer.render(scene,cam)
  for(const group of groups)group.visible=true
  renderer.autoClear=true;scene.background=bg
 }
}
