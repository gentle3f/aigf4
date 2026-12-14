/** R37 trusted lifecycle host. Uses the real server revision and history,
 * not a browser-supplied checkpoint. Only for an authorized pilot operator.
 * Review and approval of exact seed/rewind must occur before commit. */
import {nativeSeedContext,nativeSeedReview,initializeNativeShadow,type Native} from './worldRuntimeNativeBridgeLab.js';
import {seedRequest} from './worldRuntimeSeedLab.js';
import {COMPACT_NATIVE_SEED_PROMPT_R42} from './worldRuntimeCompactSeedR42.js';
import {readNativeShadow,rewindShadowOnCopy,shadowKey} from './worldRuntimeServerBridgeLab.js';
import {canonicalContextJson,hashContextJson} from './contextFingerprint.js';
type Query=(sql:string,args:unknown[])=>Promise<{rows:any[]}>;
type Read={revision:number;native:Native};
async function load(query:Query,uid:string,key:string):Promise<Read>{
 const r=(await query('select * from aigf_worker.read_shadow_context_r37($1,$2)',[uid,key])).rows[0];
 if(!r||!Number.isSafeInteger(Number(r.revision))||!Array.isArray(r.history)||!r.payload?.appSettings)throw Error('SHADOW_CONTEXT_MISSING');
 const history=r.history.map((m:any)=>({...m,createdAt:Number(m.createdAt),speakerId:m.speakerId??undefined}));
 return {revision:Number(r.revision),native:{key,payload:r.payload,history}};
}
const hash=(v:unknown)=>hashContextJson(canonicalContextJson(v));
async function commit(query:Query,uid:string,key:string,r:Read,old:string|null,next:string,operation:'initialize'|'rewind'){
 const v=Number((await query('select aigf_worker.manage_shadow_r37($1,$2,$3,$4,$5,$6) as revision',[uid,r.revision,key,old,next,operation])).rows[0]?.revision);
 if(v!==r.revision+1)throw Error('SHADOW_LIFECYCLE_RECEIPT_INVALID');
 return v;
}
export function createNativeShadowLifecycle(query:Query){
 return {
  async seedContext(uid:string,key:string){const r=await load(query,uid,key);if(readNativeShadow(r.native.payload,key))throw Error('SHADOW_ALREADY_INSTALLED');return {revision:r.revision,context:await nativeSeedContext(r.native)};},
  async seedMessages(uid:string,key:string,format:'compact'|'full'='compact'){
   const r=await load(query,uid,key);
   if(readNativeShadow(r.native.payload,key))throw Error('SHADOW_ALREADY_INSTALLED');
   const context=await nativeSeedContext(r.native);
   const names=context.knownNpcNames.map(a=>a.name);
   const unique=names.filter(n=>n&&names.filter(x=>x===n).length===1);
   if(unique.length<3)throw Error('NATIVE_SEED_REQUIRES_THREE_EXISTING_NPCS');
   const premise=(context.world.premise||context.world.title).slice(0,6000);
   const messages=seedRequest(premise);
   messages[0].content+='\n此任務接續已存在的小說，不是重開。只能使用下列既有人物姓名中的3至8個唯一名稱，保留原有動機及能力。startScene 的 title 必須逐字等於現有 location。玩家身份、能力、財產、歷史不變。不要用 opening 重寫舊故事。只模擬此刻以後的獨立 NPC 行動；未寫明的私人資訊不可宣稱是既定歷史。';
   messages[1].content=JSON.stringify({premise,title:context.world.title,location:context.world.location,player:context.world.protagonist,ability:context.world.ability,inventory:context.world.inventory,npcs:context.knownNpcNames.filter(a=>unique.includes(a.name)),worldRules:context.world.worldRules,facts:context.world.facts,threads:context.world.threads,evidence:context.evidence.slice(-60),recent:context.recent.map(m=>({...m,content:{text:m.content.text?.slice(-3000)}}))});
   if(format==='compact'){
    const roster=unique.slice(0,8);
    messages[0].content=COMPACT_NATIVE_SEED_PROMPT_R42+'\n【本次固定名單】actors 必須恰好 '+roster.length+' 項，依次逐字使用 '+JSON.stringify(roster)+'。每名只出現一次；不准加入其他人物（即使在 recent 或開場出現的執事、職員、路人也不在名單內）。只輸出這些人的計劃。';
   }
   return {revision:r.revision,messages};
  },
  async reviewSeed(uid:string,key:string,raw:string,worldId:string){
   const r=await load(query,uid,key);
   if(readNativeShadow(r.native.payload,key))throw Error('SHADOW_ALREADY_INSTALLED');
   const review=await nativeSeedReview(r.native,raw,worldId);
   // A human/authorized caller reviews exact new state and accepted base.
   const approvalDigest=await hash({uid,key,revision:r.revision,reviewDigest:review.reviewDigest});
   return {revision:r.revision,review,approvalDigest};
  },
  async initialize(uid:string,key:string,raw:string,worldId:string,approvedDigest:string){
   const r=await load(query,uid,key);
   if(readNativeShadow(r.native.payload,key))throw Error('SHADOW_ALREADY_INSTALLED');
   const review=await nativeSeedReview(r.native,raw,worldId);
   if(await hash({uid,key,revision:r.revision,reviewDigest:review.reviewDigest})!==approvedDigest)throw Error('SHADOW_APPROVAL_CHANGED');
   const next=await initializeNativeShadow(r.native,raw,worldId,review.reviewDigest);
   const revision=await commit(query,uid,key,r,null,JSON.stringify(next),'initialize');
   return {revision,shadow:next};
  },
  async reviewRewind(uid:string,key:string){
   const r=await load(query,uid,key),old=r.native.payload.appSettings[shadowKey(key)];
   if(typeof old!=='string')throw Error('SHADOW_REWIND_MISSING');
   const next=await rewindShadowOnCopy(r.native,old);
   const raw=next.appSettings[shadowKey(key)],approvalDigest=await hash({uid,key,revision:r.revision,old,raw});
   return {revision:r.revision,shadow:readNativeShadow(next,key)!,approvalDigest};
  },
  async rewind(uid:string,key:string,approvedDigest:string){
   const r=await load(query,uid,key),old=r.native.payload.appSettings[shadowKey(key)];
   if(typeof old!=='string')throw Error('SHADOW_REWIND_MISSING');
   const next=await rewindShadowOnCopy(r.native,old),raw=next.appSettings[shadowKey(key)];
   if(await hash({uid,key,revision:r.revision,old,raw})!==approvedDigest)throw Error('SHADOW_APPROVAL_CHANGED');
   return {revision:await commit(query,uid,key,r,old,raw,'rewind'),shadow:readNativeShadow(next,key)!};
  }
 };
}
