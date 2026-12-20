import {collectAcceptedLocations,acceptedLocationEvidence} from './worldRuntimeLocalLocationR75.js';
import {observationContext,verifiedRoute,verifiedSpeakers,acceptedContinuation} from './worldRuntimeLocalRoutingR74.js';
import {groupEngineContext,groupArrivalContext,groupTurn,readPublicLines} from './worldRuntimeLocalGroupR70.js';
import {dialogueEngineContext} from './worldRuntimeLocalKnowledgeR67.js';
import {splitNpcContext} from './worldRuntimeLocalSplitR64.js';
import {localSceneContext} from './worldRuntimeLocalSceneR63.js';
/** R31 native-world shadow bridge. Pure, no live storage, provider or writes.
 * Existing Worldline remains canonical; only reviewed future NPC state is
 * initialized. Native finalization is reused, not replaced. */
import {getWorldline,WORLDLINE_SETTING_KEY,type Worldline} from './worldline.js';
import {WORLD_LEDGER_KEY,projectWorld} from './worldLedger.js';
import type {WorldSource} from './worldOs.js';
import {readDirector} from './worldlineDirector.js';
import {resolveWorldline2Parts,readFullPromptSettings,composeWorldline2Parts,type Worldline2PromptParts} from './worldline2Prompt.js';
import {digestWorldlineContext} from './durableWorldlineTurn.js';
import {canonicalContextJson,hashContextJson,projectCloudContextMessage} from './contextFingerprint.js';
import {decodeNativeSeed} from './worldRuntimeCompactSeedR42.js';
import type {Snapshot} from './worldRuntimeDynamicLab.js';
import {prepareWorldTurn,commitWorldTurn,appendWorldEvents,type PreparedTurn,type AcceptedGroup} from './worldRuntimeBridgeLab.js';
import {finalizeStoryState} from './serverTurnFinalizer.js';
import type {TurnHistoryRow} from './durableChatTurn.js';
import type {PilotRequest} from './generationQueuePilot.js';
import type {Content} from './managers.js';
import type {Recovery} from './worldRuntimeRecoveryLab.js';
import {previewNativeDynamic,commitNativeDynamic,type DynamicTranscript} from './worldRuntimeNativeDynamicLab.js';
type Payload={appSettings:Record<string,string>;[key:string]:unknown};
export type Native={key:string;payload:Payload;history:readonly TurnHistoryRow[]};
export type Anchor={key:string;createdAt:number;turn:number;historyDigest:string;worldDigest:string;length:number};
export type NativeShadow={schema:31;anchor:Anchor;snapshot:Snapshot;actorBindings:{id:string;nativeId:string;name:string}[];accepted:{userId:string;replyId:string;jobId:string}[];recovery?:Recovery};
export type Draft={shadow:NativeShadow;input:Native;prepared:PreparedTurn;parts:Worldline2PromptParts;worldDigest:string;userId:string;jobId:string;replyId:string;directorNextId?:string;dynamic?:DynamicTranscript;systemText?:string;group?:AcceptedGroup;observationOnly?:true;seal:string};
export type BoundDraft=Draft&{requestDigest:string};
const hash=(v:unknown)=>hashContextJson(canonicalContextJson(v));
const readStore=(p:Payload)=>({getItem:(k:string)=>p.appSettings[k]??null,setItem:()=>{throw Error('READ_ONLY');},removeItem:()=>{throw Error('READ_ONLY');}});
const active=(n:Native)=>{
 const w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key);
 if(!w||w.paused||w.conversationKey!==n.key)throw Error('NATIVE_WORLD_INACTIVE');
 return w;
};
function sources(n:Native):WorldSource[]{
 return n.history.map(m=>({id:m.id,role:m.role==='user'?'user':m.role==='model'?'model':'system',content:{text:(m.content as {text?:string}|undefined)?.text}}));
}
const textOf=(m:TurnHistoryRow|undefined)=>(m?.content as {text?:string}|undefined)?.text??'';
const worldHash=(w:Worldline)=>hash(w);
// Database timestamps are assigned at actual commit. Identity, ordering,
 // role, speaker and normalized content must match; timestamps are not
 // fictional time. Existing native admission still verifies full history.
