import * as THREE from 'three';

// Presentation mesh only. The collision envelope and simulation stay in simulation.js.
// Local +X is forward; rear-wheel axles run along Z. Dimensions are metres.
export function createWheelchairModel() {
 const group=new THREE.Group();group.name='WheelifyWheelchair';
 group.userData.footprint={length:.95,width:.65};
 group.userData.forwardAxis='+X';
 const roughnessData=new Uint8Array(32*32*4);
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const i=(y*32+x)*4,v=226+((x*13+y*7+(x%2)*9)%17);
  roughnessData.set([v,v,v,255],i);
 }
 const textile=new THREE.DataTexture(roughnessData,32,32,THREE.RGBAFormat);
 textile.name='Wheelchair subtle upholstery roughness';
 textile.wrapS=textile.wrapT=THREE.RepeatWrapping;textile.repeat.set(3,3);
 textile.magFilter=THREE.LinearFilter;textile.minFilter=THREE.LinearMipmapLinearFilter;
 textile.generateMipmaps=true;textile.needsUpdate=true;
 const materials={
  fabric:new THREE.MeshStandardMaterial({name:'Wheelchair evergreen upholstery',color:0x326454,roughness:.96,roughnessMap:textile,metalness:0}),
  rubber:new THREE.MeshStandardMaterial({name:'Wheelchair soft graphite rubber',color:0x303c3b,roughness:.83,metalness:0}),
  frame:new THREE.MeshStandardMaterial({name:'Wheelchair satin alloy',color:0xa4b4af,roughness:.39,metalness:.78}),
  rim:new THREE.MeshStandardMaterial({name:'Wheelchair brushed push rims',color:0xc2cec9,roughness:.32,metalness:.86}),
  inset:new THREE.MeshStandardMaterial({name:'Wheelchair dark frame details',color:0x465b55,roughness:.61,metalness:.16})
 };
 // Bake rigid parts into one mesh per material: spoke detail adds no draw calls.
 const parts=new Map(Object.values(materials).map(material=>[material,[]]));
 const add=(geometry,material,position=[0,0,0],quaternion=null)=>{
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...position),quaternion||new THREE.Quaternion(),new THREE.Vector3(1,1,1));
  geometry.applyMatrix4(matrix);parts.get(material).push(geometry);
 };
 const tube=(a,b,r,material=materials.frame,segments=8)=>{
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),direction=end.clone().sub(start);
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.clone().normalize());
  add(new THREE.CylinderGeometry(r,r,direction.length(),segments,1),material,start.add(end).multiplyScalar(.5).toArray(),q);
 };
 const paddedBox=(w,h,d,r,material,position)=>{
  const geometry=new THREE.BoxGeometry(w,h,d,6,6,6),p=geometry.attributes.position,n=geometry.attributes.normal;
  const inner=new THREE.Vector3(w/2-r,h/2-r,d/2-r),v=new THREE.Vector3(),core=new THREE.Vector3(),normal=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i);core.copy(v).clamp(inner.clone().negate(),inner);
   normal.copy(v).sub(core).normalize();v.copy(core).addScaledVector(normal,r);
   p.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,normal.x,normal.y,normal.z);
  }
  add(geometry,material,position);
 };
 paddedBox(.40,.07,.43,.018,materials.fabric,[0,.32,0]);
 paddedBox(.065,.31,.41,.020,materials.fabric,[-.19,.49,0]);
 // The seat rails, diagonal braces and back posts communicate a lightweight frame.
 for(const z of [-.235,.235]){
  tube([-.20,.275,z],[.20,.275,z],.013);
  tube([-.225,.23,z],[-.225,.665,z],.012);
  tube([-.225,.665,z],[-.31,.665,z],.012);
  tube([-.27,.665,z],[-.33,.665,z],.017,materials.rubber);
  tube([-.17,.25,z],[.25,.13,z],.010);
  tube([.17,.275,z],[.28,.13,z],.012);
  tube([.28,.13,z],[.32,.08,z],.011);
  // Short arm pads leave a clear view of the upholstered seat from above.
  tube([-.12,.31,z],[-.12,.43,z],.010,materials.inset);
  tube([.13,.30,z],[.13,.43,z],.010,materials.inset);
  paddedBox(.30,.038,.045,.009,materials.rubber,[.015,.435,z]);
 }
 tube([-.12,.22,-.235],[.14,.27,.235],.009,materials.inset);
 tube([-.12,.22,.235],[.14,.27,-.235],.009,materials.inset);
 tube([-.115,.245,-.28],[-.115,.245,.28],.014,materials.frame);
 for(const sign of [-1,1]){
  const z=sign*.28,cx=-.115,cy=.245;
  add(new THREE.TorusGeometry(.225,.020,8,32),materials.rubber,[cx,cy,z]);
  add(new THREE.TorusGeometry(.205,.007,6,32),materials.frame,[cx,cy,z]);
  add(new THREE.TorusGeometry(.186,.007,6,32),materials.rim,[cx,cy,sign*.312]);
  tube([cx,cy,z-.018],[cx,cy,z+.018],.028,materials.inset,12);
  for(let i=0;i<10;i++){
   const angle=i*Math.PI*2/10;
   tube([cx,cy,z],[cx+Math.cos(angle)*.203,cy+Math.sin(angle)*.203,z],.0025,materials.rim,4);
  }
  for(let i=0;i<3;i++){
   const angle=i*Math.PI*2/3;
   tube([cx+Math.cos(angle)*.186,cy+Math.sin(angle)*.186,z],[cx+Math.cos(angle)*.186,cy+Math.sin(angle)*.186,sign*.312],.004,materials.frame,6);
  }
  // A fork on either side of the small front caster, with an actual axle.
  const casterZ=sign*.215;
  add(new THREE.TorusGeometry(.048,.014,8,20),materials.rubber,[.31,.064,casterZ]);
  tube([.31,.064,casterZ-.018],[.31,.064,casterZ+.018],.025,materials.frame,12);
  for(const dz of [-.023,.023])tube([.28,.13,casterZ+dz],[.31,.064,casterZ+dz],.007,materials.inset,6);
  tube([.20,.29,sign*.16],[.34,.105,sign*.16],.011,materials.frame);
 }
 paddedBox(.15,.024,.37,.008,materials.inset,[.375,.09,0]);
 // Two narrow seams describe the foot platform without a noisy tread pattern.
 for(const z of [-.08,.08])tube([.32,.103,z],[.43,.103,z],.0025,materials.frame,4);
 for(const [material,geometries] of parts){
  const arrays={position:[],normal:[],uv:[]};
  for(const source of geometries){
   const geometry=source.index?source.toNonIndexed():source;
   for(const name of Object.keys(arrays))arrays[name].push(geometry.getAttribute(name).array);
   if(geometry!==source)geometry.dispose();source.dispose();
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,chunks] of Object.entries(arrays)){
   const combined=new Float32Array(chunks.reduce((n,a)=>n+a.length,0));let offset=0;
   for(const chunk of chunks){combined.set(chunk,offset);offset+=chunk.length;}
   geometry.setAttribute(name,new THREE.BufferAttribute(combined,name==='uv'?2:3));
  }
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,material);mesh.name=material.name;
  // Dynamic shadow casting would leave a stale silhouette in the room's cached
  // shadow map. VSM also renders receivers into that map, so both flags stay
  // off here. Direct/environment lighting still shades the physical materials.
  // The existing floor marker travels with the model without shadow-map work.
  mesh.castShadow=false;mesh.receiveShadow=false;group.add(mesh);
 }
 const footprintMaterial=new THREE.MeshBasicMaterial({name:'Wheelchair collision footprint',color:0x00875a,transparent:true,opacity:.14,side:THREE.DoubleSide,depthWrite:false});
 const footprint=new THREE.Mesh(new THREE.PlaneGeometry(.95,.65),footprintMaterial);
 footprint.name='Wheelchair simulation footprint';footprint.rotation.x=-Math.PI/2;group.add(footprint);
 // Caller owns resource disposal; material.roughnessMap must be disposed too.
 group.userData.textureResources=[textile];
 return group;
}
