// Visual reconstruction of the native edit clip, not exported furniture coordinates.
// Clip = source 169–186.8s + 192–194s. The cut removes a notification/result modal.
// Positive X is right and positive Z is toward the front of the plan.
export const FURNITURE_CONTROLS=Object.freeze([
 {id:'table-shift-x',output:'table-x-value',item:'front-storage',field:'dx',scale:.01,max:60,unit:'cm'},
 {id:'table-rotation',output:'table-angle-value',item:'front-storage',field:'angle',scale:1,max:90,unit:'°'},
 {id:'table-shift-z',output:'table-z-value',item:'front-storage',field:'dz',scale:.01,max:37,unit:'cm'},
 {id:'furniture-shift',output:'shift-label',item:'central-block',field:'dz',scale:.01,max:55,unit:'cm'}
]);
const zero=()=>({dx:0,dz:0,angle:0,lift:0,selected:0});
const tableFinal={dx:.37,dz:.37,angle:90,lift:0,selected:0};
const bedFinal={dx:0,dz:.38,angle:0,lift:0,selected:0};
const tableFrames=[
 [0,{...zero(),lift:.035,selected:.85}],
 [1.1,{...zero(),lift:.035,selected:.85}],
 [3.1,{...zero(),angle:90,lift:.035,selected:.85}],
 [4.1,{...zero(),dx:.37,angle:90,lift:.035,selected:.85}],
 [5.0,{...tableFinal,lift:.035,selected:.85}],
 [7.6,{...tableFinal,lift:.035,selected:.85}],
 [8.4,tableFinal]
];
const bedFrames=[
 [0,zero()],[8.2,zero()],
 [8.8,{...zero(),lift:.035,selected:.85}],
 [9.3,{...zero(),lift:.035,selected:.85}],
 [11.4,{...bedFinal,lift:.035,selected:.85}],
 [12.1,{...bedFinal,lift:.035,selected:.85}],
 [13.0,bedFinal]
];
function interpolate(frames,time){
 if(time<=frames[0][0])return {...frames[0][1]};
 for(let i=1;i<frames.length;i++){
  const [end,b]=frames[i],[start,a]=frames[i-1];
  if(time<=end){const t=(time-start)/(end-start),e=t*t*(3-2*t);return Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+(b[k]-a[k])*e]));}
 }
 return {...frames.at(-1)[1]};
}
export function sampleFurnitureDemo(time,{reduced=false}={}){
 const t=Number.isFinite(time)?Math.max(0,time):0;
 const transforms={'front-storage':interpolate(tableFrames,t),'central-block':interpolate(bedFrames,t)};
 if(reduced)for(const pose of Object.values(transforms)){pose.lift=0;pose.selected=0;}
 const stage=t<1.1?'Select the table.':t<3.1?'Rotate the table.':t<5?'Reposition the table.':t<8.2?'The table’s new position is retained.':t<11.4?'Move the bed toward the front.':t<15.5?'Confirm the revised arrangement.':t<17.8?'The app recalculates the assessment.':'The recorded assessment is saved with the revised arrangement.';
 return{transforms,stage,resultVisible:t>=17.8,sourceTime:t<17.8?169+t:192+(t-17.8)};
}
export function settleFurnitureTransforms(transforms){
 return Object.fromEntries(Object.entries(transforms).map(([id,t])=>[id,{...t,lift:0,selected:0}]));
}
