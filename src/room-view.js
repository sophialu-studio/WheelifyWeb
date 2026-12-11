import {createWheelchairModel} from './wheelchair-model.js';
import {SHARED_DURATION,sharedDuration,sharedEase} from './shared-motion.js';
import * as THREE from 'three';
import {createRoomGuide} from './room-guide.js';
import {GLTFLoader} from '../public/vendor/GLTFLoader.js';
import {refineRoomSurfaces} from './room-surfaces.js';
import {createRoomDepth} from './room-depth.js';
import {RoomEnvironment} from '../public/vendor/RoomEnvironment.js';
import {createSimulation,run,collides,footprint,normalizeFurnitureTransforms,transformedObstacles,furnitureTransformMatrix,pointInObstacle} from './simulation.js';
export async function createRoomView(canvas,spec){
 let firstFrameDone;const firstFrame=new Promise(resolve=>{firstFrameDone=resolve;});
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0,0);renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=THREE.VSMShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,1,.1,80);camera.position.set(.2,4.7,6.6);camera.lookAt(0,0,0);
 const hemi=new THREE.HemisphereLight(0xe9f1f7,0xcbb69d,.48);scene.add(hemi);const light=new THREE.DirectionalLight(0xfff7e9,2.7);light.position.set(-1.5,8,6);light.castShadow=true;light.shadow.mapSize.set(2048,2048);light.shadow.camera.left=-3.2;light.shadow.camera.right=3.2;light.shadow.camera.top=3.2;light.shadow.camera.bottom=-3.2;light.shadow.camera.near=.5;light.shadow.camera.far=20;light.shadow.normalBias=.004;light.shadow.bias=-.0001;light.shadow.intensity=.65;light.shadow.radius=12;light.shadow.blurSamples=12;scene.add(light);
 const environmentScene=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer),environmentTarget=pmrem.fromScene(environmentScene,.025);scene.environment=environmentTarget.texture;scene.environmentIntensity=.35;environmentScene.dispose();pmrem.dispose();
 // R11 uses glTF +Z = plan depth. No reflection; overlays and furniture now
 // share the same handedness. Clean PBR receivers contain no baked bed shadow.
 const depth=createRoomDepth(renderer,scene,camera);
 const root=new THREE.Group();scene.add(root);const model=(await new GLTFLoader().loadAsync('model/r11/wheelify-room-r11.glb?v=88017046ea55')).scene;model.scale.z=1;model.position.set(-spec.width/2,0,-spec.depth/2);root.add(model);
 const walls=[],furniture=[];model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material=o.material.clone();if(o.material.isMeshBasicMaterial){o.material.toneMapped=!!o.geometry.attributes.color;if(o.material.map){o.material.map.minFilter=THREE.LinearFilter;o.material.map.generateMipmaps=false;o.material.map.needsUpdate=true;}}o.userData.baseOpacity=o.material.opacity;o.userData.baseTransparent=o.material.transparent;if(o.name.startsWith('Architectural')||o.name.startsWith('Wall_')||o.name.startsWith('Door')||o.name.startsWith('Window')){o.material.transparent=true;walls.push(o);}else if(o.name!=='Floor')furniture.push(o);}});

 // Soft local occlusion complements live directional shadows. These transparent
 // receivers follow furniture coordinates and contain no frozen bed silhouette.
 const contactLayer=new THREE.Group();model.add(contactLayer);
 const contactCanvas=document.createElement('canvas');contactCanvas.width=contactCanvas.height=256;
 const context=contactCanvas.getContext('2d');context.filter='blur(10px)';context.fillStyle='#4f3524';context.fillRect(38,38,180,180);
 const contactTexture=new THREE.CanvasTexture(contactCanvas);contactTexture.colorSpace=THREE.SRGBColorSpace;
 for(const o of spec.obstacles){const material=new THREE.MeshBasicMaterial({map:contactTexture,transparent:true,opacity:.19,depthWrite:false});const shadow=new THREE.Mesh(new THREE.PlaneGeometry(o.w+.3,o.d+.3),material);shadow.name=o.id+'-contact';shadow.rotation.x=-Math.PI/2;shadow.position.set(o.x,.009,o.z);shadow.userData.baseOpacity=.19;shadow.userData.baseTransparent=true;contactLayer.add(shadow);}
 // A soft projected daylight opening adds broad highlights rather than tinting
 // every surface uniformly. It is an actual light: furniture occludes it and
 // moved geometry receives it in its new position.
 const sunCanvas=document.createElement('canvas');sunCanvas.width=sunCanvas.height=512;
 const sunCtx=sunCanvas.getContext('2d');sunCtx.fillStyle='#000';sunCtx.fillRect(0,0,512,512);
 sunCtx.filter='blur(25px)';
 for(const [x,y,rx,ry,angle] of [[170,160,70,150,-.45],[335,340,70,170,-.45]]){
  sunCtx.save();sunCtx.translate(x,y);sunCtx.rotate(angle);const g=sunCtx.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(.65,'#ddd');g.addColorStop(1,'#000');sunCtx.scale(rx,ry);sunCtx.fillStyle=g;sunCtx.beginPath();sunCtx.arc(0,0,1,0,Math.PI*2);sunCtx.fill();sunCtx.restore();
 }
 const sunTexture=new THREE.CanvasTexture(sunCanvas);sunTexture.colorSpace=THREE.SRGBColorSpace;
 const sunlight=new THREE.SpotLight(0xffe0b8,40,18,.50,.7,1);sunlight.position.set(-2.5,6,4);sunlight.target.position.set(0,0,0);sunlight.map=sunTexture;sunlight.castShadow=true;sunlight.shadow.mapSize.set(2048,2048);sunlight.shadow.camera.near=.5;sunlight.shadow.camera.far=18;sunlight.shadow.bias=-.0001;sunlight.shadow.normalBias=.004;sunlight.shadow.radius=8;scene.add(sunlight,sunlight.target);
 const lampMeshes=[];model.traverse(o=>{if(o.isMesh&&o.material.name.includes('opal'))lampMeshes.push(o);});
 for(const shade of lampMeshes){shade.material.emissiveIntensity=.45;shade.material.roughness=.3;shade.material.color.set('#fff2d5');const pool=new THREE.PointLight(0xffc68b,.65,1.1,2);pool.position.copy(shade.position);pool.position.y-=.02;shade.parent.add(pool);}
 model.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(m.name.includes('limestone'))m.color.set('#c5a98a');if(m.name.includes('plaster'))m.color.set('#dbc5aa');if(m.name.includes('oak'))m.color.setRGB(1,.91,.83);});
 const disposeSurfaces=await refineRoomSurfaces(model,renderer);
 const collisionCenter=new THREE.Vector3(1.30-spec.width/2,.35,3.18-spec.depth/2);
 const metricFade={value:0},metricFadeCenter={value:new THREE.Vector2(collisionCenter.x,collisionCenter.z)};
 model.traverse(o=>{if(!o.isMesh)return;const m=o.material,previous=m.onBeforeCompile;
  o.userData.baseDepthWrite=m.depthWrite;
  m.onBeforeCompile=(shader,renderer)=>{previous?.call(m,shader,renderer);shader.uniforms.uMetricFade=metricFade;shader.uniforms.uMetricCenter=metricFadeCenter;
   shader.vertexShader='varying vec2 vMetricXZ;varying float vMetricY;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvMetricXZ=(modelMatrix*vec4(transformed,1.0)).xz;vMetricY=(modelMatrix*vec4(transformed,1.0)).y;');
   shader.fragmentShader='varying vec2 vMetricXZ;varying float vMetricY;uniform float uMetricFade;uniform vec2 uMetricCenter;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a *= mix(1.0,(1.0-smoothstep(0.75,1.45,distance(vMetricXZ,uMetricCenter)))*(1.0-smoothstep(1.05,1.40,vMetricY)),uMetricFade);\n#include <opaque_fragment>');
  };m.customProgramCacheKey=()=> 'wheelify-metric-radial-height-v2';m.needsUpdate=true;
 });
 // Cache geometry-local corners once; their world transforms still follow
 // furniture edits. Project these bounds to expose room pixels outside the
 // layout viewport instead of cutting them off along a rectangular white edge.
 const framingMeshes=[];
 model.traverse(o=>{if(o.isMesh&&o.geometry?.attributes.position&&o.userData.baseOpacity!==undefined&&o.userData.baseOpacity>=.5){
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();const b=o.geometry.boundingBox;
  const corners=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z])corners.push(new THREE.Vector3(x,y,z));
  framingMeshes.push({object:o,corners});
 }});
 const framingPoint=new THREE.Vector3();let renderViewport=null,projectedRoomBounds=null;
 const overlay=new THREE.Group();overlay.position.set(-spec.width/2,.035,-spec.depth/2);root.add(overlay);
 model.updateWorldMatrix(true,true);let floorSurfaceY=0;
 model.traverse(o=>{if(o.isMesh&&/^(Floor|Limestone tile)(\.|$)/.test(o.name)){const box=new THREE.Box3().setFromObject(o);if(Number.isFinite(box.max.y))floorSurfaceY=Math.max(floorSurfaceY,box.max.y);}});
 const floorOverlayWorldY=Math.max(.045,floorSurfaceY+.012),floorOverlayY=floorOverlayWorldY-overlay.position.y;
 const guide=createRoomGuide(spec);overlay.add(guide.group);guide.setOpacity(0);let guideListener=null,guideAlpha=0;
 const grid=new THREE.Group();const gridMat=new THREE.LineBasicMaterial({color:0x245343,transparent:true,opacity:.075});for(let x=0;x<=spec.width;x+=.2){grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x,0,0),new THREE.Vector3(x,0,spec.depth)]),gridMat));}for(let z=0;z<=spec.depth;z+=.2){grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0,z),new THREE.Vector3(spec.width,0,z)]),gridMat));}overlay.add(grid);grid.visible=false;
 const paths=new THREE.Group(),targets=new THREE.Group(),metricLayer=new THREE.Group(),coverage=new THREE.Group(),freeFloor=new THREE.Group();overlay.add(freeFloor,coverage,paths,targets,metricLayer);metricLayer.visible=false;freeFloor.visible=false;
 const introRun=createSimulation({...spec,seed:75});run(introRun,250);
 const travel=segment=>segment.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-segment[i-1].x,p.z-segment[i-1].z):sum,0);
 // Retain a continuous sampled excerpt for the movement-efficiency metric only.
 const introSegment=[...introRun.segments].filter(a=>a.reduce((n,p)=>n+p.z,0)/a.length>2.6).sort((a,b)=>travel(b)-travel(a))[0]||[];
 const bounds=new THREE.Group();overlay.add(bounds);bounds.visible=false;
 let geometryReveal=null,geometryComplete=false,geometryProgress=0;
 for(const o of spec.obstacles){const x0=o.x-o.w/2,x1=o.x+o.w/2,z0=o.z-o.d/2,z1=o.z+o.d/2;const loop=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>new THREE.Vector3(x,.045,z))),new THREE.LineBasicMaterial({color:0x267c65,depthTest:false,transparent:true,opacity:.8}));loop.name=o.id;loop.renderOrder=3;bounds.add(loop);}

 const wheelchair=createWheelchairModel();overlay.add(wheelchair);wheelchair.visible=false;
 const seatMat=wheelchair.getObjectByName('upholstery')?.material||wheelchair.children.find(o=>o.isMesh&&o.material.opacity===1).material;
 const center=new THREE.Vector3(0,.65,0),cameraTarget=new THREE.Vector3(.2,4.7,6.6);
 const cameraLook=center.clone(),metricGoal=new THREE.Vector3(),metricLook=new THREE.Vector3();
 let metricFocus=null,metricMotion=null,metricWeights={collision:0,coverage:0,rotation:0};
 // Camera direction and distance are independent: swap the display/run roles
 // without changing the existing per-mode radius or viewport choreography.
 const originalDisplayDirection=new THREE.Vector3(.2,4.7,6.6).sub(center).normalize();
 const originalWalkOffset=new THREE.Vector3(1.35,5.05,8.05).sub(center);
 const displayAngles=new THREE.Spherical().setFromVector3(originalDisplayDirection);
 const lowAngles=new THREE.Spherical().setFromVector3(originalWalkOffset.clone().normalize());
 const displayYawOffset=lowAngles.theta-displayAngles.theta,displayPolarOffset=lowAngles.phi-displayAngles.phi;
 const runRadius=originalWalkOffset.length()*.86,cameraAngles=new THREE.Spherical();
 let mode='home',representation='model',reduced=false,pointer={x:0,y:0},viewTilt=null,walkView=false;
 let pointerEnabled=false,pointerYaw=0,pointerPitch=0;const pointerDevice=matchMedia('(hover: hover) and (pointer: fine)'),orbit=new THREE.Spherical(),viewPosition=new THREE.Vector3();
 let active=!document.hidden,disposed=false,frame=null,transition=null,flat=0,desiredFlat=0,hasPose=false,hiddenAt=null,lastRender=0;
 const frameElement=document.querySelector('.room-frame');let viewport=null,viewportGoal=null,viewportMotion=null;
 const footprintSolids=new THREE.Group();overlay.add(footprintSolids);footprintSolids.visible=false;
 for(const o of spec.obstacles){const mesh=new THREE.Mesh(new THREE.BoxGeometry(o.w,.035,o.d),new THREE.MeshBasicMaterial({color:0x669680,transparent:true,opacity:.8}));mesh.position.set(o.x,.055,o.z);mesh.name=o.id;footprintSolids.add(mesh);}
 const planFloor=new THREE.Mesh(new THREE.PlaneGeometry(spec.width,spec.depth),new THREE.MeshBasicMaterial({color:0xdce9da,transparent:true,opacity:0,side:THREE.DoubleSide}));planFloor.rotation.x=-Math.PI/2;planFloor.position.set(spec.width/2,-.01,spec.depth/2);overlay.add(planFloor);
 let furnitureTransforms=normalizeFurnitureTransforms(spec),lastCoveragePoses=[];
 const furnitureBindings=new Map(),selectionTint=new THREE.Color('#78bd99'),contactTint=new THREE.Color('#83bc99');
 const floorQuaternion=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.PI/2);
 for(const o of spec.obstacles){
  const object=model.getObjectByName(o.id),colors=new Map();
  if(object){object.updateMatrix();object.traverse(child=>{if(child.isMesh)for(const m of Array.isArray(child.material)?child.material:[child.material])if(m.color&&!colors.has(m))colors.set(m,m.color.clone());});}
  furnitureBindings.set(o.id,{spec:o,object,baseMatrix:object?.matrix.clone(),colors});
 }
 let abstraction=0,abstractionGoal=0,furnitureShift=0,furnitureMotion=null;
 const chairMaterials=new Map();
 wheelchair.traverse(o=>{if(o.isMesh)chairMaterials.set(o.material,{opacity:o.material.opacity,transparent:o.material.transparent,depthWrite:o.material.depthWrite});});
 function opacity(value){for(const [material,base] of chairMaterials){
  material.opacity=base.opacity*value;
  // Solid upholstery/frame stay in the opaque pass during ordinary movement.
  // Only relocation fades temporarily opt them into transparency.
  const transparent=base.transparent||value<1;
  if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true;}
  material.depthWrite=value<1?false:base.depthWrite;
 }}
 function invalidate(){if(!disposed&&active&&frame===null){lastRender=0;frame=requestAnimationFrame(render);}}
 function readFrame(animate=true){const r=frameElement.getBoundingClientRect();const next={x:r.left,y:r.top,w:r.width,h:r.height};const changed=!viewportGoal||Object.keys(next).some(k=>Math.abs(next[k]-viewportGoal[k])>.1);viewportGoal=next;if(!viewport||!animate||reduced){viewport={...next};viewportMotion=null;}else if(changed)viewportMotion={from:{...viewport},start:document.timeline.currentTime??performance.now()};depth.resize(Math.min(innerWidth,Math.max(viewport.w,next.w)*1.6),Math.min(innerHeight,Math.max(viewport.h,next.h)*1.8));}
 function resize(){
  if(!innerWidth||!innerHeight)return;
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight,false);camera.fov=innerWidth<=850?30:25;readFrame(false);invalidate();
 }
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);resize();
 function clearGroup(group){while(group.children.length){const c=group.children[0];group.remove(c);c.geometry?.dispose();c.material?.dispose();}}
 function applyFurnitureTransforms(next){
  let physicalChanged=false,shadowChanged=false,changed=false;
  for(const [id,binding] of furnitureBindings){
   const t=next[id],previous=furnitureTransforms[id];
   if(['dx','dz','angle','lift','selected'].every(key=>t[key]===previous[key]))continue;
   changed=true;
   const moved=['dx','dz','angle'].some(key=>t[key]!==previous[key]);
   physicalChanged=physicalChanged||moved;shadowChanged=shadowChanged||moved||t.lift!==previous.lift;
   const o=binding.spec,[a,b,c,d,e,f]=furnitureTransformMatrix(o,t),angle=t.angle*Math.PI/180;
   if(binding.object){
    // T(centre + delta) R(-angle about Y) T(-centre) * original group matrix.
    // Children include the table lamp meshes and their runtime point light.
    const matrix=new THREE.Matrix4().set(a,0,c,e,0,1,0,t.lift,b,0,d,f,0,0,0,1).multiply(binding.baseMatrix);
    matrix.decompose(binding.object.position,binding.object.quaternion,binding.object.scale);
    binding.object.updateMatrix();
    for(const [material,color] of binding.colors)material.color.copy(color).lerp(selectionTint,t.selected*.12);
   }
   const contact=contactLayer.getObjectByName(id+'-contact');
   if(contact){
    contact.position.set(o.x+t.dx,.009,o.z+t.dz);
    contact.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-angle).multiply(floorQuaternion);
    const spread=1+Math.min(t.lift,.5)*.35;contact.scale.set(spread,spread,1);
    contact.material.color.set('#ffffff').lerp(contactTint,t.selected*.65);
    contact.userData.baseOpacity=.19/(1+t.lift*2);contact.material.opacity=contact.userData.baseOpacity;
   }
   const outline=bounds.getObjectByName(id);
   if(outline){outline.position.set(e,0,f);outline.rotation.y=-angle;}
   const solid=footprintSolids.getObjectByName(id);
   if(solid){solid.position.set(o.x+t.dx,.055,o.z+t.dz);solid.rotation.y=-angle;solid.material.color.set('#669680').lerp(selectionTint,t.selected*.25);}
  }
  furnitureTransforms=next;furnitureShift=-(next['central-block']?.dz??0);
  if(shadowChanged)renderer.shadowMap.needsUpdate=true;
  if(physicalChanged&&lastCoveragePoses.length)setCoverage(lastCoveragePoses,false);
  if(physicalChanged&&freeFloor.children.length)buildFreeFloor();
  return changed;
 }
 function setFurnitureTransforms(transforms={}){
  if(disposed)return;
  const next=normalizeFurnitureTransforms(spec,transforms);
  furnitureMotion=null;if(applyFurnitureTransforms(next))invalidate();
 }
 function applyFurnitureShift(value){
  if(!Number.isFinite(value))throw new TypeError('Furniture shift must be finite metres.');
  applyFurnitureTransforms(normalizeFurnitureTransforms(spec,{...furnitureTransforms,'central-block':{...furnitureTransforms['central-block'],dz:-value}}));
 }
 function finishFurnitureReturn(){if(furnitureMotion){applyFurnitureShift(furnitureMotion.to);furnitureMotion=null;}}
 function setTrace(segments){
  finishFurnitureReturn();clearGroup(paths);
  for(const segment of segments.slice(-55)){
   if(segment.length<2)continue;
   // Flat ribbons keep exact sampled edges legible; never smooth corners or
   // connect independent starts. WebGL native line width is device-dependent.
   const vertices=[];
   for(let i=1;i<segment.length;i++){const a=segment[i-1],b=segment[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<1e-8)continue;
    const nx=-dz/length*.007,nz=dx/length*.007;
    const p=[a.x+nx,.014,a.z+nz],q=[a.x-nx,.014,a.z-nz],r=[b.x+nx,.014,b.z+nz],s=[b.x-nx,.014,b.z-nz];vertices.push(...p,...q,...r,...q,...s,...r);
   }
   if(vertices.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));paths.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x00875a,transparent:true,opacity:.8,side:THREE.DoubleSide})));}
  }
  invalidate();
 }
 function pose(p){wheelchair.position.set(p.x,.055,p.z);wheelchair.rotation.y=-p.heading*Math.PI/180;}
 // The shared story clock supplies the same interpolated pose to both renderers.
 // No second event clock or heading interpolation is started by this API.
 function setPose(p,alpha=1){
  transition=null;
  if(!p){hasPose=false;wheelchair.visible=false;invalidate();return;}
  if(![p.x,p.z,p.heading,alpha].every(Number.isFinite))throw new TypeError('Finite room pose and alpha required');
  hasPose=true;pose(p);opacity(Math.max(0,Math.min(1,alpha)));
  wheelchair.visible=(mode==='explore'||mode==='entrance'||metricFocus!==null)&&alpha>0;invalidate();
 }
 function getPose(){return{x:wheelchair.position.x,z:wheelchair.position.z,heading:-wheelchair.rotation.y*180/Math.PI,alpha:seatMat.opacity,visible:wheelchair.visible};}
 function buildFreeFloor(){
  clearGroup(freeFloor);const cell=.05,obstacles=transformedObstacles(spec,furnitureTransforms),vertices=[];let count=0,area=0;
  for(let z=0;z<spec.depth;z+=cell)for(let x=0;x<spec.width;x+=cell){const x1=Math.min(x+cell,spec.width),z1=Math.min(z+cell,spec.depth);
   if(obstacles.some(o=>pointInObstacle(o,(x+x1)/2,(z+z1)/2)))continue;
   vertices.push(x,floorOverlayY,z,x1,floorOverlayY,z,x1,floorOverlayY,z1,x,floorOverlayY,z,x1,floorOverlayY,z1,x,floorOverlayY,z1);count++;area+=(x1-x)*(z1-z);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  freeFloor.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0xa4d6c3,transparent:true,opacity:.48,side:THREE.DoubleSide,depthTest:true,depthWrite:false})));
  freeFloor.children[0].renderOrder=1;
  freeFloor.userData={surfaceY:floorSurfaceY,overlayY:floorOverlayWorldY,cellSize:cell,freeCellCount:count,freeArea:area,totalFloorArea:spec.width*spec.depth};
 }
 function setMetricFocus(kind=null){
  if(![null,'collision','coverage','rotation'].includes(kind))throw new RangeError('Unknown metric focus');
  if(kind===metricFocus)return;metricFocus=kind;
  if(kind==='coverage'&&!freeFloor.children.length)buildFreeFloor();
  metricMotion={start:performance.now(),fromCamera:camera.position.clone(),fromLook:cameraLook.clone(),fromWeights:{...metricWeights}};
  metricLayer.visible=mode==='understand'&&kind===null;updateMode();invalidate();
 }
 function setCoverage(poses=[],requestFrame=true){
  lastCoveragePoses=poses.map(p=>({...p}));clearGroup(coverage);
  const config={...spec,obstacles:transformedObstacles(spec,furnitureTransforms)};
  const cell=.05,cells=new Set(),nx=Math.ceil(spec.width/cell),nz=Math.ceil(spec.depth/cell);
  for(const p of poses){
   if(collides(config,p))continue;
   const corners=footprint(p),a=p.heading*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   const x0=Math.max(0,Math.floor(Math.min(...corners.map(v=>v.x))/cell)),x1=Math.min(nx-1,Math.floor(Math.max(...corners.map(v=>v.x))/cell));
   const z0=Math.max(0,Math.floor(Math.min(...corners.map(v=>v.z))/cell)),z1=Math.min(nz-1,Math.floor(Math.max(...corners.map(v=>v.z))/cell));
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const px=(x+.5)*cell,pz=(z+.5)*cell,dx=px-p.x,dz=pz-p.z;
    if(px<=spec.width&&pz<=spec.depth&&Math.abs(dx*c+dz*s)<=.475&&Math.abs(-dx*s+dz*c)<=.325&&!config.obstacles.some(o=>pointInObstacle(o,px,pz)))cells.add(z*nx+x);
   }
  }
  const vertices=[];
  for(const key of cells){const x=(key%nx)*cell,z=Math.floor(key/nx)*cell,x1=Math.min(spec.width,x+cell),z1=Math.min(spec.depth,z+cell);const y=floorOverlayY+.004;vertices.push(x,y,z,x1,y,z,x1,y,z1,x,y,z,x1,y,z1,x,y,z1);}
  if(vertices.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));coverage.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x73caa4,transparent:true,opacity:.22,side:THREE.DoubleSide,depthWrite:false})));}
  coverage.children.forEach(o=>{o.renderOrder=2;o.material.depthTest=true;});coverage.userData.cells=cells.size;if(requestFrame)invalidate();
 }

 function setEvent(event){
  if(!event)return;
  if(event.kind==='trial-start')guide.setEntrance(event.to);
  finishFurnitureReturn();hasPose=true;wheelchair.visible=mode==='explore'||mode==='entrance';opacity(1);
  if(reduced){pose(event.to);transition=null;}else transition={event,start:performance.now()};
  invalidate();
 }
 function setTargets(result){
  clearGroup(targets);
  for(const [list,success] of [[result.reached,true],[result.unreached,false]])for(const p of list){
   const mesh=new THREE.Mesh(success?new THREE.CircleGeometry(.045,16):new THREE.RingGeometry(.035,.05,20),new THREE.MeshBasicMaterial({color:success?0x00875a:0xa16053,side:THREE.DoubleSide}));
   mesh.rotation.x=-Math.PI/2;mesh.position.set(p.x,.024,p.z);targets.add(mesh);
  }
  invalidate();
 }
 function updateMode(){
  bounds.visible=mode==='capture'&&representation!=='model';abstractionGoal=mode==='capture'&&representation!=='model'?1:0;footprintSolids.visible=abstractionGoal>0||abstraction>.001;
  desiredFlat=mode==='capture'?(representation==='plan'?.92:representation==='grid'?.92:0):mode==='explore'?.38:mode==='entrance'?.58:mode==='rearrange'?.35:0;
  if(viewTilt!==null&&mode!=='home')desiredFlat=viewTilt;
  coverage.visible=mode==='explore'||mode==='entrance'||mode==='rearrange'||metricFocus==='coverage';
  grid.visible=mode==='explore'||mode==='entrance'||mode==='capture'&&representation==='grid';
  paths.visible=mode==='explore'||mode==='entrance'||mode==='rearrange';targets.visible=mode==='entrance'||mode==='rearrange';
  wheelchair.visible=(mode==='explore'||mode==='entrance'||metricFocus!==null)&&hasPose;invalidate();
 }
 function setMode(value){geometryReveal=null;geometryComplete=false;geometryProgress=0;bounds.children.forEach(o=>{o.material.depthTest=false;o.material.opacity=.8;});grid.children.forEach(o=>o.visible=true);gridMat.opacity=.075;mode=value;guide.setMode(value);readFrame();metricLayer.visible=mode==='understand';updateMode();}
 function setMetric(letter){
  clearGroup(metricLayer);
  function path(points,color=0x00875a){metricLayer.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map(([x,z])=>new THREE.Vector3(x,.03,z))),new THREE.LineBasicMaterial({color,transparent:true,opacity:.85})));}
  function ring(x,z,r=.15){const points=Array.from({length:41},(_,i)=>[x+Math.cos(i/40*Math.PI*2)*r,z+Math.sin(i/40*Math.PI*2)*r]);path(points);}
  if(letter==='d')ring(spec.entrance.x,Math.max(.4,spec.entrance.z));
  if(letter==='c'){for(let x=1;x<2.1;x+=.15)path([[x,2.65],[x,3.55]]);for(let z=2.65;z<3.6;z+=.15)path([[1,z],[2.05,z]]);}
  if(letter==='e')path(introSegment.map(p=>[p.x,p.z]));
  if(letter==='o'){path([[2.65,.85],[2.18,1.14]],0xe6783b);ring(2.15,1.14,.08);}
  if(letter==='t'){path(Array.from({length:20},(_,i)=>[2.62+Math.cos(i/19*Math.PI)*.25,.56+Math.sin(i/19*Math.PI)*.25]));}
  invalidate();
 }

 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 function move(from,to,t,heading){const k=smooth(t);pose({x:from.x+(to.x-from.x)*k,z:from.z+(to.z-from.z)*k,heading});}
 // Legacy event presentation stays opaque. Heading interpolation is an
 // illustration; collision validation remains owned by the simulation.
 function turnAt(position,fromHeading,toHeading,t){
  const delta=((toHeading-fromHeading+540)%360)-180;
  pose({...position,heading:fromHeading+delta*smooth(t)});opacity(1);
 }
 function animateEvent(event,t){
  opacity(1);
  if(event.kind==='trial-start'){pose(event.to);return;}
  if(event.kind==='restart'){
   let phase=t;
   if(event.precedingMove){
    if(t<.25){move(event.precedingMove.from,event.precedingMove.to,t/.25,event.precedingMove.from.heading);return;}
    phase=(t-.25)/.75;
   }
   pose(phase<.5?event.from:event.to);
   opacity(phase<.5?1-smooth(phase*2):smooth((phase-.5)*2));return;
  }
  const changesHeading=event.from.heading!==event.to.heading;
  if(!changesHeading){move(event.from,event.to,t,event.to.heading);return;}
  const translates=Math.hypot(event.to.x-event.from.x,event.to.z-event.from.z)>1e-8;
  if(event.motionOrder==='turn-then-move'){
   if(!translates||t<.55)turnAt(event.from,event.from.heading,event.to.heading,translates?t/.55:t);
   else move(event.from,event.to,(t-.55)/.45,event.to.heading);
  }else{
   if(translates&&t<.45)move(event.from,event.to,t/.45,event.from.heading);
   else turnAt(event.to,event.from.heading,event.to.heading,translates?(t-.45)/.55:t);
  }
 }
 function render(now){
  frame=null;if(disposed||!active)return;
  const dt=lastRender?Math.min(.25,(now-lastRender)/1000):1/60;lastRender=now;const blend=1-Math.exp(-dt*5.3);
  flat=reduced||Math.abs(desiredFlat-flat)<.001?desiredFlat:flat+(desiredFlat-flat)*blend;
  abstraction=reduced||Math.abs(abstractionGoal-abstraction)<.001?abstractionGoal:abstraction+(abstractionGoal-abstraction)*blend;
  if(viewportMotion){const t=reduced?1:Math.min(1,Math.max(0,(now-viewportMotion.start)/sharedDuration())),k=sharedEase(t);for(const key of ['x','y','w','h'])viewport[key]=viewportMotion.from[key]+(viewportGoal[key]-viewportMotion.from[key])*k;if(t===1)viewportMotion=null;}
  camera.clearViewOffset();camera.aspect=viewport.w/viewport.h;camera.updateProjectionMatrix();
  renderer.setViewport(viewport.x,innerHeight-viewport.y-viewport.h,viewport.w,viewport.h);
  cameraTarget.set(.2*(1-flat)+.001*flat,4.7+flat*4.5,6.6*(1-flat)+.001*flat);
  cameraTarget.sub(center);
  const displayRadius=cameraTarget.length()*(1+flat*.4)*1.40;
  cameraTarget.normalize();
  if(walkView){
   // The run inherits the original overhead direction, with a 14% closer
   // distance than its previous view. Keep this through teleportation.
   cameraTarget.multiplyScalar(runRadius);
  }else{
   // Lower the display orbit while retaining every mode's original tilt
   // variation and exact distance (including subtle paper-view changes).
   cameraAngles.setFromVector3(cameraTarget);
   cameraAngles.theta+=displayYawOffset;cameraAngles.phi+=displayPolarOffset;
   cameraAngles.makeSafe();cameraAngles.radius=displayRadius;
   cameraTarget.setFromSpherical(cameraAngles);
  }
  cameraTarget.add(center);
  metricGoal.copy(cameraTarget);metricLook.copy(center);
  if(metricFocus==='collision'||metricFocus==='rotation'){
   metricLook.copy(collisionCenter);metricGoal.set(.25,4,4.7).normalize().multiplyScalar(5.6).add(metricLook);
  }else if(metricFocus==='coverage'){
   const radius=Math.max(spec.depth,spec.width/camera.aspect)*.5/Math.tan(camera.fov*Math.PI/360)*1.25;
   metricLook.set(0,0,0);metricGoal.set(0,radius,.001);
  }
  if(metricMotion){
   const t=reduced?1:Math.min(1,Math.max(0,(now-metricMotion.start)/sharedDuration())),k=sharedEase(t);
   camera.position.lerpVectors(metricMotion.fromCamera,metricGoal,k);cameraLook.lerpVectors(metricMotion.fromLook,metricLook,k);
   for(const kind of ['collision','coverage','rotation'])metricWeights[kind]=metricMotion.fromWeights[kind]+((metricFocus===kind?1:0)-metricMotion.fromWeights[kind])*k;
   if(t===1)metricMotion=null;
  }else if(metricFocus){camera.position.copy(metricGoal);cameraLook.copy(metricLook);}
  else{cameraLook.copy(center);if(reduced||camera.position.distanceTo(cameraTarget)<.001)camera.position.copy(cameraTarget);else camera.position.lerp(cameraTarget,1-Math.exp(-dt*3.8));}
  if(metricFocus||metricMotion)cameraTarget.copy(metricGoal);
  metricFade.value=metricWeights.collision+metricWeights.rotation;
  freeFloor.visible=metricWeights.coverage>.001;freeFloor.children.forEach(o=>o.material.opacity=.48*metricWeights.coverage);
  coverage.children.forEach(o=>o.material.opacity=.22+.30*metricWeights.coverage);
  if(metricFocus)metricLayer.visible=false;
  const canTilt=pointerEnabled&&!reduced&&pointerDevice.matches;
  const yawGoal=canTilt?pointer.x*THREE.MathUtils.degToRad(3.5):0,pitchGoal=canTilt?pointer.y*THREE.MathUtils.degToRad(1.7):0;
  const pointerBlend=1-Math.exp(-dt*8);
  pointerYaw=reduced||Math.abs(pointerYaw-yawGoal)<.00005?yawGoal:pointerYaw+(yawGoal-pointerYaw)*pointerBlend;
  pointerPitch=reduced||Math.abs(pointerPitch-pitchGoal)<.00005?pitchGoal:pointerPitch+(pitchGoal-pointerPitch)*pointerBlend;
  // Temporarily orbit the base camera; restore it after drawing so optional
  // interaction cannot accumulate or hold up the story's settlement gate.
  viewPosition.copy(camera.position);orbit.setFromVector3(camera.position.clone().sub(cameraLook));orbit.theta+=pointerYaw;orbit.phi+=pointerPitch;orbit.makeSafe();camera.position.setFromSpherical(orbit).add(cameraLook);camera.lookAt(cameraLook);
  const ry=0,rx=0;
  root.rotation.y=reduced||Math.abs(ry-root.rotation.y)<.0001?ry:root.rotation.y+(ry-root.rotation.y)*.07;
  root.rotation.x=reduced||Math.abs(rx-root.rotation.x)<.0001?rx:root.rotation.x+(rx-root.rotation.x)*.07;
  model.traverse(o=>{if(o.isMesh){const transparent=!!(o.userData.baseTransparent||walls.includes(o)||abstraction>.001||metricFade.value>0);if(o.material.transparent!==transparent){o.material.transparent=transparent;o.material.needsUpdate=true;}o.material.depthWrite=metricFade.value>0?false:(o.userData.baseDepthWrite??true);o.material.opacity=(o.userData.baseOpacity??1)*(1-abstraction);}});
  walls.forEach(o=>{o.material.opacity=(o.userData.baseOpacity??1)*(1-abstraction);o.visible=o.material.opacity>.01;});model.scale.y=1;
  model.visible=abstraction<.999;footprintSolids.visible=abstraction>.001;footprintSolids.children.forEach(o=>o.material.opacity=.82*abstraction);planFloor.material.opacity=.65*abstraction;
  if(transition){
   const {event,start}=transition,t=Math.min(1,(now-start)/650);animateEvent(event,t);
   if(t===1){pose(event.to);opacity(1);transition=null;}
  }
  if(furnitureMotion){const t=Math.min(1,(now-furnitureMotion.start)/800);applyFurnitureShift(furnitureMotion.from+(furnitureMotion.to-furnitureMotion.from)*smooth(t));if(t===1)furnitureMotion=null;}
  guide.syncChair({x:wheelchair.position.x,z:wheelchair.position.z,heading:-wheelchair.rotation.y*180/Math.PI},wheelchair.visible);
  // Fade the footprint with pose discontinuities; never draw a travel connector.
  guide.setOpacity(guideAlpha*(mode==='explore'?seatMat.opacity:1));
  const guideAnimating=guide.tick(now,reduced);
  if(geometryReveal){const t=reduced?1:Math.min(1,(now-geometryReveal.start)/950);geometryProgress=t;grid.visible=true;grid.children.forEach((o,i)=>o.visible=t>=(i/grid.children.length)*.6);gridMat.opacity=.075*smooth(Math.min(1,t/.65));bounds.visible=true;bounds.children.forEach((o,i)=>{o.material.depthTest=true;o.material.opacity=.42*smooth(Math.max(0,Math.min(1,(t-.28-i*.035)/.4)));});geometryReveal.onProgress?.(t);if(t===1){geometryReveal=null;geometryComplete=true;}}
  if(geometryComplete)bounds.visible=true;
  // Off-axis overscan keeps every existing pixel at the same screen location.
  // It only reveals projected room edges that exceeded the layout rectangle.
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const {object,corners}of framingMeshes)for(const corner of corners){
   framingPoint.copy(corner).applyMatrix4(object.matrixWorld).project(camera);
   const x=viewport.x+(framingPoint.x+1)*viewport.w/2,y=viewport.y+(1-framingPoint.y)*viewport.h/2;
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  projectedRoomBounds={left,top,right,bottom};
  const x=Math.max(0,Math.min(viewport.x,left-12)),y=Math.max(0,Math.min(viewport.y,top-12));
  renderViewport={x,y,w:Math.max(1,Math.min(innerWidth,Math.max(viewport.x+viewport.w,right+12))-x),h:Math.max(1,Math.min(innerHeight,Math.max(viewport.y+viewport.h,bottom+12))-y)};
  camera.setViewOffset(viewport.w,viewport.h,renderViewport.x-viewport.x,renderViewport.y-viewport.y,renderViewport.w,renderViewport.h);
  depth.render(renderViewport,[overlay,contactLayer]);firstFrameDone?.();firstFrameDone=null;guideListener?.();camera.position.copy(viewPosition);camera.lookAt(cameraLook);
  const settling=!!metricMotion||!!viewportMotion||Object.keys(viewport).some(k=>Math.abs(viewport[k]-viewportGoal[k])>.15)||Math.abs(abstraction-abstractionGoal)>.001||Math.abs(flat-desiredFlat)>.0001||camera.position.distanceTo(cameraTarget)>.001||Math.abs(root.rotation.y-ry)>.0001||Math.abs(root.rotation.x-rx)>.0001;
  if(!reduced&&(transition||furnitureMotion||settling||guideAnimating||geometryReveal||Math.abs(pointerYaw-yawGoal)>.00005||Math.abs(pointerPitch-pitchGoal)>.00005))frame=requestAnimationFrame(render);
 }
 function visibility(){
  active=!document.hidden;
  if(!active){pointer={x:0,y:0};pointerYaw=pointerPitch=0;hiddenAt=performance.now();if(frame!==null){cancelAnimationFrame(frame);frame=null;}}
  else{if(metricMotion&&hiddenAt!==null)metricMotion.start+=performance.now()-hiddenAt;if(viewportMotion&&hiddenAt!==null)viewportMotion.start+=performance.now()-hiddenAt;if(geometryReveal&&hiddenAt!==null)geometryReveal.start+=performance.now()-hiddenAt;if(furnitureMotion&&hiddenAt!==null)furnitureMotion.start+=performance.now()-hiddenAt;if(transition&&hiddenAt!==null)transition.start+=performance.now()-hiddenAt;hiddenAt=null;invalidate();}
 }
 function pointerMove(e){if(!pointerEnabled||reduced||!pointerDevice.matches||e.pointerType!=='mouse'||e.buttons)return;pointer.x=THREE.MathUtils.clamp(e.clientX/innerWidth*2-1,-1,1);pointer.y=THREE.MathUtils.clamp(e.clientY/innerHeight*2-1,-1,1);invalidate();}
 function pointerLeave(){pointer={x:0,y:0};invalidate();}
 document.addEventListener('pointermove',pointerMove,{passive:true});document.addEventListener('pointerleave',pointerLeave);window.addEventListener('blur',pointerLeave);pointerDevice.addEventListener('change',pointerLeave);
 document.addEventListener('visibilitychange',visibility);
 invalidate();
 return{
  firstFrame,
  revealGeometry(onProgress){geometryComplete=false;geometryProgress=0;geometryReveal={start:performance.now(),onProgress};invalidate();},
  isDetailAnimating(){return !!geometryReveal;},
  setPointerEnabled(value){if(pointerEnabled!==value){pointerEnabled=value;pointerLeave();}},
  getRenderState(){return{...depth.getState(),pixelRatio:renderer.getPixelRatio(),pointerEnabled,walkView,metricFocus,metricWeights:{...metricWeights},cameraPosition:camera.position.toArray(),cameraTarget:cameraTarget.toArray(),geometryProgress,detailAnimating:!!geometryReveal,yaw:pointerYaw,pitch:pointerPitch,viewport:{...viewport},renderViewport:renderViewport?{...renderViewport}:null,projectedRoomBounds:projectedRoomBounds?{...projectedRoomBounds}:null,scheduled:frame!==null,memory:{...renderer.info.memory}};},
  onGuideFrame(callback){guideListener=callback;},
  setGuideOpacity(value){if(Math.abs(value-guideAlpha)>.001){guideAlpha=value;invalidate();}},
  getGuideProjection(){const points=guide.worldPoints(48);if(!points)return null;const r=renderViewport||viewport;return points.map(p=>{p.project(camera);return{x:r.x+(p.x+1)*r.w/2,y:r.y+(1-p.y)*r.h/2};});},
  isSettled(){return !metricMotion&&!viewportMotion&&!furnitureMotion&&Object.keys(viewport).every(k=>Math.abs(viewport[k]-viewportGoal[k])<1)&&Math.abs(abstraction-abstractionGoal)<.01&&Math.abs(flat-desiredFlat)<.004&&camera.position.distanceTo(cameraTarget)<.025;},
  setMetricFocus,
  getMetricState(){return{kind:metricFocus,transitioning:!!metricMotion,weights:{...metricWeights},lookAt:cameraLook.toArray(),freeFloor:{...freeFloor.userData},sampledCoverageCells:coverage.userData.cells??0};},
  projectPlanPoint(point,height=.05){const p=new THREE.Vector3(point.x-spec.width/2,height,point.z-spec.depth/2).project(camera),r=renderViewport||viewport;return{x:r.x+(p.x+1)*r.w/2,y:r.y+(1-p.y)*r.h/2};},
  setMode,setMetric,setRepresentation(value){representation=value;updateMode();},
  setReduced(value){reduced=value;if(reduced)finishFurnitureReturn();if(reduced&&transition){pose(transition.event.to);opacity(1);transition=null;}invalidate();},
  setTrace,setEvent,setTargets,setPose,getPose,setCoverage,setFurnitureTransforms,
  getFurnitureTransforms:()=>structuredClone(furnitureTransforms),
  getMaterialState(){const result=new Map();model.traverse(o=>{if(!o.isMesh||result.has(o.material.name))return;const m=o.material;result.set(m.name,{name:m.name,roughness:m.roughness,metalness:m.metalness,roughnessMap:!!m.roughnessMap,normalMap:!!m.normalMap,mapSize:m.map?.image?.width,normalColorSpace:m.normalMap?.colorSpace,roughnessColorSpace:m.roughnessMap?.colorSpace});});return [...result.values()];},
  getSurfaceState(){const result=[];model.traverse(o=>{if(o.isMesh&&o.material.name.includes('linen'))result.push({name:o.name,material:o.material.name,map:!!o.material.map,bump:!!o.material.bumpMap,bumpScale:o.material.bumpScale,normal:!!o.material.normalMap,uv:!!o.geometry.attributes.uv});});return result;},
  previewLook(options={}){if(options.sun!==undefined)sunlight.intensity=options.sun;if(options.exposure!==undefined)renderer.toneMappingExposure=options.exposure;if(options.hemi!==undefined)hemi.intensity=options.hemi;if(options.key!==undefined)light.intensity=options.key;if(options.environment!==undefined)scene.environmentIntensity=options.environment;if(options.keyColor)light.color.set(options.keyColor);if(options.keyPosition)light.position.set(...options.keyPosition);if(options.shadowRadius!==undefined)light.shadow.radius=options.shadowRadius;if(options.shadowIntensity!==undefined)light.shadow.intensity=options.shadowIntensity;if(options.shadow==='soft'){renderer.shadowMap.type=THREE.VSMShadowMap;light.shadow.radius=5;light.shadow.blurSamples=12;light.shadow.normalBias=.025;light.shadow.bias=-.0001;}model.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(options.floor&&m.name.includes('limestone'))m.color.set(options.floor);if(options.plaster&&m.name.includes('plaster'))m.color.set(options.plaster);if(options.wood&&m.name.includes('oak'))m.color.setRGB(...options.wood);});renderer.shadowMap.needsUpdate=true;invalidate();},
  getFurnitureState(id='central-block'){const object=model.getObjectByName(id);if(!object)return null;model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(object),contact=contactLayer.getObjectByName(id+'-contact');return{id,shift:furnitureShift,modelShift:object.position.z,transform:{...furnitureTransforms[id]},worldBounds:{min:box.min.toArray(),max:box.max.toArray()},contact:contact?{position:contact.position.toArray(),quaternion:contact.quaternion.toArray(),opacity:contact.userData.baseOpacity}:null,dynamicShadows:renderer.shadowMap.enabled,cleanPBR:furniture.every(o=>!o.material.isMeshBasicMaterial)};},
  setWalkView(value){const next=!!value;if(next===walkView)return;walkView=next;invalidate();},
  setViewTilt(value=null){if(value!==null&&(!Number.isFinite(value)||value<0||value>1))throw new RangeError('View tilt must be null or between 0 and 1');viewTilt=value;updateMode();},
  clear(){guide.syncChair(null,false);guide.setEntrance(null);clearGroup(paths);clearGroup(targets);clearGroup(coverage);lastCoveragePoses=[];wheelchair.visible=false;transition=null;hasPose=false;opacity(1);invalidate();},
  moveFurniture(shift,animate=false){if(!Number.isFinite(shift))throw new TypeError('Furniture shift must be finite metres.');if(animate&&!reduced&&Math.abs(shift-furnitureShift)>.0001)furnitureMotion={from:furnitureShift,to:shift,start:performance.now()};else{furnitureMotion=null;applyFurnitureShift(shift);}invalidate();},
  dispose(){disposed=true;for(const texture of wheelchair.userData.textureResources||[])texture.dispose();wheelchair.traverse(o=>{if(o.isMesh)o.geometry.dispose();});for(const material of chairMaterials.keys())material.dispose();clearGroup(coverage);clearGroup(freeFloor);guide.dispose();guideListener=null;if(frame!==null)cancelAnimationFrame(frame);resizeObserver.disconnect();document.removeEventListener('visibilitychange',visibility);document.removeEventListener('pointermove',pointerMove);document.removeEventListener('pointerleave',pointerLeave);window.removeEventListener('blur',pointerLeave);pointerDevice.removeEventListener('change',pointerLeave);sunTexture.dispose();disposeSurfaces();contactTexture.dispose();environmentTarget.dispose();depth.dispose();renderer.dispose();}
 };
}
