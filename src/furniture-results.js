// Presentation state only. The recorded result is evidence from the edit clip;
// interactive model estimates must arrive from the existing calculation worker.
export const FURNITURE_RESULT_MARKUP=`
 <p class="furniture-result-source" data-result-label></p>
 <div class="furniture-result-values" aria-hidden="true">
  <span class="furniture-result-before" data-result-before></span>
  <span class="furniture-result-change" data-result-change hidden><span class="furniture-result-arrow" aria-hidden="true">→</span><span class="furniture-result-after" data-result-after></span></span>
  <span class="furniture-result-scale">/ 10</span>
 </div>
 <p class="furniture-result-status" data-result-status></p>
 <span class="sr-only" data-result-announcement role="status" aria-live="polite" aria-atomic="true"></span>`;
const score=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=10?value:null;
const format=value=>value===null?'—':value.toFixed(1);
const RECALCULATION_AT=15.5,RESULT_AT=17.8;

export function createFurnitureResults({host=null,onState=()=>{}}={}){
 let disposed=false,revision=0,lastPaint='';
 let state={source:'recorded',phase:'original',before:6,after:null};
 let nodes=null;
 if(host){
  host.innerHTML=FURNITURE_RESULT_MARKUP;
  nodes=Object.fromEntries(['label','before','after','change','status','announcement'].map(key=>[key,host.querySelector('[data-result-'+key+']')]));
 }
 const getState=()=>({...state,revision,busy:state.phase==='calculating'});
 function render(){
  if(disposed)return;
  const serialized=JSON.stringify(state);if(serialized===lastPaint)return;lastPaint=serialized;
  const label=state.source==='recorded'?'Recorded app':'Model estimate';
  const status=state.phase==='calculating'?'Recalculating':state.phase==='editing'?'Release to recalculate':state.phase==='error'?'Calculation unavailable':state.phase==='result'?'Revised arrangement':'Original arrangement';
  if(host){
   host.dataset.resultSource=state.source;host.dataset.resultPhase=state.phase;
   // Batch the visual changes, then announce the complete source/value/status.
   nodes.announcement.setAttribute('aria-busy','true');
   nodes.label.textContent=label;nodes.before.textContent=format(state.before);nodes.after.textContent=format(state.after);
   nodes.change.hidden=state.phase!=='result'||state.after===null;
   nodes.status.textContent=status;
   const values=state.phase==='result'?`${format(state.before)} to ${format(state.after)} out of 10`:state.before===null?'':`${format(state.before)} out of 10`;
   nodes.announcement.textContent=`${label}. ${values}${values?'. ':''}${status}.`;
   nodes.announcement.setAttribute('aria-busy','false');
  }
  onState(getState());
 }
 function resetRecorded(){if(disposed)return;revision++;state={source:'recorded',phase:'original',before:6,after:null};render();}
 function syncRecorded({time=0,resultVisible=false}={}){
  if(disposed||state.source!=='recorded')return false;
  const elapsed=Number.isFinite(time)?Math.max(0,time):0;
  // The actual observed result cannot be inferred merely from elapsed time.
  const result=resultVisible===true&&elapsed>=RESULT_AT;
  state={source:'recorded',phase:result?'result':elapsed>=RECALCULATION_AT?'calculating':'original',before:6,after:result?7.4:null};
  render();return true;
 }
 function beginManual({before}={}){
  if(disposed)return null;revision++;
  const baseline=score(before)??(state.source==='model'?state.before:null);
  state={source:'model',phase:'editing',before:baseline,after:null};render();return revision;
 }
 function beginCalculation({before}={}){
  if(disposed)return null;revision++;
  const baseline=score(before)??(state.source==='model'?state.before:null);
  state={source:'model',phase:'calculating',before:baseline,after:null};render();return revision;
 }
 function valid(token){return !disposed&&token===revision&&state.source==='model'&&state.phase==='calculating';}
 function completeCalculation(token,{before,after}={}){
  if(!valid(token))return false;
  const result=score(after),baseline=score(before)??state.before;
  if(result===null||baseline===null){state={source:'model',phase:'error',before:baseline,after:null};render();return false;}
  state={source:'model',phase:'result',before:baseline,after:result};render();return true;
 }
 function failCalculation(token){if(!valid(token))return false;state={...state,phase:'error',after:null};render();return true;}
 function invalidate(){revision++;if(state.phase==='calculating'){state={...state,phase:state.source==='model'?'editing':'original',after:null};render();}}
 function dispose(){disposed=true;revision++;}
 render();
 return{resetRecorded,syncRecorded,beginManual,beginCalculation,completeCalculation,failCalculation,invalidate,getState,dispose};
}
