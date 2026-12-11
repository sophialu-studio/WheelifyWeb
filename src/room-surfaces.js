import * as THREE from 'three';
// Material evidence and adaptation: agents/R12-MATERIAL-RESEARCH.md.
// Colour carries pigment; scalar maps carry roughness/height without sRGB decoding.
// All maps for each surface share UV transforms. No painted lighting or dirt.
export async function refineRoomSurfaces(model,renderer){
 const owned=[],cache=new Map(),anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const track=t=>(owned.push(t),t);
 function configure(t,repeat=[1,1],colour=false){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat);t.flipY=false;t.anisotropy=anisotropy;t.colorSpace=colour?THREE.SRGBColorSpace:THREE.NoColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;}
 function dataTexture(data,size,repeat=[1,1],colour=false){return configure(track(new THREE.DataTexture(data,size,size)),repeat,colour);}
 function fieldMaps(size,field,physicalWidth,normalStrength=1){
  const heights=new Float32Array(size*size),rough=new Uint8Array(size*size*4),normal=new Uint8Array(rough.length);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x,{h,r}=field(x/size,y/size);heights[i]=h;rough[i*4]=rough[i*4+1]=rough[i*4+2]=Math.round(THREE.MathUtils.clamp(r,0,1)*255);rough[i*4+3]=255;}
  const at=(x,y)=>heights[((y+size)%size)*size+(x+size)%size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=(at(x+1,y)-at(x-1,y))*size/(2*physicalWidth)*normalStrength,dy=(at(x,y+1)-at(x,y-1))*size/(2*physicalWidth)*normalStrength,l=Math.hypot(dx,dy,1),i=(y*size+x)*4;normal[i]=Math.round((.5-.5*dx/l)*255);normal[i+1]=Math.round((.5-.5*dy/l)*255);normal[i+2]=Math.round((.5+.5/l)*255);normal[i+3]=255;}
  return{normal:dataTexture(normal,size),rough:dataTexture(rough,size)};
 }
 let woodSource=null,woodNormal=null,woodRough=null;
 try{[woodSource,woodNormal,woodRough]=await Promise.all(['diffuse','nor_gl','rough'].map(n=>new THREE.TextureLoader().loadAsync('public/materials/kitchen-wood/'+n+'.jpg')));owned.push(woodSource,woodNormal,woodRough);}catch(error){console.warn('Natural wood maps unavailable; retained packaged material.',error);}
 model.traverse(o=>{
  if(!o.isMesh)return;const m=o.material,name=m.name.toLowerCase();
  if(name.includes('oak')&&m.map){
   if(!cache.has('oak')){
    const size=1024,c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(woodSource?.image||m.map.image,0,0,size,size);const pixels=ctx.getImageData(0,0,size,size),means=[185,161,127];
    for(let i=0;i<pixels.data.length;i+=4){const v=(.2126*pixels.data[i]+.7152*pixels.data[i+1]+.0722*pixels.data[i+2]-105)*.34;for(let k=0;k<3;k++)pixels.data[i+k]=THREE.MathUtils.clamp(means[k]+v,0,255);}ctx.putImageData(pixels,0,0);
    const repeat=woodSource?[.22/.6,1.2/.6]:[.44,1],base=dataTexture(new Uint8Array(pixels.data),size,repeat,true);
    let rough=null;
    if(woodRough){ctx.clearRect(0,0,size,size);ctx.drawImage(woodRough.image,0,0,size,size);const p=ctx.getImageData(0,0,size,size),d=new Uint8Array(p.data.length);for(let i=0;i<d.length;i+=4){const value=Math.round(255*(.53+.20*p.data[i+1]/255));d[i]=d[i+1]=d[i+2]=value;d[i+3]=255;}rough=dataTexture(d,size,repeat);}
    if(woodNormal)configure(woodNormal,repeat);
    cache.set('oak',{base,rough,normal:woodNormal});
   }
   const maps=cache.get('oak');m.map=maps.base;m.roughness=maps.rough?1:.64;m.roughnessMap=maps.rough;m.metalness=0;m.bumpMap=null;m.normalMap=maps.normal;m.normalScale.set(.16,.16);
  }
  if(name.includes('linen')||name.includes('upholstery')){
   if(!cache.has('linen'))cache.set('linen',fieldMaps(1024,(x,y)=>{
    const u=x*Math.PI*2,v=y*Math.PI*2,warp=Math.sin(128*u),weft=Math.sin(128*v),fold=Math.sin(2*u+.35*Math.sin(3*v))*Math.sin(3*v);
    return{h:.00012*fold+.000012*warp*weft,r:.89+.035*warp*weft+.025*fold};
   },.14));
   const maps=cache.get('linen');m.normalMap=maps.normal;m.normalScale.set(.65,.65);m.bumpMap=null;m.roughness=1;m.roughnessMap=maps.rough;m.metalness=0;
   if(m.map)configure(m.map,[m.map.repeat.x,m.map.repeat.y],true);
  }
  if(name.includes('limestone')||name.includes('plaster')){
   const key=name.includes('limestone')?'stone':'plaster';
   if(!cache.has(key)){
    const size=512,colour=new Uint8Array(size*size*4),isStone=key==='stone';
    const field=(x,y)=>{const u=x*Math.PI*2,v=y*Math.PI*2,cloud=Math.sin(3*u+Math.sin(2*v))*Math.sin(4*v)+.25*Math.sin(11*u+7*v),grain=Math.sin(87*u+2*Math.sin(9*v))*Math.sin(79*v+Math.sin(7*u));return{h:(isStone?.00016:.00009)*cloud+.000012*grain,r:(isStone?.79:.91)+.045*cloud+.012*grain,cloud};};
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const {cloud}=field(x/size,y/size),i=(y*size+x)*4,val=Math.round(245+cloud*2.3);colour[i]=colour[i+1]=colour[i+2]=val;colour[i+3]=255;}
    cache.set(key,{...fieldMaps(size,field,.6),base:dataTexture(colour,size,[1,1],true)});
   }
   const maps=cache.get(key);m.map=maps.base;m.bumpMap=null;m.normalMap=maps.normal;m.normalScale.set(.65,.65);m.roughnessMap=maps.rough;m.roughness=1;m.metalness=0;
  }
  if(name.includes('brass')){
   if(!cache.has('brass'))cache.set('brass',fieldMaps(256,(x,y)=>({h:.000002*Math.sin(y*Math.PI*2*80),r:.35+.035*Math.sin(y*Math.PI*2*80)+.015*Math.sin(x*Math.PI*2*3)}),.15));
   const maps=cache.get('brass');m.metalness=1;m.roughness=1;m.roughnessMap=maps.rough;m.normalMap=maps.normal;m.normalScale.set(.25,.25);
  }
  m.needsUpdate=true;
 });
 return()=>owned.forEach(t=>t.dispose());
}