export async function extendNativeHistoryDigest(prior:string,row:TurnHistoryRow,position:number){
 const {createdAt,...content}=projectCloudContextMessage(row,position);
 return hash({prior,position,content});
}
export async function nativeHistoryDigest(rows:readonly TurnHistoryRow[]){
 let h=await hash('aigf-native-shadow-history-v1');
 for(let i=0;i<rows.length;i++)h=await extendNativeHistoryDigest(h,rows[i],i);
 return h;
}
export async function anchor(n:Native):Promise<Anchor>{
 const w=active(n);
 return {key:n.key,createdAt:w.createdAt,turn:w.turnCount,historyDigest:await nativeHistoryDigest(n.history),worldDigest:await worldHash(w),length:n.history.length};
}
const same=(a:unknown,b:unknown)=>canonicalContextJson(a)===canonicalContextJson(b);
function checkIds(n:Native){
 const ids=n.history.map(m=>m.id);
 if(ids.some(x=>!x)||new Set(ids).size!==ids.length)throw Error('NATIVE_HISTORY_IDS_REQUIRED');
}
export async function nativeSeedContext(n:Native){
 checkIds(n);const w=active(n);
 if(n.history.at(-1)?.role!=='model')throw Error('NATIVE_BASE_NOT_ACCEPTED');
 const ledger=projectWorld(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,sources(n),w.canonArchived);
 return {anchor:await anchor(n),world:structuredClone(w),knownNpcNames:w.npcs.map(x=>({id:x.id,name:x.name,role:x.role,motivation:x.motivation})),
  evidence:ledger.current.map(o=>({sourceId:o.sourceId,quote:o.quote,subject:o.subject,key:o.key,value:o.value,state:o.state})),
  recent:sources(n).slice(-12)};
}
/** The caller must review the exact candidate against native canon. We
 * bind that review to both seed bytes and accepted native history. A model
 * seed cannot replace the native panel, past history, inventory or opening. */
