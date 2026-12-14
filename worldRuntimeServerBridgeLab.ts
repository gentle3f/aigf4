/** R32 candidate adapter for the existing V4 server outbox. No live wiring.
 * Persist the shadow in the SAME payload as the accepted native reply,
 * using the existing finish_generation_v4 transaction and context guard.
 * Never place private checkpoint data in the narrator request. */
import {type Native,type NativeShadow,type Draft,anchor,bindNativeShadow,extendNativeHistoryDigest} from './worldRuntimeNativeBridgeLab.js';
import {canonicalContextJson,hashContextJson} from './contextFingerprint.js';
import {getWorldline,WORLDLINE_SETTING_KEY} from './worldline.js';
import {prepareWorldTurn,commitWorldTurn} from './worldRuntimeBridgeLab.js';
import {finalizeAcceptedSingleJob,type ServerFinalizerContext} from './serverTurnFinalizer.js';
import {appendNativeRecovery,nativePanelDigest,verifyRecovery,recoverNativeShadow} from './worldRuntimeRecoveryLab.js';
import {previewNativeDynamic,commitNativeDynamic,type DynamicTranscript} from './worldRuntimeNativeDynamicLab.js';
import type {PilotJob,PilotWorkflowRequest} from './generationQueuePilot.js';
import {exclusiveRest,finalizeScopedRest} from './worldRuntimeRestR43.js';
type Payload=Native['payload'];
const hash=(v:unknown)=>hashContextJson(canonicalContextJson(v));
const equal=(a:unknown,b:unknown)=>canonicalContextJson(a)===canonicalContextJson(b);
const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v)).length;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const shadowKey=(key:string)=>'aigfWorldRuntimeShadowR32:'+key;
const check=(v:unknown,msg:string)=>{if(!v)throw Error(msg);};
export function storeShadowOnCopy(payload:Payload,key:string,shadow:NativeShadow):Payload{
 check(shadow.schema===31&&shadow.anchor.key===key&&bytes(shadow)<=512*1024,'SHADOW_SIZE_OR_SCOPE');
 return {...payload,appSettings:{...payload.appSettings,[shadowKey(key)]:JSON.stringify(shadow)}};
}
export function readNativeShadow(payload:Payload,key:string):NativeShadow|null{
 const raw=payload.appSettings?.[shadowKey(key)];if(raw===undefined)return null;
 check(typeof raw==='string'&&bytes(raw)<=1024*1024,'INVALID_SHADOW_STORAGE');
 const s=JSON.parse(raw) as NativeShadow;
 check(s.schema===31&&s.anchor?.key===key&&s.snapshot?.world?.version===1&&Array.isArray(s.accepted)&&s.snapshot.world.revision===s.accepted.length,'INVALID_SHADOW_STORAGE');
 verifyRecovery(s);
 return s;
}
export async function installShadowOnCopy(n:Native,s:NativeShadow){
 check(equal(await anchor(n),s.anchor),'SHADOW_INSTALL_STALE');
 check(!readNativeShadow(n.payload,n.key),'SHADOW_ALREADY_INSTALLED');
 return storeShadowOnCopy(n.payload,n.key,s);
}
type Envelope={version:1;key:string;logicalJobId:string;replyId:string;userId:string;baseDigest:string;payloadDigest:string;historyAfterUser:string;planDigest:string;visibleDigest:string;elapsed:number;scene:string;dynamic?:DynamicTranscript;seal:string};
type ShadowContext=ServerFinalizerContext&{worldRuntimeShadow:Envelope};
type Row={job_id:string;logical_job_id?:string;original_created_at?:string|Date;reply_id:string;conversation_key:string;user_message_id:string;created_at:string|Date;state_payload:Payload;finalizer_context:unknown;plan:PilotWorkflowRequest};
export async function buildShadowServerContext(d:Draft,plan:PilotWorkflowRequest,ctx:ServerFinalizerContext):Promise<ShadowContext|null>{
 if(!ctx.worldActive||ctx.version!==1)throw Error('SHADOW_NATIVE_CONTEXT_REQUIRED');
 const bound=await bindNativeShadow(d,plan.primary);if(!bound)return null;
 const n=d.input,persisted=readNativeShadow(n.payload,n.key);
 check(equal(persisted,d.shadow),'SHADOW_NOT_IN_ADMITTED_PAYLOAD');
 const user=n.history.at(-1)!;
 const content=user.content as {text?:string;vpsServerGeneration?:{version:number;jobId:string;replyId:string}};
 check(content.text===ctx.single.latestUserMessage&&ctx.directorNextId===d.directorNextId&&content.vpsServerGeneration?.version===1&&content.vpsServerGeneration.jobId===d.jobId&&content.vpsServerGeneration.replyId===d.replyId,'SHADOW_NATIVE_MARKER_MISMATCH');
 const e={version:1 as const,key:n.key,logicalJobId:d.jobId,replyId:d.replyId,userId:d.userId,baseDigest:await hash(d.shadow),payloadDigest:await hash(n.payload),historyAfterUser:await extendNativeHistoryDigest(d.shadow.anchor.historyDigest,user,d.shadow.anchor.length),planDigest:await hash(plan),visibleDigest:await hash(d.dynamic?previewNativeDynamic(d.shadow.snapshot,d.dynamic).context:d.prepared.visible),elapsed:d.prepared.input.elapsed,scene:d.prepared.input.scene,...(d.dynamic?{dynamic:structuredClone(d.dynamic)}:{})};
 const result={...ctx,worldRuntimeShadow:{...e,seal:await hash(e)}};
 check(bytes(result)<240*1024,'SHADOW_CONTEXT_TOO_LARGE');
 return result;
}
/** Candidate worker dispatch. For rows without this extension the actual
 * existing finalizer is used verbatim. The existing SQL context hash guards
 * the admitted full native history and state between claim and commit.
 * Retries require the original logical job ID and timestamp from the trusted
 * database claim, never from a client-supplied envelope alone. */
