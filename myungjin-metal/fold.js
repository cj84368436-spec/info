// The same profiles are available as static renders without WebGL.
import * as THREE from './assets/vendor/three.module.min.js'

const profiles = [
  [[-2.15,-1.5],[-1.35,1.58],[0,-.33],[1.35,1.58],[2.15,-1.5]],
  [[-1.9,1.2],[-1.9,-1.46],[1.9,-1.46],[1.9,1.2]],
  [[-2.2,1.45],[-.4,1.45],[-.4,.05],[1,.05],[1,-1.46],[2.25,-1.46]]
]

// Round the neutral axis before offsetting both faces, keeping thickness through each bend.
function plate(points) {
  const line = new THREE.Path()
  line.moveTo(...points[0])
  for (let i=1; i<points.length-1; i++) {
    const corner = new THREE.Vector2(...points[i])
    const offset = j => new THREE.Vector2(...points[j]).sub(corner).setLength(.31).add(corner)
    const a = offset(i-1), b = offset(i+1)
    line.lineTo(a.x,a.y)
    line.quadraticCurveTo(corner.x,corner.y,b.x,b.y)
  }
  line.lineTo(...points.at(-1))
  const edge = line.getPoints(18)
  const face = sign => edge.map((p,i) => {
    const tangent = edge[Math.min(i+1,edge.length-1)].clone().sub(edge[Math.max(i-1,0)]).normalize()
    return p.clone().addScaledVector(new THREE.Vector2(-tangent.y,tangent.x),sign*.064)
  })
  const outline = new THREE.Shape([...face(1),...face(-1).reverse()])
  const geometry = new THREE.ExtrudeGeometry(outline,{
    depth:2.64,bevelSize:.012,bevelThickness:.012,bevelSegments:4
  })
  return geometry.translate(0,0,-1.32)
}

function mount(host) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2',{alpha:true,antialias:true})
  if (!context) return
  const renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true})
  const camera = new THREE.PerspectiveCamera(25,1,.1,50)
  camera.position.set(5,4.95,11)
  camera.lookAt(0,0,0)
  const scene = new THREE.Scene()
  const light = {value:0}
  // A strip-lit studio reflected in brushed steel. Evaluate only when the view changes.
  const steel = new THREE.ShaderMaterial({
    uniforms:{sweep:light},
    vertexShader:`
      varying vec3 pos, n, local;
      void main(){
        local = position;
        pos = (modelMatrix * vec4(position,1.)).xyz;
        n = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 pos, n, local;
      uniform float sweep;
      float noise(vec2 uv){
        vec3 q = fract(vec3(uv.xyx)*vec3(.1031,.103,.0973));
        q += dot(q, q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec3 N=normalize(n);
        vec3 V=normalize(cameraPosition-pos);
        vec3 R=reflect(-V,N);
        float x=dot(R,normalize(vec3(.32,.88,.38))) + sweep*.23;
        float value=.10 + .62*smoothstep(-.62,-.14,x) - .6*smoothstep(-.08,.23,x)
                        + .84*smoothstep(.21,.55,x) - .64*smoothstep(.64,.88,x);
        value+=.21*pow(1.-abs(dot(V,N)),3.);
        float cut=smoothstep(.91,.99,abs(N.z));
        value=mix(value,.61+.26*sin(pos.x*1.6+pos.y+sweep*3.),cut);
        float brush=noise(vec2(dot(local.xy,vec2(5.,3.)),local.z*880.))-.5;
        float grit=noise(gl_FragCoord.xy)-.5;
        value+=.068*brush+.046*grit;
        gl_FragColor=vec4(vec3(.96,.984,1.)*value,1.);
      }`
  })
  const shapes = profiles.map(plate)
  const buttons = [...document.querySelectorAll('.profiles button')]
  const model = new THREE.Mesh(shapes[buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')],steel)
  scene.add(model)
  canvas.setAttribute('aria-hidden','true')
  host.append(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let x=0,y=0,frame=0,visible=true
  function draw() {
    frame=0
    if (!visible) return
    const dx = x*.28-model.rotation.y, dy = y*.17-model.rotation.x
    const blend = reduced.matches ? 1 : .15
    model.rotation.y += dx*blend
    model.rotation.x += dy*blend
    light.value = model.rotation.y*3 + model.rotation.x
    renderer.render(scene,camera)
    if (Math.abs(dx)+Math.abs(dy)>.001) invalidate()
  }
  function invalidate(){ if (!frame && visible) frame=requestAnimationFrame(draw) }
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,1600/w))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    cancelAnimationFrame(frame)
    draw()
    host.classList.add('live')
  }
  resize()
  new ResizeObserver(resize).observe(host)
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting
    if(visible) invalidate()
  }).observe(host)
  canvas.addEventListener('webglcontextlost',()=>host.classList.remove('live'))
  canvas.addEventListener('webglcontextrestored',resize)
  function steer(event){
    if (reduced.matches) return
    const rect=host.getBoundingClientRect()
    x=(event.clientX-rect.left)/rect.width*2-1
    y=(event.clientY-rect.top)/rect.height*2-1
    invalidate()
  }
  function reset(){ x=y=0;invalidate() }
  host.addEventListener('pointerdown',steer)
  host.addEventListener('pointermove',steer)
  host.addEventListener('pointerleave',reset)
  host.addEventListener('pointercancel',reset)
  reduced.addEventListener('change',reset)
  buttons.forEach((button,i)=>button.addEventListener('click',()=>{
    model.geometry=shapes[i]
    if(!reduced.matches) model.rotation.y=.22
    invalidate()
  }))
}
mount(document.querySelector('.object'))