export async function nativeSeedReview(n:Native,raw:string,worldId:string){
 const c=await nativeSeedContext(n);
 const seed=decodeNativeSeed(raw,c.world,worldId);
 if(seed.world.loop.lab.tick!==0||seed.world.loop.lab.outcomes.length)throw Error('NATIVE_SEED_NOT_FUTURE');
 const actors=Object.entries(seed.meta.actorNames).map(([id,name])=>{
  const matches=c.world.npcs.filter(x=>x.name===name);
  if(matches.length!==1)throw Error('NATIVE_NPC_NOT_UNIQUE:'+name);
  return {id,nativeId:matches[0].id,name};
 });
 if(new Set(actors.map(x=>x.nativeId)).size!==actors.length)throw Error('NATIVE_NPC_DUPLICATE');
 if(seed.meta.scenes.find(x=>x.id===seed.world.scene)?.title!==c.world.location)throw Error('NATIVE_LOCATION_MISMATCH');
 // Existing character motives take precedence over seed-proposed motives.
 const actorMotives=Object.fromEntries(actors.map(x=>[x.id,c.world.npcs.find(a=>a.id===x.nativeId)!.motivation]).filter(x=>x[1]));
 const snapshot:Snapshot={world:seed.world,meta:{...seed.meta,title:c.world.title,premise:c.world.premise,opening:'',actorMotives},renewals:0};
 return {anchor:c.anchor,actors,snapshot,reviewDigest:await hash({context:c,raw,worldId})};
}
export async function initializeNativeShadow(n:Native,raw:string,worldId:string,reviewDigest:string):Promise<NativeShadow>{
 const r=await nativeSeedReview(n,raw,worldId);
 if(r.reviewDigest!==reviewDigest)throw Error('NATIVE_SEED_REVIEW_CHANGED');
 return {schema:31,anchor:r.anchor,snapshot:r.snapshot,actorBindings:r.actors,accepted:[]};
}
import {localNovelContext} from './worldRuntimeLocalProseR50.js';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function prepareNativeShadow(shadow:NativeShadow,n:Native,generated:Worldline2PromptParts,opts:{enabled:boolean;elapsed:number;scene:string;jobId:string;replyId:string;dynamic?:DynamicTranscript;appendixOnly?:boolean;localProse?:boolean;localScene?:boolean;localSplit?:boolean;localDialogue?:string;localGroup?:boolean;localGroupArrival?:boolean;localObservation?:boolean;verifiedPresence?:boolean}):Promise<Draft|null>{
 if(!opts.enabled)return null;
 const w=active(n),settings=readFullPromptSettings(readStore(n.payload),n.key);
 // A current-turn complete variable override takes precedence; do not
 // silently modify the user's custom text or simulate behind its back.
 if(settings.variableOverride?.turn===generated.turn||settings.fixedPrompt==='')return null;
 const parts=resolveWorldline2Parts(readStore(n.payload),n.key,generated);
 if(!parts.variable.trim())return null;
 checkIds(n);
 const user=n.history.at(-1);
 if(!user?.id||!UUID.test(user.id)||user.role!=='user'||!textOf(user).trim()||!UUID.test(opts.jobId)||!UUID.test(opts.replyId)||new Set([user.id,opts.jobId,opts.replyId]).size!==3||n.history.some(x=>x.id===opts.replyId)||generated.turn!==w.turnCount)throw Error('NATIVE_TURN_INVALID');
 if(!same(await anchor({...n,history:n.history.slice(0,-1)}),shadow.anchor))throw Error('NATIVE_SHADOW_STALE');
 if(!shadow.snapshot.meta.scenes.some(x=>x.id===opts.scene))throw Error('NATIVE_UNKNOWN_SCENE');
 const dynamic=opts.dynamic;
 if(dynamic?.localLife&&!opts.localProse)throw Error('NATIVE_LOCAL_LIFE_MODE_ONLY');
 if(dynamic&&(dynamic.turnId!==user.id||dynamic.player!==textOf(user)||dynamic.elapsed!==opts.elapsed||dynamic.scene!==opts.scene))throw Error('NATIVE_DYNAMIC_INPUT_MISMATCH');
 const proposal=dynamic?previewNativeDynamic(shadow.snapshot,dynamic):null;
 // Do not instantiate a duplicate of an existing native character that
 // happens not to be part of the original engine seed.
 if(proposal){
  const prior=new Set(Object.keys(shadow.snapshot.meta.actorNames)),nativeNames=new Set(w.npcs.map(x=>x.name));
  if(Object.entries(proposal.s.meta.actorNames).some(([id,name])=>!prior.has(id)&&nativeNames.has(name)))throw Error('NATIVE_NEW_ACTOR_NAME_COLLISION');
 }
 const prepared=proposal?.prep??prepareWorldTurn(shadow.snapshot.world,{turnId:user.id,elapsed:opts.elapsed,scene:opts.scene});
 const director=readDirector(readStore(n.payload),n.key);
 const worldDigest=await digestWorldlineContext(w,projectWorld(n.payload.appSettings[WORLD_LEDGER_KEY],n.key,sources(n),w.canonArchived),{director,fixedPrompt:settings.fixedPrompt,variableOverride:settings.variableOverride});
 // The local novel path keeps the same causal projection but lets the
 // narrator write full prose instead of the R43 tagged rest renderer.
 if(opts.localObservation&&(!proposal||!opts.localProse||opts.elapsed!==0||opts.localGroup||opts.localDialogue||opts.localGroupArrival||opts.localSplit))throw Error('LOCAL_OBSERVATION_SCOPE_INVALID');
 const evidence=opts.verifiedPresence&&proposal?acceptedLocationEvidence(n,proposal.s):[];
 const prior=opts.verifiedPresence&&proposal?acceptedContinuation(n,proposal.s,opts.scene):undefined;
 const verified=opts.verifiedPresence&&proposal?verifiedRoute(proposal.s,textOf(user),opts.scene,opts.elapsed,evidence,prior):undefined;
 const scope=verified?verifiedSpeakers(verified,textOf(user)):undefined;
 if(opts.verifiedPresence&&(!verified||verified.kind==='elapsed'||Boolean(scope)!==Boolean(opts.localGroup)||(verified.kind==='observe')!==Boolean(opts.localObservation)||opts.localDialogue||opts.localGroupArrival||opts.localSplit))throw Error('LOCAL_VERIFIED_ROUTE_MISMATCH');
 const context=proposal&&opts.localProse?(opts.localObservation?observationContext(proposal.s,opts.scene,textOf(user),evidence,prior):opts.localGroupArrival?groupArrivalContext(proposal.s,prepared,textOf(user)):opts.localGroup?groupEngineContext(proposal.s,prepared,textOf(user),scope):opts.localDialogue?dialogueEngineContext(proposal.s,prepared,opts.localDialogue):opts.localSplit?splitNpcContext(proposal.s,prepared,textOf(user)):opts.localScene?localSceneContext(proposal.s,prepared,textOf(user),proposal.context):localNovelContext(proposal.context)):proposal?.context;
 const appended=proposal?{...parts,variable:parts.variable+'\n\n'+context}:appendWorldEvents(parts,prepared,true);
 // Always show explicit time, even when there are no new events.
 const result={...appended,variable:appended.variable+'\n\n【自主世界試驗】自接駁基準起累計虛構時間 '+prepared.next.loop.lab.tick+' 小時；本輪推進 '+opts.elapsed+' 小時。此數值不改寫既有故事時間。'};
 const g=opts.localGroup&&proposal?(opts.verifiedPresence?scope:groupTurn(proposal.s,textOf(user),opts.scene,opts.elapsed)):undefined;
 if(opts.localGroup&&!g)throw Error('LOCAL_GROUP_SCOPE_INVALID');
 const group:AcceptedGroup|undefined=g?{version:1,basis:g.actors.length===1?'accepted-single':'accepted-group',...g}:undefined;
 const draft={shadow:structuredClone(shadow),input:structuredClone(n),prepared,parts:result,worldDigest,userId:user.id,jobId:opts.jobId,replyId:opts.replyId,directorNextId:director.next?.id,...(dynamic?{dynamic:structuredClone(dynamic)}:{}),...(group?{group}:{}),...(opts.localObservation?{observationOnly:true as const}:{}),...(opts.appendixOnly?{systemText:result.variable.slice(parts.variable.length).trim()}: {})};
 return {...draft,seal:await hash(draft)};
}
/** Bind the exact primary request AFTER the existing editable prompt review.
 * If the user edits away the proposed text, return null: native generation
 * can proceed unchanged, but this autonomous checkpoint must not advance. */
