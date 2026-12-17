import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

// One WebGL context for every process. A fixed camera keeps before and after aligned.
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
renderer.setSize(880,500,false)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=.58
const studio=new RoomEnvironment()
const baker=new T.PMREMGenerator(renderer)
const env=baker.fromScene(studio,0.04)
baker.dispose()
studio.dispose()
const scene=new T.Scene()
scene.environment=env.texture
const camera=new T.OrthographicCamera(-4.4,4.4,2.5,-2.5,.1,100)
camera.position.set(6.5,6.5,10)
camera.lookAt(0,0,0)
function light(c,k,x,y,z){
  const l=new T.DirectionalLight(c,k)
  l.position.set(x,y,z)
  scene.add(l)
}
light(0xffedd7,2.15,1,7,3)
light(0xbadfff,3,-3,2,-5)
light(0xffffff,1.2,5,1,2)
const root=new T.Group()
scene.add(root)
function alloy(color,roughness=.31,metalness=.8){
  return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
}
const silver=alloy(0xc3d1dc,.33),steel=alloy(0x586675,.28), dark=alloy(0x292d31,.36),copper=alloy(0xe37233,.25)
// Keep the reflection band in world space as a sheet bends.
silver.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 location3D;\n'+shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nlocation3D=(modelMatrix*vec4(transformed,1.)).xyz;')
  shader.fragmentShader='varying vec3 location3D;\n'+shader.fragmentShader.replace('#include <opaque_fragment>', `
    float a=location3D.x+location3D.z*.76;
    float scratch=fract(sin(floor(location3D.z*175.+location3D.y*91.))*1234.);
    float band=.24+.49*pow(.5+.5*cos(1.82*a),3.)+.45*exp(-pow(abs(a+1.7)*4.,2.));
    outgoingLight=min(outgoingLight,vec3(2.1))*band*(.91+.16*scratch)*vec3(.81,.90,1.);
    #include <opaque_fragment>
  `)
}
const hot=new T.MeshBasicMaterial({color:0xff7522,toneMapped:false})
const white=new T.MeshBasicMaterial({color:0xfff4c4,toneMapped:false})
const unit=new T.BoxGeometry()
const edge=new T.LineBasicMaterial({color:0xe1ecff,transparent:true,opacity:.48})
const cut=new T.LineBasicMaterial({color:0xf47232,transparent:true,opacity:.95})
const wire=new T.EdgesGeometry(unit)
let temporary=[]
function local(g){temporary.push(g);return g}
function mesh(g,m,x=0,y=0,z=0,parent=root){
  const part=new T.Mesh(g,m)
  parent.add(part)
  part.position.set(x,y,z)
  return part
}
function box(w,h,d,x,y,z,m=silver,parent=root){
  const part=mesh(unit,m,x,y,z,parent)
  part.scale.set(w,h,d)
  if(m===silver||m===steel)part.add(new T.LineSegments(wire,edge))
  return part
}
function cylinder(top,bottom,h,x,y,z,m,parent=root){
  return mesh(local(new T.CylinderGeometry(top,bottom,h,48)),m,x,y,z,parent)
}
// Extrude a Y/Z section over the length of the part.
function profile(points,width,m,x=0,y=0,z=0){
  const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(-u,v)))
  const g=local(new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false}))
  g.translate(0,0,-width/2).rotateY(Math.PI/2)
  const part=mesh(g,m,x,y,z)
  part.add(new T.LineSegments(local(new T.EdgesGeometry(g)),edge))
  return part
}
function ramp(t,a,b){
  const v=T.MathUtils.clamp((t-a)/(b-a),0,1)
  return v*v*(3-2*v)
}
const width=5.45
function shear(t,tools){
  const split=ramp(t,.43,.69)
  const travel=ramp(t,.07,.46)-ramp(t,.53,.81)
  box(width,.13,1.74,0,0,-.87-.25*split)
  box(width,.13,1.74,0,-.32*split,.87+.44*split)
  if(!tools)return
  box(5.65,.27,.38,0,-.207,-.2,steel)
  const y=1.16-1.38*travel
  profile([[-.12,.65],[.12,.65],[.12,.2],[-.12,0]],5.68,steel,0,y,.13)
  box(5.68,.17,.36,0,y+.67,.13,dark)
  box(5.6,.035,.028,0,y+.215,.25,hot)
}
function bend(t,tools){
  const a=Math.PI/4*ramp(t,.25,.61)
  const reach=1.94
  const apex=-.66*Math.tan(a)
  for(const side of [-1,1]){
    const wing=box(width,.102,reach,0,apex+reach*Math.sin(a)/2,side*reach*Math.cos(a)/2)
    wing.rotation.x=-side*a
  }
  if(!tools)return
  profile([[-1,-.07],[-.66,-.07],[0,-.84],[.66,-.07],[1,-.07],[1,-1.14],[-1,-1.14]],5.6,steel)
  const tip=apex+.08+1.12*(1-ramp(t,.02,.25)+ramp(t,.64,.9))
  profile([[-.36,1.05],[.36,1.05],[.36,.46],[0,0],[-.36,.46]],5.56,steel,0,tip)
  box(5.62,.2,.82,0,tip+1.08,0,dark)
  box(5.56,.028,.03,0,tip+.52,.36,hot)
}
function laser(t,tools){
  const p=ramp(t,.08,.72),angle=p*2*Math.PI
  const drop=ramp(t,.72,.85)
  // The circular inner rim and rectangular boundary share a segmented surface.
  const vertices=[]
  const angles=Array.from({length:128},(_,i)=>i*Math.PI/64)
  for(const x of [-2.7,2.7])for(const z of [-1.69,1.69])
    angles.push((Math.atan2(z,x)+2*Math.PI)%(2*Math.PI))
  const rim=angles.sort((a,b)=>a-b).map(a=>{
    const x=Math.cos(a),z=Math.sin(a),r=Math.min(2.7/Math.abs(x),1.69/Math.abs(z))
    return [[1.04*x,.15,1.04*z],[r*x,.15,r*z],[r*x,0,r*z],[1.04*x,0,1.04*z]]
  })
  rim.forEach((pair,i)=>{
    const next=rim[(i+1)%rim.length]
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      vertices.push(...pair[j],...next[j],...pair[k],...pair[k],...next[j],...next[k])
    }
  })
  const plate=local(new T.BufferGeometry())
  plate.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  plate.computeVertexNormals()
  mesh(plate,silver)
  if(drop<1)cylinder(1.035,1.035,.15,0,.075-2*drop,0,silver)
  if(!tools)return
  if(p>0&&p<1){
    const arc=local(new T.RingGeometry(1.014,1.06,90,1,0,angle))
    arc.rotateX(-Math.PI/2)
    mesh(arc,dark,0,.155,0)
  }
  const x=1.04*Math.cos(angle),z=-1.04*Math.sin(angle)
  const h=.25+.55*(1-ramp(t,0,.08)+ramp(t,.73,.94))
  cylinder(.29,.075,.37,x,h+.185,z,copper)
  cylinder(.42,.42,.14,x,h+.43,z,dark)
  cylinder(.39,.39,.62,x,h+.8,z,steel)
  cylinder(.48,.48,.14,x,h+1.15,z,silver)
  cylinder(.43,.43,.44,x,h+1.44,z,dark)
  if(p>0&&p<1){
    cylinder(.022,.06,.13,x,.211,z,white)
    const glow=new T.PointLight(0xff5300,1.9,1.35)
    glow.position.set(x,.25,z)
    root.add(glow)
    const points=[]
    for(let i=0;i<23;i++){
      const f=(t*18+i*.618)%1, alpha=i*2.40
      for(const u of [f,f+.095])points.push(new T.Vector3(x+Math.cos(alpha)*u*.75,.16+.38*u-.34*u*u,z+Math.sin(alpha)*u*.75))
    }
    root.add(new T.LineSegments(local(new T.BufferGeometry().setFromPoints(points)),cut))
  }
}
function groove(t,tools){
  const p=ramp(t,.08,.73)
  const x=(p-.5)*width
  const section=[[-1.58,-.25],[1.58,-.25],[1.58,.08],[.2,.08],[0,-.12],[-.2,.08],[-1.58,.08]]
  if(p>0)profile(section,width*p,silver,(x-width/2)/2)
  if(p<1)box(width*(1-p),.33,3.16,(x+width/2)/2,-.085,0)
  if(!tools)return
  const y=-.12+.91*(1-ramp(t,.01,.08)+ramp(t,.74,.92))
  profile([[-.27,.67],[.27,.67],[.27,.27],[0,0],[-.27,.27]],.17,copper,x,y)
  box(.55,.86,.73,x,y+.99,0,steel)
  box(.7,.17,.86,x,y+1.45,0,dark)
}
function channel(t){
  const a=t*Math.PI/2
  box(5.7,.1,1.66,0,-.42,0)
  for(const sign of [-1,1]){
    const side=box(5.7,.1,1.03,0,-.42+.515*Math.sin(a),sign*(.83+.515*Math.cos(a)))
    side.rotation.x=-sign*a
  }
}
export function paint(index,t,tools,rotation=0){
  root.clear()
  temporary.forEach(g=>g.dispose())
  temporary=[]
  root.rotation.y=rotation
  root.position.y=tools?(index===1?-.16:-.37):0
  root.scale.setScalar(tools?.88:1)
  if(!tools && t===0){
    const dimensions=[[width,.13,3.48,0],[width,.102,3.88,0],[5.4,.15,3.38,.075],[width,.33,3.16,-.085],[5.7,.1,3.72,-.42]][index]
    box(...dimensions.slice(0,3),0,dimensions[3],0)
  }else{
    const operations=[shear,bend,laser,groove,channel]
    operations[index](t,tools)
  }
  renderer.render(scene,camera)
  return renderer.domElement
}
