/** R35 native dynamic pre-generation replay. No provider or persistence.
 * Same validated R25-R29 phases; existing native World OS owns memory.
 * Raw proposal answers are journaled, never rerun to reconstruct a turn.
 * This bounded replay is deterministic given the original checkpoint. */
import {newDynamicGame,startTurn,interpretationMessages,npcReflectionMessages,expansionMessages,finishInterpretation,finishReflection,finishExpansion,proposed,dynamicNarrationContext,type Snapshot,type Game25} from './worldRuntimeDynamicLab.js';
import {enableRestCycle} from './worldRuntimeLocalRestR59.js';
import {prepareLocalContacts} from './worldRuntimeLocalContactR58.js';
import {commitWorldTurn,type AcceptedGroup,type AcceptedLocations} from './worldRuntimeBridgeLab.js';
import type {Message} from './worldRuntimePlayableLab.js';
export type Phase='interpreting'|'reflecting'|'expanding';
export type Answer={phase:Phase;raw:string;usd:number;diem:number};
export type DynamicTranscript={version:1;localLife?:true;localCycle?:true;player:string;turnId:string;elapsed:number;scene:string;answers:Answer[]};
const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v)).length;
export const nativeTranscript=(player:string,turnId:string,elapsed:number,scene:string,localLife=false,localCycle=false):DynamicTranscript=>({version:1,...(localLife?{localLife:true as const}:{}),...(localLife&&localCycle?{localCycle:true as const}:{}),player,turnId,elapsed,scene,answers:[]});
function phase(g:Game25):Phase|'narrating'{
 const p=g.pending;if(p?.kind!=='turn'||!['interpreting','reflecting','expanding','narrating'].includes(p.status))throw Error('INVALID_NATIVE_DYNAMIC_PHASE');
 return p.status as Phase|'narrating';
}
function validate(t:DynamicTranscript){
 if(t.version!==1||!Array.isArray(t.answers)||t.answers.length>2||bytes(t)>100*1024||(t.localLife!==undefined&&t.localLife!==true)||(t.localCycle!==undefined&&(t.localCycle!==true||!t.localLife))||Object.keys(t).sort().join(',')!==(t.localCycle?'answers,elapsed,localCycle,localLife,player,scene,turnId,version':t.localLife?'answers,elapsed,localLife,player,scene,turnId,version':'answers,elapsed,player,scene,turnId,version'))throw Error('INVALID_NATIVE_TRANSCRIPT');
 for(const a of t.answers)if(!a||Object.keys(a).sort().join(',')!=='diem,phase,raw,usd'||typeof a.raw!=='string'||a.raw.length>50000||![a.usd,a.diem].every(n=>Number.isFinite(n)&&n>=0))throw Error('INVALID_NATIVE_PROPOSAL_RECEIPT');
}
export function replayNativeDynamic(base:Snapshot,t:DynamicTranscript){
 validate(t);
 const start=t.localCycle&&t.elapsed>0?{...base,world:{...base.world,loop:enableRestCycle(base.world.loop)}}:base;
 let g=startTurn({...newDynamicGame(),...(t.localLife?{localLife:true as const}:{}),current:t.localLife?prepareLocalContacts(start,t.elapsed):start},t.turnId,t.player,'',t.elapsed,t.scene);
 for(const a of t.answers){
  if(phase(g)!==a.phase)throw Error('NATIVE_PROPOSAL_ORDER');
  const cost={usd:a.usd,diem:a.diem};
  if(a.phase==='interpreting')g=finishInterpretation(g,a.raw,cost);
  else if(a.phase==='reflecting')g=finishReflection(g,a.raw,cost);
  else if(a.phase==='expanding')g=finishExpansion(g,a.raw,cost);
  else throw Error('NATIVE_PROPOSAL_PHASE');
 }
 return g;
}
/** Request from the original checkpoint; recent accepted prose is supplied
 * for expansion ONLY. It never becomes a second memory ledger. */
export function nextNativeProposal(base:Snapshot,t:DynamicTranscript,history:readonly {role:string;content?:unknown}[]=[]):{phase:Phase;messages:Message[]}|null{
 const g=replayNativeDynamic(base,t),p=phase(g);
 if(p==='narrating')return null;
 if(p==='interpreting')return {phase:p,messages:interpretationMessages(g)};
 if(p==='reflecting')return {phase:p,messages:npcReflectionMessages(g)};
 const messages=expansionMessages(g);
 const context=JSON.parse(messages[1].content);
 context.history=history.slice(-12).filter(m=>m.role==='user'||m.role==='model').map(m=>String((m.content as {text?:string}|undefined)?.text??'')).join('\n').slice(-7000);
 return {phase:p,messages:[messages[0],{role:'user',content:JSON.stringify(context)}]};
}
export function appendProposal(base:Snapshot,t:DynamicTranscript,a:Answer):DynamicTranscript{
 const next={...t,answers:[...t.answers,a]};
 replayNativeDynamic(base,next);
 return next;
}
export function previewNativeDynamic(base:Snapshot,t:DynamicTranscript){
 const g=replayNativeDynamic(base,t);
 if(phase(g)!=='narrating')throw Error('NATIVE_PROPOSALS_PENDING');
 const p=proposed(g);
 return {...p,context:dynamicNarrationContext(g),spentUSD:g.spentUSD,spentDiem:g.spentDiem};
}
export function commitNativeDynamic(base:Snapshot,t:DynamicTranscript,replyId:string,group?:AcceptedGroup,observationOnly?:true,locations?:AcceptedLocations):Snapshot{
 const {s,prep}=previewNativeDynamic(base,t);
 return {...s,world:commitWorldTurn(s.world,prep,replyId,group,observationOnly,locations)};
}
