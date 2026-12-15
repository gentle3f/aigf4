/** Source-bound memory catch-up for the local engine. The chat journal remains authoritative.
 * Extraction is one bounded model request; no invisible retry. */
import {WORLD_LEDGER_KEY,pendingWorldSources,selectWorldBatch,buildRecoverableWorldExtractionMessages,parseRecoverableWorldExtraction,appendWorldBatches,compileWorldLedger,projectWorld} from './worldLedger.js';
import type {WorldSource} from './worldOs.js';
import type {Native} from './worldRuntimeNativeBridgeLab.js';
import type {PilotRequest} from './generationQueuePilot.js';
export const localSources=(n:Native):WorldSource[]=>n.history.map(m=>({id:m.id,role:m.role==='user'?'user':m.role==='model'?'model':'system',content:{text:(m.content as {text?:string})?.text}}));
export function localMemoryStatus(n:Native){const history=localSources(n),raw=n.payload.appSettings[WORLD_LEDGER_KEY],p=projectWorld(raw,n.key,history);return {processed:p.processed,partial:p.partial,total:p.total,pending:pendingWorldSources(raw,n.key,history).length};}
export function prepareLocalMemory(n:Native,model:string,mode:'automatic'|'backlog'){
 const history=localSources(n),raw=n.payload.appSettings[WORLD_LEDGER_KEY],pending=pendingWorldSources(raw,n.key,mode==='automatic'?history.slice(0,-8):history);
 // Automatic pass prioritizes recent rows approaching the prose context boundary;
 // manual catch-up starts at the oldest unresolved source.
 const selected=selectWorldBatch(pending,mode==='automatic',9500,8);
 if(!selected.length)return null;
 const index=history.findIndex(x=>x.id===selected[0].id);
 const context=compileWorldLedger(raw,n.key,history.slice(0,Math.max(0,index)),'',4200);
 const messages=buildRecoverableWorldExtractionMessages(selected,context).map(m=>({role:m.role,content:String(m.content)}));
 const req:PilotRequest={model,messages,max_completion_tokens:3200,temperature:.3,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 return {selected,history,req};
}
export function applyLocalMemory(n:Native,prepared:NonNullable<ReturnType<typeof prepareLocalMemory>>,raw:string){
 try{
  const result=parseRecoverableWorldExtraction(raw,prepared.selected);
  if(!result.rows.length)return {native:n,complete:0,partial:0,issues:result.issues.length};
  const ledger=appendWorldBatches(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,result.rows,localSources(n));
  return {native:{...n,payload:{...n.payload,appSettings:{...n.payload.appSettings,[WORLD_LEDGER_KEY]:JSON.stringify(ledger)}}},complete:result.rows.filter(r=>!r.incomplete).length,partial:result.rows.filter(r=>r.incomplete).length,issues:result.issues.length};
 }catch{return {native:n,complete:0,partial:0,issues:1};}
}
