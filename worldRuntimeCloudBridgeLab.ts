/** R33 cloud integration candidate, using native atomic sync primitives.
 * Autonomous checkpoints are server-authoritative opaque appSettings:
 * no ordinary browser upload, merge, ZIP restore or local setting edit
 * may manufacture/delete/merge them. Read from a confirmed cloud copy.
 * Native gameplay remains available if a checkpoint becomes stale. */
import {mergeAtomicSnapshots,normalizeMergeSnapshot,preserveForeignCloudSettings,type CloudMergeSnapshot} from './atomicCloudMerge.js';
import {getWorldline,WORLDLINE_SETTING_KEY} from './worldline.js';
import {anchor,type Native} from './worldRuntimeNativeBridgeLab.js';
import {readNativeShadow,shadowKey} from './worldRuntimeServerBridgeLab.js';
import {nativePanelDigest,recoverNativeShadow} from './worldRuntimeRecoveryLab.js';
import {canonicalContextJson} from './contextFingerprint.js';
const prefix='aigfWorldRuntimeShadowR32:';
export const isShadowSetting=(k:string)=>k.startsWith(prefix);
const same=(a:unknown,b:unknown)=>canonicalContextJson(a)===canonicalContextJson(b);
type State='absent'|'ready'|'pending-user'|'paused'|'stale'|'rewind-available'|'corrupt';
export type ShadowStatus={key:string;status:State;tick?:number;reason?:string};
export function nativeFromCloudCopy(copy:CloudMergeSnapshot,key:string):Native{
 const payload=copy.payload as Native['payload'];
 if(!payload.appSettings||typeof payload.appSettings!=='object')throw Error('CLOUD_NATIVE_STATE_REQUIRED');
 const rows=copy.messages.filter(r=>r.conversation_key===key).sort((a,b)=>a.position-b.position);
 if(rows.some((r,i)=>r.position!==i||!r.message_id)||new Set(rows.map(r=>r.message_id)).size!==rows.length)throw Error('CLOUD_NATIVE_HISTORY_INVALID');
 return {key,payload,history:rows.map(r=>({id:r.message_id,role:r.role,createdAt:r.created_at_ms,speakerId:r.speaker_id??undefined,content:r.content}))};
}
export async function inspectShadow(n:Native):Promise<ShadowStatus>{
 const out=(status:State,reason?:string,tick?:number)=>({key:n.key,status,...(reason?{reason}:{}),...(tick!==undefined?{tick}:{})});
 try{
  const s=readNativeShadow(n.payload,n.key);
  if(!s)return out('absent');
  const w=getWorldline(n.payload.appSettings[WORLDLINE_SETTING_KEY],n.key);
  const tick=s.snapshot.world.loop.lab.tick;
  if(!w||w.createdAt!==s.anchor.createdAt)return out('stale','WORLD_IDENTITY_CHANGED',tick);
  if(w.paused)return out('paused',undefined,tick);
  const a=await anchor(n);
  if(n.history.at(-1)?.role==='model'&&same(a,s.anchor))return out('ready',undefined,tick);
  if(n.history.at(-1)?.role==='user'&&same(await anchor({...n,history:n.history.slice(0,-1)}),s.anchor))return out('pending-user',undefined,tick);
  if(n.history.at(-1)?.role==='model'&&s.recovery){
   try{const prior=recoverNativeShadow(s,a,await nativePanelDigest(w));return out('rewind-available',undefined,prior.snapshot.world.loop.lab.tick);}catch{}
  }
  return out('stale','NATIVE_HISTORY_OR_CANON_CHANGED',tick);
 }catch{return out('corrupt','SHADOW_VALIDATION_FAILED');}
}
/** Ordinary upload receives its opaque shadow data ONLY from the confirmed
 * reference. No baseline means no autonomous upload capability. */
export function captureShadowAwarePayload<T extends {appSettings?:Record<string,unknown>}>(local:T,confirmed:object|undefined,isOwned:(k:string)=>boolean):T{
 if(!confirmed)throw Error('SHADOW_CONFIRMED_BASE_REQUIRED');
 return preserveForeignCloudSettings(local,confirmed,k=>!isShadowSetting(k)&&isOwned(k));
}
/** Run actual existing three-way merge on a copy. Preserve any newly
 * committed remote shadow even when an old client cannot understand it.
 * A combined history may be playable natively but no longer match the
 * independent engine. Return status rather than silently advancing it. */
export async function mergeShadowCloudCopies(base:CloudMergeSnapshot,local:CloudMergeSnapshot,remote:CloudMergeSnapshot,isOwned:(k:string)=>boolean){
 const payload=captureShadowAwarePayload(local.payload as {appSettings?:Record<string,unknown>},base.payload,isOwned);
 const merged=normalizeMergeSnapshot(mergeAtomicSnapshots(base,{...local,payload},remote));
 const server=(remote.payload as Native['payload']).appSettings??{};
 const actual=(merged.payload as Native['payload']).appSettings??{};
 const keys=new Set([...Object.keys(server),...Object.keys(actual)].filter(isShadowSetting));
 for(const k of keys)if(server[k]!==actual[k])throw Error('SHADOW_SERVER_AUTHORITY_VIOLATION');
 const statuses:ShadowStatus[]=[];
 for(const k of keys)if(server[k]!==undefined){
  const key=k.slice(prefix.length);
  statuses.push(await inspectShadow(nativeFromCloudCopy(merged,key)));
 }
 return {merged,statuses};
}
