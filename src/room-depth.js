import * as THREE from 'three';
import {SSAOPass} from '../public/vendor/postfx/postprocessing/SSAOPass.js';
import {FullScreenQuad} from '../public/vendor/postfx/postprocessing/Pass.js';

// Full-resolution colour, separately budgeted contact occlusion. References and
// inspected r170 source: docs/website/agents/R12-RENDERING.md.
export function createRoomDepth(renderer,scene,camera){
 const target=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});
 const ao=new SSAOPass(scene,camera,1,1,24);ao.kernelRadius=.18;ao.minDistance=.00004;ao.maxDistance=.0045;
 const material=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:target.texture}},depthTest:false,depthWrite:false,blending:THREE.NoBlending,
 vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
 fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;void main(){gl_FragColor=texture2D(tDiffuse,vUv);
 if(gl_FragColor.a>0.0)gl_FragColor.rgb/=gl_FragColor.a;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor.rgb*=gl_FragColor.a;
 }`});
 const quad=new FullScreenQuad(material);let allocations=0;
 function resize(width,height){
  const dpr=renderer.getPixelRatio(),limit=Math.min(2560,renderer.capabilities.maxTextureSize);
  // Allocate only at window/scene boundaries, never during each eased frame.
  // 128-pixel buckets retain enough samples for the destination and avoid churn.
  const w=Math.min(limit,Math.max(128,Math.ceil(width*dpr/128)*128));
  const h=Math.min(limit,Math.max(128,Math.ceil(height*dpr/128)*128));
  if(target.width===w&&target.height===h)return;
  target.setSize(w,h);ao.setSize(Math.ceil(w*.65),Math.ceil(h*.65));allocations++;
 }
 return{
 resize,
 getState(){return{width:target.width,height:target.height,aoWidth:ao.width,aoHeight:ao.height,allocations,samples:target.samples};},
 render(viewport,excluded=[]){
  renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
  const visible=excluded.map(o=>o.visible);excluded.forEach(o=>o.visible=false);
  ao.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
  ao.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
  try{ao.render(renderer,null,target);}finally{excluded.forEach((o,i)=>o.visible=visible[i]);}
  renderer.setRenderTarget(null);renderer.setViewport(viewport.x,innerHeight-viewport.y-viewport.h,viewport.w,viewport.h);renderer.clear();quad.render(renderer);
 },
 dispose(){target.dispose();ao.dispose();ao.ssaoMaterial.dispose();ao.noiseTexture.dispose();material.dispose();quad.dispose();}
 };
}
