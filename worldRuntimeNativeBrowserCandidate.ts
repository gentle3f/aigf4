/** R36 opt-in native browser host. No effect in ordinary production builds.
 * An existing confirmed server checkpoint is required. No local seed install,
 * no silent model calls and no browser writes to the opaque shadow field. */
import {advanceNativePreparation,type Journal} from './worldRuntimeNativePreparationLab.js';
import {readNativeShadow} from './worldRuntimeServerBridgeLab.js';
import {resolveAction} from './worldRuntimeDynamicLab.js';
import {createVpsChatTransport} from './vpsCharacterTransport.js';
import {QueuePilotError} from './generationQueuePilot.js';
import {readFullPromptSettings,type Worldline2PromptParts} from './worldline2Prompt.js';
import type {Native,Draft} from './worldRuntimeNativeBridgeLab.js';
export const NATIVE_WORLD_CANDIDATE=import.meta.env?.VITE_AIGF_WORLD_RUNTIME_CANDIDATE==='1';
const optKey=(key:string)=>'aigf-native-world-r36:'+key;
// Only the synthetic validation conversation defaults to candidate mode.
// Other stories keep their existing explicit opt-in setting.
export const isNativePilotValidation=(key:string)=>key==='custom_r49_harbor_pilot';
export function candidatePreference(key:string,value:string|null){
 return value==='1'||(value!=='0'&&isNativePilotValidation(key));
}
export function nativeWorldCandidateEnabled(key:string,storage:Pick<Storage,'getItem'>=localStorage){
 return NATIVE_WORLD_CANDIDATE&&candidatePreference(key,storage.getItem(optKey(key)));
}
export function setNativeWorldCandidate(key:string,enabled:boolean,storage:Pick<Storage,'setItem'|'removeItem'>=localStorage){
 if(!NATIVE_WORLD_CANDIDATE)throw Error('NATIVE_WORLD_CANDIDATE_BUILD_REQUIRED');
 if(enabled)storage.setItem(optKey(key),'1');else if(isNativePilotValidation(key))storage.setItem(optKey(key),'0');else storage.removeItem(optKey(key));
}
export async function prepareCandidateBrowserTurn(input:{native:Native;accountScope:string;parts:Worldline2PromptParts;jobId:string;replyId:string;model:string;signal:AbortSignal;assertCurrent:()=>void}):Promise<Draft|null>{
 const {native:n,parts,signal}=input;
 if(!nativeWorldCandidateEnabled(n.key))return null;
 const settings=readFullPromptSettings(localStorage,n.key);
 if(settings.fixedPrompt===''||settings.variableOverride?.turn===parts.turn)return null;
 const shadow=readNativeShadow(n.payload,n.key);
 if(!shadow)throw Error('自主世界尚未有已確認的伺服器基準；未發出額外模型請求。');
 const user=n.history.at(-1)?.content as {text?:string}|undefined;
 if(!user?.text)throw Error('NATIVE_CANDIDATE_TEXT_REQUIRED');
 const action=resolveAction(shadow.snapshot,user.text);
 const opts={enabled:true,...action,jobId:input.jobId,replyId:input.replyId,appendixOnly:true};
 if(!navigator.locks)throw Error('NATIVE_CANDIDATE_BROWSER_LOCK_REQUIRED');
 const key='aigf-native-preparation-r36:'+input.accountScope+':'+input.jobId;
 const transport=createVpsChatTransport();
 const check=()=>{if(signal.aborted)throw new DOMException('Cancelled','AbortError');input.assertCurrent();};
 return navigator.locks.request(key,{signal},async()=>{
  const store={load:async()=>{const raw=localStorage.getItem(key);return raw?JSON.parse(raw) as Journal:null;},save:async(j:Journal)=>{check();const raw=JSON.stringify(j);if(new TextEncoder().encode(raw).length>220*1024)throw Error('NATIVE_PREPARATION_JOURNAL_TOO_LARGE');localStorage.setItem(key,raw);}};
  const queue={get:async(id:string)=>{check();try{return await transport.get(id);}catch(e){if(e instanceof QueuePilotError&&e.httpStatus===404)return null;throw e;}},submit:async(id:string,req:Parameters<typeof transport.submit>[1])=>{check();return transport.submit(id,req);}};
  let approved=false;
  const approve=async()=>{check();if(!approved)approved=window.confirm('本輪自主世界準備最多額外使用兩次模型請求（按供應商實際用量收費）。原有小說生成費用另計。是否繼續？');return approved;};
  const deadline=Date.now()+300000;
  for(;;){
   check();
   const r=await advanceNativePreparation({native:n,shadow,parts,options:opts,model:input.model,store,queue,approve});
   if(r.status==='ready')return r.draft!;
   if(r.status==='disabled')return null;
   if(r.status==='approval-required')throw new DOMException('Cancelled','AbortError');
   if(Date.now()>=deadline)throw Error('NATIVE_PREPARATION_PENDING');
   await new Promise(resolve=>setTimeout(resolve,1000));
  }
 });
}
