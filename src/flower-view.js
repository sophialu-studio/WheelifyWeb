import * as THREE from 'three';

// Small reusable ornamental mesh, separate from scientific room geometry.
// The eight cupped petals have real thickness, normals and depth ordering.
export function createFlowerView(){
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setSize(640,640,false);renderer.setPixelRatio(1);renderer.setClearColor(0,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 const canvas=renderer.domElement,backgroundCanvas=document.createElement('canvas');backgroundCanvas.width=backgroundCanvas.height=640;
 const context=backgroundCanvas.getContext('2d');
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1.72,1.72,1.72,-1.72,.1,20);camera.position.set(0,0,6);camera.lookAt(0,0,0);
 scene.add(new THREE.HemisphereLight(0xfff9ed,0x6f8975,1.8));
 const key=new THREE.DirectionalLight(0xfffbf1,3.1);key.position.set(-3,4,5);scene.add(key);
 const fill=new THREE.DirectionalLight(0xd2f1df,1.2);fill.position.set(3,-1,3);scene.add(fill);
 const rig=new THREE.Group();scene.add(rig);
 const vertices=[],indices=[],rings=14,segments=48;
 // Elliptical spoon surface; narrowing at the inner root avoids a balloon look.
 for(let side=0;side<2;side++)for(let r=0;r<=rings;r++)for(let j=0;j<=segments;j++){
  const radius=r/rings,a=j/segments*Math.PI*2,s=Math.sin(a),c=Math.cos(a);
  const x=.41*radius*c*(.86+.14*s),y=.58+.58*radius*s;
  const cup=.12*radius*radius-.035+.028*radius*s;
  const z=cup-(side?.075*Math.sqrt(Math.max(0,1-radius*radius)):0);
  vertices.push(x,y,z);
 }
 const stride=segments+1,offset=(rings+1)*stride;
 for(let side=0;side<2;side++)for(let r=0;r<rings;r++)for(let j=0;j<segments;j++){
  const a=side*offset+r*stride+j,b=a+stride,c=b+1,d=a+1;
  if(side)indices.push(a,c,b,a,d,c);else indices.push(a,b,c,a,c,d);
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new THREE.MeshPhysicalMaterial({color:0xacbfa9,roughness:.36,metalness:0,clearcoat:.22,clearcoatRoughness:.35,transparent:true,opacity:.91,side:THREE.DoubleSide,depthWrite:true});
 const petals=[];
 for(let i=0;i<8;i++){
  const pivot=new THREE.Group();pivot.rotation.z=i*Math.PI/4;const mesh=new THREE.Mesh(geometry,material);mesh.position.y=.20;mesh.rotation.x=.12+Math.sin(i*.8)*.035;pivot.add(mesh);rig.add(pivot);petals.push(mesh);
 }
 let disposed=false,last='';
 return{canvas,backgroundCanvas,
  render({angle=0,bloom=0,copy=false}={}){
   if(disposed)return;const state=[angle.toFixed(4),bloom.toFixed(3),copy].join(':');if(last===state)return;last=state;
   rig.rotation.set(-.30,.23,angle+.18);
   for(let i=0;i<petals.length;i++){petals[i].position.y=.20+bloom*.42;petals[i].scale.setScalar(1-bloom*.2);petals[i].rotation.x=.12+bloom*.18+Math.sin(i*.8)*.035;}
   renderer.render(scene,camera);
   if(copy){context.clearRect(0,0,640,640);context.drawImage(canvas,0,0);}
  },
  dispose(){if(disposed)return;disposed=true;geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();backgroundCanvas.remove();}
 };
}