export async function bindNativeShadow(d:Draft,request:PilotRequest):Promise<BoundDraft|null>{
 const {seal,...rest}=d;if(await hash(rest)!==seal)throw Error('NATIVE_DRAFT_CHANGED');
 if(request.messages.filter(m=>m.role==='system'&&m.content===(d.systemText??composeWorldline2Parts(d.parts))).length!==1||request.messages.at(-1)?.role!=='user'||request.messages.at(-1)?.content!==textOf(d.input.history.at(-1)))return null;
 return {...d,requestDigest:await hash(request)};
}
/** Rehearse actual native story finalization on a copy, then commit the
 * autonomous checkpoint using the same accepted user/reply/job identities.
 * Caller must eventually persist payload + reply + checkpoint together
 * under the actual server revision CAS. This function never does so. */
export async function finalizeNativeShadow(current:NativeShadow,d:BoundDraft,n:Native,request:PilotRequest,accepted:{jobId:string;replyId:string;content:Content;at:number}){
 const {requestDigest,seal,...rest}=d;
 if(await hash(rest)!==seal||await hash(request)!==requestDigest||!same(current,d.shadow)||!same(n,d.input))throw Error('NATIVE_SHADOW_CONTEXT_CHANGED');
 if(accepted.jobId!==d.jobId||accepted.replyId!==d.replyId||!accepted.content.text?.trim()||!Number.isSafeInteger(accepted.at)||accepted.at<1)throw Error('NATIVE_ACCEPTANCE_INVALID');
 if(current.accepted.some(x=>x.userId===d.userId||x.jobId===d.jobId||x.replyId===d.replyId))throw Error('NATIVE_ALREADY_ACCEPTED');
 const native=finalizeStoryState({payload:n.payload,conversationKey:n.key,replyId:d.replyId,latestUserMessage:textOf(n.history.at(-1)),content:accepted.content,worldActive:true,directorNextId:d.directorNextId,at:accepted.at});
 const history=[...n.history,{id:d.replyId,role:'model',createdAt:accepted.at,content:native.content}];
 if(d.group&&!readPublicLines(native.content.text??'',d.group.actors))throw Error('LOCAL_GROUP_ACCEPTANCE_INVALID');
 const locations=d.observationOnly?collectAcceptedLocations(n,d.dynamic?previewNativeDynamic(current.snapshot,d.dynamic).s:current.snapshot,d.prepared.input.scene,native.content.text??''):undefined;
 const nextSnapshot=d.dynamic?commitNativeDynamic(current.snapshot,d.dynamic,d.replyId,d.group,d.observationOnly,locations):{...current.snapshot,world:commitWorldTurn(current.snapshot.world,d.prepared,d.replyId,d.group,d.observationOnly,locations)};
 const next:NativeShadow={...current,anchor:await anchor({key:n.key,payload:native.payload,history}),snapshot:nextSnapshot,accepted:[...current.accepted,{userId:d.userId,replyId:d.replyId,jobId:d.jobId}]};
 return {...native,history,shadow:next};
}