export async function finalizeShadowServerJob(row:Row,job:PilotJob){
 const ctx=row.finalizer_context as Partial<ShadowContext>|null;
 if(!ctx?.worldRuntimeShadow)return finalizeAcceptedSingleJob(row,job);
 const e=ctx.worldRuntimeShadow;
 const {seal,...fields}=e;
 check(e.version===1&&await hash(fields)===seal&&ctx.version===1&&ctx.worldActive===true&&e.key===row.conversation_key&&uuid.test(e.logicalJobId)&&(row.logical_job_id??row.job_id)===e.logicalJobId&&uuid.test(row.job_id)&&job.job_id===row.job_id&&(row.job_id===e.logicalJobId||row.original_created_at!==undefined)&&e.replyId===row.reply_id&&e.userId===row.user_message_id,'SHADOW_SERVER_IDENTITY_CHANGED');
 check(await hash(row.state_payload)===e.payloadDigest&&await hash(row.plan)===e.planDigest,'SHADOW_SERVER_CONTEXT_CHANGED');
 const current=readNativeShadow(row.state_payload,e.key);
 if(!current||await hash(current)!==e.baseDigest)throw Error('SHADOW_SERVER_BASE_CHANGED');
 const old=getWorldline(row.state_payload.appSettings[WORLDLINE_SETTING_KEY],e.key);
 check(old&&!old.paused&&old.createdAt===current.anchor.createdAt&&old.turnCount===current.anchor.turn&&await hash(old)===current.anchor.worldDigest,'SHADOW_NATIVE_WORLD_CHANGED');
 check(!current.accepted.some(x=>x.userId===e.userId||x.replyId===e.replyId||x.jobId===e.logicalJobId),'SHADOW_ALREADY_ACCEPTED');
 if(e.dynamic)check(e.dynamic.turnId===e.userId&&e.dynamic.player===ctx.single?.latestUserMessage&&e.dynamic.elapsed===e.elapsed&&e.dynamic.scene===e.scene,'SHADOW_DYNAMIC_INPUT_MISMATCH');
 const proposal=e.dynamic?previewNativeDynamic(current.snapshot,e.dynamic):null;
 const prepared=proposal?.prep??prepareWorldTurn(current.snapshot.world,{turnId:e.userId,elapsed:e.elapsed,scene:e.scene});
 check(await hash(proposal?proposal.context:prepared.visible)===e.visibleDigest,'SHADOW_PROJECTION_CHANGED');
 // Existing finalizer performs real review/cleanup, chronicle and director.
 const rest=proposal&&e.dynamic&&exclusiveRest(e.dynamic.player);
 const native=finalizeAcceptedSingleJob({...row,created_at:row.original_created_at??row.created_at},job,!!e.dynamic,rest?(j,c)=>finalizeScopedRest(j,c,old!,proposal.s,prepared):undefined);
 const w=getWorldline(native.payload.appSettings[WORLDLINE_SETTING_KEY],e.key);
 check(w&&w.turnCount===current.anchor.turn+1&&w.chronicle.at(-1)?.sourceMessageId===e.replyId,'SHADOW_NATIVE_REPLY_MISSING');
 const next:NativeShadow={...current,anchor:{...current.anchor,turn:w!.turnCount,length:current.anchor.length+2,historyDigest:await extendNativeHistoryDigest(e.historyAfterUser,{id:e.replyId,role:'model',content:native.content},current.anchor.length+1),worldDigest:await hash(w)},snapshot:e.dynamic?commitNativeDynamic(current.snapshot,e.dynamic,e.replyId):{...current.snapshot,world:commitWorldTurn(current.snapshot.world,prepared,e.replyId)},accepted:[...current.accepted,{userId:e.userId,replyId:e.replyId,jobId:e.logicalJobId}]};
 const recoverable=appendNativeRecovery(current,next,e.elapsed,e.scene,await nativePanelDigest(old!),await nativePanelDigest(w!),e.dynamic);
 return {...native,payload:storeShadowOnCopy(native.payload,e.key,recoverable)};
}

/** Explicit rewind on an already reconciled copy of native history. Never
 * rolls back another setting, message, native panel or unrelated world.
 * Actual caller must still use cloud revision CAS. */
export async function rewindShadowOnCopy(n:Native,expectedRaw:string){
 check(n.payload.appSettings[shadowKey(n.key)]===expectedRaw,'RECOVERY_CLOUD_BASE_CHANGED');
 const s=readNativeShadow(n.payload,n.key);
 if(!s||n.history.at(-1)?.role!=='model')throw Error('RECOVERY_NATIVE_NOT_ACCEPTED');
 const w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key);
 if(!w||w.paused)throw Error('RECOVERY_NATIVE_WORLD_INACTIVE');
 const next=recoverNativeShadow(s,await anchor(n),await nativePanelDigest(w));
 return storeShadowOnCopy(n.payload,n.key,next);
}
