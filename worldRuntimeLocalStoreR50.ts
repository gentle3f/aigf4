import type {LocalSave} from './worldRuntimeLocalR50.js';
import type {LocalMedia} from './worldRuntimeLocalMediaR55.js';
type Row={save:LocalSave;known:{usd:number;diem:number}};
/** Separate IndexedDB, one transaction for the accepted reply and engine.
 * No access to regular Worldline browser data or cloud. */
export async function openLocalR50Store(slot=''){
 const active=slot?'nl38.game.'+slot:'active',priorKey=slot?'nl38.prior.'+slot:'previous';
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('aigf-r50-local-beta',1);r.onupgradeneeded=()=>r.result.createObjectStore('game');r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);});
 const read=()=>new Promise<Row|undefined>((resolve,reject)=>{const tx=db.transaction('game','readonly'),r=tx.objectStore('game').get(active);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const change=(fn:(current:Row|undefined)=>Row)=>new Promise<Row>((resolve,reject)=>{
  const tx=db.transaction('game','readwrite'),store=tx.objectStore('game'),r=store.get(active);let next:Row;let cause:unknown;
  r.onsuccess=()=>{try{next=fn(r.result);store.put(next,active);}catch(e){cause=e;tx.abort();}};
  tx.oncomplete=()=>resolve(next);tx.onabort=()=>reject(cause??tx.error??Error('LOCAL_WRITE_ABORTED'));tx.onerror=()=>reject(tx.error);
 });
 const install=(save:LocalSave,expected:number|null)=>change(current=>{if((current?.save.revision??null)!==expected)throw Error('LOCAL_SAVE_CHANGED');return {save,known:{usd:0,diem:0}};});
 // Preserve the previous local game atomically when replacing it by import.
 const replaceFromImport=(save:LocalSave,expected:number,media?:LocalMedia[])=>new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('game','readwrite'),s=tx.objectStore('game'),r=s.get(active);let cause:unknown;
  r.onsuccess=()=>{try{const current=r.result as Row|undefined;if(!current||current.save.revision!==expected||current.save.pending)throw Error('LOCAL_SAVE_CHANGED');if(media){if(!save.mediaId)throw Error('LOCAL_MEDIA_ID_REQUIRED');s.put(media,'media:'+save.mediaId);}else if(save.mediaId){const check=s.get('media:'+save.mediaId);check.onsuccess=()=>{if(!check.result){cause=Error('LOCAL_MEDIA_MISSING');tx.abort();}};}const prior=s.get(priorKey);prior.onsuccess=()=>{const id=(prior.result as Row|undefined)?.save.mediaId;if(id&&id!==current.save.mediaId&&id!==save.mediaId)s.delete('media:'+id);};s.put(current,priorKey);s.put({save,known:{usd:0,diem:0}},active);}catch(e){cause=e;tx.abort();}};
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(cause??tx.error??Error('LOCAL_IMPORT_ABORTED'));tx.onerror=()=>reject(tx.error);
 });
 const previous=()=>new Promise<Row|undefined>((resolve,reject)=>{const r=db.transaction('game','readonly').objectStore('game').get(priorKey);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 const receipt=(id:string,cost:{usd:number;diem:number})=>change(current=>{if(!current||current.save.pending?.id!==id)throw Error('LOCAL_PENDING_CHANGED');return {...current,known:{usd:current.known.usd+cost.usd,diem:current.known.diem+cost.diem}};});
 const readMedia=(id:string|undefined)=>id?new Promise<LocalMedia[]>((resolve,reject)=>{const r=db.transaction('game','readonly').objectStore('game').get('media:'+id);r.onsuccess=()=>resolve(r.result??[]);r.onerror=()=>reject(r.error);}):Promise.resolve([] as LocalMedia[]);
 return {read,install,receipt,replaceFromImport,previous,readMedia,close:()=>db.close()};
}
