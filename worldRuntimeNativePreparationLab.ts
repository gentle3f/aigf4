/** R35 candidate pre-admission orchestration. Host persists this journal
 * BEFORE sending a proposal request. No implicit retry with a new job ID.
 * Queue implementation, budget approval and confirmed cloud baseline are
 * supplied by the host; this module itself does not make paid requests. */
import {canonicalContextJson,hashContextJson} from './contextFingerprint.js';
import {prepareNativeShadow,type Native,type NativeShadow,type Draft} from './worldRuntimeNativeBridgeLab.js';
import {nativeTranscript,nextNativeProposal,appendProposal,type DynamicTranscript,type Phase} from './worldRuntimeNativeDynamicLab.js';
import type {Worldline2PromptParts} from './worldline2Prompt.js';
import type {PilotJob,PilotRequest} from './generationQueuePilot.js';
type Options={enabled:boolean;elapsed:number;scene:string;jobId:string;replyId:string;appendixOnly?:boolean};
export type Journal={version:1;binding:string;transcript:DynamicTranscript;pending?:{id:string;phase:Phase;request:PilotRequest;createdAt:number;submitted:boolean};receipts:{id:string;phase:Phase;requestDigest:string;resultDigest:string}[]};
type Store={load:()=>Promise<Journal|null>;save:(journal:Journal)=>Promise<void>};
type Queue={get:(id:string)=>Promise<PilotJob|null>;submit:(id:string,request:PilotRequest)=>Promise<PilotJob>};
const hash=(v:unknown)=>hashContextJson(canonicalContextJson(v));
const same=(a:unknown,b:unknown)=>canonicalContextJson(a)===canonicalContextJson(b);
async function childId(job:string,p:Phase){
 const h=await hash(['native-dynamic-r35',job,p]);
 return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
}
export async function advanceNativePreparation(input:{native:Native;shadow:NativeShadow;parts:Worldline2PromptParts;options:Options;model:string;store:Store;queue:Queue;approve:(req:PilotRequest,prior:{usd:number;diem:number})=>Promise<boolean>;now?:()=>number}):Promise<{status:'disabled'|'waiting'|'approval-required'|'ready';draft?:Draft}>{
 const {native:n,shadow:s,parts,options:o,store,queue}=input;
 // Validate the native turn/opt-in before any additional model call.
 const base=await prepareNativeShadow(s,n,parts,o);if(!base)return {status:'disabled'};
 const binding=await hash({native:n,shadow:s,parts,options:o,model:input.model});
 let j=await store.load();
 if(j&&j.binding!==binding)throw Error('NATIVE_PREPARATION_BASE_CHANGED');
 if(!j){j={version:1,binding,transcript:nativeTranscript((n.history.at(-1)!.content as {text:string}).text,base.userId,o.elapsed,o.scene),receipts:[]};await store.save(j);}
 if(j.version!==1||j.receipts.length!==j.transcript.answers.length)throw Error('NATIVE_PREPARATION_JOURNAL_INVALID');
 const proposal=nextNativeProposal(s.snapshot,j.transcript,n.history.slice(0,-1));
 if(!proposal){
  if(j.pending)throw Error('NATIVE_PREPARATION_UNEXPECTED_PENDING');
  const draft=await prepareNativeShadow(s,n,parts,{...o,dynamic:j.transcript});if(!draft)throw Error('NATIVE_PREPARATION_DISABLED');
  return {status:'ready',draft};
 }
 const req:PilotRequest={model:input.model,messages:proposal.messages,temperature:proposal.phase==='interpreting'?.1:.8,max_completion_tokens:proposal.phase==='interpreting'?1600:proposal.phase==='reflecting'?3000:6200,reasoning_effort:'none',venice_parameters:{include_venice_system_prompt:false,disable_thinking:true,strip_thinking_response:true,enable_web_search:'off',enable_web_scraping:false,enable_web_citations:false}};
 const now=input.now??Date.now,id=await childId(o.jobId,proposal.phase);
 if(!j.pending){
  const prior=j.transcript.answers.reduce((a,x)=>({usd:a.usd+x.usd,diem:a.diem+x.diem}),{usd:0,diem:0});
  if(!await input.approve(req,prior))return {status:'approval-required'};
  j={...j,pending:{id,phase:proposal.phase,request:req,createdAt:now(),submitted:false}};await store.save(j);
 }
 const p=j.pending!;
 if(p.id!==id||p.phase!==proposal.phase||!same(p.request,req))throw Error('NATIVE_PREPARATION_REQUEST_CHANGED');
 let result=await queue.get(id);
 if(!result){
  const age=now()-p.createdAt;
  if(p.submitted||!Number.isFinite(age)||age<0||age>=12*60*60*1000)throw Error('NATIVE_PROPOSAL_RESULT_UNAVAILABLE');
  // Mark attempted before POST. On unknown acknowledgement recover by GET;
  // never create a second paid proposal or automatically replay a missing job.
  j={...j,pending:{...p,submitted:true}};await store.save(j);
  result=await queue.submit(id,req);
 }
 if(result.job_id!==id)throw Error('NATIVE_PROPOSAL_JOB_ID_MISMATCH');
 if(result.status==='queued'||result.status==='running'||(result.status==='done'&&!result.result))return {status:'waiting'};
 const r=result.result as (NonNullable<PilotJob['result']>&{cost?:{usd:number;diem:number}})|undefined;
 if(result.status!=='done'||!r||r.model!==req.model||r.choices?.[0]?.finish_reason!=='stop'||typeof r.choices[0].message.content!=='string'||!r.cost||![r.cost.usd,r.cost.diem].every(n=>Number.isFinite(n)&&n>=0))throw Error('NATIVE_PROPOSAL_RESULT_UNVERIFIED');
 const transcript=appendProposal(s.snapshot,j.transcript,{phase:p.phase,raw:r.choices[0].message.content,usd:r.cost.usd,diem:r.cost.diem});
 const next:Journal={version:1,binding,transcript,receipts:[...j.receipts,{id,phase:p.phase,requestDigest:await hash(req),resultDigest:await hash(r)}]};
 await store.save(next);
 return {status:'waiting'};
}
